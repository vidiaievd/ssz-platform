using AuthService.Domain.Common;

namespace AuthService.Application.Interfaces;

public sealed record EmailVerificationData(Guid UserId, string? Role);

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string hash);
}

public interface ITokenService
{
    /// <param name="adminLevel">
    /// Set only on a session of the admin client (plan 90); written as the <c>admin_level</c> claim.
    /// </param>
    string GenerateAccessToken(
        Guid userId,
        string email,
        IEnumerable<string> roles,
        string? adminLevel = null);

    (string rawToken, string tokenHash, string familyId) GenerateRefreshToken();

    string GenerateMfaChallengeToken(Guid userId);
    Guid? ValidateMfaChallengeToken(string token);

    /// <summary>
    /// Plan 90: a short-lived token that only lets a platform administrator without MFA set it
    /// up from the admin panel — it opens no session.
    /// </summary>
    string GenerateMfaSetupToken(Guid userId);
    Guid? ValidateMfaSetupToken(string token);

    string GeneratePasswordResetToken(Guid userId);
    Guid? ValidatePasswordResetToken(string token);

    string GenerateEmailVerificationToken(Guid userId, string? role = null);
    EmailVerificationData? ValidateEmailVerificationToken(string token);
}

public interface ITotpService
{
    string GenerateSecret();
    string GetQrCodeUri(string email, string secret, string issuer);
    byte[] GetQrCodeImage(string uri);
    bool ValidateCode(string secret, string code);
}

public interface IEncryptionService
{
    string Encrypt(string plaintext);
    string Decrypt(string ciphertext);
}

public interface IBackupCodeService
{
    (string rawCode, string hash) GenerateCode();
    bool VerifyCode(string rawCode, string hash);
    IEnumerable<(string rawCode, string hash)> GenerateCodes(int count = 8);
}

public interface IDomainEventPublisher
{
    Task PublishAsync<TEvent>(TEvent domainEvent, CancellationToken ct = default)
        where TEvent : IDomainEvent;
}

public interface IRateLimitStore
{
    Task<bool> IsLockedOutAsync(string key, CancellationToken ct = default);
    Task RecordAttemptAsync(
        string key,
        int maxAttempts,
        TimeSpan window,
        CancellationToken ct = default);
    Task ResetAsync(string key, CancellationToken ct = default);

    /// <summary>
    /// What the store holds for a key right now, without counting an attempt (plan 90, phase 6:
    /// the admin card of a user).
    /// </summary>
    Task<RateLimitSnapshot> InspectAsync(string key, CancellationToken ct = default);
}

/// <param name="Attempts">Attempts counted in the current window; 0 when the window has passed.</param>
/// <param name="LockRemaining">How long the lockout still lasts; null when there is none.</param>
public sealed record RateLimitSnapshot(int Attempts, TimeSpan? LockRemaining);

public static class RateLimitStoreExtensions
{
    /// <summary>
    /// When a lockout ends — for the 423 answer (`lockedUntil`), so a client can tell the user when
    /// to try again. Null when there is no lockout or the store cannot tell.
    /// </summary>
    public static async Task<DateTimeOffset?> LockedUntilAsync(
        this IRateLimitStore store, string key, CancellationToken ct = default)
    {
        var snapshot = await store.InspectAsync(key, ct);
        return snapshot?.LockRemaining is { } remaining ? DateTimeOffset.UtcNow.Add(remaining) : null;
    }
}

public interface IOtpReplayGuard
{
    Task<bool> HasBeenUsedAsync(string userId, string code, CancellationToken ct = default);
    Task MarkAsUsedAsync(string userId, string code, CancellationToken ct = default);
}
/// <summary>What became of one try of an email verification code.</summary>
public enum EmailCodeOutcome
{
    /// <summary>The code matched; it is spent.</summary>
    Accepted,
    /// <summary>Wrong code; the code still stands with <see cref="EmailCodeCheck.AttemptsLeft"/> tries.</summary>
    Wrong,
    /// <summary>Wrong code and that was its last try; the code is gone.</summary>
    Exhausted,
    /// <summary>No code stands for the account: never sent, expired or used up.</summary>
    Missing,
}

public sealed record EmailCodeCheck(EmailCodeOutcome Outcome, int AttemptsLeft = 0);

/// <summary>
/// The six-digit codes of verification letters (plan 97, step 4). One code per account at a time —
/// a new one replaces it and resets its tries; only a hash is kept. Every member throws
/// <see cref="AuthService.Domain.Exceptions.VerificationCodeStoreUnavailableException"/> when the
/// store cannot be reached.
/// </summary>
public interface IEmailVerificationCodeStore
{
    /// <summary>
    /// Starts the pause between two letters to one account; false when one is already running, and
    /// then no letter should go.
    /// </summary>
    Task<bool> TryStartResendCooldownAsync(Guid userId, TimeSpan cooldown, CancellationToken ct = default);

    Task SaveAsync(Guid userId, string code, TimeSpan lifetime, CancellationToken ct = default);

    /// <summary>Tries a code, atomically: a match spends it, the last wrong try removes it.</summary>
    Task<EmailCodeCheck> CheckAsync(Guid userId, string code, int maxAttempts, CancellationToken ct = default);
}
