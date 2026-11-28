/**
 * AI チャットの Route Handler（Next.js App Router・Vercel AI SDK 7）。useChat（DefaultChatTransport）からの POST を受けて UI メッセージ ストリームを返す。
 * - 本文（UIMessage[]）を zod で検証し、件数・1 件の文字数・合計の文字数・本文のバイト数の上限を超えたら 400（JSON の { error: { code, message } }）。
 * - クライアントから role: 'system' は受け付けない。system プロンプトはサーバーの instructions だけで渡す（7 系は system → instructions に改名）。
 * - streamText に req.signal を渡し、画面の「停止」（useChat の stop）でモデルへの要求も止める。全体・チャンク間のタイムアウトも付ける。
 * - ストリーム中のエラーは onError で利用者向けの日本語に整形する（内部のメッセージ・キーを画面へ出さない）。
 * - 保存は onSave に差し込む（toUIMessageStream の onEnd。停止・切断でも呼ばれ、isAborted で区別できる）。
 *
 * 置き場所: app/api/chat/route.ts に `export const POST = createChatHandler({...})` と `export const maxDuration = 60` を書く。
 * 注意: maxDuration はルート ファイルで直接 export する（Next.js は再エクスポートした値を静的に読めない）。
 * 注意: Vercel で停止を要求のキャンセルまで届けるには vercel.json の functions に supportsCancellation: true が要る。
 * 注意: 7 系で result.toUIMessageStreamResponse() は非推奨。toUIMessageStream + createUIMessageStreamResponse を使う。
 */
import {
  APICallError,
  RetryError,
  consumeStream,
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  isStepCount,
  streamText,
  toUIMessageStream,
  type LanguageModel,
  type ToolSet,
  type UIMessage,
} from 'ai';
import { z } from 'zod';

export interface ChatLimits {
  /** 1 要求で受け付けるメッセージ数（既定 100）。超えたら 400。 */
  maxMessages: number;
  /** 1 メッセージのテキストの文字数（既定 8,000）。 */
  maxMessageChars: number;
  /** 会話全体のテキストの文字数（既定 60,000）。 */
  maxTotalChars: number;
  /** 本文の最大バイト数（既定 1 MiB）。 */
  maxBodyBytes: number;
  /** モデルへ送る直近のメッセージ数（既定 30）。古い履歴を切って費用とコンテキストを抑える。 */
  historyWindow: number;
}
export const DEFAULT_CHAT_LIMITS: ChatLimits = { maxMessages: 100, maxMessageChars: 8_000, maxTotalChars: 60_000, maxBodyBytes: 1_048_576, historyWindow: 30 };

/** 認可で得た呼び出し元（instructions・onSave に渡す）。 */
export interface ChatPrincipal { userId: string; [key: string]: unknown }

export interface ChatSaveEvent<P extends ChatPrincipal> {
  chatId: string;
  principal: P;
  /** 応答を含む会話全体（この配列で保存し直せばよい）。 */
  messages: UIMessage[];
  responseMessage: UIMessage;
  /** 停止・切断・タイムアウトで途中終了した。 */
  isAborted: boolean;
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
}

export interface ChatHandlerOptions<P extends ChatPrincipal, TOOLS extends ToolSet = ToolSet> {
  /** 使うモデル（chatModel.ts の getChatModel().model など）。関数なら要求ごとに呼ぶ（設定の誤りを 500 で返せる）。 */
  model: LanguageModel | (() => LanguageModel);
  /** system プロンプト。呼び出し元に応じて変えるなら関数にする。 */
  instructions: string | ((principal: P) => string);
  /**
   * 認可。null を返すと 401。セッション（Auth.js の auth() など）から取り、本文の値は信用しない。
   * 指定しないと全員を anonymous として通す（公開デモ以外では必ず指定する）。
   */
  authorize?: (req: Request) => Promise<P | null> | P | null;
  /** 応答の保存（失敗してもストリームは壊さず、onLogError に送る）。 */
  onSave?: (e: ChatSaveEvent<P>) => Promise<void> | void;
  /** サーバー側のログ（エラーの詳細はここにだけ出す）。既定 console.error。 */
  onLogError?: (error: unknown) => void;
  limits?: Partial<ChatLimits>;
  /** 出力トークンの上限（既定 2,000）。 */
  maxOutputTokens?: number;
  /** 全体のタイムアウト（ミリ秒、既定 55 秒。maxDuration より短く）。 */
  totalTimeoutMs?: number;
  /** チャンク間の無通信タイムアウト（ミリ秒、既定 20 秒）。 */
  chunkTimeoutMs?: number;
  /** ツール（chatTools.ts）。ツールの context は toolsContext で要求ごとに渡す。 */
  tools?: TOOLS;
  toolsContext?: (principal: P) => unknown;
  /** 呼び出し元が使えるツール名（chatTools.ts の activeToolsFor）。権限のないツールはモデルに見せない。 */
  activeTools?: (principal: P) => Array<keyof TOOLS & string>;
  /** ツールを使う場合のステップ上限（既定 5）。 */
  maxSteps?: number;
  /** 再試行回数（既定 2。429 などは SDK が待って再試行する）。 */
  maxRetries?: number;
}

export type ChatErrorCode = 'invalid_json' | 'invalid_request' | 'payload_too_large' | 'too_many_messages' | 'message_too_long' | 'conversation_too_long' | 'unauthorized' | 'server_misconfigured';

/** エラーの応答（クライアントは error.message をそのまま表示してよい）。 */
export function chatErrorResponse(status: number, code: ChatErrorCode, message: string): Response {
  return Response.json({ error: { code, message } }, { status, headers: { 'cache-control': 'no-store' } });
}

const textPart = z.object({ type: z.literal('text'), text: z.string() });
const anyPart = z.looseObject({ type: z.string().min(1).max(100) });
const messageSchema = z.object({
  id: z.string().min(1).max(200),
  // system はクライアントから受けない（プロンプトの差し替えを防ぐ）
  role: z.enum(['user', 'assistant']),
  parts: z.array(anyPart).min(1).max(200),
  metadata: z.unknown().optional(),
});
const bodySchema = z.looseObject({
  id: z.string().min(1).max(200).regex(/^[\w-]+$/, 'id は英数字・_・- で指定する'),
  messages: z.array(messageSchema).min(1),
  trigger: z.enum(['submit-message', 'regenerate-message']).optional(),
  messageId: z.string().max(200).optional(),
});
export type ChatRequestBody = z.infer<typeof bodySchema>;

type Parsed = { ok: true; body: ChatRequestBody } | { ok: false; response: Response };

/** 本文を読み、形と上限を検証する（ここで弾いたものはモデルに送らない＝費用がかからない）。 */
export async function parseChatRequest(req: Request, limits: ChatLimits = DEFAULT_CHAT_LIMITS): Promise<Parsed> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > limits.maxBodyBytes) return { ok: false, response: chatErrorResponse(413, 'payload_too_large', '送信内容が大きすぎます。') };
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return { ok: false, response: chatErrorResponse(400, 'invalid_request', '送信内容を読み取れませんでした。') };
  }
  if (new TextEncoder().encode(raw).byteLength > limits.maxBodyBytes) return { ok: false, response: chatErrorResponse(413, 'payload_too_large', '送信内容が大きすぎます。') };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, response: chatErrorResponse(400, 'invalid_json', '送信内容の形式が正しくありません。') };
  }
  const r = bodySchema.safeParse(json);
  if (!r.success) return { ok: false, response: chatErrorResponse(400, 'invalid_request', '送信内容の形式が正しくありません。') };
  const body = r.data;
  if (body.messages.length > limits.maxMessages) {
    return { ok: false, response: chatErrorResponse(400, 'too_many_messages', `会話が長すぎます（${limits.maxMessages} 件まで）。新しい会話を始めてください。`) };
  }
  let total = 0;
  for (const m of body.messages) {
    let chars = 0;
    for (const p of m.parts) {
      const t = textPart.safeParse(p);
      if (t.success) chars += t.data.text.length;
      // 利用者のメッセージはテキストだけ（ファイルを受けるなら、型・サイズの検証を足してから許可する）
      else if (m.role === 'user') return { ok: false, response: chatErrorResponse(400, 'invalid_request', 'テキスト以外の送信には対応していません。') };
    }
    if (m.role === 'user' && chars > limits.maxMessageChars) {
      return { ok: false, response: chatErrorResponse(400, 'message_too_long', `メッセージが長すぎます（${limits.maxMessageChars.toLocaleString('ja-JP')} 文字まで）。`) };
    }
    total += chars;
  }
  if (total > limits.maxTotalChars) {
    return { ok: false, response: chatErrorResponse(400, 'conversation_too_long', '会話の文字数が上限を超えました。新しい会話を始めてください。') };
  }
  const last = body.messages.at(-1)!;
  const isToolContinuation = last.role === 'assistant' && last.parts.some((p) => p.type.startsWith('tool-') || p.type === 'dynamic-tool');
  if (last.role !== 'user' && !isToolContinuation) return { ok: false, response: chatErrorResponse(400, 'invalid_request', '最後のメッセージが利用者の入力ではありません。') };
  if (last.role === 'user' && !last.parts.some((p) => textPart.safeParse(p).success && String(p.text).trim())) {
    return { ok: false, response: chatErrorResponse(400, 'invalid_request', 'メッセージが空です。') };
  }
  return { ok: true, body };
}

/** 直近 n 件に切る。ツール呼び出しの途中（assistant から始まる）で切らないよう、先頭が user になるまで詰める。 */
export function takeHistoryWindow<T extends { role: string }>(messages: T[], n: number): T[] {
  if (messages.length <= n) return messages;
  let start = messages.length - n;
  while (start < messages.length - 1 && messages[start]!.role !== 'user') start++;
  return messages.slice(start);
}

/** モデル側のエラーを利用者向けの文に変える。詳細（URL・本文・キー）は含めない。 */
export function toUserErrorMessage(error: unknown): string {
  const e = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(e)) {
    const s = e.statusCode;
    if (s === 429) return '混み合っています。少し待ってから再生成してください。';
    if (s === 400 && /content[_ -]?(filter|policy)|safety/i.test(e.responseBody ?? e.message)) return 'この内容には回答できません（コンテンツ ポリシー）。表現を変えてお試しください。';
    if (s === 400 && /context|too long|maximum.*tokens|prompt is too long/i.test(e.responseBody ?? e.message)) return '会話が長すぎて処理できません。新しい会話を始めてください。';
    if (s === 401 || s === 403 || s === 404) return 'AI の設定に問題があり応答できません。管理者に連絡してください。';
    if (s !== undefined && s >= 500) return 'AI サービスで障害が起きています。時間をおいて再生成してください。';
  }
  const name = (e as { name?: unknown } | null)?.name;
  if (name === 'TimeoutError' || name === 'AbortError') return '応答に時間がかかりすぎたため中断しました。もう一度お試しください。';
  return '応答の生成中にエラーが起きました。もう一度お試しください。';
}

/** POST ハンドラーを作る。 */
export function createChatHandler<P extends ChatPrincipal = ChatPrincipal, TOOLS extends ToolSet = ToolSet>(o: ChatHandlerOptions<P, TOOLS>) {
  const limits: ChatLimits = { ...DEFAULT_CHAT_LIMITS, ...o.limits };
  const logError = o.onLogError ?? ((e: unknown) => console.error('[chat]', e));

  return async function POST(req: Request): Promise<Response> {
    const principal = o.authorize ? await o.authorize(req) : ({ userId: 'anonymous' } as P);
    if (!principal) return chatErrorResponse(401, 'unauthorized', 'ログインが必要です。');

    const parsed = await parseChatRequest(req, limits);
    if (!parsed.ok) return parsed.response;
    const { id: chatId, messages } = parsed.body;
    const uiMessages = messages as unknown as UIMessage[];

    let model: LanguageModel;
    try {
      model = typeof o.model === 'function' ? o.model() : o.model;
    } catch (e) {
      logError(e);
      return chatErrorResponse(500, 'server_misconfigured', 'AI の設定に問題があり応答できません。管理者に連絡してください。');
    }

    let modelMessages;
    try {
      modelMessages = await convertToModelMessages(takeHistoryWindow(uiMessages, limits.historyWindow), { tools: o.tools, ignoreIncompleteToolCalls: true });
    } catch (e) {
      logError(e);
      return chatErrorResponse(400, 'invalid_request', '送信内容の形式が正しくありません。');
    }

    let usage: ChatSaveEvent<P>['usage'];
    const result = streamText({
      model,
      instructions: typeof o.instructions === 'function' ? o.instructions(principal) : o.instructions,
      messages: modelMessages,
      maxOutputTokens: o.maxOutputTokens ?? 2_000,
      maxRetries: o.maxRetries ?? 2,
      abortSignal: req.signal,
      timeout: { totalMs: o.totalTimeoutMs ?? 55_000, chunkMs: o.chunkTimeoutMs ?? 20_000 },
      ...(o.tools ? { tools: o.tools, stopWhen: isStepCount(o.maxSteps ?? 5) } : {}),
      ...(o.toolsContext ? { toolsContext: o.toolsContext(principal) } : {}),
      ...(o.activeTools ? { activeTools: o.activeTools(principal) } : {}),
      onError: ({ error }) => logError(error),
    } as Parameters<typeof streamText<TOOLS>>[0]);

    const stream = toUIMessageStream({
      stream: result.stream,
      tools: o.tools,
      originalMessages: uiMessages,
      generateMessageId: generateId,
      onError: toUserErrorMessage,
      messageMetadata: ({ part }) => {
        if (part.type === 'start') return { createdAt: new Date().toISOString() };
        if (part.type === 'finish') usage = { inputTokens: part.totalUsage.inputTokens, outputTokens: part.totalUsage.outputTokens, totalTokens: part.totalUsage.totalTokens };
        return undefined;
      },
      onEnd: async ({ messages: all, responseMessage, isAborted, isCancelled }) => {
        if (!o.onSave) return;
        try {
          await o.onSave({ chatId, principal, messages: all, responseMessage, isAborted: isAborted || isCancelled === true, usage });
        } catch (e) {
          logError(e);
        }
      },
    });
    // 切断されてもサーバー側で最後まで読み、onEnd（保存）を確実に呼ぶ
    return createUIMessageStreamResponse({ stream, consumeSseStream: consumeStream, headers: { 'cache-control': 'no-store' } });
  };
}
