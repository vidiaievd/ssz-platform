using AuthService.Application.DTOs;
using AuthService.Application.Interfaces;
using MediatR;

namespace AuthService.Application.Commands;

// ── The user's data export (GDPR art. 15 / 20; plan 96, step 14) ───────────────

/// <summary>
/// Auth's section of a user's data export, asked by operations-service. The rows are the ones
/// <see cref="PurgeAccountCommandHandler"/> removes with the account (roles, sessions, backup codes,
/// admin level, consents) — a table added to one belongs in the other. An unknown account answers empty sections.
/// </summary>
public sealed record ExportUserDataQuery(Guid UserId) : IRequest<UserDataExportResponse>;

public sealed class ExportUserDataQueryHandler(IUserDataExportReader reader)
    : IRequestHandler<ExportUserDataQuery, UserDataExportResponse>
{
    /// <summary>The service's name in <c>USER_DATA_SERVICES</c> (packages/contracts).</summary>
    public const string Service = "auth";

    /// <summary>Mirror of <c>USER_DATA_EXPORT_FORMAT_VERSION</c> in packages/contracts — keep in step.</summary>
    public const int FormatVersion = 1;

    public async Task<UserDataExportResponse> Handle(ExportUserDataQuery query, CancellationToken ct)
    {
        var data = await reader.ReadAsync(query.UserId, ct);

        var sections = new Dictionary<string, IReadOnlyList<object>>
        {
            ["account"] = data is null ? [] : [data.Account],
            ["roles"] = data?.Roles.Cast<object>().ToList() ?? [],
            ["sessions"] = data?.Sessions.Cast<object>().ToList() ?? [],
            ["backupCodes"] = data?.BackupCodes.Cast<object>().ToList() ?? [],
            ["adminLevel"] = data?.AdminLevel is null ? [] : [data.AdminLevel],
            ["consents"] = data?.Consents.Cast<object>().ToList() ?? [],
        };

        return new UserDataExportResponse(
            Service,
            FormatVersion,
            query.UserId.ToString(),
            DateTimeOffset.UtcNow,
            sections,
            []);
    }
}
