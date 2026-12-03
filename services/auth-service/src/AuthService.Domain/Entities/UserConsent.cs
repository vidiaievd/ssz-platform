using AuthService.Domain.Common;
using AuthService.Domain.Exceptions;

namespace AuthService.Domain.Entities;

/// <summary>What a consent row is about (plan 97, step 2).</summary>
public static class ConsentKinds
{
    public const string Terms   = "terms";
    public const string Privacy = "privacy";

    /// <summary>"I am 18 or older" — the age itself is never asked.</summary>
    public const string Age     = "age";

    /// <summary>The version an <see cref="Age"/> row carries: the threshold confirmed.</summary>
    public const string AgeThreshold = "18";
}

/// <summary>
/// One acceptance: which text, which version, when and from which client (plan 97, step 2). A new
/// version of a text is a new row; an old row is never changed.
/// </summary>
public sealed class UserConsent : Entity
{
    public const int MaxVersionLength = 32;

    private UserConsent() { }

    public Guid UserId { get; private set; }
    public string Kind { get; private set; } = default!;
    public string Version { get; private set; } = default!;
    public DateTimeOffset AcceptedAt { get; private set; }
    public string ClientType { get; private set; } = default!;

    internal static UserConsent Create(Guid userId, string kind, string version, string clientType, DateTimeOffset at)
    {
        if (string.IsNullOrWhiteSpace(version))
            throw new DomainException($"A '{kind}' consent needs the version accepted.", "CONSENT_VERSION_REQUIRED");

        return new UserConsent
        {
            UserId = userId,
            Kind = kind,
            Version = version.Trim(),
            AcceptedAt = at,
            ClientType = clientType,
            CreatedAt = at,
        };
    }
}
