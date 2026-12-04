using AuthService.Application.Commands;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Application.Services;
using AuthService.Domain.Entities;
using AuthService.Domain.Events;
using AuthService.Domain.Exceptions;
using FluentAssertions;
using Microsoft.Extensions.Options;
using NSubstitute;
using Xunit;

namespace AuthService.UnitTests.Application;

/// <summary>
/// Plan 91, 1.8-6: the email verification link opens a session once — when it confirms the
/// address — and never for an account behind 2FA. Opened again it is not a sign-in.
/// </summary>
public sealed class VerifyEmailLinkTests
{
    private readonly IUserRepository _userRepo = Substitute.For<IUserRepository>();
    private readonly IRoleRepository _roleRepo = Substitute.For<IRoleRepository>();
    private readonly ITokenService _tokenService = Substitute.For<ITokenService>();
    private readonly IDomainEventPublisher _publisher = Substitute.For<IDomainEventPublisher>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IRefreshTokenLifetimeResolver _lifetimes = Substitute.For<IRefreshTokenLifetimeResolver>();

    private readonly IOptions<AuthOptions> _opts = Options.Create(new AuthOptions
    {
        AccessTokenLifetimeMinutes = 15,
        RefreshTokenLifetimeDays = 7,
    });

    public VerifyEmailLinkTests()
    {
        _lifetimes.ResolveAsync(
                Arg.Any<IReadOnlyCollection<string>>(), Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(TimeSpan.FromDays(7));
        _tokenService.GenerateRefreshToken().Returns(("raw-token", "token-hash", "family-id"));
        _tokenService.GenerateAccessToken(Arg.Any<Guid>(), Arg.Any<string>(), Arg.Any<IReadOnlyCollection<string>>(), Arg.Any<string?>())
            .Returns("access-token");
        _roleRepo.GetRoleNamesForUserAsync(Arg.Any<Guid>(), Arg.Any<CancellationToken>()).Returns([RoleNames.Student]);
    }

    private VerifyEmailCommandHandler Handler() => new(
        _userRepo, _tokenService,
        new EmailConfirmation(_userRepo, _roleRepo, _tokenService, _publisher, _unitOfWork, _opts, _lifetimes));

    private User GivenLinkFor(User user)
    {
        user.ClearDomainEvents();
        _tokenService.ValidateEmailVerificationToken("link").Returns(new EmailVerificationData(user.Id, null));
        _userRepo.FindByIdWithTokensAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);
        return user;
    }

    private void ThenNoSessionWasIssued()
    {
        _tokenService.DidNotReceiveWithAnyArgs().GenerateAccessToken(default, default!, default!, default);
        _userRepo.DidNotReceiveWithAnyArgs().AddRefreshToken(default!);
    }

    [Fact]
    public async Task FirstVisit_ConfirmsTheAddress_AndOpensASession()
    {
        var user = GivenLinkFor(User.Create("user@example.com", "hash", [RoleNames.Student]));

        var tokens = await Handler().Handle(new VerifyEmailCommand("link"), default);

        tokens.AccessToken.Should().Be("access-token");
        user.EmailVerified.Should().BeTrue();
        await _publisher.Received(1).PublishAsync(Arg.Any<EmailVerifiedEvent>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task SecondVisit_IsNotASignIn_AndLeavesADeletionRequestAlone()
    {
        var user = User.Create("user@example.com", "hash", [RoleNames.Student]);
        user.VerifyEmail();
        user.RequestDeletion([RoleNames.Student]);
        GivenLinkFor(user);

        var act = () => Handler().Handle(new VerifyEmailCommand("link"), default);

        (await act.Should().ThrowAsync<EmailVerificationSignInRequiredException>())
            .Which.Code.Should().Be("EMAIL_ALREADY_VERIFIED");
        user.DeletionRequestedAt.Should().NotBeNull();
        ThenNoSessionWasIssued();
        await _publisher.DidNotReceive().PublishAsync(Arg.Any<EmailVerifiedEvent>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task AnAccountWithTwoFactor_IsConfirmed_ButSentToSignIn()
    {
        var user = User.Create("user@example.com", "hash", [RoleNames.Student]);
        user.SetTotpSecret("encrypted-secret");
        user.ConfirmTotpVerification();
        user.EnableTwoFactor([BackupCode.Create(user.Id, "backup-hash")]);
        GivenLinkFor(user);

        var act = () => Handler().Handle(new VerifyEmailCommand("link"), default);

        (await act.Should().ThrowAsync<EmailVerificationSignInRequiredException>())
            .Which.Code.Should().Be("SIGN_IN_REQUIRED");
        user.EmailVerified.Should().BeTrue();
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
        ThenNoSessionWasIssued();
    }
}
