import { describe, expect, it } from 'vitest';
import { planComposeTestStack } from './composeEphemeralTestStack';

describe('composeEphemeralTestStack', () => {
  it('実行ごとに固有のプロジェクト名で、起動（待機つき）と後始末（ボリューム・孤立コンテナ込み）の引数を作る', () => {
    const r = planComposeTestStack({ run: 'pr-123', attempt: 2, file: 'docker/compose.test.yml' });
    expect(r.project).toBe('ci-pr-123-2');
    expect(r.up).toEqual(['compose', '--project-name', 'ci-pr-123-2', '--file', 'docker/compose.test.yml', 'up', '--wait', '--wait-timeout', '60']);
    expect(r.down).toEqual(['compose', '--project-name', 'ci-pr-123-2', '--file', 'docker/compose.test.yml', 'down', '--volumes', '--remove-orphans']);
  });
  it('試行回数が違えば別のプロジェクト（前回の残りと衝突しない）', () => {
    const a = planComposeTestStack({ run: 'r', attempt: 1, file: 'c.yaml' });
    const b = planComposeTestStack({ run: 'r', attempt: 2, file: 'c.yaml' });
    expect(a.project).not.toBe(b.project);
  });
  it('不正な実行名（大文字・記号・長すぎる）・試行回数の範囲外は拒否する', () => {
    for (const run of ['Run', 'a b', '-x', '', 'a'.repeat(37), 'x;rm']) expect(() => planComposeTestStack({ run, attempt: 1, file: 'c.yml' }), run).toThrow();
    for (const attempt of [0, 10_000, 1.5]) expect(() => planComposeTestStack({ run: 'r', attempt, file: 'c.yml' }), String(attempt)).toThrow();
  });
  it('Compose ファイルは相対パスの .yml/.yaml だけ（絶対パス・親ディレクトリ・オプション風の名前は拒否）', () => {
    for (const file of ['/etc/c.yml', '../c.yml', 'a/../c.yml', '-f.yml', 'c.json', 'c.yml;x', 'a b.yml']) expect(() => planComposeTestStack({ run: 'r', attempt: 1, file }), file).toThrow();
    expect(planComposeTestStack({ run: 'r', attempt: 1, file: 'a/b/compose.v2.yaml' }).up).toContain('a/b/compose.v2.yaml');
  });
});
