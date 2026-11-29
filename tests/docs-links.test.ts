import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';
import { projectRoot } from '../backend/src/catalog/store';

// README・docs・skills の Markdown にある相対リンクが、実在するファイルを指していること（生成物の docs/scanned-snippets.md が古くなって
// 消えた部品を指す、などのリンク切れを見つける）。http(s)・mailto・ページ内リンク（#）は対象外。
function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? markdownFiles(p) : name.endsWith('.md') ? [p] : [];
  });
}

describe('ドキュメントの相対リンク', () => {
  const files = [join(projectRoot, 'README.md'), ...markdownFiles(join(projectRoot, 'docs')), ...markdownFiles(join(projectRoot, 'skills'))];
  it('リンク先がすべて存在する', () => {
    const broken: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, ''); // コードブロックの例は除く
      for (const m of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
        const target = m[1]!;
        if (/^(?:https?:|mailto:)/.test(target)) continue;
        if (!existsSync(normalize(join(dirname(file), target)))) broken.push(`${file.replace(projectRoot + '/', '')} → ${target}`);
      }
    }
    expect(broken.slice(0, 10)).toEqual([]);
  });
  it('docs/scanned-snippets.md の行数は、scanned タグの部品の数と同じ（catalog 追加のあとに再生成を忘れていない）', async () => {
    const { CatalogStore } = await import('../backend/src/catalog/store');
    const scanned = (await new CatalogStore().list()).filter((s) => (s.tags ?? []).includes('scanned')).length;
    const rows = readFileSync(join(projectRoot, 'docs/scanned-snippets.md'), 'utf8').split('\n').filter((l) => l.startsWith('| [')).length;
    expect(rows).toBe(scanned);
  });
});
