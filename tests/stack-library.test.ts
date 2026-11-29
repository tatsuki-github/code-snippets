import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogStore, projectRoot } from '../backend/src/catalog/store';

// 案件の土台（scripts/catalog/stack-library）: 各分野に部品があり、置いたファイルはすべて登録され、コードには同梱テストがあり、
// 秘密情報をコードに書いておらず、テンプレートには法的助言ではない旨と〔 〕の空欄だけがあること。
const root = join(projectRoot, 'scripts/catalog/stack-library');
const areas = ['nextjs', 'ai-chat', 'rag', 'postgres', 'supabase', 'auth', 'fastapi', 'observability', 'workers', 'express', 'i18n', 'templates'] as const;
const snippets = (await new CatalogStore().list()).filter((s) => String(s.source?.path ?? '').startsWith('scripts/catalog/stack-library/'));
const inArea = (area: string) => snippets.filter((s) => String(s.source?.path).startsWith(`scripts/catalog/stack-library/${area}/`));

describe('stack-library', () => {
  it('件数', () => expect(snippets.length).toBeGreaterThanOrEqual(35));

  for (const area of areas) it(`${area} に部品がある`, () => expect(inArea(area).length).toBeGreaterThan(0));

  it('FastAPI は Python、それ以外のコードの分野は TypeScript', () => {
    for (const s of inArea('fastapi')) expect(s.technologies).toContain('Python');
    for (const area of areas.filter((a) => a !== 'fastapi' && a !== 'templates'))
      expect(inArea(area).some((s) => s.files.some((f) => /\.tsx?$/.test(f.name))), area).toBe(true);
  });

  it('置いたファイルはすべてどれかの部品に登録されている', () => {
    const registered = new Set<string>();
    for (const s of snippets) {
      const dir = String(s.source?.path).split('/').slice(0, -1).join('/');
      for (const p of s.provenance) registered.add(p.path ?? '');
      const main = String(s.source?.path).split('/').pop()!;
      const base = main.replace(/\.(tsx?|py|md|prisma|sql)$/, '');
      for (const name of readdirSync(join(projectRoot, dir)))
        if (name.startsWith(`${base}.example`) || name === `${base}.snippet-test.ts` || name === `test_${base}.py`) registered.add(`${dir}/${name}`);
    }
    for (const area of areas)
      for (const name of readdirSync(join(root, area)).filter((n) => !n.startsWith('.') && n !== '__pycache__' && n !== 'specs.json'))
        expect(registered.has(`scripts/catalog/stack-library/${area}/${name}`), `${area}/${name} が登録されていない`).toBe(true);
  });

  for (const s of snippets) {
    const code = s.files.filter((f) => f.role === 'implementation' && /\.(tsx?|py)$/.test(f.name));
    if (code.length) it(`${s.title}: 同梱テストがある`, () => expect(s.files.some((f) => f.role === 'test')).toBe(true));
    it(`${s.title}: 秘密情報をコードに書いていない`, () => {
      for (const f of s.files) {
        expect(f.code, f.name).not.toMatch(/\bsk-ant-[A-Za-z0-9_-]{20,}/);
        expect(f.code, f.name).not.toMatch(/\bsk-[A-Za-z0-9]{32,}/);
        expect(f.code, f.name).not.toMatch(/\bsk_live_[A-Za-z0-9]{16,}/);
        expect(f.code, f.name).not.toMatch(/\bAKIA[0-9A-Z]{16}\b/);
        expect(f.code, f.name).not.toMatch(/AccountKey=[A-Za-z0-9+/]{20,}/);
        expect(f.code, f.name).not.toMatch(/postgres(?:ql)?:\/\/[^:\s/]+:[^@\s{$<]{6,}@(?!localhost|127\.0\.0\.1)/);
        expect(f.code, f.name).not.toMatch(/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/);
        expect(f.code, f.name).not.toMatch(/\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/);
      }
    });
  }

  for (const s of inArea('templates'))
    it(`${s.title}: 法的助言ではない旨があり、金額・氏名を書き込んでいない`, () => {
      const doc = s.files.find((f) => f.role === 'implementation')!.code;
      expect(doc).toMatch(/法的助言ではない|法的助言ではありません/);
      expect(doc).not.toMatch(/[0-9０-９][0-9,０-９]{3,}\s*円/);
      expect(doc).toMatch(/〔[^〕]*〕/);
    });
});
