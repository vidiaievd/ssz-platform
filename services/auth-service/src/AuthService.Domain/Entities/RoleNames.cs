namespace AuthService.Domain.Entities;

public static class RoleNames
{
    public const string Student         = "student";
    public const string Tutor           = "tutor";
    public const string Teacher         = "teacher";
    public const string SchoolAdmin     = "school_admin";
    public const string PlatformAdmin   = "platform_admin";
    public const string ManagerPlatform = "manager_platform";
    public const string Premium         = "premium";

    /// <summary>
    /// Roles a user may give themselves — at public registration and through <c>POST auth/roles</c>.
    /// <see cref="Teacher"/> is not one (plan 97, step 1): a school makes a teacher when its
    /// invitation is accepted (organization's <c>user.platform.role.assigned</c>).
    /// </summary>
    public static readonly IReadOnlySet<string> SelfAssignable =
        new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            Student,
            Tutor,
            SchoolAdmin,
        };
}
