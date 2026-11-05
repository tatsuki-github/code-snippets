/** トークンバケット方式のレートリミッター（スレッドセーフ）。 */
public final class TokenBucket {
    private final double ratePerSecond;
    private final double capacity;
    private double tokens;
    private long updatedNanos;

    public TokenBucket(double ratePerSecond, double capacity) {
        if (ratePerSecond <= 0 || capacity <= 0) throw new IllegalArgumentException("rate and capacity must be positive");
        this.ratePerSecond = ratePerSecond;
        this.capacity = capacity;
        this.tokens = capacity;
        this.updatedNanos = System.nanoTime();
    }

    public synchronized boolean tryAcquire() {
        return tryAcquire(1);
    }

    /** n 個のトークンを消費できれば true。足りなければ消費しない。 */
    public synchronized boolean tryAcquire(double n) {
        long now = System.nanoTime();
        tokens = Math.min(capacity, tokens + (now - updatedNanos) / 1_000_000_000.0 * ratePerSecond);
        updatedNanos = now;
        if (tokens >= n) {
            tokens -= n;
            return true;
        }
        return false;
    }
}
