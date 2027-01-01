using AuthService.Domain.Common;

namespace AuthService.Domain.Entities;

public sealed class RefreshToken : Entity
{
    private RefreshToken() { }

    public Guid UserId { get; private set; }
    public string TokenHash { get; private set; } = default!;

    public string FamilyId { get; private set; } = default!;
    public bool IsRevoked { get; private set; }
    public DateTimeOffset ExpiresAt { get; private set; }
    public DateTimeOffset? RevokedAt { get; private set; }
    public string? DeviceInfo { get; private set; }
    /// <summary>The kind of client the session was opened from (<see cref="ClientTypes"/>).</summary>
    public string ClientType { get; private set; } = ClientTypes.Web;
    /// <summary>
    /// The token this one was issued in exchange for; empty on the first of a session and on rows
    /// older than the column. Two tokens may name the same one (<see cref="User.RotateRefreshToken"/>).
    /// </summary>
    public Guid? ReplacedTokenId { get; private set; }

    public bool IsExpired => DateTimeOffset.UtcNow >= ExpiresAt;
    public bool IsActive => !IsRevoked && !IsExpired;

    public static RefreshToken Create(
        Guid userId,
        string tokenHash,
        string familyId,
        DateTimeOffset expiresAt,
        string? deviceInfo = null,
        string clientType = ClientTypes.Web,
        Guid? replacedTokenId = null) => new()
    {
        UserId = userId,
        TokenHash = tokenHash,
        FamilyId = familyId,
        ExpiresAt = expiresAt,
        DeviceInfo = deviceInfo,
        ClientType = ClientTypes.Normalize(clientType),
        ReplacedTokenId = replacedTokenId,
    };

    public void Revoke()
    {
        IsRevoked = true;
        RevokedAt = DateTimeOffset.UtcNow;
    }
}