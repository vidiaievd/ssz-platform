using AuthService.Domain.Common;

namespace AuthService.Domain.Events;

/// <param name="Locale">The interface language at registration (plan 97, step 3); null when unknown.</param>
public sealed record UserRegisteredEvent(
    Guid UserId,
    string Email,
    IReadOnlyList<string> Roles,
    string? Locale = null
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

/// <summary>A role added after registration (plan 90, session 16 remark 2). Role names are lowercase.</summary>
public sealed record UserRoleAssignedEvent(
    Guid UserId,
    string Role
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

/// <summary>A role taken away (today only platform_admin, by revoking an administrator).</summary>
public sealed record UserRoleRemovedEvent(
    Guid UserId,
    string Role
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

public sealed record UserLoggedInEvent(
    Guid UserId,
    string Email,
    bool MfaUsed
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

public sealed record User2FAEnabledEvent(
    Guid UserId,
    string Email
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

public sealed record User2FADisabledEvent(
    Guid UserId,
    string Email
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

public sealed record UserLoggedOutEvent(
    Guid UserId,
    string Email
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

public sealed record PasswordResetRequestedEvent(
    Guid UserId,
    string Email,
    string ResetUrl,
    int ExpiresInMinutes
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

public sealed record PasswordChangedEvent(
    Guid UserId,
    string Email
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

/// <param name="Code">
/// The six-digit code for the letter (plan 97, step 4); null when the code store was unreachable —
/// the letter then carries the link alone.
/// </param>
/// <param name="CodeExpiresInMinutes">How long the code is good for; null with no code.</param>
/// <param name="Locale">The language to write the letter in; null → English.</param>
public sealed record EmailVerificationRequestedEvent(
    Guid UserId,
    string Email,
    string VerificationUrl,
    int ExpiresInMinutes,
    string? Code = null,
    int? CodeExpiresInMinutes = null,
    string? Locale = null
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

public sealed record EmailVerifiedEvent(
    Guid UserId,
    string Email
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

/// <summary>
/// The account is erased for good: every service drops what it holds about the user.
/// Published only after the grace period, never when the deletion is merely requested.
/// Carries the address because invitations elsewhere are keyed by it, and nobody can look
/// it up once auth has erased the row.
/// </summary>
public sealed record UserDeletedEvent(
    Guid UserId,
    string Email
) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

/// <summary>
/// An administrator changed something (plan 90). Published on <c>auth.events</c> with the routing
/// key <c>admin.action.performed</c>; every service that has admin routes publishes the same
/// payload, and analytics-service folds them into one journal.
/// </summary>
/// <param name="ActorId">Null when the change came from the command line.</param>
/// <param name="Action">Dotted, e.g. <c>admin.granted</c>.</param>
/// <param name="Before">Null when the object did not exist; camelCase keys.</param>
/// <param name="After">Null when the object no longer exists; camelCase keys.</param>
public sealed record AdminActionPerformedEvent(
    Guid? ActorId,
    string? ActorLevel,
    string Action,
    string TargetType,
    string TargetId,
    string? Reason,
    IReadOnlyDictionary<string, object?>? Before,
    IReadOnlyDictionary<string, object?>? After
) : IDomainEvent
{
    public const string ServiceName = "auth";

    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}

/// <summary>
/// <c>ops.user.erased</c> (plan 96, step 16): auth finished its share of the account's deletion — the user
/// row and what goes with it are gone. operations-service keeps the ledger of who confirmed. Raised after
/// the erase committed; <paramref name="Counts"/> are rows per table, zero entries left out.
/// </summary>
public sealed record UserErasedEvent(
    Guid UserId,
    IReadOnlyDictionary<string, int> Counts
) : IDomainEvent
{
    public const string ServiceName = "auth";

    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;

    /// <summary><c>erased</c> when any row went, else <c>nothing_to_erase</c>.</summary>
    public string Outcome => Counts.Values.Any(n => n > 0) ? "erased" : "nothing_to_erase";
}

/// <summary>
/// <c>ops.job.reported</c> (plan 96, step 17): one run of an auth job (<c>account_purge</c>) for the «Service»
/// page of the admin panel. <paramref name="Outcome"/> is <c>ok</c> / <c>failed</c> / <c>skipped</c>;
/// <paramref name="Quiet"/> = the run changed nothing. Payload as <c>OpsJobReportedPayload</c> of packages/contracts.
/// </summary>
public sealed record OpsJobReportedEvent(
    string Job,
    DateTimeOffset StartedAt,
    DateTimeOffset FinishedAt,
    string Outcome,
    bool Quiet,
    IReadOnlyDictionary<string, int> Summary,
    string? Error
) : IDomainEvent
{
    public const string ServiceName = "auth";

    public Guid EventId { get; } = Guid.NewGuid();
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
    public int Version => 1;
}
