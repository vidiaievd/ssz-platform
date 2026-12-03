using AuthService.Application.Interfaces;
using AuthService.Domain.Common;
using AuthService.Domain.Events;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RabbitMQ.Client;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace AuthService.Infrastructure.Messaging;

public sealed class RabbitMqOptions
{
    public const string SectionName = "RabbitMq";
    public string Host { get; set; } = "localhost";
    public int Port { get; set; } = 5672;
    public string Username { get; set; } = "guest";
    public string Password { get; set; } = "guest";
    public string VirtualHost { get; set; } = "/";
}

public sealed class RabbitMqEventPublisher : IDomainEventPublisher, IDisposable
{
    private readonly IConnection _connection;
    private readonly IModel _channel;
    private readonly ILogger<RabbitMqEventPublisher> _logger;
    private readonly object _publishLock = new();
    private const string ExchangeName = "auth.events";
    private static readonly TimeSpan ConfirmTimeout = TimeSpan.FromSeconds(5);

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Converters = { new JsonStringEnumConverter() },
    };

    public RabbitMqEventPublisher(
        IOptions<RabbitMqOptions> opts,
        ILogger<RabbitMqEventPublisher> logger)
    {
        _logger = logger;

        var factory = new ConnectionFactory
        {
            HostName = opts.Value.Host,
            Port = opts.Value.Port,
            UserName = opts.Value.Username,
            Password = opts.Value.Password,
            VirtualHost = opts.Value.VirtualHost,
            AutomaticRecoveryEnabled = true,
            NetworkRecoveryInterval = TimeSpan.FromSeconds(10),
        };

        _connection = factory.CreateConnection();
        _channel = _connection.CreateModel();

        // Declare exchange — idempotent, safe to call on every startup
        _channel.ExchangeDeclare(
            exchange: ExchangeName,
            type: ExchangeType.Topic,
            durable: true,
            autoDelete: false);

        // Publisher confirms: a publish returns only once the broker has the message, so a
        // caller that must not lose an event (the account purge) learns about a failure.
        _channel.ConfirmSelect();
    }

    public async Task PublishAsync<TEvent>(
        TEvent domainEvent,
        CancellationToken ct = default)
        where TEvent : IDomainEvent
    {
        var routingKey = GetRoutingKey(domainEvent);
        if (routingKey is null)
        {
            _logger.LogDebug(
                "No routing key registered for event type {EventType}. Skipping.",
                typeof(TEvent).Name);
            return;
        }

        var envelope = EventEnvelope.Wrap(domainEvent, routingKey);
        var body = Encoding.UTF8.GetBytes(
            JsonSerializer.Serialize(envelope, JsonOptions));

        var props = _channel.CreateBasicProperties();
        props.ContentType = "application/json";
        props.DeliveryMode = 2; // persistent — survives broker restart
        props.MessageId = domainEvent.EventId.ToString();
        props.Timestamp = new AmqpTimestamp(
            domainEvent.OccurredAt.ToUnixTimeSeconds());
        props.Headers = new Dictionary<string, object>
        {
            ["event-type"] = typeof(TEvent).Name,
            ["event-version"] = domainEvent.Version,
            ["source"] = "auth-service",
        };

        try
        {
            // One channel is shared by every request and is not thread-safe; the lock also
            // keeps a confirm wait from covering another caller's message.
            lock (_publishLock)
            {
                _channel.BasicPublish(
                    exchange: ExchangeName,
                    routingKey: routingKey,
                    basicProperties: props,
                    body: body);

                if (!_channel.WaitForConfirms(ConfirmTimeout))
                    throw new InvalidOperationException(
                        $"The broker did not confirm {routingKey} within {ConfirmTimeout.TotalSeconds} s.");
            }

            _logger.LogInformation(
                "Published {EventType} with id {EventId} to {RoutingKey}",
                typeof(TEvent).Name,
                domainEvent.EventId,
                routingKey);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex,
                "Failed to publish {EventType} with id {EventId}",
                typeof(TEvent).Name,
                domainEvent.EventId);
            throw;
        }

        await Task.CompletedTask;
    }

    // Maps domain event types to RabbitMQ routing keys
    private static string? GetRoutingKey(IDomainEvent domainEvent) => domainEvent switch
    {
        UserRegisteredEvent => "auth.user.registered",
        UserLoggedInEvent => "auth.user.login",
        UserRoleAssignedEvent => "auth.user.role_assigned",
        UserRoleRemovedEvent => "auth.user.role_removed",
        User2FAEnabledEvent => "auth.user.2fa_enabled",
        User2FADisabledEvent => "auth.user.2fa_disabled",
        UserLoggedOutEvent => "auth.user.logout",
        PasswordResetRequestedEvent => "auth.password_reset_requested",
        PasswordChangedEvent => "auth.password_changed",
        EmailVerificationRequestedEvent => "auth.email_verification_requested",
        EmailVerifiedEvent => "auth.email_verified",
        UserDeletedEvent => "auth.user.deleted",
        // Not `auth.`-prefixed: every service publishes this one event under the same key.
        AdminActionPerformedEvent => "admin.action.performed",
        // Plan 96, step 16: every service reports its erasure under this one key, on its own exchange.
        UserErasedEvent => "ops.user.erased",
        OpsJobReportedEvent => "ops.job.reported",
        _ => null,
    };

    public void Dispose()
    {
        _channel.Dispose();
        _connection.Dispose();
    }
}

// Versioned envelope — safe for external consumers
// Payload contains only public-safe fields — never internal IDs or secrets
public sealed record EventEnvelope
{
    public Guid EventId { get; init; }
    public string EventType { get; init; } = default!;
    public string RoutingKey { get; init; } = default!;
    public DateTimeOffset OccurredAt { get; init; }
    public int Version { get; init; }
    public string Source { get; init; } = "auth-service";
    public object Payload { get; init; } = default!;

    public static EventEnvelope Wrap<TEvent>(TEvent domainEvent, string routingKey)
        where TEvent : IDomainEvent => new()
        {
            EventId = domainEvent.EventId,
            EventType = typeof(TEvent).Name,
            RoutingKey = routingKey,
            OccurredAt = domainEvent.OccurredAt,
            Version = domainEvent.Version,
            Payload = MapPayload(domainEvent),
        };

    // Each event type exposes only what consumers need
    private static object MapPayload(IDomainEvent e) => e switch
    {
        UserRegisteredEvent ev => new { ev.UserId, ev.Email, ev.Roles, ev.Locale },
        UserLoggedInEvent ev => new { ev.UserId, ev.MfaUsed },
        UserRoleAssignedEvent ev => new { ev.UserId, ev.Role },
        UserRoleRemovedEvent ev => new { ev.UserId, ev.Role },
        User2FAEnabledEvent ev => new { ev.UserId },
        User2FADisabledEvent ev => new { ev.UserId },
        UserLoggedOutEvent ev => new { ev.UserId },
        PasswordResetRequestedEvent ev => new
        {
            ev.UserId, ev.Email, ev.ResetUrl, ev.ExpiresInMinutes,
        },
        PasswordChangedEvent ev => new { ev.UserId, ev.Email },
        EmailVerificationRequestedEvent ev => new
        {
            ev.UserId, ev.Email, ev.VerificationUrl, ev.ExpiresInMinutes,
            ev.Code, ev.CodeExpiresInMinutes, ev.Locale,
        },
        EmailVerifiedEvent ev => new { ev.UserId, ev.Email },
        // The address goes along: by the time this is read it is already gone from auth.
        UserDeletedEvent ev => new { ev.UserId, ev.Email },
        AdminActionPerformedEvent ev => new
        {
            service = AdminActionPerformedEvent.ServiceName,
            ev.ActorId, ev.ActorLevel, ev.Action, ev.TargetType, ev.TargetId, ev.Reason, ev.Before, ev.After,
        },
        // `UserErasedPayload` of packages/contracts; table names in Counts are kept as written.
        UserErasedEvent ev => new
        {
            service = UserErasedEvent.ServiceName,
            ev.UserId,
            erasedAt = ev.OccurredAt,
            outcome = ev.Outcome,
            counts = ev.Counts.Where(kv => kv.Value > 0).ToDictionary(kv => kv.Key, kv => kv.Value),
        },
        // `OpsJobReportedPayload` of packages/contracts; the run id is the event's own id.
        OpsJobReportedEvent ev => new
        {
            service = OpsJobReportedEvent.ServiceName,
            job = ev.Job,
            runId = ev.EventId,
            trigger = "timer",
            startedAt = ev.StartedAt,
            finishedAt = ev.FinishedAt,
            outcome = ev.Outcome,
            quiet = ev.Quiet,
            summary = ev.Summary,
            error = ev.Error,
        },
        _ => new { },
    };
}