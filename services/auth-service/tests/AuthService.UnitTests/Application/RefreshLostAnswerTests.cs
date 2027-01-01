using System.Security.Cryptography;
using System.Text;
using AuthService.Application.Commands;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Application.Services;
using AuthService.Domain.Entities;
using AuthService.Domain.Exceptions;
using FluentAssertions;
using Microsoft.Extensions.Options;
using NSubstitute;
using Xunit;

namespace AuthService.UnitTests.Application;

/// <summary>
/// Plan 91, 1.8-216: the answer to a refresh is lost and the client sends the old token again.
/// It gets another successor while the first is unused; anything else is still reuse and ends
/// the session.
/// </summary>
public sealed class RefreshLostAnswerTests
{
    private readonly IUserRepository _userRepo = Substitute.For<IUserRepository>();
    private readonly IRoleRepository _roleRepo = Substitute.For<IRoleRepository>();
    private readonly IAdminLevelRepository _levels = Substitute.For<IAdminLevelRepository>();
    private readonly IRefreshTokenRepository _refreshTokens = Substitute.For<IRefreshTokenRepository>();
    private readonly ITokenService _tokenService = Substitute.For<ITokenService>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IRefreshTokenLifetimeResolver _lifetimes = Substitute.For<IRefreshTokenLifetimeResolver>();
    private readonly AuthOptions _options = new();
    private readonly User _user = User.Create("user@example.com", "hash", [RoleNames.Student]);
    private int _issued;

    public RefreshLostAnswerTests()
    {
        _user.VerifyEmail();
        _lifetimes.ResolveAsync(
                Arg.Any<IReadOnlyCollection<string>>(), Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(TimeSpan.FromDays(30));
        _roleRepo.GetRoleNamesForUserAsync(_user.Id, Arg.Any<CancellationToken>()).Returns([RoleNames.Student]);
        _userRepo.FindByIdWithTokensAsync(_user.Id, Arg.Any<CancellationToken>()).Returns(_user);
        _refreshTokens.FindActiveByHashAsync(Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(call => _user.RefreshTokens.SingleOrDefault(t => t.TokenHash == call.Arg<string>()));
        _tokenService.GenerateRefreshToken().Returns(_ =>
        {
            var raw = $"issued-{++_issued}";
            return (raw, Hash(raw), "unused-family");
        });
    }

    private static string Hash(string raw) =>
        Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));

    private RefreshToken Token(string raw) => _user.RefreshTokens.Single(t => t.TokenHash == Hash(raw));

    private void GivenSession(string clientType = ClientTypes.Mobile) =>
        _user.AddRefreshToken(Hash("first"), "family-1", DateTimeOffset.UtcNow.AddDays(30), "phone", clientType);

    private async Task<string> Refresh(string raw, bool admin = false)
    {
        var handler = new RefreshTokenCommandHandler(
            _userRepo, _roleRepo, _refreshTokens, _tokenService, _unitOfWork,
            Options.Create(_options), _lifetimes, new AdminSessionGate(_levels));
        return (await handler.Handle(new RefreshTokenCommand(raw, admin), default)).RefreshToken;
    }

    private async Task ThenReuseEndsTheSession(string raw)
    {
        var act = () => Refresh(raw);
        await act.Should().ThrowAsync<InvalidTokenException>();
        _user.RefreshTokens.Should().OnlyContain(t => t.IsRevoked);
    }

    /// <summary>Moves the moment the token was replaced into the past.</summary>
    private void ReplacedAgo(string raw, TimeSpan ago) =>
        typeof(RefreshToken).GetProperty(nameof(RefreshToken.RevokedAt))!
            .SetValue(Token(raw), DateTimeOffset.UtcNow - ago);

    [Fact]
    public async Task OldTokenAgain_SuccessorUnused_GetsAnotherOneOfTheSameSession()
    {
        GivenSession();
        await Refresh("first"); // the answer is lost

        var second = await Refresh("first");

        Token(second).IsActive.Should().BeTrue();
        Token(second).FamilyId.Should().Be("family-1");
        Token(second).ClientType.Should().Be(ClientTypes.Mobile);
        Token(second).DeviceInfo.Should().Be("phone");
        _userRepo.Received(1).AddRefreshToken(Token(second));
        _user.OpenSessions().Should().ContainSingle();
    }

    [Fact]
    public async Task SeveralAnswersLost_StillGoesOn()
    {
        GivenSession();
        await Refresh("first");
        await Refresh("first");
        var third = await Refresh("first");

        var next = await Refresh(third);

        _user.RefreshTokens.Where(t => t.IsActive).Should().ContainSingle().Which.Should().Be(Token(next));
    }

    [Fact]
    public async Task EitherSuccessor_MayBeTheOneTheClientKept()
    {
        GivenSession(ClientTypes.Web);
        var late = await Refresh("first");
        await Refresh("first");

        var next = await Refresh(late);

        Token(next).IsActive.Should().BeTrue();
    }

    [Fact]
    public async Task SuccessorUsed_OldTokenIsReuse()
    {
        GivenSession();
        var second = await Refresh("first");
        await Refresh(second);

        await ThenReuseEndsTheSession("first");
    }

    [Fact]
    public async Task OtherSuccessor_AfterOneWasUsed_IsReuse()
    {
        GivenSession();
        var mine = await Refresh("first");
        var thiefs = await Refresh("first");
        await Refresh(mine);

        await ThenReuseEndsTheSession(thiefs);
    }

    [Theory]
    [InlineData(ClientTypes.Mobile, 23 * 60 * 60, true)]
    [InlineData(ClientTypes.Mobile, 25 * 60 * 60, false)]
    [InlineData(ClientTypes.Web, 50, true)]
    [InlineData(ClientTypes.Web, 70, false)]
    public async Task TheWindow_DependsOnTheClient(string clientType, int secondsAgo, bool accepted)
    {
        GivenSession(clientType);
        await Refresh("first");
        ReplacedAgo("first", TimeSpan.FromSeconds(secondsAgo));

        if (accepted) Token(await Refresh("first")).IsActive.Should().BeTrue();
        else await ThenReuseEndsTheSession("first");
    }

    [Fact]
    public async Task ExchangingAgain_DoesNotMoveTheWindow()
    {
        GivenSession();
        await Refresh("first");
        ReplacedAgo("first", TimeSpan.FromHours(23));
        var replacedAt = Token("first").RevokedAt;

        await Refresh("first");

        Token("first").RevokedAt.Should().Be(replacedAt);
    }

    [Fact]
    public void AdminPanel_HasNoWindow()
    {
        _options.RefreshExchangeAgainWindow(ClientTypes.Admin).Should().Be(TimeSpan.Zero);

        GivenSession(ClientTypes.Admin);
        var first = Token("first");
        _user.RotateRefreshToken(first, "next-hash", DateTimeOffset.UtcNow.AddHours(12));

        _user.CanExchangeAgain(first, TimeSpan.Zero, first.RevokedAt!.Value).Should().BeFalse();
    }

    [Fact]
    public async Task AfterSignOut_OldTokenDoesNotBringTheSessionBack()
    {
        GivenSession();
        await Refresh("first");
        _user.RevokeAllRefreshTokens();

        await ThenReuseEndsTheSession("first");
    }

    [Fact]
    public async Task AfterPasswordChange_OldTokenDoesNotBringTheSessionBack()
    {
        GivenSession();
        await Refresh("first");
        _user.ChangePassword("new-hash");

        await ThenReuseEndsTheSession("first");
    }

    [Fact]
    public async Task ExpiredOldToken_IsRefused()
    {
        _user.AddRefreshToken(
            Hash("first"), "family-1", DateTimeOffset.UtcNow.AddMilliseconds(150), clientType: ClientTypes.Mobile);
        await Refresh("first");
        await Task.Delay(200);

        var act = () => Refresh("first");

        await act.Should().ThrowAsync<InvalidTokenException>();
    }

    [Fact]
    public async Task AnotherSession_IsNotTouched()
    {
        GivenSession();
        _user.AddRefreshToken(Hash("other"), "family-2", DateTimeOffset.UtcNow.AddDays(7));
        await Refresh("first");
        await Refresh("first");

        Token("other").IsActive.Should().BeTrue();
        _user.OpenSessions().Should().HaveCount(2);
    }
}
