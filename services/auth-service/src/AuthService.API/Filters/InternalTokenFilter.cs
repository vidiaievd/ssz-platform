using System.Security.Cryptography;
using System.Text;
using AuthService.Application.Options;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Options;

namespace AuthService.API.Filters;

/// <summary>
/// Gates service-to-service routes (plan 96, step 14): the request must carry the shared token in
/// <c>x-internal-token</c>, as every internal client on the platform sends it. Not a JWT — the caller is
/// a service, not a user. No token configured = every such route refuses.
/// </summary>
public sealed class InternalTokenFilter(IOptions<InternalAuthOptions> options) : IAuthorizationFilter
{
    public const string HeaderName = "x-internal-token";

    public void OnAuthorization(AuthorizationFilterContext context)
    {
        var expected = options.Value.Token;
        var sent = context.HttpContext.Request.Headers[HeaderName].ToString();

        if (string.IsNullOrEmpty(expected) || string.IsNullOrEmpty(sent) || !SameToken(sent, expected))
        {
            context.Result = new UnauthorizedObjectResult(new
            {
                code = "INVALID_INTERNAL_TOKEN",
                message = $"Invalid or missing {HeaderName}",
            });
        }
    }

    private static bool SameToken(string sent, string expected) =>
        CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(sent), Encoding.UTF8.GetBytes(expected));
}
