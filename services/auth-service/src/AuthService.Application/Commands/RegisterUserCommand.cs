using AuthService.Application.DTOs;
using AuthService.Application.Interfaces;
using AuthService.Domain.Entities;
using AuthService.Domain.Events;
using AuthService.Domain.Exceptions;
using MediatR;
using Microsoft.Extensions.DependencyInjection;

namespace AuthService.Application.Commands;

/// <param name="Role">`student`, `tutor` or `school_admin` (plan 97, step 1).</param>
/// <param name="Locale">Interface language at registration; kept only when supported (plan 97, step 3).</param>
/// <param name="ClientType">`web` or `mobile`; the app registers students only.</param>
/// <param name="Consent">Versions of the terms and the privacy policy accepted (plan 97, step 2).</param>
/// <param name="AgeConfirmed">The user confirmed being 18 or older.</param>
public sealed record RegisterUserCommand(
    string Email,
    string Password,
    string Role = "student",
    string? Locale = null,
    string? ClientType = null,
    RegistrationConsent? Consent = null,
    bool AgeConfirmed = false) : IRequest<RegisterResponse>;

public sealed class RegisterUserCommandHandler(
    IUserRepository userRepository,
    IRoleRepository roleRepository,
    IPasswordHasher passwordHasher,
    IDomainEventPublisher eventPublisher,
    IUnitOfWork unitOfWork,
    IServiceScopeFactory scopeFactory)
    : IRequestHandler<RegisterUserCommand, RegisterResponse>
{
    public async Task<RegisterResponse> Handle(
        RegisterUserCommand command,
        CancellationToken ct)
    {
        var email = command.Email.Trim().ToLowerInvariant();
        var requestedRole = command.Role.Trim().ToLowerInvariant();
        var clientType = ClientTypes.Normalize(command.ClientType);

        // Plan 97, step 1: a teacher is made by a school's accepted invitation, never by asking;
        // the app registers students only, the admin panel no one.
        if (!RoleNames.SelfAssignable.Contains(requestedRole))
            throw RegistrationRoleRefusedException.NotSelfAssignable(requestedRole);
        if (clientType == ClientTypes.Admin
            || (clientType == ClientTypes.Mobile && requestedRole != RoleNames.Student))
            throw RegistrationRoleRefusedException.NotForClient(requestedRole, clientType);

        // The validator has made sure of both; checked again so no account is ever made without them.
        if (command.Consent is null || !command.AgeConfirmed)
            throw new DomainException("Consent and the age confirmation are required.", "CONSENT_REQUIRED");

        if (await userRepository.ExistsByEmailAsync(email, ct))
            throw new UserAlreadyExistsException();

        var passwordHash = passwordHasher.Hash(command.Password);
        var roleNames = new[] { requestedRole };

        var eventRoles = roleNames
            .Select(r => r.ToLowerInvariant())
            .ToArray()
            .AsReadOnly() as IReadOnlyList<string>;

        var user = User.Create(email, passwordHash, eventRoles!, command.Locale);

        // Saved with the account, in the same transaction (plan 97, step 2).
        user.AcceptRegistrationConsents(
            command.Consent.TermsVersion, command.Consent.PrivacyVersion, clientType);

        foreach (var roleName in roleNames)
        {
            var role = await roleRepository.FindByNameAsync(roleName, ct)
                ?? throw new DomainException(
                    $"Role '{roleName}' not found.",
                    "ROLE_NOT_FOUND");
            user.AssignRole(role);
        }

        userRepository.Add(user);
        await unitOfWork.SaveChangesAsync(ct);

        // Publishing is best-effort: user is already persisted.
        // A transient broker failure must not roll back a successful registration.
        // The publisher already logs the error before rethrowing.
        // TODO: replace with outbox pattern for guaranteed delivery.
        try
        {
            // The roles of a new account travel in user.registered; the per-role events of the
            // same assignments would only repeat them.
            foreach (var domainEvent in user.DomainEvents.Where(e => e is not UserRoleAssignedEvent))
                await eventPublisher.PublishAsync(domainEvent, ct);
        }
        catch
        {
            // swallow — error already logged by RabbitMqEventPublisher
        }
        finally
        {
            user.ClearDomainEvents();
        }

        // Fire-and-forget in a new DI scope so that the HTTP request scope disposal
        // does not cause ObjectDisposedException on repository/mediator dependencies.
        var userId = user.Id;
        var registrationRole = requestedRole;
        var fromApp = clientType == ClientTypes.Mobile;
        _ = Task.Run(async () =>
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            var sender = scope.ServiceProvider.GetRequiredService<ISender>();
            await sender.Send(new RequestEmailVerificationCommand(userId, registrationRole, fromApp));
        });

        return new RegisterResponse(user.Id, user.Email);
    }
}
