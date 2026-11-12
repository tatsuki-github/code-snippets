import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { search } from '../backend/src/catalog/service';
import { CatalogStore, projectRoot } from '../backend/src/catalog/store';

const dir = join(projectRoot, 'scripts/catalog/databricks-library');
const read = (f: string) => readFileSync(join(dir, f), 'utf8');
const snippets = await new CatalogStore(join(projectRoot, 'data/snippets')).list();
const library = snippets.filter((s) => String(s.source?.path ?? '').startsWith('scripts/catalog/databricks-library/'));
const mainOf = (id: string) => snippets.find((s) => s.id === id)!.files[0]!.name;
const BASIC = ['conftest.py', 'dbx_config.py', 'bronze_ingest.py', 'spark_clean.py', 'dq_checks.py', 'delta_merge.py', 'lakehouse_job.py', 'dlt_pipeline.py', 'delta_maintenance.py', 'uc_grants.py', 'uc_setup.sql', 'databricks.yml', 'ci-databricks.yml'];
// 難度の高い案件向け（遅延データ・増分処理・ストリーム・移行の検証・スキーマ変更・復旧・排他とバックフィル・ML・性能・個人情報・費用）
const ADVANCED = ['scd2_history.py', 'cdf_incremental.py', 'stream_merge.py', 'table_reconcile.py', 'schema_evolution.py', 'delta_recovery.py', 'job_control.py', 'point_in_time_join.py', 'perf_diagnose.py', 'pii_erasure.py', 'system_tables_monitoring.sql'];
const MAINS = [...BASIC, ...ADVANCED];

describe('Databricks の部品がカタログに登録されている', () => {
  it('24 件すべてが ready で、同梱テストと検証記録（型/構文 + 単体）を持つ', () => {
    expect(library.map((s) => s.files[0]!.name).sort()).toEqual([...MAINS].sort());
    for (const s of library) {
      const name = s.files[0]!.name;
      expect(s.reuse.status, name).toBe('ready');
      expect(s.tags, name).toEqual(expect.arrayContaining(['Databricks', 'データ基盤', 'authored']));
      expect(s.files.some((f) => f.role === 'test' && /^test_.*\.py$/.test(f.name)), name).toBe(true);
      expect(s.files.filter((f) => f.role === 'example'), name).toHaveLength(1);
      const [hit] = search(snippets, s.title, { verifiedOnly: true, hasTests: true, limit: 1 });
      expect(hit?.id, name).toBe(s.id);
      expect(hit!.freshness.kinds, name).toEqual(expect.arrayContaining(['typecheck', 'unit']));
      const unit = s.verification!.checks.find((c) => c.kind === 'unit')!;
      expect(unit.command, name).toBe('npm run catalog:test-databricks');
      expect(unit.environment, name).toMatch(/\d+ passed/);
    }
  });

  it('登録されたファイルが、ソースと一致する（登録し忘れがない）', () => {
    for (const s of library) for (const f of s.files) {
      const source = f.role === 'example' ? (f.name === 'example.py' && s.files[0]!.name === 'conftest.py' ? 'spark_test_kit.example.py' : s.files[0]!.name.replace(/\.(py|sql|yml)$/, `.example.${f.name.split('.').pop()}`)) : f.name;
      expect(f.code, `${s.files[0]!.name}: ${f.name}`).toBe(read(source).replace(/\r\n/g, '\n'));
    }
    // フォルダーにあるテストは、どれかの部品に同梱されている
    const bundled = new Set(library.flatMap((s) => s.files.map((f) => f.name)));
    for (const f of readdirSync(dir).filter((n) => /^test_.*\.py$/.test(n))) expect(bundled.has(f), f).toBe(true);
  });

  it('Spark を使うテストには conftest.py が同梱され、実装が import する同梱ファイルもそろっている', () => {
    for (const s of library) {
      const names = new Set(s.files.map((f) => f.name));
      for (const f of s.files.filter((x) => x.name.endsWith('.py') && x.role !== 'example')) {
        for (const m of f.code.matchAll(/^(?:from|import) (\w+)/gm)) {
          const module = m[1]!;
          if (MAINS.includes(`${module}.py`) || module === 'conftest') expect(names.has(`${module}.py`), `${s.files[0]!.name}: ${f.name} が ${module} を import`).toBe(true);
        }
      }
    }
  });

  it('Databricks 上で未確認の点を、制約に明記している', () => {
    for (const s of library) {
      const limitations = s.reuse.limitations.join('\n');
      const name = s.files[0]!.name;
      if (/dlt_pipeline|uc_setup|databricks\.yml|ci-databricks|bronze_ingest|system_tables|pii_erasure/.test(name)) expect(limitations, name).toMatch(/未実行|Databricks 上だけで動く|未検証/);
      expect(limitations, name).toMatch(/確認済み|検査済み|確認した/);
      expect(s.description, name).toContain('動作環境:');
    }
    const requirements = Object.fromEntries(library.map((s) => [s.files[0]!.name, s.reuse.requirements.join(' ')]));
    expect(requirements['dlt_pipeline.py']).toContain('Databricks 上でしか動かない部分');
    expect(requirements['dbx_config.py']).toContain('Spark 不要');
  });
});

describe('Databricks の依頼文から部品が見つかる', () => {
  const cases: [string, string][] = [
    ['PySpark のテスト', 'conftest.py'],
    ['Delta Lake MERGE', 'delta_merge.py'],
    ['SCD Type 2', 'delta_merge.py'],
    ['履歴管理 SCD', 'delta_merge.py'],
    ['Auto Loader', 'bronze_ingest.py'],
    ['データパイプライン ETL', 'bronze_ingest.py'],
    ['データクレンジング', 'spark_clean.py'],
    ['データ品質 検査', 'dq_checks.py'],
    ['Delta Live Tables', 'dlt_pipeline.py'],
    ['宣言型パイプライン', 'dlt_pipeline.py'],
    ['Unity Catalog 権限', 'uc_grants.py'],
    ['行フィルター 列マスク', 'uc_setup.sql'],
    ['Asset Bundles', 'databricks.yml'],
    ['Databricks CI/CD', 'ci-databricks.yml'],
    ['OPTIMIZE VACUUM', 'delta_maintenance.py'],
    ['ジョブパラメーター', 'dbx_config.py'],
    ['データ基盤設計書', 'data-platform-design-template.md'],
    ['Databricks SQL', 'databricksSql.ts'],
    ['SQLウェアハウスに問い合わせ', 'databricksSql.ts'],
    // 難度の高い案件
    ['遅れて届いたデータ SCD', 'scd2_history.py'],
    ['履歴の訂正', 'scd2_history.py'],
    ['Change Data Feed', 'cdf_incremental.py'],
    ['増分集計', 'cdf_incremental.py'],
    ['Structured Streaming', 'stream_merge.py'],
    ['foreachBatch', 'stream_merge.py'],
    ['データ突合', 'table_reconcile.py'],
    ['DWH移行 検証', 'table_reconcile.py'],
    ['スキーマ変更', 'schema_evolution.py'],
    ['データ契約', 'schema_evolution.py'],
    ['ロールバック', 'delta_recovery.py'],
    ['誤更新の調査', 'delta_recovery.py'],
    ['ConcurrentAppendException', 'job_control.py'],
    ['特徴量 リーク', 'point_in_time_join.py'],
    ['パフォーマンスチューニング', 'perf_diagnose.py'],
    ['データスキュー', 'perf_diagnose.py'],
    ['個人情報 削除依頼', 'pii_erasure.py'],
    ['コスト最適化', 'system_tables_monitoring.sql'],
    ['リネージ', 'system_tables_monitoring.sql'],
    ['移行計画書', 'databricks-migration-plan-template.md'],
    ['本番移行前チェック', 'databricks-production-readiness-checklist.md'],
  ];
  it.each(cases)('%s → %s', (query, file) => {
    const [first] = search(snippets, query, { limit: 3 });
    expect(mainOf(first!.id)).toBe(file);
    expect(first!.match.confidence).not.toBe('low');
  });

  it('広い依頼（Databricks・メダリオン・データ基盤）では、Databricks の部品が上位を占める', () => {
    for (const query of ['Databricks', 'メダリオンアーキテクチャ', 'Databricksの案件でデータ基盤を構築したい', 'Delta Lake', 'PySpark']) {
      const results = search(snippets, query, { limit: 5 });
      const ours = results.filter((r) => MAINS.includes(mainOf(r.id)) || ['data-platform-design-template.md', 'databricksSql.ts'].includes(mainOf(r.id)));
      expect(ours.length, query).toBeGreaterThanOrEqual(Math.min(4, results.length));
      expect(MAINS.includes(mainOf(results[0]!.id)) || mainOf(results[0]!.id) === 'data-platform-design-template.md', `${query}: ${results[0]!.title}`).toBe(true);
    }
    expect(search(snippets, 'メダリオンアーキテクチャ', { limit: 5 }).map((r) => mainOf(r.id))).toContain('lakehouse_job.py');
    // language で Python に絞れる
    expect(search(snippets, 'Databricks', { language: 'python', limit: 20 }).every((r) => mainOf(r.id).endsWith('.py'))).toBe(true);
  });
});

describe('難度の高い案件向けの部品', () => {
  it('advanced のタグで絞り込め、バックフィルと排他の依頼でも上位に出る', () => {
    const advanced = library.filter((s) => s.tags.includes('advanced')).map((s) => s.files[0]!.name).sort();
    expect(advanced).toEqual([...ADVANCED].sort());
    for (const [query, file] of [['バックフィル', 'job_control.py'], ['排他制御', 'job_control.py'], ['GDPR', 'pii_erasure.py'], ['仮名化', 'pii_erasure.py']] as const) {
      expect(search(snippets, query, { limit: 3 }).map((r) => mainOf(r.id)), query).toContain(file);
    }
    const top = search(snippets, 'Databricks 高度', { limit: 12 }).map((r) => mainOf(r.id));
    expect(top.filter((f) => ADVANCED.includes(f)).length).toBeGreaterThanOrEqual(10);
  });

  it('移行計画書と本番移行前チェックリストの形式', () => {
    const doc = (f: string) => readFileSync(join(projectRoot, 'scripts/catalog/scaffold-library', f), 'utf8');
    const plan = doc('databricks-migration-plan-template.md');
    expect([...plan.matchAll(/^## (\d+)\. /gm)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const word of ['棚卸し', '波', '突き合わせ', '並行稼働', '切り戻し', '合格の基準', '過去分']) expect(plan, word).toContain(word);
    const checklist = doc('databricks-production-readiness-checklist.md');
    const items = checklist.split('\n').filter((l) => /^- \[ \] /.test(l));
    expect(items.length).toBeGreaterThanOrEqual(45);
    expect(new Set(items).size).toBe(items.length);
    expect(checklist.split('\n').filter((l) => /^- \[(?! \] )/.test(l))).toEqual([]);
    expect([...checklist.matchAll(/^## (\d+)\. /gm)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const f of ['databricks-migration-plan-template.md', 'databricks-production-readiness-checklist.md']) {
      const lines = doc(f).split('\n');
      let columns = 0;
      lines.forEach((line, i) => {
        if (/^\|/.test(line)) {
          const n = line.split('|').length;
          if (columns === 0) columns = n;
          expect(n, `${f}:${i + 1}`).toBe(columns);
        } else columns = 0;
        expect((line.match(/〔/g) ?? []).length, `${f}:${i + 1}`).toBe((line.match(/〕/g) ?? []).length);
      });
      // 使い方で案内している部品が、カタログに実在する
      for (const m of doc(f.replace('.md', '.example.md')).matchAll(/\b(table_reconcile|job_control|delta_recovery|dq_checks|perf_diagnose|pii_erasure|system_tables_monitoring)\b/g)) {
        expect(MAINS.some((x) => x.startsWith(m[1]!)), m[1]).toBe(true);
      }
    }
  });
});

describe('データ基盤設計書テンプレート', () => {
  const t = readFileSync(join(projectRoot, 'scripts/catalog/scaffold-library/data-platform-design-template.md'), 'utf8');
  it('章が 1 から連続し、Databricks の設計に必要な項目がある', () => {
    const numbers = [...t.matchAll(/^## (\d+)\. /gm)].map((m) => Number(m[1]));
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const word of ['Bronze', 'Silver', 'Gold', 'Unity Catalog', '個人情報', '行フィルター', 'データ品質', '費用', '再実行', '並行稼働', 'サービスプリンシパル', 'Asset Bundles']) expect(t, word).toContain(word);
    expect([...t.matchAll(/```mermaid\n(\w+ ?\w*)/g)].map((m) => m[1])).toEqual(['flowchart LR']);
  });
  it('表の列数がそろい、置き換え箇所の形式が崩れていない', () => {
    const lines = t.split('\n');
    let inFence = false, columns = 0;
    lines.forEach((line, i) => {
      if (/^```/.test(line)) { inFence = !inFence; columns = 0; return; }
      if (inFence) return;
      if (/^\|/.test(line)) {
        const n = line.split('|').length;
        if (columns === 0) { columns = n; expect(lines[i + 1], `${i + 1} 行目の区切り`).toMatch(/^\|(?:\s*:?-{3,}:?\s*\|)+$/); }
        expect(n, `${i + 1} 行目の列数`).toBe(columns);
      } else columns = 0;
      expect((line.match(/〔/g) ?? []).length, `${i + 1} 行目`).toBe((line.match(/〕/g) ?? []).length);
    });
    expect(inFence).toBe(false);
  });
});

// Spark を使わないテストは、pytest があればここでも実行する（Spark を使うテストは CI の databricks ジョブで実行する）
const hasPytest = spawnSync('python3', ['-m', 'pytest', '--version']).status === 0;
describe.skipIf(!hasPytest)('Spark を使わない部品の pytest', () => {
  it('dbx_config / uc_grants / uc_setup.sql の検査が通る', () => {
    const r = spawnSync('python3', ['-m', 'pytest', '-q', '-p', 'no:cacheprovider', 'test_dbx_config.py', 'test_uc_grants.py', 'test_uc_setup_sql.py'], { cwd: dir, encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toMatch(/2[0-9] passed/);
  });
});
