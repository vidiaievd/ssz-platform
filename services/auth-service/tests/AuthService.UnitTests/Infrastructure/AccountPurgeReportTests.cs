using System.Text.Json;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Domain.Common;
using AuthService.Domain.Events;
using AuthService.Infrastructure.Jobs;
using AuthService.Infrastructure.Messaging;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using NSubstitute;
using NSubstitute.ExceptionExtensions;
using Xunit;

namespace AuthService.UnitTests.Infrastructure;

/// <summary>Plan 96, step 17: the account purge reports its runs to operations-service.</summary>
public sealed class AccountPurgeReportTests
{
    private static readonly JsonSerializerOptions Camel = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    private readonly IDomainEventPublisher _publisher = Substitute.For<IDomainEventPublisher>();

    private AccountPurgeService CreateService()
    {
        var provider = Substitute.For<IServiceProvider>();
        provider.GetService(typeof(IDomainEventPublisher)).Returns(_publisher);
        var scope = Substitute.For<IServiceScope>();
        scope.ServiceProvider.Returns(provider);
        var factory = Substitute.For<IServiceScopeFactory>();
        factory.CreateScope().Returns(scope);
        return new AccountPurgeService(
            factory,
            Options.Create(new AuthOptions()),
            NullLogger<AccountPurgeService>.Instance);
    }

    private static OpsJobReportedEvent Run(DateTimeOffset at, bool quiet, string outcome = "ok") =>
        new("account_purge", at, at, outcome, quiet, new Dictionary<string, int> { ["due"] = 0 }, null);

    [Fact]
    public void Envelope_CarriesTheContractPayload()
    {
        var at = new DateTimeOffset(2026, 12, 3, 12, 0, 0, TimeSpan.Zero);
        IDomainEvent evt = new OpsJobReportedEvent(
            "account_purge", at, at.AddSeconds(2), "failed", false,
            new Dictionary<string, int> { ["due"] = 2, ["erased"] = 1, ["failed"] = 1 }, "1 account(s) left");

        var payload = JsonSerializer.SerializeToElement(EventEnvelope.Wrap(evt, "ops.job.reported"), Camel)
            .GetProperty("payload");

        payload.GetProperty("service").GetString().Should().Be("auth");
        payload.GetProperty("job").GetString().Should().Be("account_purge");
        payload.GetProperty("runId").GetGuid().Should().Be(evt.EventId);
        payload.GetProperty("trigger").GetString().Should().Be("timer");
        payload.GetProperty("outcome").GetString().Should().Be("failed");
        payload.GetProperty("quiet").GetBoolean().Should().BeFalse();
        payload.GetProperty("summary").GetProperty("erased").GetInt32().Should().Be(1);
        payload.GetProperty("error").GetString().Should().Be("1 account(s) left");
        payload.GetProperty("finishedAt").GetDateTimeOffset().Should().Be(at.AddSeconds(2));
    }

    [Fact]
    public async Task QuietRuns_AreSentAtMostHourly_OthersAlways()
    {
        var service = CreateService();
        var t0 = new DateTimeOffset(2026, 12, 3, 12, 0, 0, TimeSpan.Zero);

        await service.ReportAsync(Run(t0, quiet: true), default);
        await service.ReportAsync(Run(t0.AddMinutes(10), quiet: true), default);
        await service.ReportAsync(Run(t0.AddMinutes(20), quiet: false), default);
        await service.ReportAsync(Run(t0.AddMinutes(90), quiet: true), default);

        await _publisher.Received(3).PublishAsync(Arg.Any<IDomainEvent>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task AFailedReport_NeverThrows()
    {
        _publisher.PublishAsync(Arg.Any<IDomainEvent>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new InvalidOperationException("broker down"));

        var act = async () => await CreateService().ReportAsync(Run(DateTimeOffset.UtcNow, quiet: false), default);

        await act.Should().NotThrowAsync();
    }
}
