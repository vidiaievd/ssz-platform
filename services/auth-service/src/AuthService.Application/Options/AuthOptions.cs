using AuthService.Domain.Entities;

namespace AuthService.Application.Options;

public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public string Issuer { get; set; } = default!;
    public string Audience { get; set; } = default!;
    public string PrivateKeyPath { get; set; } = default!;
    public string PublicKeyPath { get; set; } = default!;
    public string MfaChallengeSecret { get; set; } = default!;
    public string EncryptionKey { get; set; } = default!;
    public string TotpIssuer { get; set; } = default!;

    public int AccessTokenLifetimeMinutes { get; set; } = 15;
    public int RefreshTokenLifetimeDays { get; set; } = 7;
    /// <summary>
    /// Plan 91, 1.8-216: how long a replaced refresh token is still exchanged while its successor is
    /// unused — the answer with the successor was lost. A phone loses it together with the
    /// connection, so it gets a day; the admin panel gets nothing. 0 turns it off.
    /// </summary>
    public int RefreshExchangeAgainMobileMinutes { get; set; } = 1440;
    public int RefreshExchangeAgainWebSeconds { get; set; } = 60;
    public int MfaChallengeLifetimeMinutes { get; set; } = 5;
    /// <summary>Plan 90: how long an administrator without MFA has to set it up after the password.</summary>
    public int MfaSetupLifetimeMinutes { get; set; } = 10;
    /// <summary>Wrong two-factor codes, on any client, before the account takes no more for a while.</summary>
    public int MfaMaxAttempts { get; set; } = 5;
    public int MfaWindowMinutes { get; set; } = 15;
    public int MaxFailedLoginAttempts { get; set; } = 5;
    public int LockoutDurationMinutes { get; set; } = 15;
    public int PasswordResetTokenLifetimeMinutes { get; set; } = 30;
    public int EmailVerificationTokenLifetimeMinutes { get; set; } = 1440;
    /// <summary>Plan 97: how long the six-digit code of a verification letter is good for.</summary>
    public int EmailVerificationCodeLifetimeMinutes { get; set; } = 30;
    /// <summary>Plan 97: wrong tries a code takes before it is gone.</summary>
    public int EmailVerificationCodeMaxAttempts { get; set; } = 5;
    /// <summary>Plan 97: the least time between two verification letters to one account.</summary>
    public int EmailVerificationResendCooldownSeconds { get; set; } = 60;
    public string AppBaseUrl { get; set; } = "http://localhost:3000";
    public int LoginRateLimitMaxAttempts { get; set; } = 10;
    public int LoginRateLimitWindowSeconds { get; set; } = 300;
    public int AccountDeletionGraceDays { get; set; } = 30;
    public int AccountPurgeIntervalMinutes { get; set; } = 60;

    public TimeSpan AccessTokenLifetime =>
        TimeSpan.FromMinutes(AccessTokenLifetimeMinutes);
    public TimeSpan RefreshTokenLifetime =>
        TimeSpan.FromDays(RefreshTokenLifetimeDays);
    public TimeSpan RefreshExchangeAgainWindow(string clientType) => clientType switch
    {
        ClientTypes.Mobile => TimeSpan.FromMinutes(RefreshExchangeAgainMobileMinutes),
        ClientTypes.Web => TimeSpan.FromSeconds(RefreshExchangeAgainWebSeconds),
        _ => TimeSpan.Zero,
    };
    public TimeSpan LockoutDuration =>
        TimeSpan.FromMinutes(LockoutDurationMinutes);
    public TimeSpan MfaChallengeLifetime =>
        TimeSpan.FromMinutes(MfaChallengeLifetimeMinutes);
    public TimeSpan MfaSetupLifetime =>
        TimeSpan.FromMinutes(MfaSetupLifetimeMinutes);
    public TimeSpan MfaWindow =>
        TimeSpan.FromMinutes(MfaWindowMinutes);
    public TimeSpan PasswordResetTokenLifetime =>
        TimeSpan.FromMinutes(PasswordResetTokenLifetimeMinutes);
    public TimeSpan EmailVerificationTokenLifetime =>
        TimeSpan.FromMinutes(EmailVerificationTokenLifetimeMinutes);
    public TimeSpan EmailVerificationCodeLifetime =>
        TimeSpan.FromMinutes(EmailVerificationCodeLifetimeMinutes);
    public TimeSpan EmailVerificationResendCooldown =>
        TimeSpan.FromSeconds(EmailVerificationResendCooldownSeconds);
    public TimeSpan LoginRateLimitWindow =>
        TimeSpan.FromSeconds(LoginRateLimitWindowSeconds);
    public TimeSpan AccountDeletionGrace =>
        TimeSpan.FromDays(AccountDeletionGraceDays);
    public TimeSpan AccountPurgeInterval =>
        TimeSpan.FromMinutes(AccountPurgeIntervalMinutes);
}