from __future__ import annotations

from pathlib import Path

from maff_pdf_downloader.collect_cli import build_collect_parser, run_collect_cli

DEFAULT_SOURCE_DIRNAME = Path("ナレッジ") / "21～52④計画・設計(32資料)"
DEFAULT_OUTPUT_DIRNAME = Path("ナレッジ") / "計画・設計"


def main(argv: list[str] | None = None) -> int:
    project_root = Path(__file__).resolve().parent
    parser = build_collect_parser(
        description=(
            "計画・設計資料フォルダ内の PDF をカテゴリフォルダ名プレフィックス付きで"
            "フラットにコピーします。"
        ),
        default_source=project_root / DEFAULT_SOURCE_DIRNAME,
        default_output=project_root / DEFAULT_OUTPUT_DIRNAME,
    )
    args = parser.parse_args(argv)
    return run_collect_cli(
        source_root=args.source,
        output_dir=args.output_dir,
        force=args.force,
    )


if __name__ == "__main__":
    raise SystemExit(main())
