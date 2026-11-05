/**
 * アプリケーション全体で使用する定数
 */

// メニュー名
export const MENU_NAMES = {
  SIMPLE_AI_AGENT_V2: 'simple-ai-agent-v2'
} as const;

// デフォルト設定
export const DEFAULT_SETTINGS = {
  EMBEDDING_MODEL: 'text-embedding-3-large',
  API_VERSION: '2025-03-01-preview',
  DUMMY_EMBEDDING_DIMENSIONS: 3072
} as const;

// エラーメッセージ
export const ERROR_MESSAGES = {
  AZURE_OPENAI_CONFIG_MISSING: 'Azure OpenAI API設定が不足しています。',
  EMBEDDING_RESPONSE_EMPTY: '埋め込みレスポンスが空です',
  EMBEDDING_GENERATION_FAILED: '埋め込み生成に失敗しました'
} as const;

// BOM (Byte Order Mark) 定数
export const UTF8_BOM = '\uFEFF';

/**
 * 先頭の UTF-8 BOM を除去する（無い場合はそのまま返す）
 */
export function stripUtf8Bom(s: string): string {
  if (s.length > 0 && s.charCodeAt(0) === 0xfeff) {
    return s.slice(1);
  }
  return s;
}

/**
 * BOM 付き文字列でもパースできる JSON.parse ラッパ
 */
// JSON.parse と同様に呼び出し側で型を付ける前提のため、未指定時は any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseJsonAllowingBom<T = any>(raw: string): T {
  return JSON.parse(stripUtf8Bom(raw)) as T;
}

/**
 * テキストファイルをBOM付きでBlobストレージにアップロードするためのユーティリティ関数
 * @param content - アップロードするテキストコンテンツ
 * @returns BOM付きのBufferとその長さ
 */
export function createBomBuffer(content: string): { buffer: Buffer, length: number } {
  const contentWithBom = UTF8_BOM + content;
  const buffer = Buffer.from(contentWithBom, 'utf-8');
  return { buffer, length: buffer.length };
}