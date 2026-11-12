import { McpServer, ResourceTemplate } from '@modelcontextprotocol/server';
import semver from 'semver';
import { z } from 'zod';
import { CatalogService, guide } from '../backend/src/catalog/service';
import { CatalogError, CatalogStore } from '../backend/src/catalog/store';
import { snippetFileNameRe } from '../shared/snippet';

const runtime = z.enum(['browser', 'node', 'workers', 'deno', 'bun']);
const conventions = z.object({
  fileNaming: z.enum(['camelCase', 'kebab-case', 'PascalCase', 'snake_case']).optional().describe('利用先のファイル名規約。'),
  pathAlias: z.string().max(100).optional().describe('例: @/lib。importPathの提案に使う。'),
  testRunner: z.enum(['vitest', 'jest', 'node:test']).optional().describe('利用先のテストランナー。jestはテストを変換して返す。'),
  importExtensions: z.enum(['none', 'js', 'ts']).optional().describe('相対importの拡張子。NodeNext等ではjs。'),
});
const target = z.object({
  runtime: runtime.optional(),
  conventions: conventions.optional(),
  framework: z.enum(['vite', 'nextjs', 'express']).optional(),
  packages: z.record(z.string(), z.string()).optional().describe('利用先パッケージの依存一覧と宣言バージョン範囲。'),
  packageVersions: z.record(z.string(), z.string().refine(version => semver.valid(version) !== null, 'SemVerの実バージョンを指定してください'))
    .optional().describe('利用先パッケージのロックファイル等で解決された依存の実バージョン。判明した項目はpackagesの範囲より優先して照合する。'),
});
const id = z.string().uuid();
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const instructions = '再利用部品を探し、利用先の実装とテストに組み込むためのカタログです。検索時に言語・実行環境・readinessを指定できます。採用前にget_integration_bundleで依存・制約・配置・検証項目を確認し、manifestのfingerprintを使ってget_snippet_filesで実装・使用例・テストを取得してください。部品の組み合わせはsearch_recipes / get_recipeで案件の構成例を参照できます。検証済み・テスト同梱の部品はverifiedOnly / hasTestsで絞れます。コード以外の成果物（Excel・帳票HTML/PDF・グラフ・QRコード・スライド・ランディングページ・ER図・CLI・提案書や設計書などの文書テンプレート）も収録しています。Databricksの案件向けには、PySpark / Delta Lake / Unity Catalog / Asset Bundlesの部品（タグ Databricks、同梱テストはpytest）があります。遅延データを含むSCD2・Change Data Feed・ストリーミング・移行の突き合わせ・スキーマ変更・復旧・バックフィル・性能診断・個人情報の削除など難度の高い課題の部品はタグ advanced です。検索結果のmatch.confidenceがlowの場合は該当する部品がない可能性が高いので、無理に採用しないでください。';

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

function promptOf(lines: string[]) {
  return { messages: [{ role: 'user' as const, content: { type: 'text' as const, text: lines.join('\n') } }] };
}

export function createServer(directory?: string) {
  const server = new McpServer({ name: 'code-snippets', version: '2.4.0' }, { instructions });
  const service = new CatalogService(new CatalogStore(directory));

  server.registerTool('search_snippets', {
    description: '用途・名前・タグから再利用部品を検索。日本語の依頼文も利用可能。readiness:ready と language・runtime で絞り込める。match.confidence が low の結果は一部の語だけの一致で、専用の部品がない可能性が高い（purpose が合わなければ採用しない）。match.mode が partial / segmented の場合は理由と用途を確認する。',
    inputSchema: z.object({
      query: z.string().max(1000).default(''),
      readiness: z.enum(['ready', 'draft']).optional(),
      category: z.string().optional(),
      runtime: runtime.optional(),
      language: z.string().trim().min(1).max(40).optional(),
      verifiedOnly: z.boolean().optional().describe('現在のコードで検証記録がある部品だけ'),
      hasTests: z.boolean().optional().describe('テストを同梱する部品だけ'),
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
    description: '指定IDとfingerprintで、実装と導入ガイド指定の使用例を同じ版から一括取得。filenamesで対象を限定できる（同梱テストはtestsにあるファイル名を指定）。conventionsを渡すとファイル名・相対import・テストランナーを利用先の規約に合わせて返す。roleを見て実装・使用例・テストを分ける。',
    inputSchema: z.object({ id, fingerprint, filenames: z.array(z.string().regex(snippetFileNameRe)).min(1).max(32).optional(), conventions: conventions.optional() }),
    annotations,
  }, args => resultOf(
    () => service.files(args.id, args.fingerprint, args.filenames, args.conventions),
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

  server.registerTool('search_recipes', {
    description: '案件の構成例（部品の組み合わせ）を依頼文から検索。使われている部品・配置・テストの観点を返す。',
    inputSchema: z.object({ query: z.string().trim().min(1).max(1000), limit: z.number().int().min(1).max(10).default(5) }),
    annotations,
  }, args => resultOf(() => service.searchRecipes(args.query, args.limit), '検索結果の出力上限です。limitを減らしてください'));

  server.registerTool('get_recipe', {
    description: 'search_recipesで見つけた構成例の詳細。部品のID・配置・調整点、案件側の結線ファイル(glue)、テストの一覧を返す。includeFilesで結線ファイルやテストの実物も取得できる。部品の実装自体はget_integration_bundle→get_snippet_filesで取得する。',
    inputSchema: z.object({ name: z.string().regex(/^[\w.-]+$/), includeFiles: z.array(z.string().max(200)).max(12).optional() }),
    annotations,
  }, args => resultOf(() => service.recipe(args.name, args.includeFiles), '構成例の出力上限です。includeFilesを減らしてください'));

  server.registerResource('snippet', new ResourceTemplate('snippet://{id}', {
    list: async () => ({
      resources: [...(await service.titles())].map(([id, title]) => ({ uri: `snippet://${id}`, name: title, mimeType: 'text/markdown' })),
    }),
  }), { title: 'スニペットの導入ガイド', description: '用途・制約・検証記録・導入手順を含む導入ガイド（Markdown）。', mimeType: 'text/markdown' },
  async (uri, variables) => {
    const snippet = await service.store.get(String(variables.id));
    return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text: guide(snippet) }] };
  });

  server.registerResource('recipe', new ResourceTemplate('recipe://{name}', {
    list: async () => ({
      resources: (await service.listRecipes()).map(recipe => ({ uri: `recipe://${recipe.name}`, name: recipe.title, mimeType: 'application/json' })),
    }),
  }), { title: '案件の構成例', description: '部品の組み合わせ・配置・テストの観点（JSON）。', mimeType: 'application/json' },
  async (uri, variables) => ({
    contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(await service.recipe(String(variables.name))) }],
  }));

  server.registerPrompt('review_with_snippets', {
    title: '既存コードをカタログの部品と照らして見直す',
    description: '利用先の既存実装を、同じ用途の部品と比べて抜け・境界値・セキュリティ上の差を洗い出す。',
    argsSchema: z.object({ target: z.string().trim().min(1).max(6000).describe('見直したいファイル・機能') }),
  }, ({ target: focus }) => promptOf([
    '以下の既存実装を、カタログの部品と比べて見直してください。変更は提案にとどめ、明示的に依頼されるまで書き換えない。',
    '1. 対象のコードを読み、扱うデータ・入出力・失敗時の挙動を整理する。',
    '2. search_snippets（verifiedOnly:true）で同じ用途の部品を探し、get_snippet で invariants・limitations・checks を読む。',
    '3. 部品が守っている条件のうち、対象が満たしていないものを、再現できる入力例つきで一覧にする。',
    '4. 部品の同梱テスト（get_snippet_files のtests）を対象に当てはめられるか確認し、差があれば指摘する。',
    '5. 置き換えが妥当か、部分的に取り込むか、現状維持かを理由とともに提案する。',
    '', '見直す対象', focus,
  ]));

  server.registerPrompt('migrate_to_snippet', {
    title: '自前実装を部品へ置き換える',
    description: '既存の自前実装を、挙動を保ったまま部品へ移行する手順。',
    argsSchema: z.object({ target: z.string().trim().min(1).max(6000).describe('置き換えたい実装') }),
  }, ({ target: focus }) => promptOf([
    '以下の自前実装を、カタログの部品へ挙動を保って置き換えてください。',
    '1. 置き換え前に、現在の挙動を固定するテストを書く（なければ追加）。',
    '2. search_snippets と get_integration_bundle（format:compact）で候補の制約・競合・配置を確認する。',
    '3. get_snippet_files（conventions に利用先の規約を渡す）で実装とテストを取得し、既存の構成に配置する。',
    '4. 呼び出し側を部品に切り替え、手順1のテストと部品の同梱テストの両方を通す。',
    '5. 挙動が変わる箇所（丸め・エラー型・境界値）は一覧にして報告し、採用した部品を .snippet-usage.json に記録する。',
    '', '置き換える対象', focus,
  ]));

  server.registerPrompt('add_tests_for_snippet', {
    title: '導入済みの部品にテストを足す',
    description: '導入済みの部品について、同梱テストの取り込みと利用先固有のテストの追加を行う。',
    argsSchema: z.object({ snippet: z.string().trim().min(1).max(1000).describe('部品の名前または用途') }),
  }, ({ snippet }) => promptOf([
    '導入済みの部品に対するテストを整えてください。',
    '1. search_snippets で部品を特定し、get_snippet で tests（同梱テスト）の有無を確認する。',
    '2. 同梱テストがあれば get_snippet_files の filenames に指定して取得し、利用先のテストランナーと配置に合わせて追加して実行する。',
    '3. なければ manifest の invariants と checks を観点に、正常系・境界値・失敗時のテストを利用先の入口から書く。',
    '4. 実行結果（成功・失敗・未確認）を記録する。部品側の不具合を見つけたらカタログ側の修正案として別に報告する。',
    '', '対象の部品', snippet,
  ]));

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
          '4. manifestのfingerprintを使い、get_snippet_filesで実装と使用例を取得する（利用先のファイル名規約・テストランナーはconventionsに渡す）。相対importを保ち、既存構成に合わせて実装する。同梱テスト（tests）があれば取得して実行する。',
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
