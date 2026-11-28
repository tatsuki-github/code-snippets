"""日本語テキストの文字コード判定と読み込み（UTF-8 / UTF-16 / Shift_JIS(CP932) / EUC-JP / ISO-2022-JP）。標準ライブラリのみ。"""
from __future__ import annotations

import codecs
import os

_BOMS = [
    (codecs.BOM_UTF8, "utf-8-sig"),
    (codecs.BOM_UTF32_LE, "utf-32"),
    (codecs.BOM_UTF32_BE, "utf-32"),
    (codecs.BOM_UTF16_LE, "utf-16"),
    (codecs.BOM_UTF16_BE, "utf-16"),
]


def detect_encoding(data: bytes) -> str:
    """バイト列の文字コード名を返す。決められなければ 'cp932'（Excel で保存した CSV に多い）。"""
    for bom, name in _BOMS:
        if data.startswith(bom):
            return name
    if b"\x1b$B" in data or b"\x1b$@" in data or b"\x1b(J" in data:
        return "iso2022_jp"
    try:
        data.decode("ascii")
        return "utf-8"  # ASCII だけならどれでも同じ
    except UnicodeDecodeError:
        pass
    try:
        data.decode("utf-8")
        return "utf-8"
    except UnicodeDecodeError:
        pass
    # cp932 と euc_jp の両方で読めるときは、日本語の文字（かな・漢字）が多く読めるほうを採る
    best, best_score = "cp932", -1
    for enc in ("cp932", "euc_jp"):
        try:
            text = data.decode(enc)
        except UnicodeDecodeError:
            continue
        score = sum(1 for ch in text if "぀" <= ch <= "ヿ" or "一" <= ch <= "鿿")
        score -= sum(1 for ch in text if "｡" <= ch <= "ﾟ")  # 半角カナは誤判定のことが多いので減点
        if score > best_score:
            best, best_score = enc, score
    return best


def decode_japanese(data: bytes) -> str:
    """文字コードを判定して文字列にする。読めない 1 バイトがあっても落とさず U+FFFD にする。"""
    return data.decode(detect_encoding(data), errors="replace")


def read_text_auto(path: str | os.PathLike) -> str:
    with open(path, "rb") as f:
        return decode_japanese(f.read())
