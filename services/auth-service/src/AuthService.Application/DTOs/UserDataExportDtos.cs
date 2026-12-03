namespace AuthService.Application.DTOs;

// The user's data export (plan 96, step 14). Shapes mirror `UserDataExportSection` in
// packages/contracts (`events/operations`); rows name nothing secret — no password or token hash,
// no TOTP secret, no backup code, no refresh-token family id.

/// <summary>What <c>GET api/v1/internal/users/{userId}/export</c> answers.</summary>
public sealed record UserDataExportResponse(
    string Service,
    int FormatVersion,
    string UserId,
    DateTimeOffset GeneratedAt,
    IReadOnlyDictionary<string, IReadOnlyList<object>> Sections,
    IReadOnlyList<object> Assets);

/// <summary>
/// The account as the user would describe it. The block reason and the administrator who blocked
/// are left out — the reason is for administrators only (plan 90, phase 6), the id is another person's.
/// </summary>
public sealed record UserDataExportAccount(
    string Email,
    bool EmailVerified,
    bool TwoFactorEnabled,
    DateTimeOffset CreatedAt,
    DateTimeOffset? UpdatedAt,
    DateTimeOffset? LastLoginAt,
    int FailedLoginAttempts,
    DateTimeOffset? LastFailedLoginAt,
    bool IsLocked,
    DateTimeOffset? LockedUntil,
    DateTimeOffset? BlockedAt,
    DateTimeOffset? DeletionRequestedAt,
    string? Locale);

public sealed record UserDataExportRole(string Role, DateTimeOffset GrantedAt);

/// <summary>
/// One sign-in: a refresh-token family (every refresh writes a row; a family is one session).
/// <paramref name="LastRefreshedAt"/> is when its newest token was issued.
/// </summary>
public sealed record UserDataExportSession(
    string ClientType,
    string? DeviceInfo,
    DateTimeOffset OpenedAt,
    DateTimeOffset LastRefreshedAt,
    DateTimeOffset ExpiresAt,
    DateTimeOffset? RevokedAt);

/// <summary>A backup code without the code: when it was made and whether it was spent.</summary>
public sealed record UserDataExportBackupCode(DateTimeOffset CreatedAt, bool IsUsed, DateTimeOffset? UsedAt);

/// <summary>A platform administrator's level (plan 90); who granted it is left out.</summary>
public sealed record UserDataExportAdminLevel(string Level, DateTimeOffset GrantedAt);

/// <summary>One acceptance at registration (plan 97, step 2): `terms` / `privacy` / `age` by version.</summary>
public sealed record UserDataExportConsent(string Kind, string Version, DateTimeOffset AcceptedAt, string ClientType);

/// <summary>Everything the reader found about one account.</summary>
public sealed record UserDataExportRecord(
    UserDataExportAccount Account,
    IReadOnlyList<UserDataExportRole> Roles,
    IReadOnlyList<UserDataExportSession> Sessions,
    IReadOnlyList<UserDataExportBackupCode> BackupCodes,
    UserDataExportAdminLevel? AdminLevel,
    IReadOnlyList<UserDataExportConsent> Consents);
