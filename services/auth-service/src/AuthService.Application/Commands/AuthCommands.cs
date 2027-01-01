using AuthService.Application.DTOs;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Application.Services;
using AuthService.Domain.Entities;
using AuthService.Domain.Events;
using AuthService.Domain.Exceptions;
using MediatR;
using Microsoft.Extensions.Options;

namespace AuthService.Application.Commands;

// ── Login ─────────────────────────────────────────────────────────────────────

public sealed record LoginCommand(
    string Email,
    string Password,
    string? DeviceInfo = null,
    string? ClientIp = null,
    /// <summary>`web`, `mobile` or `admin` (ADR-012, plan 90); anything else is `web`.</summary>
    string? ClientType = null
) : IRequest<LoginResult>;

// Discriminated union — either full tokens or MFA challenge
public abstract record LoginResult;
public sealed record LoginSuccessResult(AuthTokensResponse Tokens) : LoginResult;
public sealed record MfaRequiredResult(MfaChallengeResponse Challenge) : LoginResult;
/// <summary>
/// Plan 90: an administrator without MFA signing in to the admin panel. The token only lets
/// them set MFA up; it opens no session.
/// </summary>
public sealed record MfaSetupRequiredResult(MfaSetupChallengeResponse Setup) : LoginResult;

public sealed class LoginCommandHandler(
    IUserRepository userRepository,
    IRoleRepository roleRepository,
    IPasswordHasher passwordHasher,
    ITokenService tokenService,
    IDomainEventPublisher eventPublisher,
    IRateLimitStore rateLimitStore,
    IUnitOfWork unitOfWork,
    IOptions<AuthOptions> authOptions,
    IRefreshTokenLifetimeResolver lifetimes,
    IAdminSessionGate adminGate)
    : IRequestHandler<LoginCommand, LoginResult>
{
    public async Task<LoginResult> Handle(LoginCommand command, CancellationToken ct)
    {
        var email = command.Email.Trim().ToLowerInvariant();
        var opts = authOptions.Value;
        var ipKey = command.ClientIp is not null ? $"login:ip:{command.ClientIp}" : null;

        // IP-level rate limiting — checked before DB to stop brute-force bursts
        if (ipKey is not null && await rateLimitStore.IsLockedOutAsync(ipKey, ct))
            throw new AccountLockedException(await rateLimitStore.LockedUntilAsync(ipKey, ct));

        var user = await userRepository.FindByEmailAsync(email, ct)
            ?? throw new InvalidCredentialsException();

        // Auto-unlock if lockout period has expired
        user.UnlockIfExpired();

        if (user.IsCurrentlyLocked())
            throw new AccountLockedException(user.LockedUntil);

        if (!passwordHasher.Verify(command.Password, user.PasswordHash))
        {
            user.RecordFailedLogin(opts.MaxFailedLoginAttempts, opts.LockoutDuration);
            await unitOfWork.SaveChangesAsync(ct);

            if (ipKey is not null)
                await rateLimitStore.RecordAttemptAsync(
                    ipKey, opts.LoginRateLimitMaxAttempts, opts.LoginRateLimitWindow, ct);

            throw new InvalidCredentialsException();
        }

        // Success — reset IP rate limit counter
        if (ipKey is not null)
            await rateLimitStore.ResetAsync(ipKey, ct);

        // Only after the password: an email alone must not tell whether the account is blocked.
        user.EnsureNotBlocked();

        if (!user.EmailVerified)
            throw new EmailNotVerifiedException();

        var clientType = ClientTypes.Normalize(command.ClientType);

        // The admin panel (plan 90) is for administrators with a level, and only through MFA:
        // the gate refuses anyone else, and an administrator without MFA gets no session —
        // only a short-lived token to set MFA up with.
        if (clientType == ClientTypes.Admin)
        {
            var roles = await roleRepository.GetRoleNamesForUserAsync(user.Id, ct);
            await adminGate.RequireLevelAsync(user, roles, ct);

            if (!user.TwoFactorEnabled)
                return new MfaSetupRequiredResult(new MfaSetupChallengeResponse(
                    tokenService.GenerateMfaSetupToken(user.Id),
                    DateTimeOffset.UtcNow.Add(opts.MfaSetupLifetime)));
        }

        // Password valid — check if 2FA is required
        if (user.TwoFactorEnabled)
        {
            var mfaToken = tokenService.GenerateMfaChallengeToken(user.Id);
            return new MfaRequiredResult(new MfaChallengeResponse(
                mfaToken,
                DateTimeOffset.UtcNow.AddMinutes(5)));
        }

        // Unreachable for the admin client — the gate above demands MFA — but never let a
        // password alone open an admin session.
        if (clientType == ClientTypes.Admin)
            throw new MfaSetupRequiredException();

        return await IssueTokensAsync(user, command.DeviceInfo, clientType, ct);
    }

    private async Task<LoginSuccessResult> IssueTokensAsync(
        Domain.Entities.User user,
        string? deviceInfo,
        string clientType,
        CancellationToken ct)
    {
        var roles = await roleRepository.GetRoleNamesForUserAsync(user.Id, ct);
        var opts = authOptions.Value;
        var refreshExpiresAt = DateTimeOffset.UtcNow.Add(
            await lifetimes.ResolveAsync(roles, clientType, ct));

        var accessToken = tokenService.GenerateAccessToken(user.Id, user.Email, roles);
        var (rawRefreshToken, tokenHash, familyId) = tokenService.GenerateRefreshToken();

        var deletionCancelled = user.RecordSuccessfulLogin();
        var refreshToken = user.AddRefreshToken(
            tokenHash,
            familyId,
            refreshExpiresAt,
            deviceInfo,
            clientType);

        userRepository.AddRefreshToken(refreshToken);
        await unitOfWork.SaveChangesAsync(ct);

        foreach (var evt in user.DomainEvents)
            await eventPublisher.PublishAsync(evt, ct);
        user.ClearDomainEvents();

        return new LoginSuccessResult(new AuthTokensResponse(
            accessToken,
            rawRefreshToken,
            DateTimeOffset.UtcNow.Add(opts.AccessTokenLifetime),
            refreshExpiresAt,
            deletionCancelled));
    }
}

// ── Complete MFA login with TOTP code ─────────────────────────────────────────

public sealed record CompleteMfaLoginCommand(
    string MfaChallengeToken,
    string Code,
    string? DeviceInfo = null,
    /// <summary>`web`, `mobile` or `admin` (ADR-012, plan 90); anything else is `web`.</summary>
    string? ClientType = null
) : IRequest<AuthTokensResponse>;

public sealed class CompleteMfaLoginCommandHandler(
    IUserRepository userRepository,
    IRoleRepository roleRepository,
    ITokenService tokenService,
    ITotpService totpService,
    IEncryptionService encryptionService,
    IDomainEventPublisher eventPublisher,
    IOtpReplayGuard replayGuard,
    IUnitOfWork unitOfWork,
    IOptions<AuthOptions> authOptions,
    IRefreshTokenLifetimeResolver lifetimes,
    IAdminSessionGate adminGate,
    IRateLimitStore rateLimitStore)
    : IRequestHandler<CompleteMfaLoginCommand, AuthTokensResponse>
{
    public async Task<AuthTokensResponse> Handle(
        CompleteMfaLoginCommand command,
        CancellationToken ct)
    {
        var userId = tokenService.ValidateMfaChallengeToken(command.MfaChallengeToken)
            ?? throw new InvalidTokenException();

        var user = await userRepository.FindByIdWithTokensAsync(userId, ct)
            ?? throw new UserNotFoundException();

        // The challenge may predate the block.
        user.EnsureNotBlocked();

        if (!user.TwoFactorEnabled || user.TotpSecretEncrypted is null)
            throw new DomainException("2FA is not configured.", "MFA_NOT_CONFIGURED");

        var attempts = new MfaAttempts(rateLimitStore, authOptions.Value, userId);
        await attempts.EnsureNotLockedAsync(ct);

        // Replay protection — same code cannot be used twice
        var isReplay = await replayGuard.HasBeenUsedAsync(userId.ToString(), command.Code, ct);
        var secret = encryptionService.Decrypt(user.TotpSecretEncrypted);
        if (isReplay || !totpService.ValidateCode(secret, command.Code))
        {
            await attempts.RecordFailureAsync(ct);
            throw new InvalidTotpCodeException();
        }

        await replayGuard.MarkAsUsedAsync(userId.ToString(), command.Code, ct);
        await attempts.ResetAsync(ct);

        var roles = await roleRepository.GetRoleNamesForUserAsync(userId, ct);
        var opts = authOptions.Value;
        var clientType = ClientTypes.Normalize(command.ClientType);
        // The challenge does not remember the client it was asked from, so the gate runs here
        // again: a challenge from a web sign-in cannot be turned into an admin session.
        var adminLevel = clientType == ClientTypes.Admin
            ? await adminGate.AdmitAsync(user, roles, ct)
            : null;
        var refreshExpiresAt = DateTimeOffset.UtcNow.Add(
            await lifetimes.ResolveAsync(roles, clientType, ct));

        var accessToken = tokenService.GenerateAccessToken(userId, user.Email, roles, adminLevel);
        var (rawRefreshToken, tokenHash, familyId) = tokenService.GenerateRefreshToken();

        var deletionCancelled = user.RecordSuccessfulLogin();
        var refreshToken = user.AddRefreshToken(
            tokenHash,
            familyId,
            refreshExpiresAt,
            command.DeviceInfo,
            clientType);

        userRepository.AddRefreshToken(refreshToken);
        await unitOfWork.SaveChangesAsync(ct);

        foreach (var evt in user.DomainEvents)
            await eventPublisher.PublishAsync(evt, ct);
        user.ClearDomainEvents();

        return new AuthTokensResponse(
            accessToken,
            rawRefreshToken,
            DateTimeOffset.UtcNow.Add(opts.AccessTokenLifetime),
            refreshExpiresAt,
            deletionCancelled);
    }
}

// ── Login with backup code ────────────────────────────────────────────────────

public sealed record LoginWithBackupCodeCommand(
    string MfaChallengeToken,
    string BackupCode,
    string? DeviceInfo = null,
    /// <summary>`web`, `mobile` or `admin` (ADR-012, plan 90); anything else is `web`.</summary>
    string? ClientType = null
) : IRequest<AuthTokensResponse>;

public sealed class LoginWithBackupCodeCommandHandler(
    IUserRepository userRepository,
    IRoleRepository roleRepository,
    ITokenService tokenService,
    IBackupCodeService backupCodeService,
    IDomainEventPublisher eventPublisher,
    IUnitOfWork unitOfWork,
    IOptions<AuthOptions> authOptions,
    IRefreshTokenLifetimeResolver lifetimes,
    IAdminSessionGate adminGate,
    IRateLimitStore rateLimitStore)
    : IRequestHandler<LoginWithBackupCodeCommand, AuthTokensResponse>
{
    public async Task<AuthTokensResponse> Handle(
        LoginWithBackupCodeCommand command,
        CancellationToken ct)
    {
        var userId = tokenService.ValidateMfaChallengeToken(command.MfaChallengeToken)
            ?? throw new InvalidTokenException();

        var user = await userRepository.FindByIdWithBackupCodesAsync(userId, ct)
            ?? throw new UserNotFoundException();

        // The challenge may predate the block.
        user.EnsureNotBlocked();

        var attempts = new MfaAttempts(rateLimitStore, authOptions.Value, userId);
        await attempts.EnsureNotLockedAsync(ct);

        // Find matching unused backup code
        var matchingCode = user.BackupCodes
            .Where(c => !c.IsUsed)
            .FirstOrDefault(c => backupCodeService.VerifyCode(command.BackupCode, c.CodeHash));
        if (matchingCode is null)
        {
            await attempts.RecordFailureAsync(ct);
            throw new InvalidTotpCodeException();
        }

        await attempts.ResetAsync(ct);

        user.ConsumeBackupCode(matchingCode.Id);

        var roles = await roleRepository.GetRoleNamesForUserAsync(userId, ct);
        var opts = authOptions.Value;
        var clientType = ClientTypes.Normalize(command.ClientType);
        // The challenge does not remember the client it was asked from, so the gate runs here
        // again: a challenge from a web sign-in cannot be turned into an admin session.
        var adminLevel = clientType == ClientTypes.Admin
            ? await adminGate.AdmitAsync(user, roles, ct)
            : null;
        var refreshExpiresAt = DateTimeOffset.UtcNow.Add(
            await lifetimes.ResolveAsync(roles, clientType, ct));

        var accessToken = tokenService.GenerateAccessToken(userId, user.Email, roles, adminLevel);
        var (rawRefreshToken, tokenHash, familyId) = tokenService.GenerateRefreshToken();

        var deletionCancelled = user.RecordSuccessfulLogin();
        var refreshToken = user.AddRefreshToken(
            tokenHash,
            familyId,
            refreshExpiresAt,
            command.DeviceInfo,
            clientType);

        userRepository.AddRefreshToken(refreshToken);
        await unitOfWork.SaveChangesAsync(ct);

        foreach (var evt in user.DomainEvents)
            await eventPublisher.PublishAsync(evt, ct);
        user.ClearDomainEvents();

        return new AuthTokensResponse(
            accessToken,
            rawRefreshToken,
            DateTimeOffset.UtcNow.Add(opts.AccessTokenLifetime),
            refreshExpiresAt,
            deletionCancelled);
    }
}

// ── Refresh token ─────────────────────────────────────────────────────────────

/// <param name="AdminSession">
/// True on the admin panel's cookie route (plan 90). An admin session refreshes only there,
/// and every other session only on the body route — a token never crosses over.
/// </param>
public sealed record RefreshTokenCommand(
    string RefreshToken,
    bool AdminSession = false
) : IRequest<AuthTokensResponse>;

public sealed class RefreshTokenCommandHandler(
    IUserRepository userRepository,
    IRoleRepository roleRepository,
    IRefreshTokenRepository refreshTokenRepository,
    ITokenService tokenService,
    IUnitOfWork unitOfWork,
    IOptions<AuthOptions> authOptions,
    IRefreshTokenLifetimeResolver lifetimes,
    IAdminSessionGate adminGate)
    : IRequestHandler<RefreshTokenCommand, AuthTokensResponse>
{
    public async Task<AuthTokensResponse> Handle(
        RefreshTokenCommand command,
        CancellationToken ct)
    {
        // Hash incoming token to look it up — raw token is never stored
        var incomingHash = Convert.ToBase64String(
            System.Security.Cryptography.SHA256.HashData(
                System.Text.Encoding.UTF8.GetBytes(command.RefreshToken)));

        var existingToken = await refreshTokenRepository
            .FindActiveByHashAsync(incomingHash, ct)
            ?? throw new InvalidTokenException();

        if ((existingToken.ClientType == ClientTypes.Admin) != command.AdminSession)
            throw new InvalidTokenException();

        var user = await userRepository
            .FindByIdWithTokensAsync(existingToken.UserId, ct)
            ?? throw new UserNotFoundException();

        // Token reuse detected — revoke entire family (theft scenario). A token replaced just now
        // whose successor nobody has used is not reuse: the answer with it was lost (1.8-216).
        if (existingToken.IsRevoked && !user.CanExchangeAgain(
                existingToken,
                authOptions.Value.RefreshExchangeAgainWindow(existingToken.ClientType),
                DateTimeOffset.UtcNow))
        {
            user.RevokeRefreshTokenFamily(existingToken.FamilyId);
            await unitOfWork.SaveChangesAsync(ct);
            throw new InvalidTokenException();
        }

        if (existingToken.IsExpired)
            throw new InvalidTokenException();

        // Blocking revokes every refresh token already; a token that still turns up here ends
        // its session all the same.
        if (user.IsBlocked)
        {
            user.RevokeRefreshTokenFamily(existingToken.FamilyId);
            await unitOfWork.SaveChangesAsync(ct);
            throw new AccountBlockedException();
        }

        var roles = await roleRepository.GetRoleNamesForUserAsync(user.Id, ct);

        // An admin session (plan 90) lives only while its holder is still an administrator
        // with a level and MFA; otherwise the whole session ends here.
        string? adminLevel = null;
        if (existingToken.ClientType == ClientTypes.Admin)
        {
            try
            {
                adminLevel = await adminGate.AdmitAsync(user, roles, ct);
            }
            catch (DomainException)
            {
                user.RevokeRefreshTokenFamily(existingToken.FamilyId);
                await unitOfWork.SaveChangesAsync(ct);
                throw;
            }
        }

        var opts = authOptions.Value;
        // Recomputed on every rotation, from the roles as they are now and the client the
        // session was opened from (ADR-012): a withdrawn role or a changed policy applies at
        // the next refresh, not at the next sign-in.
        var refreshExpiresAt = DateTimeOffset.UtcNow.Add(
            await lifetimes.ResolveAsync(roles, existingToken.ClientType, ct));

        // Rotate — revoke old, issue new in same family
        var (rawRefreshToken, newTokenHash, _) = tokenService.GenerateRefreshToken();
        var refreshToken = user.RotateRefreshToken(existingToken, newTokenHash, refreshExpiresAt);

        userRepository.AddRefreshToken(refreshToken);
        var accessToken = tokenService.GenerateAccessToken(user.Id, user.Email, roles, adminLevel);

        await unitOfWork.SaveChangesAsync(ct);

        return new AuthTokensResponse(
            accessToken,
            rawRefreshToken,
            DateTimeOffset.UtcNow.Add(opts.AccessTokenLifetime),
            refreshExpiresAt);
    }
}

// ── Revoke all sessions ───────────────────────────────────────────────────────

public sealed record RevokeAllSessionsCommand(Guid UserId) : IRequest;

public sealed class RevokeAllSessionsCommandHandler(
    IUserRepository userRepository,
    IDomainEventPublisher eventPublisher,
    IUnitOfWork unitOfWork)
    : IRequestHandler<RevokeAllSessionsCommand>
{
    public async Task Handle(RevokeAllSessionsCommand command, CancellationToken ct)
    {
        var user = await userRepository.FindByIdWithTokensAsync(command.UserId, ct)
            ?? throw new UserNotFoundException();

        user.RevokeAllRefreshTokens();
        await unitOfWork.SaveChangesAsync(ct);

        foreach (var evt in user.DomainEvents)
            await eventPublisher.PublishAsync(evt, ct);
        user.ClearDomainEvents();
    }
}

// ── Forgot password ───────────────────────────────────────────────────────────

public sealed record ForgotPasswordCommand(string Email) : IRequest;

public sealed class ForgotPasswordCommandHandler(
    IUserRepository userRepository,
    ITokenService tokenService,
    IDomainEventPublisher eventPublisher,
    IOptions<AuthOptions> authOptions)
    : IRequestHandler<ForgotPasswordCommand>
{
    public async Task Handle(ForgotPasswordCommand command, CancellationToken ct)
    {
        var email = command.Email.Trim().ToLowerInvariant();
        var user = await userRepository.FindByEmailAsync(email, ct);

        // Always return success to prevent user enumeration
        if (user is null) return;

        var opts = authOptions.Value;
        var token = tokenService.GeneratePasswordResetToken(user.Id);
        var resetUrl = $"{opts.AppBaseUrl}{Locales.WebPathPrefix(user.Locale)}/reset-password?token={Uri.EscapeDataString(token)}";

        var domainEvent = new PasswordResetRequestedEvent(
            user.Id,
            user.Email,
            resetUrl,
            opts.PasswordResetTokenLifetimeMinutes);

        await eventPublisher.PublishAsync(domainEvent, ct);
    }
}

// ── Reset password ────────────────────────────────────────────────────────────

public sealed record ResetPasswordCommand(string Token, string NewPassword) : IRequest;

public sealed class ResetPasswordCommandHandler(
    IUserRepository userRepository,
    ITokenService tokenService,
    IPasswordHasher passwordHasher,
    IDomainEventPublisher eventPublisher,
    IUnitOfWork unitOfWork)
    : IRequestHandler<ResetPasswordCommand>
{
    public async Task Handle(ResetPasswordCommand command, CancellationToken ct)
    {
        var userId = tokenService.ValidatePasswordResetToken(command.Token)
            ?? throw new InvalidTokenException();

        var user = await userRepository.FindByIdWithTokensAsync(userId, ct)
            ?? throw new UserNotFoundException();

        var newHash = passwordHasher.Hash(command.NewPassword);
        user.ChangePassword(newHash);

        await unitOfWork.SaveChangesAsync(ct);

        // ChangePassword internally calls RevokeAllRefreshTokens which raises UserLoggedOutEvent
        foreach (var evt in user.DomainEvents)
            await eventPublisher.PublishAsync(evt, ct);
        user.ClearDomainEvents();

        await eventPublisher.PublishAsync(
            new PasswordChangedEvent(user.Id, user.Email), ct);
    }
}

// ── Request email verification ────────────────────────────────────────────────

/// <summary>
/// Sends the verification letter: a six-digit code (plan 97, step 4) and the link, in the language
/// the account registered in. At most one letter per <see cref="AuthOptions.EmailVerificationResendCooldown"/>
/// — a request within the pause sends nothing. When the code store is unreachable the letter still
/// goes, with the link alone.
/// </summary>
/// <param name="FromApp">The letter was asked for in the app (registration or «send again» with
/// `clientType: mobile`): its link carries `client=mobile`, so the web page it opens on the phone
/// tells the learner to go back to the app and sign in (plan 97, step 15).</param>
public sealed record RequestEmailVerificationCommand(Guid UserId, string? Role = null, bool FromApp = false) : IRequest;

public sealed class RequestEmailVerificationCommandHandler(
    IUserRepository userRepository,
    ITokenService tokenService,
    IEmailVerificationCodeStore codes,
    IDomainEventPublisher eventPublisher,
    IOptions<AuthOptions> authOptions)
    : IRequestHandler<RequestEmailVerificationCommand>
{
    public async Task Handle(RequestEmailVerificationCommand command, CancellationToken ct)
    {
        var user = await userRepository.FindByIdAsync(command.UserId, ct)
            ?? throw new UserNotFoundException();

        if (user.EmailVerified) return;

        var opts = authOptions.Value;

        // The link first: if it cannot be made, no pause starts and no code is spent.
        var token = tokenService.GenerateEmailVerificationToken(user.Id, command.Role);
        var verifyUrl = $"{opts.AppBaseUrl}{Locales.WebPathPrefix(user.Locale)}/verify-email?token={Uri.EscapeDataString(token)}"
            + (command.FromApp ? "&client=mobile" : "");

        string? code = null;
        try
        {
            if (!await codes.TryStartResendCooldownAsync(user.Id, opts.EmailVerificationResendCooldown, ct))
                return;

            var fresh = EmailVerificationCode.Generate();
            await codes.SaveAsync(user.Id, fresh, opts.EmailVerificationCodeLifetime, ct);
            code = fresh;
        }
        catch (VerificationCodeStoreUnavailableException)
        {
            // The link alone still proves the address.
        }

        await eventPublisher.PublishAsync(
            new EmailVerificationRequestedEvent(
                user.Id,
                user.Email,
                verifyUrl,
                opts.EmailVerificationTokenLifetimeMinutes,
                code,
                code is null ? null : opts.EmailVerificationCodeLifetimeMinutes,
                user.Locale),
            ct);
    }
}

// ── Resend email verification (no session) ────────────────────────────────────

/// <summary>
/// A new verification letter asked for by address, from the "check your email" screen, where there
/// is no session yet (plan 97, step 4). Says nothing about the address: an unknown or confirmed one
/// gets no letter and the same answer. Shares the pause between letters with
/// <see cref="RequestEmailVerificationCommand"/>.
/// </summary>
public sealed record ResendEmailVerificationCommand(string Email, string? ClientType = null) : IRequest;

public sealed class ResendEmailVerificationCommandHandler(
    IUserRepository userRepository,
    ISender sender)
    : IRequestHandler<ResendEmailVerificationCommand>
{
    public async Task Handle(ResendEmailVerificationCommand command, CancellationToken ct)
    {
        var user = await userRepository.FindByEmailAsync(command.Email.Trim().ToLowerInvariant(), ct);
        if (user is null || user.EmailVerified) return;

        await sender.Send(new RequestEmailVerificationCommand(
            user.Id, FromApp: ClientTypes.Normalize(command.ClientType) == ClientTypes.Mobile), ct);
    }
}

// ── Verify email ──────────────────────────────────────────────────────────────

public sealed record VerifyEmailCommand(string Token) : IRequest<AuthTokensResponse>;

public sealed class VerifyEmailCommandHandler(
    IUserRepository userRepository,
    ITokenService tokenService,
    EmailConfirmation confirmation)
    : IRequestHandler<VerifyEmailCommand, AuthTokensResponse>
{
    public async Task<AuthTokensResponse> Handle(VerifyEmailCommand command, CancellationToken ct)
    {
        var data = tokenService.ValidateEmailVerificationToken(command.Token)
            ?? throw new InvalidTokenException();

        var user = await userRepository.FindByIdWithTokensAsync(data.UserId, ct)
            ?? throw new UserNotFoundException();

        // The link is a 24-hour bearer token: a session only the first time, when it proves the
        // address (plan 91, 1.8-6). Opened again it would be a password-free sign-in that skips
        // 2FA and cancels a deletion request — so a confirmed address is sent to sign in.
        if (user.EmailVerified)
            throw EmailVerificationSignInRequiredException.AlreadyVerified();

        // The verification link is opened in a browser, so the session it starts is a web one.
        return await confirmation.ConfirmAndSignInAsync(user, ClientTypes.Web, deviceInfo: null, ct);
    }
}

// ── Verify email by code ──────────────────────────────────────────────────────

/// <summary>
/// The six-digit code from the letter, typed on the screen that registered (plan 97, step 4). Opens
/// a session of the client that asks — the app gets a mobile one — under the same rules as the
/// link: a confirmed address, an account behind 2FA or a blocked one get no session.
/// </summary>
public sealed record VerifyEmailCodeCommand(
    string Email,
    string Code,
    /// <summary>`web` or `mobile`; anything else is `web`. The admin panel is refused before.</summary>
    string? ClientType = null,
    string? DeviceInfo = null) : IRequest<AuthTokensResponse>;

public sealed class VerifyEmailCodeCommandHandler(
    IUserRepository userRepository,
    IEmailVerificationCodeStore codes,
    EmailConfirmation confirmation,
    IOptions<AuthOptions> authOptions)
    : IRequestHandler<VerifyEmailCodeCommand, AuthTokensResponse>
{
    public async Task<AuthTokensResponse> Handle(VerifyEmailCodeCommand command, CancellationToken ct)
    {
        var clientType = ClientTypes.Normalize(command.ClientType);
        if (clientType == ClientTypes.Admin) clientType = ClientTypes.Web;

        // An unknown address has no code — answered as any address without one.
        var user = await userRepository.FindByEmailAsync(command.Email.Trim().ToLowerInvariant(), ct)
            ?? throw VerificationCodeRejectedException.Expired();

        // A code typed twice (the first one worked) is a sign-in, not a wrong code.
        if (user.EmailVerified)
            throw EmailVerificationSignInRequiredException.AlreadyVerified();

        var check = await codes.CheckAsync(
            user.Id, command.Code.Trim(), authOptions.Value.EmailVerificationCodeMaxAttempts, ct);

        return check.Outcome switch
        {
            EmailCodeOutcome.Accepted =>
                await confirmation.ConfirmAndSignInAsync(user, clientType, command.DeviceInfo, ct),
            EmailCodeOutcome.Wrong => throw VerificationCodeRejectedException.Invalid(check.AttemptsLeft),
            _ => throw VerificationCodeRejectedException.Expired(),
        };
    }
}
