from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class ConversionRequest:
    input_path: Path
    output_path: Path | None = None
    bitrate: str = "192k"
    overwrite: bool = False
