<?php

declare(strict_types=1);

/** 文字列を URL 向けのスラッグへ変換する（アクセント記号は除去、intl 拡張があれば利用）。 */
function slugify(string $text, string $separator = '-'): string
{
    if (class_exists(Transliterator::class)) {
        $text = Transliterator::create('Any-Latin; Latin-ASCII; Lower()')->transliterate($text) ?: $text;
    } else {
        $text = strtolower((string) iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text));
    }
    $text = preg_replace('/[^a-z0-9]+/', $separator, $text) ?? '';

    return trim($text, $separator);
}
