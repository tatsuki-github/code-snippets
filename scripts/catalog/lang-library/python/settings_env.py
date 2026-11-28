"""環境変数からの設定読み込み（型変換・必須・既定値・秘密の伏せ字）。標準ライブラリのみ。"""
from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any


class SettingsError(Exception):
    """設定の不足・不正（問題のある項目をまとめて報告する）。"""


_TRUE = {"1", "true", "yes", "on"}
_FALSE = {"0", "false", "no", "off"}


def _convert(raw: str, kind: type, name: str) -> Any:
    if kind is bool:
        low = raw.strip().lower()
        if low in _TRUE:
            return True
        if low in _FALSE:
            return False
        raise ValueError(f"{name}: 真偽値は true/false で指定してください: {raw!r}")
    if kind is int:
        return int(raw)
    if kind is float:
        return float(raw)
    if kind is list:
        return [x.strip() for x in raw.split(",") if x.strip()]
    return raw


@dataclass(frozen=True)
class Field:
    kind: type = str
    default: Any = ...  # ... は必須
    secret: bool = False


def load_settings(spec: Mapping[str, Field], env: Mapping[str, str] | None = None, *, prefix: str = "") -> dict[str, Any]:
    """spec（項目名 → Field）を環境変数から読む。問題があれば全部まとめて SettingsError にする。"""
    env = os.environ if env is None else env
    values: dict[str, Any] = {}
    problems: list[str] = []
    for name, f in spec.items():
        key = f"{prefix}{name.upper()}"
        raw = env.get(key)
        if raw is None or raw == "":
            if f.default is ...:
                problems.append(f"{key} が設定されていません")
            else:
                values[name] = f.default
            continue
        try:
            values[name] = _convert(raw, f.kind, key)
        except ValueError as e:
            problems.append(str(e) if "真偽値" in str(e) else f"{key}: {f.kind.__name__} に変換できません: {raw!r}")
    if problems:
        raise SettingsError("; ".join(problems))
    return values


def redacted(values: Mapping[str, Any], spec: Mapping[str, Field]) -> dict[str, Any]:
    """ログ出力用。secret=True の項目を伏せる。"""
    return {k: ("***" if spec[k].secret and v else v) for k, v in values.items()}
