import tempfile
import zipfile
from pathlib import Path

from safe_zip import UnsafeZipError, safe_extract

with tempfile.TemporaryDirectory() as d:
    zp = Path(d) / "ok.zip"
    with zipfile.ZipFile(zp, "w") as zf:
        zf.writestr("docs/readme.txt", "hello")
    out = safe_extract(zp, Path(d) / "out")
    assert [p.name for p in out] == ["readme.txt"]

    evil = Path(d) / "evil.zip"
    with zipfile.ZipFile(evil, "w") as zf:
        zf.writestr("../escape.txt", "x")
    try:
        safe_extract(evil, Path(d) / "out2")
    except UnsafeZipError as e:
        print("rejected:", e)
