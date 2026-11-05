#ifndef STR_TRIM_H
#define STR_TRIM_H

/* 文字列の前後の空白をその場で取り除く（ヘッダーのみ）。 */

#include <ctype.h>
#include <string.h>

/* s を直接書き換え、先頭を指すポインタを返す。s は書き込み可能であること。 */
static inline char *str_trim(char *s) {
    if (s == NULL) return NULL;
    while (*s != '\0' && isspace((unsigned char)*s)) s++;
    size_t len = strlen(s);
    while (len > 0 && isspace((unsigned char)s[len - 1])) len--;
    s[len] = '\0';
    return s;
}

#endif /* STR_TRIM_H */
