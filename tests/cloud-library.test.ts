import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogStore, projectRoot } from '../backend/src/catalog/store';

// クラウド SDK の部品（scripts/catalog/cloud-library）: 置いたファイルがすべて登録され、コードには同梱テストがあり、
// キー・接続文字列・SAS などの秘密情報をコードに書いていないこと。
const root = join(projectRoot, 'scripts/catalog/cloud-library');
const clouds = ['azure', 'aws', 'gcp'] as const;
const snippets = (await new CatalogStore().list()).filter((s) => String(s.source?.path ?? '').startsWith('scripts/catalog/cloud-library/'));

describe('cloud-library', () => {
  it('件数', () => expect(snippets.length).toBeGreaterThanOrEqual(40));

  it('各クラウドに TypeScript と Python の部品がある', () => {
    for (const cloud of clouds) {
      const mine = snippets.filter((s) => String(s.source?.path).startsWith(`scripts/catalog/cloud-library/${cloud}/`));
      expect(mine.some((s) => s.technologies.includes('TypeScript')), cloud).toBe(true);
      expect(mine.some((s) => s.technologies.includes('Python')), cloud).toBe(true);
    }
  });

  it('置いたファイルはすべてどれかの部品に登録されている', () => {
    const registered = new Set<string>();
    for (const s of snippets) {
      const dir = String(s.source?.path).split('/').slice(0, -1).join('/');
      for (const p of s.provenance) registered.add(p.path ?? '');
      // 使用例とテストはファイル名を変えて登録するので、元の名前で数える
      const main = String(s.source?.path).split('/').pop()!;
      const base = main.replace(/\.(ts|py|bicep|tf)$/, '');
      for (const name of readdirSync(join(projectRoot, dir)))
        if (name.startsWith(`${base}.example`) || name.startsWith(`${base}-tf.example`) || name === `${base}.snippet-test.ts` || name === `test_${base}.py`)
          registered.add(`${dir}/${name}`);
    }
    for (const cloud of clouds)
      for (const name of readdirSync(join(root, cloud)).filter((n) => !n.startsWith('.') && n !== '__pycache__'))
        expect(registered.has(`scripts/catalog/cloud-library/${cloud}/${name}`), `${cloud}/${name} が登録されていない`).toBe(true);
  });

  for (const s of snippets) {
    const code = s.files.filter((f) => f.role === 'implementation' && /\.(ts|py)$/.test(f.name));
    if (code.length)
      it(`${s.title}: 同梱テストがある`, () => expect(s.files.some((f) => f.role === 'test')).toBe(true));
    it(`${s.title}: 秘密情報をコードに書いていない`, () => {
      for (const f of s.files) {
        expect(f.code, f.name).not.toMatch(/AccountKey=[A-Za-z0-9+/]{20,}/);
        expect(f.code, f.name).not.toMatch(/SharedAccessKey=[A-Za-z0-9+/]{20,}/);
        expect(f.code, f.name).not.toMatch(/\bAKIA[0-9A-Z]{16}\b/);
        expect(f.code, f.name).not.toMatch(/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/);
        expect(f.code, f.name).not.toMatch(/[?&]sig=[A-Za-z0-9%+/]{20,}/);
        expect(f.code, f.name).not.toMatch(/"private_key"\s*:/);
      }
    });
  }
});
