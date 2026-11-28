import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogStore, projectRoot } from '../backend/src/catalog/store';

// 本リポジトリで作成したスニペットは、ソース（ui-library / lang-library / cloud-library など）と登録内容が常に一致していること。
// ソースを直したのに register-*.ts を再実行していない（= 古いコードを配布してしまう）状態を防ぐ。
describe('authored snippets are in sync with their source files', async () => {
  const all = await new CatalogStore().list();
  const authored = all.filter((s) => String(s.source?.path ?? '').startsWith('scripts/catalog/ui-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/lang-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/biz-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/scaffold-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/pc-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/cloud-library/') || String(s.source?.path ?? '').startsWith('scripts/catalog/stack-library/'));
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

// 複数のライブラリに同じ名前で置いた部品（jwt.ts・passwordHash.ts・cron.ts など）は、片方だけ直して食い違わないこと
describe('library files shared across libraries stay identical', () => {
  const libraries = ['biz-library', 'pc-library', 'scaffold-library', 'ui-library', 'lang-library', 'databricks-library'];
  const owners = new Map<string, string[]>();
  for (const lib of libraries) {
    const dir = join(projectRoot, 'scripts/catalog', lib);
    for (const name of readdirSync(dir).filter((n) => /\.(tsx?|py)$/.test(n))) owners.set(name, [...(owners.get(name) ?? []), lib]);
  }
  const shared = [...owners].filter(([, libs]) => libs.length > 1);
  it('件数', () => expect(shared.length).toBeGreaterThan(0));
  for (const [name, libs] of shared)
    it(name, () => {
      const [first, ...rest] = libs.map((lib) => readFileSync(join(projectRoot, 'scripts/catalog', lib, name), 'utf8'));
      for (const [i, code] of rest.entries()) expect(code, `${libs[0]}/${name} と ${libs[i + 1]}/${name} が異なる`).toBe(first);
    });
});
