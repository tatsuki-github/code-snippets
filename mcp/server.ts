import { McpServer } from '@modelcontextprotocol/server';
import semver from 'semver';
import { z } from 'zod';
import { CatalogService } from '../backend/src/catalog/service';
import { CatalogError, CatalogStore } from '../backend/src/catalog/store';
import { snippetFileNameRe } from '../shared/snippet';

const runtime = z.enum(['browser', 'node']);
const target = z.object({
  runtime: runtime.optional(),
  framework: z.enum(['vite', 'nextjs', 'express']).optional(),
  packages: z.record(z.string(), z.string()).optional().describe('利用先パッケージの依存一覧と宣言バージョン範囲。'),
  packageVersions: z.record(z.string(), z.string().refine(version => semver.valid(version) !== null, 'SemVerの実バージョンを指定してください'))
    .optional().describe('利用先パッケージのロックファイル等で解決された依存の実バージョン。判明した項目はpackagesの範囲より優先して照合する。'),
});
const id = z.string().uuid();
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const instructions = '再利用部品を探し、利用先の実装とテストに組み込むためのカタログです。検索時に言語・実行環境・readinessを指定できます。採用前にget_integration_bundleで依存・制約・配置・検証項目を確認し、manifestのfingerprintを使ってget_snippet_filesで実装と使用例を取得してください。';

async function resultOf(read: () => Promise<unknown>, overLimit: string) {
  try {
    const result = await read();
    const text = JSON.stringify(result);
    if (text.length > 180_000) throw new CatalogError(overLimit, 413);
    return { content: [{ type: 'text' as const, text }], structuredContent: { result } };
  } catch (error) {
    return { isError: true, content: [{ type: 'text' as const, text: error instanceof Error ? error.message : String(error) }] };
  }
}

export function createServer(directory?: string) {
  const server = new McpServer({ name: 'code-snippets', version: '2.1.0' }, { instructions });
  const service = new CatalogService(new CatalogStore(directory));

  server.registerTool('search_snippets', {
    description: '用途・名前・タグから再利用部品を検索。日本語の依頼文も利用可能。readiness:ready と language・runtime で絞り込める。match.mode が partial / segmented の場合は理由と用途を確認する。',
    inputSchema: z.object({
      query: z.string().max(1000).default(''),
      readiness: z.enum(['ready', 'draft']).optional(),
      category: z.string().optional(),
      runtime: runtime.optional(),
      language: z.string().trim().min(1).max(40).optional(),
      limit: z.number().int().min(1).max(20).default(10),
      target: target.optional(),
    }),
    annotations,
  }, args => resultOf(() => service.search(args.query, args), '検索結果の出力上限です。limitを減らしてください'));

  server.registerTool('get_snippet', {
    description: '指定IDの導入条件・使用例・検証情報とファイル一覧を取得。返されたfingerprintで実装と使用例を同じ版から取得できる。',
    inputSchema: z.object({ id }),
    annotations,
  }, args => resultOf(() => service.detail(args.id), '詳細の出力上限です。ローカルの正本JSONを参照してください'));

  server.registerTool('get_snippet_file', {
    description: '同一スニペット内の指定ファイルを全文取得。導入情報を取得したときのfingerprintを渡すと、取得時に変更を検知する。',
    inputSchema: z.object({ id, filename: z.string(), fingerprint: fingerprint.optional() }),
    annotations,
  }, args => resultOf(() => service.file(args.id, args.filename, args.fingerprint), 'ファイルの出力上限です。ローカルの正本JSONを参照してください'));

  server.registerTool('get_snippet_files', {
    description: '指定IDとfingerprintで、実装と導入ガイド指定の使用例を同じ版から一括取得。filenamesで対象を限定できる。roleを見て実装と使用例を分ける。',
    inputSchema: z.object({ id, fingerprint, filenames: z.array(z.string().regex(snippetFileNameRe)).min(1).max(32).optional() }),
    annotations,
  }, args => resultOf(
    () => service.files(args.id, args.fingerprint, args.filenames),
    'ファイル一括取得の出力上限です。同じfingerprintでfilenamesを絞るか、get_snippet_fileで個別取得してください',
  ));

  server.registerTool('get_integration_bundle', {
    description: '最大10件の導入条件・依存競合・配置・検証項目・利用記録テンプレートを取得。conflictsでは同じ依存の全要件を照合する。target.packageVersionsで利用先の実バージョンも確認できる。format:compact はガイド全文を省略する。',
    inputSchema: z.object({
      ids: z.array(id).min(1).max(10),
      target: target.optional(),
      format: z.enum(['full', 'compact']).default('full'),
    }),
    annotations,
  }, args => resultOf(
    () => service.bundle(args.ids, args.target, args.format),
    '導入情報の出力上限です。formatをcompactにするか、idsの件数を減らしてください',
  ));

  server.registerPrompt('implement_with_snippets', {
    title: 'スニペットを使って実装する',
    description: '既存の構成を確認し、部品選びから正常系・失敗時の実行確認まで進めるための依頼テンプレート。',
    argsSchema: z.object({ task: z.string().trim().min(1).max(6000) }),
  }, ({ task }) => ({
    messages: [{
      role: 'user',
      content: {
        type: 'text',
        text: [
          '以下の案件を対象リポジトリに実装してください。',
          '1. リポジトリの指示・既存実装・テストを読み、入出力と受け入れ条件を決める。',
          '2. 必要な機能ごとにsearch_snippetsで検索し、readiness、言語、実行環境、用途を確認する。',
          '3. 採用候補をまとめてget_integration_bundle（format:compact）で照合する。利用先の依存一覧をtarget.packages、ロックファイル等で確認できた実バージョンをtarget.packageVersionsに渡す。競合・配置・制約・未確認の条件を確認する。',
          '4. manifestのfingerprintを使い、get_snippet_filesで実装と使用例を取得する。相対importを保ち、既存構成に合わせて実装する。',
          '5. 実際の入口から正常系、境界値、失敗時を検証する。使用した部品、調整点、実行したテストと未確認事項を記録する。',
          '',
          '案件の依頼内容',
          task,
        ].join('\n'),
      },
    }],
  }));

  return server;
}
