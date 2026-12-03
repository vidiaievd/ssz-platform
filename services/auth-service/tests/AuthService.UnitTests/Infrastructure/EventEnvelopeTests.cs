using System.Text.Json;
using AuthService.Domain.Common;
using AuthService.Domain.Events;
using AuthService.Infrastructure.Messaging;
using FluentAssertions;
using Xunit;

namespace AuthService.UnitTests.Infrastructure;

/// <summary>
/// The payload is picked per event type; an event without a mapping leaves the envelope empty and
/// its consumers drop it (found live with the role events, plan 90 session 17).
/// </summary>
public sealed class EventEnvelopeTests
{
    private static readonly JsonSerializerOptions Camel = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    [Fact]
    public void RoleEvents_CarryUserIdAndRole_EvenWhenPublishedAsTheInterface()
    {
        IDomainEvent assigned = new UserRoleAssignedEvent(Guid.NewGuid(), "student");
        IDomainEvent removed = new UserRoleRemovedEvent(Guid.NewGuid(), "platform_admin");

        foreach (var (evt, role) in new[] { (assigned, "student"), (removed, "platform_admin") })
        {
            var json = JsonSerializer.SerializeToElement(EventEnvelope.Wrap(evt, "k"), Camel);
            var payload = json.GetProperty("payload");
            payload.GetProperty("role").GetString().Should().Be(role);
            payload.GetProperty("userId").GetGuid().Should().NotBeEmpty();
        }
    }

    [Fact]
    public void VerificationLetter_CarriesCodeAndLocale_AndRegistrationItsLocale()
    {
        IDomainEvent letter = new EmailVerificationRequestedEvent(
            Guid.NewGuid(), "ola@example.com", "https://app/verify-email?token=t", 1440, "042917", 30, "ru");
        IDomainEvent registered = new UserRegisteredEvent(Guid.NewGuid(), "ola@example.com", ["student"], "nb");

        var letterJson = JsonSerializer.SerializeToElement(EventEnvelope.Wrap(letter, "k"), Camel);
        var payload = letterJson.GetProperty("payload");
        payload.GetProperty("code").GetString().Should().Be("042917");
        payload.GetProperty("codeExpiresInMinutes").GetInt32().Should().Be(30);
        payload.GetProperty("locale").GetString().Should().Be("ru");
        payload.GetProperty("verificationUrl").GetString().Should().EndWith("token=t");

        JsonSerializer.SerializeToElement(EventEnvelope.Wrap(registered, "k"), Camel)
            .GetProperty("payload").GetProperty("locale").GetString().Should().Be("nb");
    }

    [Fact]
    public void ErasureReport_HasTheContractShape_TableNamesKeptAndZerosDropped()
    {
        var userId = Guid.NewGuid();
        IDomainEvent evt = new UserErasedEvent(userId, new Dictionary<string, int>
        {
            ["users"] = 1,
            ["refresh_tokens"] = 3,
            ["backup_codes"] = 0,
        });

        var json = JsonSerializer.SerializeToElement(EventEnvelope.Wrap(evt, "ops.user.erased"), Camel);
        var payload = json.GetProperty("payload");

        payload.GetProperty("service").GetString().Should().Be("auth");
        payload.GetProperty("userId").GetGuid().Should().Be(userId);
        payload.GetProperty("outcome").GetString().Should().Be("erased");
        payload.GetProperty("erasedAt").GetDateTimeOffset().Should().Be(evt.OccurredAt);
        var counts = payload.GetProperty("counts");
        counts.GetProperty("users").GetInt32().Should().Be(1);
        counts.GetProperty("refresh_tokens").GetInt32().Should().Be(3);
        counts.TryGetProperty("backup_codes", out _).Should().BeFalse();
    }

    [Fact]
    public void ErasureReport_WithNothingLeft_SaysSo()
    {
        new UserErasedEvent(Guid.NewGuid(), new Dictionary<string, int> { ["users"] = 0 })
            .Outcome.Should().Be("nothing_to_erase");
    }
}
