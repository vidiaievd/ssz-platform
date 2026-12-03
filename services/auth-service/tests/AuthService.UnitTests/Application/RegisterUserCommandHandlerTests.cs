using AuthService.Application.DTOs;
using Microsoft.Extensions.DependencyInjection;
using AuthService.Application.Commands;
using AuthService.Application.Interfaces;
using AuthService.Domain.Entities;
using AuthService.Domain.Events;
using AuthService.Domain.Exceptions;
using FluentAssertions;
using MediatR;
using NSubstitute;
using Xunit;

namespace AuthService.UnitTests.Application;

public sealed class RegisterUserCommandHandlerTests
{
    private readonly IUserRepository _userRepo = Substitute.For<IUserRepository>();
    private readonly IRoleRepository _roleRepo = Substitute.For<IRoleRepository>();
    private readonly IPasswordHasher _hasher = Substitute.For<IPasswordHasher>();
    private readonly IDomainEventPublisher _publisher = Substitute.For<IDomainEventPublisher>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IServiceScopeFactory _scopeFactory = Substitute.For<IServiceScopeFactory>();

    private RegisterUserCommandHandler CreateHandler() => new(
        _userRepo, _roleRepo, _hasher, _publisher, _unitOfWork, _scopeFactory);

    private static readonly RegistrationConsent Consent = new("2026-12-01", "2026-12-02");

    /// <summary>A registration as a current client sends it: with consent and the age confirmed.</summary>
    private static RegisterUserCommand Cmd(
        string email,
        string password,
        string role = "student",
        string? locale = null,
        string? clientType = null) =>
        new(email, password, role, locale, clientType, Consent, AgeConfirmed: true);

    private void GivenNewAccountWithRole(string role)
    {
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync(role, default).Returns(Role.Create(role));
        _hasher.Hash(Arg.Any<string>()).Returns("hash");
        _unitOfWork.SaveChangesAsync(default).Returns(1);
    }

    // ── Plan 97, step 1: roles of public registration ─────────────────────────

    [Theory]
    [InlineData("teacher")]
    [InlineData("TEACHER")]
    [InlineData("platform_admin")]
    [InlineData("premium")]
    [InlineData("school")]
    public async Task Handle_RoleNotSelfAssignable_IsRefusedBeforeAnythingIsWritten(string role)
    {
        var act = () => CreateHandler().Handle(Cmd("new@example.com", "Password1!", role), default);

        (await act.Should().ThrowAsync<RegistrationRoleRefusedException>())
            .Which.Code.Should().Be("ROLE_NOT_SELF_ASSIGNABLE");
        _userRepo.DidNotReceiveWithAnyArgs().Add(default!);
        await _userRepo.DidNotReceiveWithAnyArgs().ExistsByEmailAsync(default!, default);
    }

    [Theory]
    [InlineData("tutor")]
    [InlineData("school_admin")]
    public async Task Handle_MobileClient_RegistersStudentsOnly(string role)
    {
        var act = () => CreateHandler().Handle(
            Cmd("new@example.com", "Password1!", role, clientType: "mobile"), default);

        (await act.Should().ThrowAsync<RegistrationRoleRefusedException>())
            .Which.Code.Should().Be("ROLE_NOT_ALLOWED_FOR_CLIENT");
        _userRepo.DidNotReceiveWithAnyArgs().Add(default!);
    }

    [Fact]
    public async Task Handle_AdminClient_RegistersNoOne()
    {
        var act = () => CreateHandler().Handle(
            Cmd("new@example.com", "Password1!", "student", clientType: "admin"), default);

        (await act.Should().ThrowAsync<RegistrationRoleRefusedException>())
            .Which.Code.Should().Be("ROLE_NOT_ALLOWED_FOR_CLIENT");
    }

    [Fact]
    public async Task Handle_MobileStudent_IsRegistered()
    {
        GivenNewAccountWithRole("student");

        await CreateHandler().Handle(
            Cmd("new@example.com", "Password1!", "student", clientType: "mobile"), default);

        _userRepo.Received(1).Add(Arg.Any<User>());
    }

    [Fact]
    public async Task Handle_SchoolAdmin_IsStillSelfAssignableOnTheWeb()
    {
        GivenNewAccountWithRole("school_admin");

        await CreateHandler().Handle(Cmd("owner@example.com", "Password1!", "school_admin"), default);

        await _publisher.Received(1).PublishAsync(
            Arg.Is<UserRegisteredEvent>(e => e.Roles.SequenceEqual(new[] { "school_admin" })), default);
    }

    // ── Plan 97, step 2: consent and age ──────────────────────────────────────

    [Fact]
    public async Task Handle_RecordsTermsPrivacyAndAge_WithTheAccount()
    {
        GivenNewAccountWithRole("student");
        User? saved = null;
        _userRepo.Add(Arg.Do<User>(u => saved = u));

        await CreateHandler().Handle(
            Cmd("new@example.com", "Password1!", clientType: "mobile"), default);

        saved!.Consents.Select(c => (c.Kind, c.Version, c.ClientType)).Should().BeEquivalentTo(new[]
        {
            ("terms", "2026-12-01", "mobile"),
            ("privacy", "2026-12-02", "mobile"),
            ("age", "18", "mobile"),
        });
        saved.Consents.Should().OnlyContain(c => c.UserId == saved.Id);
        // One save: the consents go in the account's own transaction.
        await _unitOfWork.Received(1).SaveChangesAsync(default);
    }

    [Fact]
    public async Task Handle_WithoutConsentOrAge_MakesNoAccount()
    {
        GivenNewAccountWithRole("student");

        var noConsent = () => CreateHandler().Handle(
            new RegisterUserCommand("a@example.com", "Password1!", AgeConfirmed: true), default);
        var noAge = () => CreateHandler().Handle(
            new RegisterUserCommand("a@example.com", "Password1!", Consent: Consent), default);

        await noConsent.Should().ThrowAsync<DomainException>().Where(e => e.Code == "CONSENT_REQUIRED");
        await noAge.Should().ThrowAsync<DomainException>().Where(e => e.Code == "CONSENT_REQUIRED");
        _userRepo.DidNotReceiveWithAnyArgs().Add(default!);
    }

    // ── Plan 97, step 3: locale ───────────────────────────────────────────────

    [Theory]
    [InlineData("ru", "ru")]
    [InlineData("nb-NO", "nb")]
    [InlineData("UK", "uk")]
    [InlineData("de", null)]
    [InlineData(null, null)]
    public async Task Handle_KeepsASupportedLocale_AndSendsItInUserRegistered(string? sent, string? kept)
    {
        GivenNewAccountWithRole("student");
        User? saved = null;
        _userRepo.Add(Arg.Do<User>(u => saved = u));

        await CreateHandler().Handle(Cmd("new@example.com", "Password1!", locale: sent), default);

        saved!.Locale.Should().Be(kept);
        await _publisher.Received(1).PublishAsync(
            Arg.Is<UserRegisteredEvent>(e => e.Locale == kept), default);
    }

    [Fact]
    public async Task Handle_NewUser_ShouldHashPasswordAndPersist()
    {
        var studentRole = Role.Create("student");
        _userRepo.ExistsByEmailAsync("new@example.com", default).Returns(false);
        _roleRepo.FindByNameAsync("student", default).Returns(studentRole);
        _hasher.Hash("Password1!").Returns("hashed-password");
        _unitOfWork.SaveChangesAsync(default).Returns(1);

        var result = await CreateHandler().Handle(
            Cmd("new@example.com", "Password1!"),
            default);

        result.Email.Should().Be("new@example.com");
        result.UserId.Should().NotBeEmpty();
        _hasher.Received(1).Hash("Password1!");
        _userRepo.Received(1).Add(Arg.Is<User>(u => u.Email == "new@example.com"));
        await _unitOfWork.Received(1).SaveChangesAsync(default);
    }

    [Fact]
    public async Task Handle_NewUser_ShouldPublishUserRegisteredEvent()
    {
        var studentRole = Role.Create("student");
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync("student", default).Returns(studentRole);
        _hasher.Hash(Arg.Any<string>()).Returns("hash");
        _unitOfWork.SaveChangesAsync(default).Returns(1);

        await CreateHandler().Handle(
            Cmd("new@example.com", "Password1!"),
            default);

        await _publisher.Received(1).PublishAsync(
            Arg.Any<UserRegisteredEvent>(), default);
    }

    [Fact]
    public async Task Handle_DuplicateEmail_ShouldThrowUserAlreadyExistsException()
    {
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(true);

        var act = async () => await CreateHandler().Handle(
            Cmd("existing@example.com", "Password1!"),
            default);

        await act.Should().ThrowAsync<UserAlreadyExistsException>();
        await _unitOfWork.DidNotReceive().SaveChangesAsync(default);
        await _publisher.DidNotReceive().PublishAsync(
            Arg.Any<UserRegisteredEvent>(), default);
    }

    [Fact]
    public async Task Handle_ShouldNormalizeEmail()
    {
        var studentRole = Role.Create("student");
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync("student", default).Returns(studentRole);
        _hasher.Hash(Arg.Any<string>()).Returns("hash");
        _unitOfWork.SaveChangesAsync(default).Returns(1);

        var result = await CreateHandler().Handle(
            Cmd("  USER@EXAMPLE.COM  ", "Password1!"),
            default);

        result.Email.Should().Be("user@example.com");
    }

    [Fact]
    public async Task Handle_StudentRegistration_ShouldAssignOnlyStudentRole()
    {
        var studentRole = Role.Create("student");
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync("student", default).Returns(studentRole);
        _hasher.Hash(Arg.Any<string>()).Returns("hash");
        _unitOfWork.SaveChangesAsync(default).Returns(1);

        await CreateHandler().Handle(
            Cmd("student@example.com", "Password1!", "student"),
            default);

        _userRepo.Received(1).Add(
            Arg.Is<User>(u => u.Roles.Any(r => r.RoleId == studentRole.Id)));

        // Tutor role never looked up for student registration
        await _roleRepo.DidNotReceive().FindByNameAsync("tutor", default);
    }

    [Fact]
    public async Task Handle_StudentRegistration_ShouldEmitOnlyStudentRoleInEvent()
    {
        var studentRole = Role.Create("student");
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync("student", default).Returns(studentRole);
        _hasher.Hash(Arg.Any<string>()).Returns("hash");
        _unitOfWork.SaveChangesAsync(default).Returns(1);

        await CreateHandler().Handle(
            Cmd("student@example.com", "Password1!", "student"),
            default);

        await _publisher.Received(1).PublishAsync(
            Arg.Is<UserRegisteredEvent>(e =>
                e.Roles.Contains("student") && !e.Roles.Contains("tutor")),
            default);
    }

    [Fact]
    public async Task Handle_TutorRegistration_ShouldAssignOnlyTutorRole()
    {
        var tutorRole = Role.Create("tutor");
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync("tutor", default).Returns(tutorRole);
        _hasher.Hash(Arg.Any<string>()).Returns("hash");
        _unitOfWork.SaveChangesAsync(default).Returns(1);

        await CreateHandler().Handle(
            Cmd("tutor@example.com", "Password1!", "tutor"),
            default);

        _userRepo.Received(1).Add(Arg.Is<User>(u =>
            u.Roles.Any(r => r.RoleId == tutorRole.Id) &&
            u.Roles.All(r => r.RoleId == tutorRole.Id)));

        // Student role must NOT be looked up or assigned
        await _roleRepo.DidNotReceive().FindByNameAsync("student", default);
    }

    [Fact]
    public async Task Handle_TutorRegistration_ShouldEmitOnlyTutorRoleInEvent()
    {
        var tutorRole = Role.Create("tutor");
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync("tutor", default).Returns(tutorRole);
        _hasher.Hash(Arg.Any<string>()).Returns("hash");
        _unitOfWork.SaveChangesAsync(default).Returns(1);

        await CreateHandler().Handle(
            Cmd("tutor@example.com", "Password1!", "tutor"),
            default);

        await _publisher.Received(1).PublishAsync(
            Arg.Is<UserRegisteredEvent>(e =>
                e.Roles.Contains("tutor") && !e.Roles.Contains("student")),
            default);
    }

    [Fact]
    public async Task Handle_MissingStudentRole_ShouldThrowDomainException()
    {
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync("student", default).Returns((Role?)null);
        _hasher.Hash(Arg.Any<string>()).Returns("hash");

        var act = async () => await CreateHandler().Handle(
            Cmd("new@example.com", "Password1!", "student"),
            default);

        await act.Should().ThrowAsync<DomainException>()
            .WithMessage("*student*");
    }

    [Fact]
    public async Task Handle_TutorRegistration_MissingTutorRole_ShouldThrowDomainException()
    {
        _userRepo.ExistsByEmailAsync(Arg.Any<string>(), default).Returns(false);
        _roleRepo.FindByNameAsync("tutor", default).Returns((Role?)null);
        _hasher.Hash(Arg.Any<string>()).Returns("hash");

        var act = async () => await CreateHandler().Handle(
            Cmd("tutor@example.com", "Password1!", "tutor"),
            default);

        await act.Should().ThrowAsync<DomainException>()
            .WithMessage("*tutor*");
    }
}
