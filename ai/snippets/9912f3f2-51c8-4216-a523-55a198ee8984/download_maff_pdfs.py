#!/usr/bin/env python3
"""農林水産省「設計・施工・入札等」ページからPDFを一括ダウンロードする。"""

from __future__ import annotations

from pathlib import Path

from maff_pdf_downloader.download_cli import build_download_parser, run_download_cli

DEFAULT_PDF_DIRNAME = "pdfs"


def main(argv: list[str] | None = None) -> int:
    project_root = Path(__file__).resolve().parent
    parser = build_download_parser(
        description="農林水産省「設計・施工・入札等」ページからPDFをダウンロードします。",
        default_output=project_root / DEFAULT_PDF_DIRNAME,
    )
    args = parser.parse_args(argv)
    return run_download_cli(
        url=args.url,
        output_dir=args.output_dir,
        force=args.force,
    )


if __name__ == "__main__":
    raise SystemExit(main())
