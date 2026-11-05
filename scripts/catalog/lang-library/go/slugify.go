package main

import (
	"strings"
	"unicode"
)

// Slugify は文字列を URL 向けのスラッグに変換する。
// 英数字（Unicode の文字・数字を含む）以外の連続を "-" に置き換え、先頭末尾の "-" を除く。
func Slugify(s string) string {
	var b strings.Builder
	dash := false
	for _, r := range strings.ToLower(s) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
			dash = false
		} else if !dash && b.Len() > 0 {
			b.WriteByte('-')
			dash = true
		}
	}
	return strings.TrimRight(b.String(), "-")
}
