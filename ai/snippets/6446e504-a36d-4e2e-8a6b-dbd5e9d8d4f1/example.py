import json
import tempfile
from pathlib import Path

from atomic_file import file_lock, atomic_write

with tempfile.TemporaryDirectory() as d:
    state = Path(d) / "state.json"
    with file_lock(state):  # 同時に動く別プロセスと取り合わない
        current = json.loads(state.read_text()) if state.exists() else {"count": 0}
        current["count"] += 1
        atomic_write(state, json.dumps(current, ensure_ascii=False))
    assert json.loads(state.read_text()) == {"count": 1}
    assert not Path(str(state) + ".lock").exists()
    print("ok")
