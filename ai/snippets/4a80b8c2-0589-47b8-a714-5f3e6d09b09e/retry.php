<?php

declare(strict_types=1);

/**
 * 指数バックオフ + ジッターで再試行する。
 *
 * @template T
 * @param callable(int): T $task 試行番号（0 始まり）を受け取り、結果を返す
 * @param class-string<Throwable> $on 再試行対象の例外クラス
 * @return T
 */
function retry(callable $task, int $attempts = 3, float $baseDelay = 0.2, float $maxDelay = 10.0, string $on = Throwable::class, ?callable $sleeper = null)
{
    if ($attempts < 1) {
        throw new InvalidArgumentException('attempts must be >= 1');
    }
    $sleeper ??= static fn (float $seconds) => usleep((int) ($seconds * 1_000_000));

    for ($attempt = 0;; $attempt++) {
        try {
            return $task($attempt);
        } catch (Throwable $e) {
            if (!($e instanceof $on) || $attempt >= $attempts - 1) {
                throw $e;
            }
            $delay = min($maxDelay, $baseDelay * (2 ** $attempt));
            $delay *= 1 + (mt_rand(-100, 100) / 1000);
            $sleeper(max(0.0, $delay));
        }
    }
}
