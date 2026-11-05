import java.time.Duration;
import java.util.concurrent.Callable;
import java.util.concurrent.ThreadLocalRandom;

/** 指数バックオフ + ジッターで再試行するユーティリティ。 */
public final class Retry {
    private Retry() {}

    public static <T> T run(int attempts, Duration baseDelay, Duration maxDelay, Callable<T> task) throws Exception {
        if (attempts < 1) throw new IllegalArgumentException("attempts must be >= 1");
        Exception last = null;
        for (int n = 0; n < attempts; n++) {
            try {
                return task.call();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw e;
            } catch (Exception e) {
                last = e;
                if (n == attempts - 1) break;
                long delayMs = Math.min(maxDelay.toMillis(), baseDelay.toMillis() << Math.min(n, 20));
                double jitter = 1 + ThreadLocalRandom.current().nextDouble(-0.1, 0.1);
                Thread.sleep(Math.max(0L, (long) (delayMs * jitter)));
            }
        }
        throw last;
    }
}
