using AuthService.API.Filters;
using AuthService.Application.Commands;
using AuthService.Application.DTOs;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AuthService.API.Controllers;

/// <summary>
/// Service-to-service routes about one user (plan 96, step 14), for operations-service only:
/// <c>x-internal-token</c>, no JWT. Not routed by the gateway (nginx has no location for
/// <c>/api/v1/internal/users</c>).
/// </summary>
[ApiController]
[Route("api/v1/internal/users")]
[AllowAnonymous]
[TypeFilter(typeof(InternalTokenFilter))]
[ApiExplorerSettings(IgnoreApi = true)]
[Produces("application/json")]
public sealed class InternalUsersController(ISender mediator) : ControllerBase
{
    /// <summary>
    /// Auth's section of the user's data export (<c>USER_DATA_EXPORT_ROUTE</c> in packages/contracts):
    /// the account, roles, sessions, backup codes (without the codes) and admin level. An unknown
    /// account answers 200 with empty sections.
    /// </summary>
    [HttpGet("{userId:guid}/export")]
    [ProducesResponseType(typeof(UserDataExportResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Export(Guid userId, CancellationToken ct) =>
        Ok(await mediator.Send(new ExportUserDataQuery(userId), ct));
}
