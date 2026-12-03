using AuthService.Application.Commands;
using AuthService.Application.DTOs;
using AuthService.API.Extensions;
using AuthService.Domain.Entities;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;
using AuthService.Application.Interfaces;
using AuthService.Domain.Exceptions;

namespace AuthService.API.Controllers;

[ApiController]
[Route("api/v1/auth")]
[Produces("application/json")]
public sealed class AuthController(
    ISender mediator,
    IUserRepository userRepository) : ControllerBase
{
    /// <summary>
    /// Register a new user account (plan 97). Roles: `student` (default), `tutor`, `school_admin` —
    /// `teacher` → 422 `ROLE_NOT_SELF_ASSIGNABLE` (a school's accepted invitation makes one);
    /// `clientType: mobile` registers students only, else 422 `ROLE_NOT_ALLOWED_FOR_CLIENT`.
    /// `consent { termsVersion, privacyVersion }` and `ageConfirmed: true` are required (422
    /// `VALIDATION_ERROR` without them) and stored with the account. `locale` (`uk` / `ru` / `nb` /
    /// `en`) is the language of the letters. A verification letter with a six-digit code and a link
    /// goes out; no session until the address is confirmed.
    /// </summary>
    [HttpPost("register")]
    [ProducesResponseType(typeof(RegisterResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> Register(
        [FromBody] RegisterRequest request,
        CancellationToken ct)
    {
        RefuseAdminClient(request.ClientType);
        var result = await mediator.Send(
            new RegisterUserCommand(
                request.Email,
                request.Password,
                request.Role,
                request.Locale,
                request.ClientType,
                request.Consent,
                request.AgeConfirmed), ct);

        return CreatedAtAction(nameof(Register), new { id = result.UserId }, result);
    }

    /// <summary>
    /// Authenticate with email and password.
    /// Returns tokens or MFA challenge if 2FA is enabled.
    /// </summary>
    [HttpPost("login")]
    [ProducesResponseType(typeof(AuthTokensResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status423Locked)]
    public async Task<IActionResult> Login(
        [FromBody] LoginRequest request,
        CancellationToken ct)
    {
        RefuseAdminClient(request.ClientType);
        var deviceInfo = Request.Headers.UserAgent.ToString();
        var clientIp = HttpContext.Connection.RemoteIpAddress?.ToString();
        var result = await mediator.Send(
            new LoginCommand(
                request.Email, request.Password, deviceInfo, clientIp, request.ClientType), ct);

        return result switch
        {
            LoginSuccessResult success => Ok(success.Tokens),
            MfaRequiredResult mfa => Ok(new
            {
                mfaRequired = true,
                challenge = mfa.Challenge,
            }),
            _ => StatusCode(StatusCodes.Status500InternalServerError),
        };
    }

    /// <summary>Complete login with TOTP code.</summary>
    [HttpPost("mfa/challenge")]
    [ProducesResponseType(typeof(AuthTokensResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> CompleteMfaLogin(
        [FromBody] MfaChallengeRequest request,
        CancellationToken ct)
    {
        RefuseAdminClient(request.ClientType);
        var deviceInfo = Request.Headers.UserAgent.ToString();
        var tokens = await mediator.Send(
            new CompleteMfaLoginCommand(
                request.MfaChallengeToken,
                request.Code,
                deviceInfo,
                request.ClientType), ct);

        return Ok(tokens);
    }

    /// <summary>Complete login using a backup recovery code.</summary>
    [HttpPost("mfa/backup")]
    [ProducesResponseType(typeof(AuthTokensResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> LoginWithBackupCode(
        [FromBody] BackupCodeLoginRequest request,
        CancellationToken ct)
    {
        RefuseAdminClient(request.ClientType);
        var deviceInfo = Request.Headers.UserAgent.ToString();
        var tokens = await mediator.Send(
            new LoginWithBackupCodeCommand(
                request.MfaChallengeToken,
                request.BackupCode,
                deviceInfo,
                request.ClientType), ct);

        return Ok(tokens);
    }

    /// <summary>Issue new access token using a valid refresh token.</summary>
    [HttpPost("refresh")]
    [ProducesResponseType(typeof(AuthTokensResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Refresh(
        [FromBody] RefreshTokenRequest request,
        CancellationToken ct)
    {
        var tokens = await mediator.Send(
            new RefreshTokenCommand(request.RefreshToken, AdminSession: false), ct);

        return Ok(tokens);
    }

    /// <summary>Revoke all sessions for the authenticated user.</summary>
    [HttpPost("logout")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        var userId = User.GetUserId();
        await mediator.Send(new RevokeAllSessionsCommand(userId), ct);
        return NoContent();
    }

    /// <summary>
    /// Ask to delete the authenticated account. Every session ends now; the account is erased
    /// after the grace period (30 days) unless the user signs in before that, which cancels it.
    /// Only an account whose sole role is student may do this — anyone else gets 409
    /// CONTACT_SUPPORT. A wrong password is 403 INVALID_PASSWORD (not 401, which clients read
    /// as an expired session). Asking again returns the first request's dates.
    /// </summary>
    [HttpDelete("me")]
    [Authorize]
    [ProducesResponseType(typeof(AccountDeletionResponse), StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status423Locked)]
    public async Task<IActionResult> DeleteMe(
        [FromBody] DeleteAccountRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        var result = await mediator.Send(
            new RequestAccountDeletionCommand(userId, request.Password), ct);

        return Accepted(result);
    }

    /// <summary>
    /// Assign a role to the authenticated user.
    /// Student and Tutor can be self-assigned. Admin and Premium require the Admin role.
    /// Idempotent — returns 200 OK if the role is already assigned.
    /// </summary>
    [HttpPost("roles")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> AssignRole(
        [FromBody] AssignRoleRequest request,
        CancellationToken ct)
    {
        var userId = User.GetUserId();
        var actorIsAdmin = User.IsInRole(RoleNames.PlatformAdmin);

        await mediator.Send(new AssignRoleCommand(userId, request.RoleName, actorIsAdmin), ct);

        return Ok();
    }

    /// <summary>Return the current authenticated user: id, email, roles, and email verification status.</summary>
    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(typeof(CurrentUserResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMe(CancellationToken ct)
    {
        var userId = User.GetUserId();

        var user = await userRepository.FindByIdWithRolesAsync(userId, ct)
            ?? throw new DomainException("User not found.", "USER_NOT_FOUND");

        var roles = user.Roles
            .Select(ur => ur.Role.Name)
            .ToArray();

        return Ok(new CurrentUserResponse(user.Id, user.Email, roles, user.EmailVerified));
    }

    /// <summary>Return the current role list for the authenticated user, loaded from the database.</summary>
    [HttpGet("roles")]
    [Authorize]
    [ProducesResponseType(typeof(UserRolesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMyRoles(CancellationToken ct)
    {
        var userId = User.GetUserId();

        var user = await userRepository.FindByIdWithRolesAsync(userId, ct)
            ?? throw new DomainException("User not found.", "USER_NOT_FOUND");

        var roles = user.Roles
            .Select(ur => ur.Role.Name)
            .ToArray();

        return Ok(new UserRolesResponse(roles));
    }

    /// <summary>
    /// Request a password reset email.
    /// Always returns 204 — user enumeration is prevented by design.
    /// </summary>
    [HttpPost("password/forgot")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ForgotPassword(
        [FromBody] ForgotPasswordRequest request,
        CancellationToken ct)
    {
        await mediator.Send(new ForgotPasswordCommand(request.Email), ct);
        return NoContent();
    }

    /// <summary>Reset password using a token received by email. The new password follows the registration rule (12–128 characters, upper- and lowercase, a digit, a symbol), else 422 `VALIDATION_ERROR`.</summary>
    [HttpPost("password/reset")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ResetPassword(
        [FromBody] ResetPasswordRequest request,
        CancellationToken ct)
    {
        await mediator.Send(new ResetPasswordCommand(request.Token, request.NewPassword), ct);
        return NoContent();
    }

    /// <summary>
    /// Re-send the email verification letter (code and link) for the authenticated user.
    /// Idempotent — returns 204 if the email is already verified, or when the last letter went
    /// less than 60 seconds ago (nothing is sent then).
    /// </summary>
    [HttpPost("email/verify/request")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RequestEmailVerification(CancellationToken ct)
    {
        var userId = User.GetUserId();
        var role = User.FindFirst(ClaimTypes.Role)?.Value;
        await mediator.Send(new RequestEmailVerificationCommand(userId, role), ct);
        return NoContent();
    }

    /// <summary>
    /// Confirm email ownership using the token from the verification email.
    /// Returns auth tokens the first time, so the client can log in immediately. A link opened
    /// again (409 `EMAIL_ALREADY_VERIFIED`) or an account with 2FA (409 `SIGN_IN_REQUIRED`, the
    /// address is confirmed) gets no session — the client sends the user to sign in.
    /// </summary>
    [HttpPost("email/verify/confirm")]
    [ProducesResponseType(typeof(AuthTokensResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> VerifyEmail(
        [FromBody] VerifyEmailRequest request,
        CancellationToken ct)
    {
        var tokens = await mediator.Send(new VerifyEmailCommand(request.Token), ct);
        return Ok(tokens);
    }

    /// <summary>
    /// Confirm the address with the six-digit code from the verification letter (plan 97) and sign
    /// in on the client that asks — `mobile` gets a mobile session (ADR-012). The code lives 30
    /// minutes and takes 5 wrong tries: a wrong one → 400 `VERIFICATION_CODE_INVALID` with
    /// `attemptsLeft`; none left, expired or never sent → 400 `VERIFICATION_CODE_EXPIRED` (ask for a
    /// new letter). As with the link: a confirmed address → 409 `EMAIL_ALREADY_VERIFIED`, an account
    /// behind 2FA → 409 `SIGN_IN_REQUIRED` (address confirmed), a blocked one → 403 `ACCOUNT_BLOCKED`.
    /// Code store down → 503 `VERIFICATION_CODE_UNAVAILABLE` (the link still works).
    /// </summary>
    [HttpPost("email/verify/code")]
    [ProducesResponseType(typeof(AuthTokensResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> VerifyEmailCode(
        [FromBody] VerifyEmailCodeRequest request,
        CancellationToken ct)
    {
        RefuseAdminClient(request.ClientType);
        var deviceInfo = Request.Headers.UserAgent.ToString();
        var tokens = await mediator.Send(
            new VerifyEmailCodeCommand(request.Email, request.Code, request.ClientType, deviceInfo), ct);
        return Ok(tokens);
    }

    /// <summary>
    /// Send the verification letter again — a new code and link — from the "check your email"
    /// screen, without a session (plan 97). Always 204, whatever the address: an unknown or
    /// confirmed one gets nothing, and a second letter within 60 seconds of the last is not sent.
    /// `clientType: mobile` (the app) gives the letter's link `client=mobile`: the web page it opens
    /// tells the learner to go back to the app and sign in. A registration from the app does the same.
    /// </summary>
    [HttpPost("email/verify/resend")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status422UnprocessableEntity)]
    public async Task<IActionResult> ResendEmailVerification(
        [FromBody] ResendEmailVerificationRequest request,
        CancellationToken ct)
    {
        await mediator.Send(new ResendEmailVerificationCommand(request.Email, request.ClientType), ct);
        return NoContent();
    }

    /// <summary>
    /// The admin panel (plan 90) signs in only under /api/v1/auth/admin/session, where its
    /// refresh token stays in an httpOnly cookie; these routes would hand it out in the body.
    /// </summary>
    private static void RefuseAdminClient(string? clientType)
    {
        if (ClientTypes.Normalize(clientType) == ClientTypes.Admin)
            throw new DomainException(
                "The admin panel signs in under /api/v1/auth/admin/session.",
                "ADMIN_SESSION_ROUTES_ONLY");
    }
}
