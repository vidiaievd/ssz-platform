using AuthService.Application.Commands;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Domain.Entities;
using AuthService.Domain.Events;
using Microsoft.Extensions.Options;
using NSubstitute;
using Xunit;

namespace AuthService.UnitTests.Application;

/// <summary>
/// Plan 91, 1.8-66: the reset link opens the web page in the user's language, not the browser's.
/// </summary>
public sealed class ForgotPasswordLinkTests
{
    private readonly IUserRepository _userRepo = Substitute.For<IUserRepository>();
    private readonly ITokenService _tokenService = Substitute.For<ITokenService>();
    private readonly IDomainEventPublisher _publisher = Substitute.For<IDomainEventPublisher>();

    private readonly IOptions<AuthOptions> _opts = Options.Create(new AuthOptions
    {
        AppBaseUrl = "https://app.test",
    });

    public ForgotPasswordLinkTests()
    {
        _tokenService.GeneratePasswordResetToken(Arg.Any<Guid>()).Returns("reset-token");
    }

    private ForgotPasswordCommandHandler Handler() => new(_userRepo, _tokenService, _publisher, _opts);

    private void Given(string locale)
    {
        var user = User.Create("ola@example.com", "hash", [RoleNames.Student], locale);
        user.ClearDomainEvents();
        _userRepo.FindByEmailAsync("ola@example.com", Arg.Any<CancellationToken>()).Returns(user);
    }

    [Theory]
    [InlineData("nb", "https://app.test/nb/reset-password?token=reset-token")]
    [InlineData("de", "https://app.test/reset-password?token=reset-token")]
    public async Task Link_CarriesTheUsersLocale_WhenThereIsOne(string locale, string expected)
    {
        Given(locale);

        await Handler().Handle(new ForgotPasswordCommand("Ola@Example.com"), default);

        await _publisher.Received(1).PublishAsync(
            Arg.Is<PasswordResetRequestedEvent>(e => e.ResetUrl == expected),
            Arg.Any<CancellationToken>());
    }
}
