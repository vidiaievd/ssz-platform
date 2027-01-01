using AuthService.Domain.Common;
using AuthService.Domain.Events;
using AuthService.Domain.Exceptions;

namespace AuthService.Domain.Entities;

public sealed class User : AggregateRoot
{
    private readonly List<UserRole> _roles = [];
    private readonly List<RefreshToken> _refreshTokens = [];
    private readonly List<BackupCode> _backupCodes = [];
    private readonly List<UserConsent> _consents = [];

    private User() { }

    public string Email { get; private set; } = default!;
    public string NormalizedEmail { get; private set; } = default!;
    public string PasswordHash { get; private set; } = default!;
    public bool EmailVerified { get; private set; }
    public bool IsLocked { get; private set; }
    public DateTimeOffset? LockedUntil { get; private set; }
    public int FailedLoginAttempts { get; private set; }
    public DateTimeOffset? LastFailedLoginAt { get; private set; }
    public bool TwoFactorEnabled { get; private set; }
    public string? TotpSecretEncrypted { get; private set; }
    public bool TotpVerified { get; private set; }
    public DateTimeOffset? LastLoginAt { get; private set; }

    /// <summary>
    /// When the user asked to delete the account; null when no deletion is pending. The account
    /// is erased once the grace period has passed, unless the user signs in before that.
    /// </summary>
    public DateTimeOffset? DeletionRequestedAt { get; private set; }

    /// <summary>
    /// When a platform administrator blocked the account (plan 90, phase 6); null when it is not
    /// blocked. Unlike the lockout after failed sign-ins (<see cref="IsLocked"/>) it does not
    /// expire and a correct password does not lift it — only an administrator does.
    /// </summary>
    public DateTimeOffset? BlockedAt { get; private set; }

    /// <summary>The administrator who blocked the account.</summary>
    public Guid? BlockedBy { get; private set; }

    /// <summary>Why it was blocked — for administrators only, never shown to the account holder.</summary>
    public string? BlockReason { get; private set; }

    public bool IsBlocked => BlockedAt is not null;

    /// <summary>
    /// The interface language the account registered in (plan 97, step 3) — one of
    /// <see cref="Locales.Supported"/>, or null. Letters from auth are written in it.
    /// </summary>
    public string? Locale { get; private set; }

    public IReadOnlyList<UserRole> Roles => _roles.AsReadOnly();
    public IReadOnlyList<RefreshToken> RefreshTokens => _refreshTokens.AsReadOnly();
    public IReadOnlyList<BackupCode> BackupCodes => _backupCodes.AsReadOnly();
    public IReadOnlyList<UserConsent> Consents => _consents.AsReadOnly();

    public static User Create(
        string email,
        string passwordHash,
        IReadOnlyList<string> roles,
        string? locale = null)
    {
        var user = new User
        {
            Email = email.Trim().ToLowerInvariant(),
            NormalizedEmail = email.Trim().ToUpperInvariant(),
            PasswordHash = passwordHash,
            Locale = Locales.Normalize(locale),
        };

        user.AddDomainEvent(new UserRegisteredEvent(user.Id, user.Email, roles, user.Locale));
        return user;
    }

    /// <summary>
    /// Records what the user accepted at registration (plan 97, step 2): the terms and the privacy
    /// policy by version, and being 18 or older. Saved with the account, in the same transaction.
    /// </summary>
    public void AcceptRegistrationConsents(string termsVersion, string privacyVersion, string clientType)
    {
        var at = DateTimeOffset.UtcNow;
        _consents.Add(UserConsent.Create(Id, ConsentKinds.Terms, termsVersion, clientType, at));
        _consents.Add(UserConsent.Create(Id, ConsentKinds.Privacy, privacyVersion, clientType, at));
        _consents.Add(UserConsent.Create(Id, ConsentKinds.Age, ConsentKinds.AgeThreshold, clientType, at));
    }

    /// <returns>True when this sign-in cancelled a pending account deletion.</returns>
    public bool RecordSuccessfulLogin()
    {
        var deletionCancelled = DeletionRequestedAt is not null;
        DeletionRequestedAt = null;
        FailedLoginAttempts = 0;
        LastFailedLoginAt = null;
        IsLocked = false;
        LockedUntil = null;
        LastLoginAt = DateTimeOffset.UtcNow;
        SetUpdated();
        AddDomainEvent(new UserLoggedInEvent(Id, Email, TwoFactorEnabled));
        return deletionCancelled;
    }

    public void RecordFailedLogin(int maxAttempts, TimeSpan lockoutDuration)
    {
        FailedLoginAttempts++;
        LastFailedLoginAt = DateTimeOffset.UtcNow;

        if (FailedLoginAttempts >= maxAttempts)
        {
            IsLocked = true;
            LockedUntil = DateTimeOffset.UtcNow.Add(lockoutDuration);
        }

        SetUpdated();
    }

    public bool IsCurrentlyLocked() =>
        IsLocked && (LockedUntil == null || LockedUntil > DateTimeOffset.UtcNow);

    public void UnlockIfExpired()
    {
        if (IsLocked && LockedUntil.HasValue && LockedUntil <= DateTimeOffset.UtcNow)
        {
            IsLocked = false;
            LockedUntil = null;
            FailedLoginAttempts = 0;
            SetUpdated();
        }
    }

    public void SetTotpSecret(string encryptedSecret)
    {
        TotpSecretEncrypted = encryptedSecret;
        TotpVerified = false;
        SetUpdated();
    }

    public void ConfirmTotpVerification()
    {
        TotpVerified = true;
        SetUpdated();
    }

    public void EnableTwoFactor(IEnumerable<BackupCode> backupCodes)
    {
        if (TotpSecretEncrypted is null || !TotpVerified)
            throw new DomainException(
                "TOTP must be set and verified before enabling 2FA.",
                "TOTP_NOT_VERIFIED");

        TwoFactorEnabled = true;
        _backupCodes.Clear();
        _backupCodes.AddRange(backupCodes);
        SetUpdated();
        AddDomainEvent(new User2FAEnabledEvent(Id, Email));
    }

    public void DisableTwoFactor()
    {
        TwoFactorEnabled = false;
        TotpSecretEncrypted = null;
        TotpVerified = false;
        _backupCodes.Clear();
        SetUpdated();
        AddDomainEvent(new User2FADisabledEvent(Id, Email));
    }

    public void ConsumeBackupCode(Guid backupCodeId)
    {
        var code = _backupCodes
            .SingleOrDefault(c => c.Id == backupCodeId && !c.IsUsed)
            ?? throw new DomainException(
                "Backup code is invalid or already used.",
                "INVALID_BACKUP_CODE");

        code.MarkAsUsed();
        SetUpdated();
    }

    public RefreshToken AddRefreshToken(
        string tokenHash,
        string familyId,
        DateTimeOffset expiresAt,
        string? deviceInfo = null,
        string clientType = ClientTypes.Web)
    {
        var token = RefreshToken.Create(Id, tokenHash, familyId, expiresAt, deviceInfo, clientType);
        _refreshTokens.Add(token);
        return token;
    }

    /// <summary>
    /// Whether a token already replaced may be exchanged once more: the answer with its successor
    /// was lost on the way, and the client still holds the old one (plan 91, 1.8-216). Only within
    /// <paramref name="window"/> of the replacement, and only while nobody has used a successor —
    /// a used one means two parties hold the session, which is theft. A session ended by sign-out,
    /// block or password change has no live successor, so it never comes back this way.
    /// </summary>
    public bool CanExchangeAgain(RefreshToken token, TimeSpan window, DateTimeOffset now)
    {
        if (window <= TimeSpan.Zero) return false;
        if (token.RevokedAt is not { } replacedAt || now - replacedAt > window) return false;

        var successors = _refreshTokens.Where(t => t.ReplacedTokenId == token.Id).ToList();
        return successors.Count > 0 && successors.All(t => !t.IsRevoked);
    }

    /// <summary>
    /// Exchanges a token for a new one of the same session. A live token ends together with every
    /// other live token of the session: using one of two successors settles which of them the client
    /// holds, and the other, if it ever turns up, is reuse. A token exchanged again
    /// (<see cref="CanExchangeAgain"/>) ends nothing — the first answer may have arrived after all,
    /// and the client may keep either successor.
    /// </summary>
    public RefreshToken RotateRefreshToken(
        RefreshToken token,
        string newTokenHash,
        DateTimeOffset expiresAt)
    {
        if (!token.IsRevoked)
        {
            token.Revoke();
            foreach (var other in _refreshTokens.Where(t => t.FamilyId == token.FamilyId && !t.IsRevoked))
                other.Revoke();
        }

        var successor = RefreshToken.Create(
            Id, newTokenHash, token.FamilyId, expiresAt, token.DeviceInfo, token.ClientType, token.Id);
        _refreshTokens.Add(successor);
        return successor;
    }

    /// <summary>
    /// The live token of every open session, newest first. A session holds two live ones between an
    /// exchange made again and the next refresh; it is still one session.
    /// </summary>
    public IReadOnlyList<RefreshToken> OpenSessions() =>
        _refreshTokens
            .Where(t => t.IsActive)
            .OrderByDescending(t => t.CreatedAt)
            .DistinctBy(t => t.FamilyId)
            .ToList();

    public void RevokeRefreshTokenFamily(string familyId)
    {
        foreach (var token in _refreshTokens.Where(t => t.FamilyId == familyId))
            token.Revoke();

        SetUpdated();
    }

    public void RevokeAllRefreshTokens()
    {
        foreach (var token in _refreshTokens.Where(t => !t.IsRevoked))
            token.Revoke();

        SetUpdated();
        AddDomainEvent(new UserLoggedOutEvent(Id, Email));
    }

    /// <summary>
    /// Adds the role if it is missing. A change raises <see cref="UserRoleAssignedEvent"/> so the
    /// services that keep a copy of the roles (user-profile's email lookup) follow; the caller
    /// publishes it after saving. Registration's own roles travel in <see cref="UserRegisteredEvent"/>.
    /// </summary>
    public void AssignRole(Role role)
    {
        if (_roles.Any(r => r.RoleId == role.Id)) return;
        _roles.Add(UserRole.Create(Id, role.Id));
        SetUpdated();
        AddDomainEvent(new UserRoleAssignedEvent(Id, role.Name));
    }

    /// <summary>Removes the role if the user has it; a change raises <see cref="UserRoleRemovedEvent"/>.</summary>
    public void RemoveRole(Role role)
    {
        if (_roles.RemoveAll(r => r.RoleId == role.Id) == 0) return;
        SetUpdated();
        AddDomainEvent(new UserRoleRemovedEvent(Id, role.Name));
    }

    /// <summary>Ends the sessions opened from one kind of client; the others stay.</summary>
    public void RevokeRefreshTokens(string clientType)
    {
        foreach (var token in _refreshTokens.Where(t => !t.IsRevoked && t.ClientType == clientType))
            token.Revoke();
        SetUpdated();
    }

    public void VerifyEmail()
    {
        EmailVerified = true;
        SetUpdated();
    }

    public void ChangePassword(string newPasswordHash)
    {
        PasswordHash = newPasswordHash;
        RevokeAllRefreshTokens();
        SetUpdated();
    }

    /// <summary>
    /// Schedules the account for deletion and signs it out everywhere. Only an account whose
    /// sole role is student may delete itself: anyone else owns workspaces, groups or content
    /// and goes through support. Asking again keeps the first request's date.
    /// </summary>
    public void RequestDeletion(IReadOnlyCollection<string> roleNames)
    {
        if (roleNames.Count != 1 || roleNames.First() != RoleNames.Student)
            throw new SelfDeletionNotAllowedException();

        if (DeletionRequestedAt is not null) return;

        DeletionRequestedAt = DateTimeOffset.UtcNow;
        RevokeAllRefreshTokens();
    }

    /// <summary>
    /// Blocks the account and signs it out everywhere: no sign-in, MFA code, backup code,
    /// refresh or email link opens a session until an administrator unblocks it. An access
    /// token already handed out lives out its own short lifetime — services check JWTs
    /// themselves and keep no revocation list.
    /// </summary>
    /// <returns>False when the account was already blocked; the first block is kept as it is.</returns>
    public bool Block(Guid actorId, string reason, DateTimeOffset now)
    {
        if (string.IsNullOrWhiteSpace(reason))
            throw new DomainException("A reason is required to block an account.", "REASON_REQUIRED");

        if (IsBlocked) return false;

        BlockedAt = now;
        BlockedBy = actorId;
        BlockReason = reason.Trim();
        RevokeAllRefreshTokens();
        return true;
    }

    /// <returns>False when the account was not blocked.</returns>
    public bool Unblock()
    {
        if (!IsBlocked) return false;

        BlockedAt = null;
        BlockedBy = null;
        BlockReason = null;
        SetUpdated();
        return true;
    }

    /// <summary>
    /// Lifts the lockout after failed sign-ins and forgets the failures (plan 90, phase 6: an
    /// administrator's unlock). A block by an administrator is not touched.
    /// </summary>
    /// <returns>False when there was neither a lockout nor a failure to forget.</returns>
    public bool ClearLockout()
    {
        if (!IsLocked && LockedUntil is null && FailedLoginAttempts == 0 && LastFailedLoginAt is null)
            return false;

        IsLocked = false;
        LockedUntil = null;
        FailedLoginAttempts = 0;
        LastFailedLoginAt = null;
        SetUpdated();
        return true;
    }

    /// <summary>Withdraws a pending deletion request on the account holder's behalf (plan 90, phase 6).</summary>
    /// <returns>False when no deletion was pending.</returns>
    public bool CancelDeletion()
    {
        if (DeletionRequestedAt is null) return false;

        DeletionRequestedAt = null;
        SetUpdated();
        return true;
    }

    /// <summary>Every path that opens a session calls this before handing anything out.</summary>
    public void EnsureNotBlocked()
    {
        if (IsBlocked) throw new AccountBlockedException();
    }

    /// <summary>Raised right before the account is erased, for every other service to follow.</summary>
    public void MarkPurged() => AddDomainEvent(new UserDeletedEvent(Id, Email));
}
