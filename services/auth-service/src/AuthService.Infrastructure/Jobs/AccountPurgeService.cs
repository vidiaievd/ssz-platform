using AuthService.Application.Commands;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Domain.Common;
using AuthService.Domain.Events;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace AuthService.Infrastructure.Jobs;

/// <summary>
/// Erases accounts whose deletion grace period is over: on start, then every
/// <see cref="AuthOptions.AccountPurgeInterval"/>. Each account runs in its own scope, so one
/// that fails (its event did not publish, the delete hit an error) stays for the next run
/// without holding up the rest.
/// Each run is reported as <c>auth.account_purge</c> (plan 96, step 17): a run with nothing due at most
/// once an hour, a run that erased or failed always; a failed report is only logged.
/// </summary>
public sealed class AccountPurgeService(
    IServiceScopeFactory scopeFactory,
    IOptions<AuthOptions> authOptions,
    ILogger<AccountPurgeService> logger)
    : BackgroundService
{
    /// <summary>A quiet run is reported at most this often (OPS_QUIET_REPORT_INTERVAL_MS of the contract).</summary>
    private static readonly TimeSpan QuietReportInterval = TimeSpan.FromHours(1);

    private DateTimeOffset? _lastReportAt;

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(authOptions.Value.AccountPurgeInterval);
        do
        {
            var startedAt = DateTimeOffset.UtcNow;
            try
            {
                var run = await PurgeDueAsync(ct);
                await ReportAsync(new OpsJobReportedEvent(
                    "account_purge",
                    startedAt,
                    DateTimeOffset.UtcNow,
                    run.Failed > 0 ? "failed" : "ok",
                    run.Erased + run.Failed == 0,
                    new Dictionary<string, int>
                    {
                        ["due"] = run.Due,
                        ["erased"] = run.Erased,
                        ["failed"] = run.Failed,
                    },
                    run.Failed > 0 ? $"{run.Failed} account(s) left for the next run" : null), ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Account purge run failed — retrying at the next interval");
                await ReportAsync(new OpsJobReportedEvent(
                    "account_purge", startedAt, DateTimeOffset.UtcNow, "failed", false,
                    new Dictionary<string, int>(), FirstLine(ex.Message)), ct);
            }
        }
        while (await timer.WaitForNextTickAsync(ct));
    }

    /// <summary>One run's counts: accounts due, erased, and those left for the next run.</summary>
    public readonly record struct PurgeRun(int Due, int Erased, int Failed);

    private async Task<PurgeRun> PurgeDueAsync(CancellationToken ct)
    {
        List<Guid> due;
        using (var scope = scopeFactory.CreateScope())
        {
            var mediator = scope.ServiceProvider.GetRequiredService<ISender>();
            due = await mediator.Send(new ListAccountsDueForPurgeQuery(), ct);
        }

        var erased = 0;
        var failed = 0;
        foreach (var userId in due)
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var mediator = scope.ServiceProvider.GetRequiredService<ISender>();
                if (await mediator.Send(new PurgeAccountCommand(userId), ct))
                {
                    erased++;
                    logger.LogInformation("Account {UserId} erased after its deletion grace period", userId);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                failed++;
                logger.LogError(ex, "Failed to erase account {UserId} — left for the next run", userId);
            }
        }
        return new PurgeRun(due.Count, erased, failed);
    }

    /// <summary>Publishes the report unless it is a quiet run within the hour; never throws.</summary>
    public async Task ReportAsync(OpsJobReportedEvent report, CancellationToken ct)
    {
        if (report.Quiet && _lastReportAt is { } last && report.FinishedAt - last < QuietReportInterval)
            return;
        try
        {
            using var scope = scopeFactory.CreateScope();
            var publisher = scope.ServiceProvider.GetRequiredService<IDomainEventPublisher>();
            await publisher.PublishAsync<IDomainEvent>(report, ct);
            _lastReportAt = report.FinishedAt;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Job report account_purge not sent");
        }
    }

    private static string FirstLine(string message)
    {
        var line = message.Split('\n')[0];
        return line.Length > 300 ? line[..300] : line;
    }
}
