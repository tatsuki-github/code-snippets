import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogStore, projectRoot } from '../backend/src/catalog/store';

// 本リポジトリで作成したスニペットは、ソース（ui-library / lang-library）と登録内容が常に一致していること。
// ソースを直したのに register-*.ts を再実行していない（= 古いコードを配布してしまう）状態を防ぐ。
describe('authored snippets are in sync with their source files', async () => {
  const all = await new CatalogStore().list();
  const authored = all.filter((s) => String(s.source?.path ?? '').startsWith('scripts/catalog/ui-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/lang-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/biz-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/scaffold-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/pc-library/'));
  it('件数', () => expect(authored.length).toBeGreaterThanOrEqual(181));
  for (const s of authored) {
    it(s.title, () => {
      for (const p of s.provenance) {
        const onDisk = readFileSync(join(projectRoot, p.path ?? ''), 'utf8').replace(/\r\n/g, '\n');
        const file = s.files.find((f) => f.name === p.file);
        expect(file, `${p.file} が登録されていない`).toBeDefined();
        expect(file!.code, `${p.path} と登録内容が異なる。register-*.ts を再実行する`).toBe(onDisk);
      }
    });
  }
});
