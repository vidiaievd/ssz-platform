using AuthService.Application.DTOs;
using AuthService.Application.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace AuthService.Infrastructure.Persistence.Repositories;

/// <summary>
/// The user's data export (plan 96, step 14). Reads only — no tracking — and projects every query
/// onto exported fields, so no hash or secret is ever loaded. The tables are the ones the account's
/// purge removes (<c>PurgeAccountCommandHandler</c>: the user row and what cascades from it) — keep
/// the two in step.
/// </summary>
public sealed class UserDataExportReader(AuthDbContext db) : IUserDataExportReader
{
    public async Task<UserDataExportRecord?> ReadAsync(Guid userId, CancellationToken ct = default)
    {
        var account = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new UserDataExportAccount(
                u.Email,
                u.EmailVerified,
                u.TwoFactorEnabled,
                u.CreatedAt,
                u.UpdatedAt,
                u.LastLoginAt,
                u.FailedLoginAttempts,
                u.LastFailedLoginAt,
                u.IsLocked,
                u.LockedUntil,
                u.BlockedAt,
                u.DeletionRequestedAt,
                u.Locale))
            .SingleOrDefaultAsync(ct);
        if (account is null) return null;

        var roles = await db.UserRoles
            .AsNoTracking()
            .Where(r => r.UserId == userId)
            .OrderBy(r => r.GrantedAt)
            .Select(r => new UserDataExportRole(r.Role.Name, r.GrantedAt))
            .ToListAsync(ct);

        var tokens = await db.RefreshTokens
            .AsNoTracking()
            .Where(t => t.UserId == userId)
            .Select(t => new SessionToken(t.FamilyId, t.ClientType, t.DeviceInfo, t.CreatedAt, t.ExpiresAt, t.RevokedAt))
            .ToListAsync(ct);

        var backupCodes = await db.BackupCodes
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .OrderBy(c => c.CreatedAt)
            .Select(c => new UserDataExportBackupCode(c.CreatedAt, c.IsUsed, c.UsedAt))
            .ToListAsync(ct);

        var adminLevel = await db.AdminLevels
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .Select(a => new UserDataExportAdminLevel(a.Level, a.GrantedAt))
            .SingleOrDefaultAsync(ct);

        var consents = await db.UserConsents
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .OrderBy(c => c.AcceptedAt).ThenBy(c => c.Kind)
            .Select(c => new UserDataExportConsent(c.Kind, c.Version, c.AcceptedAt, c.ClientType))
            .ToListAsync(ct);

        return new UserDataExportRecord(account, roles, ToSessions(tokens), backupCodes, adminLevel, consents);
    }

    /// <summary>A refresh-token row without its hash; the family id only groups, it is not exported.</summary>
    public sealed record SessionToken(
        string FamilyId,
        string ClientType,
        string? DeviceInfo,
        DateTimeOffset CreatedAt,
        DateTimeOffset ExpiresAt,
        DateTimeOffset? RevokedAt);

    /// <summary>
    /// Every refresh writes a row of the same family, so a family is one sign-in: opened by its first
    /// row, last refreshed by its newest, which also holds the session's expiry and device.
    /// Revoked = its newest row is (a rotation revokes only the rows before it).
    /// </summary>
    public static IReadOnlyList<UserDataExportSession> ToSessions(IEnumerable<SessionToken> tokens) =>
        tokens
            .GroupBy(t => t.FamilyId)
            .Select(family =>
            {
                var ordered = family.OrderBy(t => t.CreatedAt).ToList();
                var newest = ordered[^1];
                return new UserDataExportSession(
                    newest.ClientType,
                    newest.DeviceInfo,
                    ordered[0].CreatedAt,
                    newest.CreatedAt,
                    newest.ExpiresAt,
                    newest.RevokedAt);
            })
            .OrderBy(s => s.OpenedAt)
            .ToList();
}
