using System.Security.Cryptography;
using AuthService.Application.DTOs;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Domain.Entities;
using AuthService.Domain.Events;
using AuthService.Domain.Exceptions;
using Microsoft.Extensions.Options;

namespace AuthService.Application.Services;

/// <summary>A verification letter's code: six digits, leading zeros kept (plan 97, step 4).</summary>
public static class EmailVerificationCode
{
    public static string Generate() => RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
}

/// <summary>
/// What proving an address leads to, by link or by code (plan 91, 1.8-6; plan 97, step 4): the
/// address is confirmed, and a session of the given client opens — except for a
/// blocked account (403, the address stays confirmed) and one behind 2FA (409
/// <c>SIGN_IN_REQUIRED</c>: a second factor is never skipped). The caller has already refused an
/// address confirmed before.
/// </summary>
public sealed class EmailConfirmation(
    IUserRepository userRepository,
    IRoleRepository roleRepository,
    ITokenService tokenService,
    IDomainEventPublisher eventPublisher,
    IUnitOfWork unitOfWork,
    IOptions<AuthOptions> authOptions,
    IRefreshTokenLifetimeResolver lifetimes)
{
    public async Task<AuthTokensResponse> ConfirmAndSignInAsync(
        User user,
        string clientType,
        string? deviceInfo,
        CancellationToken ct)
    {
        user.VerifyEmail();
        await eventPublisher.PublishAsync(new EmailVerifiedEvent(user.Id, user.Email), ct);

        // The address is confirmed all the same; only the session is withheld.
        if (user.IsBlocked)
        {
            await unitOfWork.SaveChangesAsync(ct);
            throw new AccountBlockedException();
        }

        if (user.TwoFactorEnabled)
        {
            await unitOfWork.SaveChangesAsync(ct);
            throw EmailVerificationSignInRequiredException.TwoFactor();
        }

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

        return new AuthTokensResponse(
            accessToken,
            rawRefreshToken,
            DateTimeOffset.UtcNow.Add(opts.AccessTokenLifetime),
            refreshExpiresAt,
            deletionCancelled);
    }
}
