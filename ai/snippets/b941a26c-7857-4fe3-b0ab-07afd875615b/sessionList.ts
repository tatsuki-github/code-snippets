export interface EqualityFn<T> {
  (a: T, b: T): boolean;
}

// 既存要素を先頭へ移動し、なければ先頭に追加する不変操作
export function upsertItemToTop<T>(
  list: ReadonlyArray<T>,
  item: T,
  isSame: EqualityFn<T>
): T[] {
  const index = list.findIndex(existing => isSame(existing, item));
  if (index === -1) return [item, ...list];
  const without = list.filter((_, i) => i !== index);
  return [item, ...without];
}

