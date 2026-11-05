/**
 * Add curated reusable snippets extracted from aiplatform projects.
 * Idempotent by source.path — skips if a snippet with the same source.path already exists.
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet, type Snippet } from '../../shared/snippet';

const platformRoot = join(projectRoot, '..');

type Spec = {
  title: string;
  purpose: string;
  note: string;
  path: string;
  commit: string;
  tags: string[];
  runtime: 'browser' | 'node' | 'universal';
  category?: string;
  aliases?: string[];
  useCases?: string[];
  notFor?: string[];
  invariants?: string[];
  limitations?: string[];
  requirements?: string[];
  dependencies?: Snippet['reuse']['dependencies'];
  /** When set, use this code instead of reading the file (adapted extract). */
  code?: string;
  fileName?: string;
  modified?: boolean;
  modificationNote?: string;
  example: string;
  exampleName?: string;
};

const chatbot = '1af081ca97ae3e2f52b2b1e19566064f5f05e5e5';
const studio = '2d2849b5a561c0f279762d96d407200be614d803';
const auth = '9434a46f6f6b1c69b6d5ce6587f9085d906d5127';

const multipartGuardCode = `import type { RequestHandler } from 'express';

/**
 * multipart 受付前に Content-Length が分かっている場合、合計上限を超えるリクエストを早期拒否する。
 * （multer が全ファイルをメモリに載せる前の OOM 緩和。ヘッダ省略時は通過）
 */
export function createMultipartTotalSizeGuard(maxTotalBytes: number): RequestHandler {
  // multipart 境界・ヘッダ分の余裕
  const maxAllowed = Math.ceil(maxTotalBytes * 1.15) + 512 * 1024;

  return (req, res, next) => {
    const raw = req.headers['content-length'];
    if (raw === undefined || raw === '') {
      next();
      return;
    }
    const contentLength = Number(raw);
    if (!Number.isFinite(contentLength) || contentLength < 0) {
      next();
      return;
    }
    if (contentLength > maxAllowed) {
      const maxMb = maxTotalBytes / (1024 * 1024);
      res.status(413).json({
        error: \`1回のアップロードは合計\${maxMb}MBまでです\`,
        code: 'TOTAL_TOO_LARGE',
      });
      return;
    }
    next();
  };
}
`;

const grossProfitMarginMathCode = `/** 管理画面・課金まわりで使う粗利計算の純関数 */

export const DEFAULT_GROSS_PROFIT_MARGIN_PCT = 35;

export function normalizeMarginPct(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(100, Math.max(0, n));
}

/** 原価 USD に粗利を上乗せした販売価格 USD を返す */
export function applyGrossProfitMarginUsd(costUsd: number, marginPct: number): number {
  if (!Number.isFinite(costUsd) || costUsd <= 0) return 0;
  if (!Number.isFinite(marginPct) || marginPct <= 0) return costUsd;
  const ratio = 1 - marginPct / 100;
  if (ratio <= 0) return costUsd;
  return costUsd / ratio;
}
`;

const claudeSamplingCode = `/**
 * Claude のうち sampling params（temperature 等）が deprecated な世代。
 * カタログの supportsTemperature 誤設定でも ValidationException を防ぐ。
 * 対象: Sonnet 5 / Sonnet 5.5、Opus 4.7 / 4.8、Opus 5 / 5.5
 */
export function isClaudeSamplingTemperatureDeprecated(menuValueOrModelId: string): boolean {
  const s = menuValueOrModelId.toLowerCase();
  if (s.includes('claude-sonnet-5-5')) return true;
  // Sonnet 5（Sonnet 4.5 / 4.6 は除外。\`claude-sonnet-5\` の直後が桁や \`-\` でない）
  if (/claude-sonnet-5(?:$|[^0-9-])/.test(s)) return true;
  if (s.includes('claude-opus-4-7') || s.includes('claude-opus-4-8')) return true;
  if (/claude-opus-5(?:$|[^0-9]|-)/.test(s)) return true;
  return false;
}

/**
 * Claude Sonnet 5.5 は thinking OFF に \`disabled\` を使えず、
 * フィールド省略時は adaptive になる。事前思考を抑えるには \`between_tools\` を送る。
 */
export function usesBetweenToolsThinkingOff(modelId: string): boolean {
  return modelId.includes('claude-sonnet-5-5') || /sonnet-5-5(?:$|[^0-9])/.test(modelId);
}
`;

const sanitizeReturnPathCode = `/**
 * Allow only same-origin relative return paths (blocks open redirects).
 * Returns \`pathname + search + hash\` or null.
 * @param origin 比較に使う origin（例: window.location.origin）
 * @param isDisallowedPath サインイン画面など戻り先にしない pathname 判定（任意）
 */
export function sanitizeReturnPath(
  raw: string | null | undefined,
  origin: string,
  isDisallowedPath?: (pathname: string) => boolean,
): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (/^[a-zA-Z][a-zA-Z\\d+\\-.]*:/.test(trimmed)) return null;

  try {
    const resolved = new URL(trimmed, origin);
    if (resolved.origin !== origin) return null;
    if (isDisallowedPath?.(resolved.pathname)) return null;
    return \`\${resolved.pathname}\${resolved.search}\${resolved.hash}\`;
  } catch {
    return null;
  }
}
`;

const specs: Spec[] = [
  {
    title: 'OData文字列のエスケープ',
    purpose: 'Microsoft Graph OData $filter 用に単一引用符をエスケープし、等価条件を組み立てる。',
    note: 'OData の文字列リテラル規則に従う。SQL や Cosmos SQL には使わない。',
    path: 'narekomu-ai-chatbot/backend/src/utils/odataEscape.ts',
    commit: chatbot,
    tags: ['node', 'odata', 'graph'],
    runtime: 'universal',
    aliases: ['OData', 'Graphフィルタ', '引用符エスケープ', 'eq条件'],
    useCases: ['Microsoft Graph の $filter を組み立てるとき。', 'メール・UPN 一致検索のフィルタを作るとき。'],
    example: `import {escapeODataString,oDataEquals,buildFindUserByEmailFilter} from './odataEscape';
export const escaped=escapeODataString("O'Brien");
export const filter=oDataEquals('displayName',"O'Brien");
export const findUser=buildFindUserByEmailFilter('alice@example.test');
`,
  },
  {
    title: '外部URLのSSRF検査',
    purpose: 'ユーザー指定の外部URLをホスト文字列とDNS解決後IPで検査し、プライベート帯へのアクセスを拒否する。',
    note: 'http/https のみ。難読化 IPv4・IPv4-mapped IPv6・userinfo 付きURLを拒否。設定固定ホストへの呼び出しには使わない。',
    path: 'narekomu-ai-chatbot/backend/src/utils/outboundUrlSafety.ts',
    commit: chatbot,
    tags: ['node', 'security', 'ssrf', 'http'],
    runtime: 'node',
    aliases: ['SSRF', 'アウトバウンドURL', 'プライベートIP拒否', 'スクレイピング安全'],
    useCases: ['ユーザー入力URLへサーバーから fetch する前。', 'スクレイピング・Webhook 検証の入口。'],
    notFor: ['Azure OpenAI など設定固定ホストへの呼び出し', 'ブラウザへ直接配布する用途'],
    invariants: ['fetch の前に assessOutboundUrl または assessOutboundUrlResolved を通す。', 'リダイレクト先も再検査する。'],
    dependencies: [
      { name: 'dns', range: null, kind: 'builtin', notes: 'dns/promises の lookup に使用。' },
      { name: 'net', range: null, kind: 'builtin', notes: 'IPv4/IPv6 判定に使用。' },
    ],
    example: `import {assessOutboundUrl,assertSafeOutboundUrlResolved} from './outboundUrlSafety';
export const sync=assessOutboundUrl('https://example.test/path');
export async function example(raw:string){return assertSafeOutboundUrlResolved(raw);}
`,
  },
  {
    title: 'HTTPヘッダーのログマスキング',
    purpose: '構造化ログ用にリクエストヘッダーとCookie値をコピーし、機微値をマスクする。',
    note: 'Authorization・Cookie 等を [REDACTED] にする。アプリ固有ヘッダー名は利用先で拡張する。',
    path: 'narekomu-ai-chatbot/backend/src/utils/httpLogRedaction.ts',
    commit: chatbot,
    tags: ['node', 'http', 'logging', 'security'],
    runtime: 'node',
    aliases: ['ログマスク', 'ヘッダー秘匿', 'Cookieマスク', '構造化ログ'],
    useCases: ['アクセスログにヘッダーを残すとき。', 'Cookie名だけ残して値を隠すとき。'],
    dependencies: [
      { name: 'http', range: null, kind: 'builtin', notes: 'IncomingHttpHeaders 型に使用。' },
    ],
    example: `import {redactIncomingHttpHeadersForLog,redactCookiesForLog} from './httpLogRedaction';
export const headers=redactIncomingHttpHeadersForLog({'authorization':'Bearer secret','content-type':'application/json'});
export const cookies=redactCookiesForLog({sid:'abc'});
`,
  },
  {
    title: 'Cosmosシステムプロパティ除去',
    purpose: 'Cosmos DB の _rid/_etag などシステムプロパティを応答オブジェクトから再帰的に除く。',
    note: '業務フィールドは残す。クライアントへ返す前の整形向け。',
    path: 'narekomu-ai-chatbot/backend/src/utils/cosmosSystemProperties.ts',
    commit: chatbot,
    tags: ['node', 'cosmos', 'api'],
    runtime: 'universal',
    aliases: ['Cosmos', '_etag除去', 'システムプロパティ', 'API応答整形'],
    useCases: ['Cosmos ドキュメントを API 応答に載せるとき。'],
    example: `import {stripCosmosSystemProperties} from './cosmosSystemProperties';
export const cleaned=stripCosmosSystemProperties({id:'1',name:'a',_etag:'\"1\"',nested:{_ts:1,ok:true}});
`,
  },
  {
    title: 'JSON内の巨大Base64除去',
    purpose: 'JSON文字列を整形し、長い base64 / data URL を省略プレースホルダに置き換える。',
    note: '不正な JSON はそのまま返す。表示・ログ向けで、永続化前の改変には使わない。',
    path: 'narekomu-ai-agent-studio/backend/src/utils/jsonTextCleanse.ts',
    commit: studio,
    tags: ['node', 'json', 'logging'],
    runtime: 'universal',
    aliases: ['Base64省略', 'JSON整形', 'ログ肥大化防止'],
    useCases: ['実行結果JSONを画面やログに出すとき。', '埋め込みファイル付きペイロードを読みやすくするとき。'],
    example: `import {cleanseJsonDocumentText} from './jsonTextCleanse';
export const short=cleanseJsonDocumentText('{"a":1}');
export const omitted=cleanseJsonDocumentText(JSON.stringify({data:'A'.repeat(2048)+'===='}));
`,
  },
  {
    title: 'Azure OpenAI URLの安全な組み立て',
    purpose: '設定由来の endpoint に検証済みパス断片だけを結合し、ユーザー入力によるホスト逸脱を防ぐ。',
    note: 'パスセグメントは英数と一部記号のみ。相対パス逸脱で origin が変わる場合は失敗する。',
    path: 'narekomu-ai-chatbot/backend/src/utils/azureOpenAiUrl.ts',
    commit: chatbot,
    tags: ['node', 'azure', 'openai', 'security'],
    runtime: 'universal',
    aliases: ['Azure OpenAI', 'URL結合', 'SSRF防止', 'パス検証'],
    useCases: ['Azure OpenAI / Responses API の URL を組み立てるとき。'],
    example: `import {buildAzureOpenAiUrl,mustBuildAzureOpenAiUrl} from './azureOpenAiUrl';
export const built=buildAzureOpenAiUrl('https://example.openai.azure.com/',['openai','v1','files','file-1','content'],{'api-version':'2024-01-01'});
export const href=mustBuildAzureOpenAiUrl('https://example.openai.azure.com/',['openai','deployments','gpt','chat','completions']);
`,
  },
  {
    title: 'SAML returnToの安全な解決',
    purpose: 'サインイン後のリダイレクト先を許可オリジン内の絶対URLに正規化し、オープンリダイレクトを防ぐ。',
    note: '相対パスは frontendOrigin を基準に解決。不許可・不正形式は null。',
    path: 'narekomu-ai-chatbot/backend/src/utils/samlReturnToValidation.ts',
    commit: chatbot,
    tags: ['node', 'auth', 'security', 'redirect'],
    runtime: 'universal',
    aliases: ['returnTo', 'オープンリダイレクト', 'SAML', 'リダイレクト検証'],
    useCases: ['SAML/OAuth コールバック後の戻り先を決めるとき。', '許可オリジン外へのリダイレクトを拒否するとき。'],
    example: `import {resolveSafeSamlReturnTo} from './samlReturnToValidation';
const ctx={allowedOrigins:['https://app.example.test'],frontendOrigin:'https://app.example.test'};
export const ok=resolveSafeSamlReturnTo('/home',ctx);
export const blocked=resolveSafeSamlReturnTo('https://evil.example.test/',ctx);
`,
  },
  {
    title: 'メッセージタイムスタンプの正規化',
    purpose: 'ISO とロケール混在の日時文字列をミリ秒へ正規化し、ソートキーを返す。',
    note: '解釈不能時は NaN / +Infinity。ローカル解釈のスラッシュ区切り日付も含む。',
    path: 'narekomu-ai-chatbot/backend/src/utils/messageTimestamp.ts',
    commit: chatbot,
    tags: ['date', 'sort', 'chat'],
    runtime: 'universal',
    aliases: ['タイムスタンプ', 'メッセージ並び', '日時パース'],
    useCases: ['チャット履歴を時刻順に並べるとき。', 'ISO とローカル表記が混在するとき。'],
    example: `import {parseMessageTimestampMs,messageTimestampSortKey} from './messageTimestamp';
export const ms=parseMessageTimestampMs('2026-01-02T12:34:56Z');
export const key=messageTimestampSortKey('2026/01/02 12:34');
`,
  },
  {
    title: 'Entraパスワードポリシー判定',
    purpose: 'Entra 準拠の複雑さ検証と、パスワード関連エラーを日本語メッセージへ写像する。',
    note: '禁止パスワードリスト自体は再現しない。AADSTS / suberror を優先して解釈する。',
    path: 'narekomu-ai-auth/backend/src/utils/passwordPolicy.ts',
    commit: auth,
    tags: ['node', 'auth', 'password', 'entra'],
    runtime: 'universal',
    aliases: ['パスワード強度', 'Entra', '複雑さチェック', 'エラーメッセージ'],
    useCases: ['パスワード設定UIのクライアント／サーバー検証。', 'Entra の英語エラーをユーザー向け日本語へ変換するとき。'],
    example: `import {validatePasswordComplexity,mapEntraPasswordError} from './passwordPolicy';
export const ok=validatePasswordComplexity('Abcd1234!');
export const weak=validatePasswordComplexity('password');
export const mapped=mapEntraPasswordError({suberror:'password_too_weak'},'パスワードを変更できません');
`,
  },
  {
    title: 'ログ表示用の値リダクション',
    purpose: 'ログ表示用に巨大 base64 を省略し、長い文字列を切り詰める。',
    note: '表示・デバッグ向け。機密フィールド名のマスクは maskSensitiveData などと併用する。',
    path: 'narekomu-ai-agent-studio/frontend/src/utils/redactForLogDisplay.ts',
    commit: studio,
    tags: ['logging', 'json', 'browser'],
    runtime: 'universal',
    aliases: ['ログ省略', 'Base64カット', 'デバッグ表示'],
    useCases: ['実行ログやコンソールに大きなペイロードを出すとき。'],
    example: `import {redactForLogDisplay} from './redactForLogDisplay';
export const short=redactForLogDisplay({ok:true,note:'hello'});
export const omitted=redactForLogDisplay({data:'A'.repeat(2048)+'===='});
`,
  },
  {
    title: 'プロンプトテンプレート変数の抽出と置換',
    purpose: '{{変数}} の抽出・定義マージ・置換・プレビュー分割・バリデーションを純関数で行う。',
    note: '識別子は英数・_・日本語。アプリ固有の保存APIやUIは含まない。',
    path: 'narekomu-ai-chatbot/frontend/src/utils/promptTemplateRender.ts',
    commit: chatbot,
    tags: ['prompt', 'template', 'variables'],
    runtime: 'universal',
    aliases: ['プロンプト変数', 'テンプレート置換', '{{key}}', 'プレースホルダ'],
    useCases: ['プロンプトテンプレート編集UIを作るとき。', '変数入力フォームと本文プレビューを同期するとき。'],
    example: `import {extractVariableKeys,renderTemplate,mergeVariableDefs} from './promptTemplateRender';
export const keys=extractVariableKeys('こんにちは{{名前}}さん');
export const text=renderTemplate('こんにちは{{名前}}さん',{名前:'太郎'});
export const defs=mergeVariableDefs({body:'{{名前}} {{年齢}}',variables:[{key:'名前',label:'お名前',required:true}]});
`,
  },
  {
    title: 'multipart合計サイズの早期拒否',
    purpose: 'Content-Length が分かる multipart リクエストを、multer 読込前に合計上限で 413 拒否する。',
    note: 'ヘッダ省略時は通過。境界・ヘッダ分に 15%+512KB の余裕を見る。上限バイトは呼び出し側で渡す。',
    path: 'narekomu-ai-chatbot/backend/src/utils/multipartContentLengthGuard.ts',
    commit: chatbot,
    tags: ['node', 'http', 'upload', 'express'],
    runtime: 'node',
    aliases: ['アップロード上限', '413', 'Content-Length', 'OOM緩和'],
    useCases: ['大きな multipart アップロードを受け付ける前。'],
    notFor: ['ブラウザへ直接配布する用途'],
    dependencies: [{ name: 'express', range: null, kind: 'runtime', notes: 'RequestHandler 型とレスポンス書き込みに使用。' }],
    code: multipartGuardCode,
    fileName: 'multipartContentLengthGuard.ts',
    modified: true,
    modificationNote: 'アプリ固有の VECTOR_UPLOAD_LIMITS 依存を外し、maxTotalBytes を必須引数にした。',
    example: `import type {Express} from 'express';
import {createMultipartTotalSizeGuard} from './multipartContentLengthGuard';
export function mount(app:Express){app.use('/upload',createMultipartTotalSizeGuard(100*1024*1024));}
`,
  },
  {
    title: '粗利率の正規化と販売価格計算',
    purpose: '粗利率（%）を 0〜100 に正規化し、原価USDへ粗利を上乗せした販売価格を計算する。',
    note: 'ワークスペース取得やキャッシュは含まない。純計算のみ。',
    path: 'narekomu-ai-chatbot/backend/src/utils/grossProfitMargin.ts',
    commit: chatbot,
    tags: ['billing', 'pricing'],
    runtime: 'universal',
    aliases: ['粗利', '販売価格', 'マージン', '課金計算'],
    useCases: ['原価に粗利を載せて表示・請求するとき。'],
    code: grossProfitMarginMathCode,
    fileName: 'grossProfitMarginMath.ts',
    modified: true,
    modificationNote: 'Cosmos取得・キャッシュを除き、normalizeMarginPct と applyGrossProfitMarginUsd のみ抽出。',
    example: `import {normalizeMarginPct,applyGrossProfitMarginUsd,DEFAULT_GROSS_PROFIT_MARGIN_PCT} from './grossProfitMarginMath';
export const margin=normalizeMarginPct('35') ?? DEFAULT_GROSS_PROFIT_MARGIN_PCT;
export const price=applyGrossProfitMarginUsd(65,margin);
`,
  },
  {
    title: 'Claude sampling温度の非推奨判定',
    purpose: 'Claude の世代から temperature 等の sampling パラメータが非推奨かを判定する。',
    note: 'メニューカタログ非依存。Sonnet 5 / 5.5、Opus 4.7+ / 5 系を対象。',
    path: 'narekomu-ai-chatbot/backend/src/utils/menuTemperatureSupport.ts',
    commit: chatbot,
    tags: ['llm', 'claude', 'bedrock'],
    runtime: 'universal',
    aliases: ['temperature', 'Claude', 'sampling', 'thinking'],
    useCases: ['Bedrock / Anthropic 呼び出しで temperature を付けるか決めるとき。', 'thinking OFF 時に between_tools が必要か判定するとき。'],
    code: claudeSamplingCode,
    fileName: 'claudeSamplingTemperature.ts',
    modified: true,
    modificationNote: 'getMenusSync 依存の menuSupportsTemperature を除き、純判定関数のみ抽出。usesBetweenToolsThinkingOff を anthropicThinkingFields から同梱。',
    example: `import {isClaudeSamplingTemperatureDeprecated,usesBetweenToolsThinkingOff} from './claudeSamplingTemperature';
export const noTemp=isClaudeSamplingTemperatureDeprecated('claude-sonnet-5-5');
export const between=usesBetweenToolsThinkingOff('anthropic.claude-sonnet-5-5-v1');
`,
  },
  {
    title: '同一オリジンreturnToのサニタイズ',
    purpose: '相対パスの returnTo を同一オリジンに限定し、オープンリダイレクトを防ぐ。',
    note: '絶対URL・プロトコル相対・スキーム付きは拒否。拒否パス判定は呼び出し側で渡す。',
    path: 'narekomu-ai-chatbot/frontend/src/utils/authReturnTo.ts',
    commit: chatbot,
    tags: ['auth', 'security', 'redirect', 'browser'],
    runtime: 'universal',
    aliases: ['returnTo', 'オープンリダイレクト', 'サインイン戻り先'],
    useCases: ['サインイン後の戻り先をクエリや state から読むとき。'],
    code: sanitizeReturnPathCode,
    fileName: 'sanitizeReturnPath.ts',
    modified: true,
    modificationNote: 'authApiBase / isPublicAuthPath 依存を外し、origin と任意の pathname 判定を引数化した。',
    example: `import {sanitizeReturnPath} from './sanitizeReturnPath';
export const ok=sanitizeReturnPath('/home?x=1','https://app.example.test');
export const blocked=sanitizeReturnPath('https://evil.example.test/','https://app.example.test');
export const authBlocked=sanitizeReturnPath('/signin','https://app.example.test',(p)=>p==='/signin');
`,
  },
];

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function buildReuse(spec: Spec, fileName: string, exampleName: string, code: string, example: string): Snippet['reuse'] {
  const files = [
    { name: fileName, language: fileName.endsWith('x') ? 'tsx' : 'typescript', code, role: 'implementation' as const },
    { name: exampleName, language: exampleName.endsWith('x') ? 'tsx' : 'typescript', code: example, role: 'example' as const },
  ];
  const analyzed = analyzeFiles(files);
  const isNode = spec.runtime === 'node';
  const isBrowser = spec.runtime === 'browser';
  return {
    status: 'ready',
    purpose: spec.purpose,
    useCases: spec.useCases ?? [spec.purpose],
    notFor: spec.notFor ?? [isBrowser ? 'サーバー処理だけで完結させる用途' : isNode ? 'ブラウザへ直接配布する用途' : 'アプリ固有のAPI・認証処理を含む完成機能'],
    aliases: [...new Set([fileName.replace(/\.[^.]+$/, ''), ...spec.tags, ...(spec.aliases ?? []), '共通処理', '関数'])],
    runtime: spec.runtime,
    ssr: isBrowser ? 'client-only' : 'compatible',
    dependencies: spec.dependencies ?? [],
    requirements: spec.requirements ?? [
      ...(isNode ? ['Node.js環境で使用する。'] : []),
      ...(isBrowser ? ['DOMが使えるクライアント側で実行する。'] : []),
      ...(!isNode && !isBrowser ? ['必要な標準APIが実行環境にあることを確認する。'] : []),
    ],
    exports: analyzed.exports,
    exampleFiles: [exampleName],
    steps: [
      '対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。',
      `実装ファイル ${fileName} を同じフォルダへ配置し、利用先のimportパスを調整する。`,
      '必要な依存を確認し、既存バージョンを優先して互換性を確認する。',
      `${exampleName}を参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。`,
    ],
    adaptations: [
      '配置先・importパス・名前を対象アプリの規約に合わせる。',
      '関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。',
    ],
    invariants: spec.invariants ?? [
      '入力条件とエラー時の挙動を維持する。',
      '元コードのexportと利用側の型・呼び出しを整合させる。',
    ],
    limitations: [
      `前提・注意: ${spec.note}`,
      ...(spec.limitations ?? []),
      '利用先での動作を検証する。対応バージョンの推定は行わない。',
    ],
    checks: [
      '対象アプリの型チェック・ビルドを実行する。',
      '使用例の入力・空値・境界値・エラー時の結果を確認する。',
    ],
  };
}

const store = new CatalogStore();
const existing = await store.list();
const bySource = new Set(
  existing.map((s) => (typeof s.source?.path === 'string' ? s.source.path : '')).filter(Boolean),
);

let added = 0;
const now = new Date().toISOString();

for (const spec of specs) {
  if (bySource.has(spec.path)) {
    console.log(`skip (exists): ${spec.path}`);
    continue;
  }
  const fileName = spec.fileName ?? spec.path.split('/').pop()!;
  const abs = join(platformRoot, spec.path);
  const original = await readFile(abs, 'utf8');
  const code = spec.code ?? original;
  const exampleName = spec.exampleName ?? 'Example.ts';
  const example = spec.example.endsWith('\n') ? spec.example : `${spec.example}\n`;
  const modified = Boolean(spec.modified);
  const description = [
    spec.purpose,
    `前提・注意: ${spec.note}`,
    `出典: ${spec.path} (commit ${spec.commit})`,
    `抽出時の変更: ${modified ? spec.modificationNote ?? 'あり' : '変更なし。'}`,
  ].join('\n');

  const reuse = buildReuse(spec, fileName, exampleName, code, example);
  const snippet = normalizeSnippet({
    schemaVersion: 2,
    id: randomUUID(),
    title: spec.title,
    description,
    technologies: ['TypeScript'],
    category: spec.category ?? 'Utilities',
    tags: spec.tags,
    files: [
      { name: fileName, language: 'typescript', code, role: 'implementation' },
      { name: exampleName, language: 'typescript', code: example, role: 'example' },
    ],
    favorite: false,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    reuse,
    source: {
      path: spec.path,
      commit: spec.commit,
      sha256: sha256(original),
      modified,
      ...(modified ? { extractedFile: fileName } : {}),
    },
    provenance: [
      {
        file: fileName,
        path: spec.path,
        commit: spec.commit,
        note: modified ? spec.modificationNote ?? '抽出時に改変。' : '元メタデータを保持。',
      },
    ],
  });

  await store.write(snippet);
  console.log(`added: ${snippet.id} ${snippet.title}`);
  added++;
}

console.log(`Done. added=${added}`);
