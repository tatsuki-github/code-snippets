"""
画像の拡張子（フォーマット）を変換するユーティリティ

依存: Pillow
    pip install Pillow

対応フォーマット例: JPEG, PNG, WEBP, BMP, GIF, TIFF, ICO

使い方:
    # input/ 内の画像を WEBP に変換して output/ へ保存
    python convert.py webp

    # 1枚だけ変換
    python convert.py png -s input/photo.jpg -o output/photo.png

    # 品質・再帰処理・元ファイル削除
    python convert.py webp -q 90 -r --delete-original
"""

from pathlib import Path
from PIL import Image

HERE = Path(__file__).parent
DEFAULT_INPUT_DIR = HERE / "input"
DEFAULT_OUTPUT_DIR = HERE / "output"


def convert_image(
    src: str | Path,
    dst: str | Path | None = None,
    fmt: str | None = None,
    quality: int = 85,
    keep_original: bool = True,
) -> Path:
    """
    1枚の画像を変換する。

    Args:
        src: 変換元ファイルパス
        dst: 出力先パス。省略時は src と同じディレクトリに fmt の拡張子で保存。
        fmt: 出力フォーマット (例: "WEBP", "PNG", "JPEG")。dst の拡張子から推定可。
        quality: JPEG/WEBP の品質 (1-95)。
        keep_original: True なら変換元ファイルを残す。False なら削除。

    Returns:
        出力ファイルの Path
    """
    src = Path(src)
    if not src.exists():
        raise FileNotFoundError(src)

    if dst is None:
        if fmt is None:
            raise ValueError("dst か fmt のいずれかを指定してください")
        dst = src.with_suffix(f".{fmt.lower()}")
    else:
        dst = Path(dst)

    if fmt is None:
        fmt = dst.suffix.lstrip(".").upper()
        if fmt == "JPG":
            fmt = "JPEG"

    with Image.open(src) as img:
        # JPEG は透過チャンネル(RGBA)を持てないので RGB に変換
        if fmt == "JPEG" and img.mode in ("RGBA", "P", "LA"):
            img = img.convert("RGB")

        save_kwargs: dict = {"format": fmt}
        if fmt in ("JPEG", "WEBP"):
            save_kwargs["quality"] = quality

        dst.parent.mkdir(parents=True, exist_ok=True)
        img.save(dst, **save_kwargs)

    if not keep_original and src.resolve() != dst.resolve():
        src.unlink()

    return dst


def convert_images_in_dir(
    src_dir: str | Path,
    dst_fmt: str,
    dst_dir: str | Path | None = None,
    src_exts: list[str] | None = None,
    quality: int = 85,
    recursive: bool = False,
    keep_original: bool = True,
) -> list[Path]:
    """
    ディレクトリ内の画像を一括変換する。

    Args:
        src_dir: 変換元ディレクトリ
        dst_fmt: 出力フォーマット (例: "WEBP")
        dst_dir: 出力先ディレクトリ。省略時は src_dir と同じ場所に保存。
        src_exts: 対象拡張子リスト (例: ["jpg", "png"])。省略時は主要フォーマットを対象。
        quality: JPEG/WEBP の品質 (1-95)
        recursive: サブディレクトリも再帰的に処理するか
        keep_original: True なら変換元ファイルを残す

    Returns:
        出力ファイルの Path リスト
    """
    DEFAULT_EXTS = ["jpg", "jpeg", "png", "webp", "bmp", "gif", "tiff", "tif"]

    src_dir = Path(src_dir)
    dst_ext = dst_fmt.lower()
    exts = [e.lower() for e in (src_exts or DEFAULT_EXTS)]

    glob_fn = src_dir.rglob if recursive else src_dir.glob
    files = [f for f in glob_fn("*") if f.suffix.lstrip(".").lower() in exts]

    results = []
    for src in files:
        if dst_dir is not None:
            rel = src.relative_to(src_dir)
            dst = Path(dst_dir) / rel.with_suffix(f".{dst_ext}")
        else:
            dst = src.with_suffix(f".{dst_ext}")

        out = convert_image(src, dst, fmt=dst_fmt.upper(), quality=quality, keep_original=keep_original)
        results.append(out)
        print(f"  {src} -> {out}")

    return results


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(
        description="画像フォーマット変換ツール",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="例:\n  python convert.py webp\n  python convert.py png -s input/photo.jpg -o output/photo.png",
    )
    parser.add_argument("fmt", help="出力フォーマット (例: webp, png, jpeg)")
    parser.add_argument(
        "-s", "--src",
        default=str(DEFAULT_INPUT_DIR),
        help=f"変換元ファイルまたはディレクトリ (デフォルト: {DEFAULT_INPUT_DIR})",
    )
    parser.add_argument(
        "-o", "--output",
        default=str(DEFAULT_OUTPUT_DIR),
        help=f"出力先ファイルまたはディレクトリ (デフォルト: {DEFAULT_OUTPUT_DIR})",
    )
    parser.add_argument("-q", "--quality", type=int, default=85, help="品質 1-95 (JPEG/WEBP のみ, デフォルト: 85)")
    parser.add_argument("-r", "--recursive", action="store_true", help="サブディレクトリを再帰処理")
    parser.add_argument("--delete-original", action="store_true", help="変換元ファイルを削除する")
    args = parser.parse_args()

    src_path = Path(args.src)
    keep = not args.delete_original

    if src_path.is_dir():
        results = convert_images_in_dir(
            src_path,
            dst_fmt=args.fmt.upper(),
            dst_dir=args.output,
            quality=args.quality,
            recursive=args.recursive,
            keep_original=keep,
        )
        print(f"\n完了: {len(results)} 枚変換しました")
    else:
        out = convert_image(src_path, dst=args.output, fmt=args.fmt.upper(), quality=args.quality, keep_original=keep)
        print(f"完了: {out}")
