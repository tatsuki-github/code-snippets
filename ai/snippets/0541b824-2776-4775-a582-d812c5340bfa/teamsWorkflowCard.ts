import { isPublicHttpsUrl } from './safeUrl';

export type TeamsRequest = { reference: string; summary: string; detailUrl: string };

/** 申請者の文面は Markdown を解釈しない TextRun に入れる。 */
export function buildTeamsRequestCard(request: TeamsRequest, allowedDetailOrigin: string) {
  let origin: URL;
  let detail: URL;
  try {
    origin = new URL(allowedDetailOrigin);
    detail = new URL(request.detailUrl);
  } catch {
    throw new TypeError('Invalid Teams request detail URL');
  }
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/' ||
      detail.protocol !== 'https:' || detail.origin !== origin.origin || detail.username || detail.password) {
    throw new TypeError('Invalid Teams request detail URL');
  }
  const reference = request.reference.trim();
  const summary = request.summary.trim();
  if (!reference || reference.length > 100 || !summary || summary.length > 1000) {
    throw new TypeError('Invalid Teams request reference or summary');
  }

  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      contentUrl: null,
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.2',
        body: [
          { type: 'TextBlock', text: '新しい申請', weight: 'Bolder', wrap: true },
          { type: 'RichTextBlock', inlines: [{ type: 'TextRun', text: reference, weight: 'Bolder' }] },
          { type: 'RichTextBlock', inlines: [{ type: 'TextRun', text: summary }] },
        ],
        actions: [{ type: 'Action.OpenUrl', title: '申請を開く', url: detail.href }],
      },
    }],
  };
}

/** Anyone 認証の Teams Workflows トリガーに送る。URL はサーバーの秘密設定から渡す。 */
export async function postTeamsWorkflowCard(
  webhookUrl: string,
  card: ReturnType<typeof buildTeamsRequestCard>,
  { fetchImpl = fetch, signal = AbortSignal.timeout(10_000) }: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<void> {
  if (!isPublicHttpsUrl(webhookUrl) || webhookUrl.includes('#')) {
    throw new TypeError('Invalid Teams Workflow webhook URL');
  }
  let response: Response;
  try {
    response = await fetchImpl(webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(card),
      redirect: 'error',
      signal,
    });
  } catch {
    // fetch の例外や cause に署名付き URL が含まれる可能性がある。
    throw new Error('Teams Workflow request failed');
  }
  await response.body?.cancel().catch(() => undefined);
  if (!response.ok) throw new Error(`Teams Workflow returned HTTP ${response.status}`);
}
