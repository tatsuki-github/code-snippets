<?php

declare(strict_types=1);

require __DIR__ . '/retry.php';

$calls = 0;
$result = retry(function (int $attempt) use (&$calls) {
    $calls++;
    if ($calls < 3) {
        throw new RuntimeException('temporary failure');
    }
    return 'ok';
}, attempts: 4, baseDelay: 0.01, sleeper: static fn (float $s) => null);

echo "{$result} after {$calls} calls\n";
