using System;
using System.Threading;
using System.Threading.Tasks;

/// <summary>指数バックオフ + ジッターで非同期処理を再試行するユーティリティ。</summary>
public static class Retry
{
    public static async Task<T> RunAsync<T>(
        Func<int, CancellationToken, Task<T>> operation,
        int attempts = 3,
        TimeSpan? baseDelay = null,
        TimeSpan? maxDelay = null,
        Func<Exception, bool>? shouldRetry = null,
        CancellationToken cancellationToken = default)
    {
        if (attempts < 1) throw new ArgumentOutOfRangeException(nameof(attempts));
        var baseMs = (baseDelay ?? TimeSpan.FromMilliseconds(200)).TotalMilliseconds;
        var maxMs = (maxDelay ?? TimeSpan.FromSeconds(10)).TotalMilliseconds;

        for (var attempt = 0; ; attempt++)
        {
            try
            {
                return await operation(attempt, cancellationToken).ConfigureAwait(false);
            }
            catch (Exception ex) when (!(ex is OperationCanceledException) && attempt < attempts - 1 && (shouldRetry?.Invoke(ex) ?? true))
            {
                var delay = Math.Min(maxMs, baseMs * Math.Pow(2, attempt));
                delay *= 1 + (Random.Shared.NextDouble() * 0.2 - 0.1);
                await Task.Delay(TimeSpan.FromMilliseconds(Math.Max(0, delay)), cancellationToken).ConfigureAwait(false);
            }
        }
    }
}
