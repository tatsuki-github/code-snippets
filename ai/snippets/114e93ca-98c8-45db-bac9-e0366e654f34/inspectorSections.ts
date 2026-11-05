/**
 * 右サイドバー（インスペクタ）の折りたたみの開閉状態を覚える。
 * ノードを切り替えるたびに全部閉じ直すと、同じ項目を毎回開き直すことになる。
 */

const STORAGE_KEY = 'kg.inspector.sections';

/** 初めて見るときに開いておく項目（キーは件数を除いた見出し）。 */
export const DEFAULT_OPEN_SECTIONS: readonly string[] = ['会話の文脈', '関連する論点'];

/** 「関連する論点（5）」→「関連する論点」。件数が変わっても同じ項目として扱う。 */
export function sectionKey(title: string): string {
  return title.replace(/[（(]\s*\d+\s*[）)]\s*$/, '').trim();
}

type Stored = Record<string, boolean>;

function readStore(storage: Pick<Storage, 'getItem'> | null): Stored {
  if (!storage) return {};
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

function defaultStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readSectionOpen(title: string, storage: Pick<Storage, 'getItem'> | null = defaultStorage()): boolean {
  const key = sectionKey(title);
  const stored = readStore(storage);
  return key in stored ? stored[key] === true : DEFAULT_OPEN_SECTIONS.includes(key);
}

export function writeSectionOpen(
  title: string,
  open: boolean,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const next = { ...readStore(storage), [sectionKey(title)]: open };
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 保存できなくても表示は動く
  }
}
