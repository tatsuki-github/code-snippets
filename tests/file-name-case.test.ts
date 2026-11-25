import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogStore } from '../backend/src/catalog/store';

// macOS・Windows のファイルシステムは大文字小文字を区別しない。
// 同じフォルダに QRCode.tsx と qrCode.ts のような名前があると、import './QRCode' が別のファイルに解決されて壊れる。
const clashes = (names: string[]) => {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const n of names) {
    // 拡張子を除いた名前で比べる（import は拡張子なしで書くため）
    const key = n.replace(/\.(tsx?|jsx?|mjs)$/, '').toLowerCase();
    const prev = seen.get(key);
    if (prev && prev !== n.replace(/\.(tsx?|jsx?|mjs)$/, '')) out.push(`${prev} / ${n}`);
    else seen.set(key, n.replace(/\.(tsx?|jsx?|mjs)$/, ''));
  }
  return out;
};

describe('大文字小文字だけ違うファイル名を置かない', () => {
  const root = join(__dirname, '../scripts/catalog');
  for (const lib of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name.endsWith('-library')).map((d) => d.name)) {
    it(lib, () => {
      // 部品の本体（.example / .snippet-test を除く）
      const names = readdirSync(join(root, lib)).filter((f) => /\.(tsx?|jsx?|mjs)$/.test(f) && !/\.(example|snippet-test)\./.test(f));
      expect(clashes(names)).toEqual([]);
    });
  }
  it('登録済みの部品のファイル一覧（利用先へ同じフォルダに配置される）', async () => {
    const bad: string[] = [];
    for (const s of await new CatalogStore().list()) {
      const c = clashes(s.files.map((f) => f.name));
      if (c.length) bad.push(`${s.title}: ${c.join(', ')}`);
    }
    expect(bad).toEqual([]);
  });
  it('検出の確認', () => {
    expect(clashes(['QRCode.tsx', 'qrCode.ts'])).toEqual(['QRCode / qrCode.ts']);
    expect(clashes(['QRCode.tsx', 'QRCode.example.tsx', 'qrEncode.ts'])).toEqual([]);
  });
});
