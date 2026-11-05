import kotlin.math.min
import kotlin.random.Random

/**
 * [block] が例外を投げなくなるまで指数バックオフで再試行する。
 * [shouldRetry] が false を返した例外は即座に再スローする。
 */
fun <T> retry(
    attempts: Int = 3,
    baseDelayMs: Long = 200,
    maxDelayMs: Long = 10_000,
    shouldRetry: (Throwable) -> Boolean = { true },
    block: (attempt: Int) -> T,
): T {
    require(attempts >= 1) { "attempts must be >= 1" }
    var last: Throwable? = null
    for (n in 0 until attempts) {
        try {
            return block(n)
        } catch (e: Throwable) {
            if (!shouldRetry(e)) throw e
            last = e
            if (n == attempts - 1) break
            val delay = min(maxDelayMs, baseDelayMs shl min(n, 20))
            Thread.sleep((delay * (1 + Random.nextDouble(-0.1, 0.1))).toLong().coerceAtLeast(0))
        }
    }
    throw last!!
}
