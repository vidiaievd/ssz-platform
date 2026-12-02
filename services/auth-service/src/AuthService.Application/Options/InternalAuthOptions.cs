namespace AuthService.Application.Options;

/// <summary>
/// The shared token other services send in <c>x-internal-token</c> on service-to-service routes
/// (plan 96, step 14 — the first such route here). Env <c>InternalAuth__Token</c>, set from the
/// platform's <c>INTERNAL_SERVICE_TOKEN</c>. Empty = every internal route answers 401.
/// </summary>
public sealed class InternalAuthOptions
{
    public const string SectionName = "InternalAuth";

    public string Token { get; set; } = "";
}
