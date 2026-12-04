namespace AuthService.Domain.Entities;

/// <summary>
/// Interface languages the platform writes letters in (plan 97, Р9). A user's locale is kept only
/// when it is one of these; the letters of anyone else are in English.
/// </summary>
public static class Locales
{
    public static readonly IReadOnlySet<string> Supported =
        new HashSet<string>(StringComparer.Ordinal) { "uk", "ru", "nb", "en" };

    /// <summary>
    /// The primary language subtag, lowercase (<c>nb-NO</c> → <c>nb</c>), when it is supported;
    /// null otherwise.
    /// </summary>
    public static string? Normalize(string? locale)
    {
        if (string.IsNullOrWhiteSpace(locale)) return null;
        var primary = locale.Trim().Split('-', '_')[0].ToLowerInvariant();
        return Supported.Contains(primary) ? primary : null;
    }

    /// <summary>
    /// The path prefix of a web link for this locale (<c>/ru</c>), or empty when the locale is not
    /// supported: a link in a letter opens the web page in the letter's language instead of the
    /// browser's (plan 91, 1.8-66). The web routes every page under one of the same four locales.
    /// </summary>
    public static string WebPathPrefix(string? locale) =>
        Normalize(locale) is { } primary ? "/" + primary : "";
}
