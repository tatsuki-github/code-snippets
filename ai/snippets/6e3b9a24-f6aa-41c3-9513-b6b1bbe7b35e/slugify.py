"""文字列を URL / ファイル名向けのスラッグへ変換する。"""
import re
import unicodedata

_NON_ALNUM = re.compile(r"[^a-z0-9]+")


def slugify(text: str, separator: str = "-", max_length: int = 0, allow_unicode: bool = False) -> str:
    """アクセント記号を除去し、英数字以外を ``separator`` へ置き換える。

    ``allow_unicode=True`` のときは日本語などの文字も残す。
    ``max_length`` が正の値なら単語の途中で切らずに丸める。
    """
    form = "NFKC" if allow_unicode else "NFKD"
    value = unicodedata.normalize(form, text)
    if not allow_unicode:
        value = value.encode("ascii", "ignore").decode("ascii")
    value = value.lower()
    pattern = re.compile(r"[^\w]+", re.UNICODE) if allow_unicode else _NON_ALNUM
    value = pattern.sub(separator, value).strip(separator)
    if max_length > 0 and len(value) > max_length:
        cut = value[:max_length]
        if value[max_length : max_length + len(separator)] == separator:
            # ちょうど単語の区切りで切れている
            return cut.strip(separator)
        head, sep, _ = cut.rpartition(separator)
        value = head if sep and head else cut
    return value
