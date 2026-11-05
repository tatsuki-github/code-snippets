from __future__ import annotations

from pathlib import Path

from maff_pdf_downloader.download_cli import build_download_parser, run_download_cli

DEFAULT_OUTPUT_DIRNAME = Path("ナレッジ") / "その他"


def main(argv: list[str] | None = None) -> int:
    project_root = Path(__file__).resolve().parent
    parser = build_download_parser(
        description=(
            "農林水産省「設計・施工・入札等」ページから PDF をダウンロードし、"
            "ナレッジ/その他 へ保存します。--recursive で配下ページも再帰的に巡回します。"
        ),
        default_output=project_root / DEFAULT_OUTPUT_DIRNAME,
    )
    args = parser.parse_args(argv)
    return run_download_cli(
        url=args.url,
        output_dir=args.output_dir,
        force=args.force,
        recursive=args.recursive,
        max_depth=args.max_depth,
        max_pages=args.max_pages,
        scope_prefix=args.scope_prefix,
        delay=args.delay,
    )


if __name__ == "__main__":
    raise SystemExit(main())
