export interface MergeFileRowMeasurement {
  index: number;
  top: number;
  height: number;
}

export interface MergeFileListGeometry {
  listTop: number;
  rowStride: number;
}

export interface MergeReorderSession {
  from: number;
  over: number;
}

/** ドラッグ開始時の行レイアウト（プレビュー並べ替えの影響を受けない） */
export function createMergeFileListGeometry(
  listTop: number,
  rowHeight: number,
  rowGap: number,
): MergeFileListGeometry {
  return {
    listTop,
    rowStride: rowHeight + rowGap,
  };
}

/** 固定レイアウト上でタッチ位置が重なる表示スロットを返す */
export function findDisplaySlotAtClientY(
  clientY: number,
  geometry: MergeFileListGeometry,
  length: number,
): number {
  if (length <= 0) {
    return 0;
  }
  const { listTop, rowStride } = geometry;
  if (rowStride <= 0) {
    return 0;
  }
  const slot = Math.floor((clientY - listTop) / rowStride);
  return Math.max(0, Math.min(length - 1, slot));
}

export function shouldUpdateMergeReorderSession(
  previous: MergeReorderSession | null,
  next: MergeReorderSession,
): boolean {
  if (!previous) {
    return true;
  }
  return previous.from !== next.from || previous.over !== next.over;
}

/** タッチ位置が重なる行インデックスを返す */
export function findMergeFileRowIndexAtClientY(
  clientY: number,
  rows: ReadonlyArray<MergeFileRowMeasurement>,
): number | null {
  for (const row of rows) {
    const bottom = row.top + row.height;
    if (clientY >= row.top && clientY < bottom) {
      return row.index;
    }
  }
  return null;
}

/** 並べ替えプレビュー用: 元インデックスの表示順配列 */
export function getMergeFilePreviewIndices(length: number, from: number, over: number): number[] {
  if (length <= 0) {
    return [];
  }
  if (from === over || from < 0 || over < 0 || from >= length || over >= length) {
    return Array.from({ length }, (_, index) => index);
  }
  const indices = Array.from({ length }, (_, index) => index);
  const [moved] = indices.splice(from, 1);
  indices.splice(over, 0, moved);
  return indices;
}

/** 配列の要素を from から to へ移動した新しい配列を返す */
export function reorderListByIndex<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** 結合ファイル一覧の展開インデックスを並べ替え後に更新する */
export function remapExpandedIndicesAfterReorder(
  expanded: ReadonlySet<number>,
  from: number,
  to: number,
): Set<number> {
  const updated = new Set<number>();
  expanded.forEach((expandedIndex) => {
    if (expandedIndex === from) {
      updated.add(to);
    } else if (expandedIndex < from && expandedIndex >= to) {
      updated.add(expandedIndex + 1);
    } else if (expandedIndex > from && expandedIndex <= to) {
      updated.add(expandedIndex - 1);
    } else {
      updated.add(expandedIndex);
    }
  });
  return updated;
}
