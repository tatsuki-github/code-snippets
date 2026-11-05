import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CatalogStore } from '../../backend/src/catalog/store';

/** カタログに登録されているコードそのものをテスト用ディレクトリへ書き出して import する（登録内容を直接検証するため）。 */
export async function loadSnippetModule<T = Record<string, unknown>>(title: string, file: string, sourceIncludes = ''): Promise<T> {
  const all = await new CatalogStore().list();
  const s = all.find((x) => x.title === title && String(x.source?.path ?? '').includes(sourceIncludes));
  if (!s) throw new Error(`snippet not found: ${title}`);
  const dir = join(__dirname, '..', '.generated', s.id);
  mkdirSync(dir, { recursive: true });
  for (const f of s.files) writeFileSync(join(dir, f.name), f.code);
  return (await import(/* @vite-ignore */ join(dir, file))) as T;
}
