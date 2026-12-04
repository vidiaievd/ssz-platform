using AuthService.Application.Commands;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Application.Services;
using AuthService.Domain.Entities;
using AuthService.Domain.Events;
using AuthService.Domain.Exceptions;
using FluentAssertions;
using MediatR;
using Microsoft.Extensions.Options;
using NSubstitute;
using NSubstitute.ExceptionExtensions;
using Xunit;

namespace AuthService.UnitTests.Application;

/// <summary>
/// Plan 97, step 4: the verification letter carries a six-digit code beside the link; the code,
/// typed on the screen that registered, confirms the address and opens a session of that client.
/// </summary>
public sealed class EmailVerificationCodeTests
{
    private readonly IUserRepository _userRepo = Substitute.For<IUserRepository>();
    private readonly IRoleRepository _roleRepo = Substitute.For<IRoleRepository>();
    private readonly ITokenService _tokenService = Substitute.For<ITokenService>();
    private readonly IEmailVerificationCodeStore _codes = Substitute.For<IEmailVerificationCodeStore>();
    private readonly IDomainEventPublisher _publisher = Substitute.For<IDomainEventPublisher>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IRefreshTokenLifetimeResolver _lifetimes = Substitute.For<IRefreshTokenLifetimeResolver>();
    private readonly ISender _sender = Substitute.For<ISender>();

    private readonly IOptions<AuthOptions> _opts = Options.Create(new AuthOptions
    {
        AppBaseUrl = "https://app.test",
        AccessTokenLifetimeMinutes = 15,
    });

    public EmailVerificationCodeTests()
    {
        _tokenService.GenerateEmailVerificationToken(Arg.Any<Guid>(), Arg.Any<string?>()).Returns("link-token");
        _tokenService.GenerateRefreshToken().Returns(("raw-token", "token-hash", "family-id"));
        _tokenService.GenerateAccessToken(Arg.Any<Guid>(), Arg.Any<string>(), Arg.Any<IReadOnlyCollection<string>>(), Arg.Any<string?>())
            .Returns("access-token");
        _roleRepo.GetRoleNamesForUserAsync(Arg.Any<Guid>(), Arg.Any<CancellationToken>()).Returns([RoleNames.Student]);
        _lifetimes.ResolveAsync(Arg.Any<IReadOnlyCollection<string>>(), ClientTypes.Mobile, Arg.Any<CancellationToken>())
            .Returns(TimeSpan.FromDays(30));
        _lifetimes.ResolveAsync(Arg.Any<IReadOnlyCollection<string>>(), ClientTypes.Web, Arg.Any<CancellationToken>())
            .Returns(TimeSpan.FromDays(7));
        _codes.TryStartResendCooldownAsync(Arg.Any<Guid>(), Arg.Any<TimeSpan>(), Arg.Any<CancellationToken>())
            .Returns(true);
    }

    private static User NewUser(string locale = "ru")
    {
        var user = User.Create("ola@example.com", "hash", [RoleNames.Student], locale);
        user.ClearDomainEvents();
        return user;
    }

    private User Given(User user)
    {
        _userRepo.FindByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);
        _userRepo.FindByEmailAsync("ola@example.com", Arg.Any<CancellationToken>()).Returns(user);
        return user;
    }

    private RequestEmailVerificationCommandHandler RequestHandler() =>
        new(_userRepo, _tokenService, _codes, _publisher, _opts);

    private VerifyEmailCodeCommandHandler CodeHandler() => new(
        _userRepo,
        _codes,
        new EmailConfirmation(_userRepo, _roleRepo, _tokenService, _publisher, _unitOfWork, _opts, _lifetimes),
        _opts);

    private void GivenCheck(EmailCodeOutcome outcome, int left = 0) =>
        _codes.CheckAsync(Arg.Any<Guid>(), Arg.Any<string>(), Arg.Any<int>(), Arg.Any<CancellationToken>())
            .Returns(new EmailCodeCheck(outcome, left));

    private void ThenNoSessionWasIssued()
    {
        _tokenService.DidNotReceiveWithAnyArgs().GenerateAccessToken(default, default!, default!, default);
        _userRepo.DidNotReceiveWithAnyArgs().AddRefreshToken(default!);
    }

    // ── The letter ────────────────────────────────────────────────────────────

    [Fact]
    public void Code_IsSixDigits()
    {
        for (var i = 0; i < 200; i++)
            EmailVerificationCode.Generate().Should().MatchRegex("^[0-9]{6}$");
    }

    [Fact]
    public async Task Letter_CarriesTheCodeItStored_TheLink_AndTheLocale()
    {
        var user = Given(NewUser("uk"));
        string? stored = null;
        await _codes.SaveAsync(user.Id, Arg.Do<string>(c => stored = c), TimeSpan.FromMinutes(30), Arg.Any<CancellationToken>());

        await RequestHandler().Handle(new RequestEmailVerificationCommand(user.Id), default);

        await _publisher.Received(1).PublishAsync(
            Arg.Is<EmailVerificationRequestedEvent>(e =>
                e.Code == stored && e.Code!.Length == 6 &&
                e.CodeExpiresInMinutes == 30 &&
                e.VerificationUrl == "https://app.test/uk/verify-email?token=link-token" &&
                e.Locale == "uk"),
            Arg.Any<CancellationToken>());
        await _codes.Received(1).TryStartResendCooldownAsync(user.Id, TimeSpan.FromSeconds(60), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Letter_AskedInTheApp_HasALinkThatSaysSo()
    {
        var user = Given(NewUser());

        await RequestHandler().Handle(new RequestEmailVerificationCommand(user.Id, FromApp: true), default);

        // The web page the link opens on the phone sends the learner back to the app (plan 97, step 15).
        await _publisher.Received(1).PublishAsync(
            Arg.Is<EmailVerificationRequestedEvent>(e =>
                e.VerificationUrl == "https://app.test/ru/verify-email?token=link-token&client=mobile"),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Letter_OfAUserWithoutALocale_LinksThePageWithoutOne()
    {
        // No supported locale → the web picks the browser's language (plan 91, 1.8-66).
        var user = Given(NewUser("de"));

        await RequestHandler().Handle(new RequestEmailVerificationCommand(user.Id), default);

        await _publisher.Received(1).PublishAsync(
            Arg.Is<EmailVerificationRequestedEvent>(e =>
                e.VerificationUrl == "https://app.test/verify-email?token=link-token"),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Letter_WithinThePause_IsNotSent_AndNoNewCodeIsMade()
    {
        var user = Given(NewUser());
        _codes.TryStartResendCooldownAsync(user.Id, Arg.Any<TimeSpan>(), Arg.Any<CancellationToken>()).Returns(false);

        await RequestHandler().Handle(new RequestEmailVerificationCommand(user.Id), default);

        await _codes.DidNotReceiveWithAnyArgs().SaveAsync(default, default!, default, default);
        await _publisher.DidNotReceiveWithAnyArgs().PublishAsync<EmailVerificationRequestedEvent>(default!, default);
    }

    [Fact]
    public async Task Letter_WhenTheCodeStoreIsDown_GoesWithTheLinkAlone()
    {
        var user = Given(NewUser());
        _codes.TryStartResendCooldownAsync(user.Id, Arg.Any<TimeSpan>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new VerificationCodeStoreUnavailableException());

        await RequestHandler().Handle(new RequestEmailVerificationCommand(user.Id), default);

        await _publisher.Received(1).PublishAsync(
            Arg.Is<EmailVerificationRequestedEvent>(e => e.Code == null && e.CodeExpiresInMinutes == null),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Letter_ToAConfirmedAddress_IsNotSent()
    {
        var user = NewUser();
        user.VerifyEmail();
        Given(user);

        await RequestHandler().Handle(new RequestEmailVerificationCommand(user.Id), default);

        await _codes.DidNotReceiveWithAnyArgs().TryStartResendCooldownAsync(default, default, default);
        await _publisher.DidNotReceiveWithAnyArgs().PublishAsync<EmailVerificationRequestedEvent>(default!, default);
    }

    // ── Resend without a session ──────────────────────────────────────────────

    [Fact]
    public async Task Resend_ForAnUnconfirmedAddress_SendsTheLetter()
    {
        var user = Given(NewUser());

        await new ResendEmailVerificationCommandHandler(_userRepo, _sender)
            .Handle(new ResendEmailVerificationCommand("  OLA@example.com "), default);

        await _sender.Received(1).Send(
            Arg.Is<RequestEmailVerificationCommand>(c => c.UserId == user.Id), Arg.Any<CancellationToken>());
    }

    [Theory]
    [InlineData("mobile", true)]
    [InlineData("web", false)]
    [InlineData(null, false)]
    public async Task Resend_KeepsWhereItWasAskedFor(string? clientType, bool fromApp)
    {
        var user = Given(NewUser());

        await new ResendEmailVerificationCommandHandler(_userRepo, _sender)
            .Handle(new ResendEmailVerificationCommand("ola@example.com", clientType), default);

        await _sender.Received(1).Send(
            Arg.Is<RequestEmailVerificationCommand>(c => c.UserId == user.Id && c.FromApp == fromApp),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Resend_ForAnUnknownOrConfirmedAddress_SendsNothing_AndSaysNothing()
    {
        var confirmed = NewUser();
        confirmed.VerifyEmail();
        Given(confirmed);
        var handler = new ResendEmailVerificationCommandHandler(_userRepo, _sender);

        await handler.Handle(new ResendEmailVerificationCommand("nobody@example.com"), default);
        await handler.Handle(new ResendEmailVerificationCommand("ola@example.com"), default);

        await _sender.DidNotReceiveWithAnyArgs().Send(default(RequestEmailVerificationCommand)!, default);
    }

    // ── The code ──────────────────────────────────────────────────────────────

    [Fact]
    public async Task RightCode_FromTheApp_ConfirmsAndOpensAMobileSession()
    {
        var user = Given(NewUser());
        GivenCheck(EmailCodeOutcome.Accepted);

        var tokens = await CodeHandler().Handle(
            new VerifyEmailCodeCommand("Ola@Example.com", " 042917 ", "mobile", "SM-A266B"), default);

        tokens.AccessToken.Should().Be("access-token");
        tokens.RefreshTokenExpiresAt.Should().BeCloseTo(DateTimeOffset.UtcNow.AddDays(30), TimeSpan.FromMinutes(1));
        user.EmailVerified.Should().BeTrue();
        await _codes.Received(1).CheckAsync(user.Id, "042917", 5, Arg.Any<CancellationToken>());
        _userRepo.Received(1).AddRefreshToken(Arg.Is<RefreshToken>(t =>
            t.ClientType == ClientTypes.Mobile && t.DeviceInfo == "SM-A266B"));
        await _publisher.Received(1).PublishAsync(Arg.Any<EmailVerifiedEvent>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task RightCode_OnTheWeb_OpensAWebSession()
    {
        Given(NewUser());
        GivenCheck(EmailCodeOutcome.Accepted);

        await CodeHandler().Handle(new VerifyEmailCodeCommand("ola@example.com", "042917"), default);

        _userRepo.Received(1).AddRefreshToken(Arg.Is<RefreshToken>(t => t.ClientType == ClientTypes.Web));
    }

    [Fact]
    public async Task WrongCode_SaysHowManyTriesAreLeft_AndConfirmsNothing()
    {
        var user = Given(NewUser());
        GivenCheck(EmailCodeOutcome.Wrong, left: 3);

        var act = () => CodeHandler().Handle(new VerifyEmailCodeCommand("ola@example.com", "111111"), default);

        var refused = (await act.Should().ThrowAsync<VerificationCodeRejectedException>()).Which;
        refused.Code.Should().Be("VERIFICATION_CODE_INVALID");
        refused.AttemptsLeft.Should().Be(3);
        user.EmailVerified.Should().BeFalse();
        ThenNoSessionWasIssued();
    }

    [Theory]
    [InlineData(EmailCodeOutcome.Exhausted)]
    [InlineData(EmailCodeOutcome.Missing)]
    public async Task UsedUpExpiredOrNeverSentCode_AsksForANewLetter(EmailCodeOutcome outcome)
    {
        var user = Given(NewUser());
        GivenCheck(outcome);

        var act = () => CodeHandler().Handle(new VerifyEmailCodeCommand("ola@example.com", "111111"), default);

        (await act.Should().ThrowAsync<VerificationCodeRejectedException>())
            .Which.Code.Should().Be("VERIFICATION_CODE_EXPIRED");
        user.EmailVerified.Should().BeFalse();
        ThenNoSessionWasIssued();
    }

    [Fact]
    public async Task UnknownAddress_IsAnsweredAsAnAddressWithoutACode()
    {
        var act = () => CodeHandler().Handle(new VerifyEmailCodeCommand("nobody@example.com", "111111"), default);

        (await act.Should().ThrowAsync<VerificationCodeRejectedException>())
            .Which.Code.Should().Be("VERIFICATION_CODE_EXPIRED");
        await _codes.DidNotReceiveWithAnyArgs().CheckAsync(default, default!, default, default);
    }

    [Fact]
    public async Task ConfirmedAddress_IsSentToSignIn_WithoutSpendingATry()
    {
        var user = NewUser();
        user.VerifyEmail();
        Given(user);

        var act = () => CodeHandler().Handle(new VerifyEmailCodeCommand("ola@example.com", "042917"), default);

        (await act.Should().ThrowAsync<EmailVerificationSignInRequiredException>())
            .Which.Code.Should().Be("EMAIL_ALREADY_VERIFIED");
        await _codes.DidNotReceiveWithAnyArgs().CheckAsync(default, default!, default, default);
        ThenNoSessionWasIssued();
    }

    [Fact]
    public async Task AccountBehind2FA_IsConfirmed_ButSentToSignIn()
    {
        var user = NewUser();
        user.SetTotpSecret("encrypted-secret");
        user.ConfirmTotpVerification();
        user.EnableTwoFactor([BackupCode.Create(user.Id, "backup-hash")]);
        user.ClearDomainEvents();
        Given(user);
        GivenCheck(EmailCodeOutcome.Accepted);

        var act = () => CodeHandler().Handle(new VerifyEmailCodeCommand("ola@example.com", "042917", "mobile"), default);

        (await act.Should().ThrowAsync<EmailVerificationSignInRequiredException>())
            .Which.Code.Should().Be("SIGN_IN_REQUIRED");
        user.EmailVerified.Should().BeTrue();
        await _unitOfWork.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
        ThenNoSessionWasIssued();
    }

    [Fact]
    public async Task BlockedAccount_IsConfirmed_ButGetsNoSession()
    {
        var user = NewUser();
        user.Block(Guid.NewGuid(), "reason", DateTimeOffset.UtcNow);
        user.ClearDomainEvents();
        Given(user);
        GivenCheck(EmailCodeOutcome.Accepted);

        var act = () => CodeHandler().Handle(new VerifyEmailCodeCommand("ola@example.com", "042917", "mobile"), default);

        await act.Should().ThrowAsync<AccountBlockedException>();
        user.EmailVerified.Should().BeTrue();
        ThenNoSessionWasIssued();
    }

    [Fact]
    public async Task CodeStoreDown_IsNotAWrongCode()
    {
        Given(NewUser());
        _codes.CheckAsync(Arg.Any<Guid>(), Arg.Any<string>(), Arg.Any<int>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new VerificationCodeStoreUnavailableException());

        var act = () => CodeHandler().Handle(new VerifyEmailCodeCommand("ola@example.com", "042917"), default);

        await act.Should().ThrowAsync<VerificationCodeStoreUnavailableException>();
        ThenNoSessionWasIssued();
    }
}
