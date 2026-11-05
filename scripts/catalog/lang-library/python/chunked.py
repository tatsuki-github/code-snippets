"""イテラブルを一定サイズのリストに分割する（遅延評価）。"""
from itertools import islice
from typing import Iterable, Iterator, List, TypeVar

T = TypeVar("T")


def chunked(iterable: Iterable[T], size: int) -> Iterator[List[T]]:
    # 不正な size は呼び出し時点で検出する（ジェネレーター内で検査すると最初の next() まで例外にならない）
    if size < 1:
        raise ValueError("size must be >= 1")
    return _chunks(iter(iterable), size)


def _chunks(it: Iterator[T], size: int) -> Iterator[List[T]]:
    while chunk := list(islice(it, size)):
        yield chunk
