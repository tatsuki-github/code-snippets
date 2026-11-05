"""MP4 から MP3 への変換ロジック。"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

from mp4_to_mp3.models import ConversionRequest

SUPPORTED_EXTENSIONS = {".mp4", ".m4v"}


class ConversionError(Exception):
    """変換処理に関するエラー。"""


def derive_output_path(input_path: Path, output_path: Path | None) -> Path:
    if output_path is not None:
        return output_path
    return input_path.with_suffix(".mp3")


def validate_input_path(
    input_path: Path,
    *,
    output_path: Path | None = None,
    overwrite: bool = False,
) -> Path:
    resolved = input_path.expanduser().resolve()

    if not resolved.is_file():
        raise ConversionError(f"入力ファイルが見つかりません: {resolved}")

    if resolved.suffix.lower() not in SUPPORTED_EXTENSIONS:
        raise ConversionError(
            f"MP4 ファイルを指定してください（対応拡張子: {', '.join(sorted(SUPPORTED_EXTENSIONS))}）: {resolved}"
        )

    target = derive_output_path(resolved, output_path)
    if target.exists() and not overwrite:
        raise ConversionError(f"出力ファイルが既に存在します: {target}")

    return resolved


def _build_ffmpeg_command(
    ffmpeg_path: str,
    request: ConversionRequest,
    input_path: Path,
    output_path: Path,
) -> list[str]:
    cmd = [
        ffmpeg_path,
        "-hide_banner",
        "-loglevel",
        "error",
        "-y" if request.overwrite else "-n",
        "-i",
        str(input_path),
        "-vn",
        "-acodec",
        "libmp3lame",
        "-b:a",
        request.bitrate,
        str(output_path),
    ]
    return cmd


def convert_mp4_to_mp3(request: ConversionRequest) -> Path:
    input_path = validate_input_path(
        request.input_path,
        output_path=request.output_path,
        overwrite=request.overwrite,
    )
    output_path = derive_output_path(input_path, request.output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    ffmpeg_path = shutil.which("ffmpeg")
    if ffmpeg_path is None:
        raise ConversionError(
            "ffmpeg が見つかりません。https://ffmpeg.org/download.html からインストールしてください。"
        )

    cmd = _build_ffmpeg_command(ffmpeg_path, request, input_path, output_path)
    result = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        detail = result.stderr.strip() or result.stdout.strip() or "不明なエラー"
        raise ConversionError(f"変換に失敗しました: {detail}")

    if not output_path.is_file():
        raise ConversionError(f"変換後のファイルが作成されませんでした: {output_path}")

    return output_path
