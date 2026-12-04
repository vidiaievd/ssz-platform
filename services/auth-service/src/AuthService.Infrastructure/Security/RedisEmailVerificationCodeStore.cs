using System.Security.Cryptography;
using System.Text;
using AuthService.Application.Interfaces;
using AuthService.Application.Options;
using AuthService.Domain.Exceptions;
using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace AuthService.Infrastructure.Security;

/// <summary>
/// Codes of verification letters in Redis (plan 97, step 4). Key <c>email-verify:code:{userId}</c>
/// is a hash of <c>hash</c> (HMAC-SHA256 of the user id and the code, keyed by the MFA challenge
/// secret — the code itself is never stored) and <c>attempts</c>; it expires with the code. The pause
/// between letters is <c>email-verify:cooldown:{userId}</c>.
/// </summary>
public sealed class RedisEmailVerificationCodeStore(
    IConnectionMultiplexer redis,
    IOptions<AuthOptions> options) : IEmailVerificationCodeStore
{
    private readonly IDatabase _db = redis.GetDatabase();
    private readonly byte[] _key = Encoding.UTF8.GetBytes(options.Value.MfaChallengeSecret ?? string.Empty);

    // Replaces the account's code and resets its tries.
    private const string SaveScript = """
        redis.call('DEL', KEYS[1])
        redis.call('HSET', KEYS[1], 'hash', ARGV[1], 'attempts', 0)
        redis.call('PEXPIRE', KEYS[1], ARGV[2])
        return 1
        """;

    // { outcome, attemptsLeft }: 0 missing, 1 accepted, 2 wrong, 3 exhausted.
    private const string CheckScript = """
        local stored = redis.call('HGET', KEYS[1], 'hash')
        if not stored then return {0, 0} end
        if stored == ARGV[1] then
          redis.call('DEL', KEYS[1])
          return {1, 0}
        end
        local tries = redis.call('HINCRBY', KEYS[1], 'attempts', 1)
        local left = tonumber(ARGV[2]) - tries
        if left <= 0 then
          redis.call('DEL', KEYS[1])
          return {3, 0}
        end
        return {2, left}
        """;

    public Task<bool> TryStartResendCooldownAsync(Guid userId, TimeSpan cooldown, CancellationToken ct = default) =>
        Guard(() => _db.StringSetAsync(CooldownKey(userId), "1", cooldown, When.NotExists));

    public Task SaveAsync(Guid userId, string code, TimeSpan lifetime, CancellationToken ct = default) =>
        Guard(() => _db.ScriptEvaluateAsync(
            SaveScript,
            [CodeKey(userId)],
            [Hash(userId, code), (long)lifetime.TotalMilliseconds]));

    public async Task<EmailCodeCheck> CheckAsync(Guid userId, string code, int maxAttempts, CancellationToken ct = default)
    {
        var result = (RedisResult[])(await Guard(() => _db.ScriptEvaluateAsync(
            CheckScript,
            [CodeKey(userId)],
            [Hash(userId, code), maxAttempts])))!;

        return (int)result[0] switch
        {
            1 => new EmailCodeCheck(EmailCodeOutcome.Accepted),
            2 => new EmailCodeCheck(EmailCodeOutcome.Wrong, (int)result[1]),
            3 => new EmailCodeCheck(EmailCodeOutcome.Exhausted),
            _ => new EmailCodeCheck(EmailCodeOutcome.Missing),
        };
    }

    private string Hash(Guid userId, string code) =>
        Convert.ToHexString(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes($"{userId}:{code}")));

    private static string CodeKey(Guid userId) => $"email-verify:code:{userId}";
    private static string CooldownKey(Guid userId) => $"email-verify:cooldown:{userId}";

    private static async Task<T> Guard<T>(Func<Task<T>> call)
    {
        try
        {
            return await call();
        }
        catch (Exception ex) when (ex is RedisException or RedisTimeoutException or RedisConnectionException)
        {
            throw new VerificationCodeStoreUnavailableException();
        }
    }
}
