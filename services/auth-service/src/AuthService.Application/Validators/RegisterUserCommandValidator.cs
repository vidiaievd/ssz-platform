using AuthService.Application.Commands;
using AuthService.Domain.Entities;
using FluentValidation;

namespace AuthService.Application.Validators;

/// <summary>
/// The one password rule: registration and a reset take the same. Before plan 97 a reset took any
/// non-empty password, so a reset link turned a 12-character account into a one-letter one.
/// </summary>
public static class PasswordRules
{
    public static IRuleBuilderOptions<T, string> StrongPassword<T>(this IRuleBuilder<T, string> rule) =>
        rule
            .NotEmpty().WithMessage("Password is required.")
            .MinimumLength(12).WithMessage("Password must be at least 12 characters.")
            .MaximumLength(128).WithMessage("Password must not exceed 128 characters.")
            .Matches("[A-Z]").WithMessage("Password must contain at least one uppercase letter.")
            .Matches("[a-z]").WithMessage("Password must contain at least one lowercase letter.")
            .Matches("[0-9]").WithMessage("Password must contain at least one digit.")
            .Matches("[^a-zA-Z0-9]").WithMessage("Password must contain at least one special character.");
}

public sealed class ResetPasswordCommandValidator
    : AbstractValidator<ResetPasswordCommand>
{
    public ResetPasswordCommandValidator()
    {
        RuleFor(x => x.Token)
            .NotEmpty().WithMessage("Reset token is required.");

        RuleFor(x => x.NewPassword).StrongPassword();
    }
}

public sealed class RegisterUserCommandValidator
    : AbstractValidator<RegisterUserCommand>
{
    public RegisterUserCommandValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("Email is required.")
            .EmailAddress().WithMessage("Email format is invalid.")
            .MaximumLength(254).WithMessage("Email must not exceed 254 characters.");

        RuleFor(x => x.Password).StrongPassword();

        // Which roles may register is the handler's (plan 97, step 1), with its own code.
        RuleFor(x => x.Role)
            .NotEmpty().WithMessage("Role is required.");

        RuleFor(x => x.Locale)
            .MaximumLength(35).WithMessage("Locale must not exceed 35 characters.");

        // Plan 97, step 2: no account without the accepted versions and the age confirmation.
        RuleFor(x => x.Consent)
            .NotNull().WithMessage("Consent to the terms and the privacy policy is required.");

        When(x => x.Consent is not null, () =>
        {
            RuleFor(x => x.Consent!.TermsVersion)
                .Must(BeAVersion).WithMessage(VersionMessage)
                .OverridePropertyName("consent.termsVersion");
            RuleFor(x => x.Consent!.PrivacyVersion)
                .Must(BeAVersion).WithMessage(VersionMessage)
                .OverridePropertyName("consent.privacyVersion");
        });

        RuleFor(x => x.AgeConfirmed)
            .Equal(true).WithMessage("Confirming you are 18 or older is required.");
    }

    private static readonly string VersionMessage =
        $"A version is required: letters, digits, '.', '-' or '_', at most {UserConsent.MaxVersionLength} characters.";

    private static bool BeAVersion(string? version) =>
        !string.IsNullOrWhiteSpace(version)
        && version.Trim().Length <= UserConsent.MaxVersionLength
        && version.Trim().All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '-' or '_');
}

public sealed class VerifyEmailCodeCommandValidator
    : AbstractValidator<VerifyEmailCodeCommand>
{
    public VerifyEmailCodeCommandValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("Email is required.")
            .MaximumLength(254).WithMessage("Email must not exceed 254 characters.");

        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("Verification code is required.")
            .Matches("^\\s*[0-9]{6}\\s*$").WithMessage("Verification code must be exactly 6 digits.");
    }
}

public sealed class ResendEmailVerificationCommandValidator
    : AbstractValidator<ResendEmailVerificationCommand>
{
    public ResendEmailVerificationCommandValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("Email is required.")
            .MaximumLength(254).WithMessage("Email must not exceed 254 characters.");
    }
}

public sealed class VerifyAndEnableTotpCommandValidator
    : AbstractValidator<VerifyAndEnableTotpCommand>
{
    public VerifyAndEnableTotpCommandValidator()
    {
        RuleFor(x => x.UserId)
            .NotEmpty().WithMessage("User ID is required.");

        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("TOTP code is required.")
            .Length(6).WithMessage("TOTP code must be exactly 6 digits.")
            .Matches("^[0-9]{6}$").WithMessage("TOTP code must contain only digits.");
    }
}

public sealed class DisableTwoFactorCommandValidator
    : AbstractValidator<DisableTwoFactorCommand>
{
    public DisableTwoFactorCommandValidator()
    {
        RuleFor(x => x.UserId)
            .NotEmpty().WithMessage("User ID is required.");

        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("TOTP code is required.")
            .Length(6).WithMessage("TOTP code must be exactly 6 digits.")
            .Matches("^[0-9]{6}$").WithMessage("TOTP code must contain only digits.");
    }
}