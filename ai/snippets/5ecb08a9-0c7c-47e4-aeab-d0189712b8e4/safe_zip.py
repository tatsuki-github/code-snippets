"""ZIP の安全な展開（zip slip・絶対パス・シンボリックリンク・zip 爆弾の対策）。標準ライブラリのみ。"""
from __future__ import annotations

import os
import stat
import zipfile
from pathlib import Path


class UnsafeZipError(Exception):
    """展開してはいけない ZIP（理由はメッセージ）。"""


def safe_extract(
    zip_path: str | os.PathLike,
    dest: str | os.PathLike,
    *,
    max_files: int = 10_000,
    max_total_bytes: int = 1 << 30,
    max_ratio: int = 200,
) -> list[Path]:
    """dest の中にだけ展開して、作ったファイルの一覧を返す。

    - dest の外へ出るパス（../ や絶対パス、Windows のドライブ名）は拒否
    - シンボリックリンクは拒否
    - ファイル数・展開後の合計サイズ・圧縮率の上限を超えたら、何も書く前に拒否
    - 文字化けした日本語のファイル名（cp437 として読まれた cp932）は、可能なら直す
    """
    dest_path = Path(dest).resolve()
    out: list[Path] = []
    with zipfile.ZipFile(zip_path) as zf:
        infos = zf.infolist()
        if len(infos) > max_files:
            raise UnsafeZipError(f"ファイル数が多すぎます: {len(infos)}")
        total = sum(i.file_size for i in infos)
        if total > max_total_bytes:
            raise UnsafeZipError(f"展開後のサイズが大きすぎます: {total}")
        plan: list[tuple[zipfile.ZipInfo, Path]] = []
        for info in infos:
            name = _fix_name(info)
            if "\x00" in name or name.startswith(("/", "\\")) or (len(name) > 1 and name[1] == ":"):
                raise UnsafeZipError(f"絶対パスは使えません: {name!r}")
            mode = info.external_attr >> 16
            if stat.S_ISLNK(mode):
                raise UnsafeZipError(f"シンボリックリンクは使えません: {name!r}")
            if info.compress_size and info.file_size / info.compress_size > max_ratio and info.file_size > 1_000_000:
                raise UnsafeZipError(f"圧縮率が異常です（zip 爆弾の疑い）: {name!r}")
            target = (dest_path / name.replace("\\", "/")).resolve()
            if dest_path != target and dest_path not in target.parents:
                raise UnsafeZipError(f"展開先の外へ出ます: {name!r}")
            plan.append((info, target))
        for info, target in plan:  # 検査が全部通ってから書く
            if info.is_dir() or info.filename.endswith("/"):
                target.mkdir(parents=True, exist_ok=True)
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            written = 0
            with zf.open(info) as src, open(target, "wb") as dst:
                while chunk := src.read(1 << 16):
                    written += len(chunk)
                    if written > info.file_size or written > max_total_bytes:  # 申告より大きいデータ
                        raise UnsafeZipError(f"申告より大きいデータです: {info.filename!r}")
                    dst.write(chunk)
            out.append(target)
    return out


def _fix_name(info: zipfile.ZipInfo) -> str:
    # UTF-8 フラグが無い ZIP は cp437 として読まれる。日本語の Windows 製 ZIP は cp932 のことが多い
    if info.flag_bits & 0x800:
        return info.filename
    try:
        return info.filename.encode("cp437").decode("cp932")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return info.filename
