using System;
using System.Diagnostics;

/// <summary>トークンバケット方式のレートリミッター（スレッドセーフ）。</summary>
public sealed class TokenBucket
{
    private readonly double _ratePerSecond;
    private readonly double _capacity;
    private readonly object _gate = new();
    private double _tokens;
    private long _updatedTicks;

    public TokenBucket(double ratePerSecond, double capacity)
    {
        if (ratePerSecond <= 0 || capacity <= 0) throw new ArgumentOutOfRangeException(nameof(ratePerSecond));
        _ratePerSecond = ratePerSecond;
        _capacity = capacity;
        _tokens = capacity;
        _updatedTicks = Stopwatch.GetTimestamp();
    }

    /// <summary>n 個のトークンを消費できれば true。足りなければ消費しない。</summary>
    public bool TryAcquire(double n = 1)
    {
        lock (_gate)
        {
            var now = Stopwatch.GetTimestamp();
            _tokens = Math.Min(_capacity, _tokens + Stopwatch.GetElapsedTime(_updatedTicks, now).TotalSeconds * _ratePerSecond);
            _updatedTicks = now;
            if (_tokens < n) return false;
            _tokens -= n;
            return true;
        }
    }
}
