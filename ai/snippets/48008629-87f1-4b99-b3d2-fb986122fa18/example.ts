import { readFile } from 'node:fs/promises';
import { parseToml, parseYaml, parseYamlAll, ConfigParseError } from './configFormats';

// 設定ファイルを安全に読む（タグによるオブジェクト生成・コード実行なし。YAML 爆弾・深い入れ子・巨大な文書に上限）
try {
  const compose = parseYaml(await readFile('docker-compose.yml', 'utf8')) as { services?: Record<string, unknown> };
  console.log(Object.keys(compose.services ?? {}));
  const cargo = parseToml(await readFile('Cargo.toml', 'utf8')) as { package?: { name?: string } };
  console.log(cargo.package?.name);
} catch (e) {
  if (e instanceof ConfigParseError) console.error(e.message); // 例: 12 行目: キーが重複しています: image
  else throw e;
}

console.log(parseYamlAll('a: 1\n---\nb: 2\n')); // 複数文書: [{ a: 1 }, { b: 2 }]
console.log(parseYaml('x: &base {k: 1}\ny:\n  <<: *base\n  z: 2\n')); // アンカー・エイリアス・マージキー
console.log(parseToml('big = 9007199254740993\nd = 2026-01-31T09:00:00+09:00\n')); // 大きな整数は bigint、日時は文字列
