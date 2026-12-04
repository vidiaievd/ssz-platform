using System.Text.Json;
using AuthService.Application.Commands;
using AuthService.Application.DTOs;
using AuthService.Application.Interfaces;
using AuthService.Infrastructure.Persistence.Repositories;
using FluentAssertions;
using NSubstitute;
using Xunit;

namespace AuthService.UnitTests.Application;

/// <summary>Plan 96, step 14: auth's section of the user's data export.</summary>
public sealed class UserDataExportTests
{
    private static readonly DateTimeOffset At = new(2026, 11, 1, 10, 0, 0, TimeSpan.Zero);
    private readonly IUserDataExportReader _reader = Substitute.For<IUserDataExportReader>();

    private ExportUserDataQueryHandler Handler() => new(_reader);

    private static UserDataExportAccount Account() =>
        new("ola@example.com", true, true, At, null, At, 0, null, false, null, null, null, "nb");

    [Fact]
    public async Task UnknownAccount_AnswersEmptySections()
    {
        var userId = Guid.NewGuid();
        _reader.ReadAsync(userId, Arg.Any<CancellationToken>()).Returns((UserDataExportRecord?)null);

        var section = await Handler().Handle(new ExportUserDataQuery(userId), default);

        section.Service.Should().Be("auth");
        section.FormatVersion.Should().Be(1);
        section.UserId.Should().Be(userId.ToString());
        section.Sections.Keys.Should().BeEquivalentTo("account", "roles", "sessions", "backupCodes", "adminLevel", "consents");
        section.Sections.Values.Should().OnlyContain(rows => rows.Count == 0);
        section.Assets.Should().BeEmpty();
    }

    [Fact]
    public async Task Account_GoesIntoItsSections()
    {
        var userId = Guid.NewGuid();
        _reader.ReadAsync(userId, Arg.Any<CancellationToken>()).Returns(new UserDataExportRecord(
            Account(),
            [new UserDataExportRole("student", At)],
            [new UserDataExportSession("mobile", "SM-A266B", At, At.AddDays(1), At.AddDays(30), null)],
            [new UserDataExportBackupCode(At, true, At.AddDays(2)), new UserDataExportBackupCode(At, false, null)],
            null,
            [new UserDataExportConsent("terms", "2026-12-01", At, "mobile"),
             new UserDataExportConsent("privacy", "2026-12-01", At, "mobile"),
             new UserDataExportConsent("age", "18", At, "mobile")]));

        var section = await Handler().Handle(new ExportUserDataQuery(userId), default);

        section.Sections["account"].Should().ContainSingle().Which.Should().Be(Account());
        section.Sections["roles"].Should().ContainSingle();
        section.Sections["sessions"].Should().ContainSingle();
        section.Sections["backupCodes"].Should().HaveCount(2);
        section.Sections["adminLevel"].Should().BeEmpty();
        section.Sections["consents"].Should().HaveCount(3);
    }

    [Fact]
    public async Task Answer_CarriesNoSecretOrBlockReason()
    {
        var userId = Guid.NewGuid();
        _reader.ReadAsync(userId, Arg.Any<CancellationToken>()).Returns(new UserDataExportRecord(
            Account(), [], [], [new UserDataExportBackupCode(At, false, null)],
            new UserDataExportAdminLevel("support", At), []));

        var section = await Handler().Handle(new ExportUserDataQuery(userId), default);
        var json = JsonSerializer.Serialize(section, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        // Rows typed as object still serialise by their runtime type.
        json.Should().Contain("\"email\":\"ola@example.com\"").And.Contain("\"level\":\"support\"");
        foreach (var hidden in new[] { "passwordHash", "totpSecret", "codeHash", "tokenHash", "familyId", "blockReason", "blockedBy", "grantedBy" })
            json.Should().NotContainEquivalentOf(hidden);
    }

    [Fact]
    public void Sessions_OneRowPerFamily_OpenedByTheFirstToken_StateOfTheNewest()
    {
        var sessions = UserDataExportReader.ToSessions(
        [
            new("fam-a", "web", "Firefox", At, At.AddDays(7), At.AddDays(1)),
            new("fam-a", "web", "Firefox", At.AddDays(1), At.AddDays(8), null),
            new("fam-b", "mobile", "SM-A266B", At.AddDays(3), At.AddDays(33), At.AddDays(4)),
        ]);

        sessions.Should().Equal(
            new UserDataExportSession("web", "Firefox", At, At.AddDays(1), At.AddDays(8), null),
            new UserDataExportSession("mobile", "SM-A266B", At.AddDays(3), At.AddDays(3), At.AddDays(33), At.AddDays(4)));
    }
}
