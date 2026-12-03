using AuthService.Application.Commands;
using AuthService.Application.DTOs;
using AuthService.Application.Validators;
using FluentAssertions;
using FluentValidation.TestHelper;
using Xunit;

namespace AuthService.UnitTests.Application;

public sealed class RegisterUserCommandValidatorTests
{
    private readonly RegisterUserCommandValidator _validator = new();

    private static RegisterUserCommand Valid(
        string role = "student",
        RegistrationConsent? consent = null,
        bool ageConfirmed = true,
        string? locale = "ru") =>
        new("user@example.com", "Password123!ABC", role, locale, "web",
            consent ?? new RegistrationConsent("2026-12-01", "v1.2_draft"), ageConfirmed);

    [Fact]
    public void Validate_ACurrentClientsRegistration_ShouldPass()
    {
        _validator.TestValidate(Valid()).ShouldNotHaveAnyValidationErrors();
    }

    // Which roles may register is checked by the handler, with its own code (plan 97, step 1).
    [Theory]
    [InlineData("student")]
    [InlineData("teacher")]
    [InlineData("anything")]
    public void Validate_RoleIsLeftToTheHandler(string role)
    {
        _validator.TestValidate(Valid(role)).ShouldNotHaveValidationErrorFor(x => x.Role);
    }

    [Fact]
    public void Validate_EmptyRole_ShouldFail()
    {
        _validator.TestValidate(Valid("")).ShouldHaveValidationErrorFor(x => x.Role);
    }

    [Fact]
    public void Validate_WithoutConsent_ShouldFail()
    {
        var command = new RegisterUserCommand("user@example.com", "Password123!ABC", AgeConfirmed: true);

        _validator.TestValidate(command).ShouldHaveValidationErrorFor(x => x.Consent);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("2026 12 01")]
    [InlineData("v1<script>")]
    [InlineData("123456789012345678901234567890123")] // 33 characters
    public void Validate_ConsentWithoutAProperVersion_ShouldFail(string version)
    {
        var result = _validator.TestValidate(Valid(consent: new RegistrationConsent(version, "2026-12-01")));

        result.Errors.Should().ContainSingle(e => e.PropertyName == "consent.termsVersion");
    }

    [Fact]
    public void Validate_AgeNotConfirmed_ShouldFail()
    {
        _validator.TestValidate(Valid(ageConfirmed: false)).ShouldHaveValidationErrorFor(x => x.AgeConfirmed);
    }

    [Fact]
    public void Validate_UnknownLocale_IsNotAnError()
    {
        _validator.TestValidate(Valid(locale: "de-AT")).ShouldNotHaveAnyValidationErrors();
    }
}

/// <summary>A reset takes the registration's password rule (plan 97, session 5 — it took any before).</summary>
public sealed class ResetPasswordCommandValidatorTests
{
    private readonly ResetPasswordCommandValidator _validator = new();

    [Fact]
    public void Validate_AStrongPassword_ShouldPass()
    {
        _validator.TestValidate(new ResetPasswordCommand("token", "Password123!ABC")).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData("a")]
    [InlineData("Short1!aB")]
    [InlineData("nouppercase123!")]
    [InlineData("NOLOWERCASE123!")]
    [InlineData("NoDigitsHere!!ab")]
    [InlineData("NoSymbols123abcD")]
    public void Validate_AWeakPassword_ShouldFail(string password)
    {
        _validator.TestValidate(new ResetPasswordCommand("token", password))
            .ShouldHaveValidationErrorFor(x => x.NewPassword);
    }

    [Fact]
    public void Validate_NoToken_ShouldFail()
    {
        _validator.TestValidate(new ResetPasswordCommand("", "Password123!ABC"))
            .ShouldHaveValidationErrorFor(x => x.Token);
    }
}
