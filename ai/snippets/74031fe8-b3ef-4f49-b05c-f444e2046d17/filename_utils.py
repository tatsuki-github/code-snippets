import re
from pathlib import Path

_PDF_SUFFIX_PATTERN = re.compile(
    r"\s*[\(（]PDF\s*[:：]\s*[\d,.]+\s*KB[\)）]\s*$",
    re.IGNORECASE,
)
_INVALID_CHARS_PATTERN = re.compile(r'[\\/:*?"<>|]')
_WHITESPACE_PATTERN = re.compile(r"\s+")


def strip_pdf_suffix(text: str) -> str:
    """リンクテキスト末尾の (PDF : 160KB) 等を除去する。"""
    return _PDF_SUFFIX_PATTERN.sub("", text).strip()


def sanitize_filename(name: str) -> str:
    """ファイル名として使用できない文字を除去し、空白を正規化する。"""
    cleaned = _INVALID_CHARS_PATTERN.sub("", name)
    cleaned = _WHITESPACE_PATTERN.sub(" ", cleaned).strip()
    if not cleaned:
        raise ValueError("ファイル名が空です")
    return cleaned


def build_pdf_filename(title: str) -> str:
    """リンク名から .pdf 付きファイル名を生成する。"""
    base = sanitize_filename(strip_pdf_suffix(title))
    return f"{base}.pdf"


def build_prefixed_pdf_filename(category_folder: str, pdf_filename: str) -> str:
    """カテゴリフォルダ名と元 PDF ファイル名から出力ファイル名を生成する。"""
    category = sanitize_filename(category_folder)
    stem = sanitize_filename(Path(pdf_filename).stem)
    return f"{category}_{stem}.pdf"


def build_output_filename(source_root: Path, pdf_path: Path) -> str:
    """ソースルートからの相対位置に基づき、カテゴリフォルダ名プレフィックス付きファイル名を返す。"""
    relative = pdf_path.relative_to(source_root)
    if len(relative.parts) < 2:
        raise ValueError("PDF はソースルート直下に配置できません")
    category_folder = relative.parts[0]
    return build_prefixed_pdf_filename(category_folder, pdf_path.name)


def resolve_unique_path(output_dir: Path, filename: str) -> Path:
    """同名ファイルがある場合は連番を付与して衝突を回避する。"""
    candidate = output_dir / filename
    if not candidate.exists():
        return candidate

    stem = Path(filename).stem
    suffix = Path(filename).suffix
    index = 2
    while True:
        candidate = output_dir / f"{stem} ({index}){suffix}"
        if not candidate.exists():
            return candidate
        index += 1
