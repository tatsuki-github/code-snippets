/**
 * Backlog の「未対応」に相当する一覧表示用ステータス（楽観表示で API の誤った完了等を上書きする）。
 * 一覧バッジは主に name を参照する。id は Backlog プロジェクトで一般的な未対応 ID に合わせる。
 */
export const OPTIMISTIC_CONTACT_LIST_STATUS = Object.freeze({
  id: 1,
  name: '未対応',
} as const);

const CONTACT_PRODUCT_DISPLAY_NAME: Record<string, string> = {
  chatbot: 'ナレコムAI Chatbot',
  'agent-studio': 'ナレコムAI Agent Studio',
  'agent-teams': 'ナレコムAI Agent Teams',
  'super-agent': 'ナレコムAI Agent Teams',
};

const CONTACT_PRIORITY_ID_BY_LABEL: Record<string, number> = {
  高: 2,
  中: 3,
  低: 4,
};

const CONTACT_USER_ROLE_LABEL: Record<string, string> = {
  user: 'user（ユーザー）',
  admin: 'admin（管理者）',
  owner: 'owner（オーナー）',
};

export type PendingContactIssueFromSubmitInput = {
  issueKey: string;
  workspaceId: string;
  companyName: string;
  contactPerson: string;
  userEmail: string;
  phoneNumber?: string;
  userRole?: string;
  type: string;
  content: string;
  product: string;
  priority: string;
  createdAt?: string;
};

export type PendingContactIssueListRow = {
  id: number;
  issueKey: string;
  summary: string;
  description: string;
  status: { id: number; name: string };
  priority: { id: number; name: string };
  created: string;
  updated: string;
};

function getContactProductDisplayName(product: string): string {
  const normalized = product.trim().toLowerCase();
  return CONTACT_PRODUCT_DISPLAY_NAME[normalized] ?? CONTACT_PRODUCT_DISPLAY_NAME.chatbot;
}

function formatPendingIssueDescription(input: PendingContactIssueFromSubmitInput): string {
  const userRoleDisplay =
    (input.userRole && CONTACT_USER_ROLE_LABEL[input.userRole]) || input.userRole || 'user（ユーザー）';
  const phone = (input.phoneNumber ?? '').trim() || '（未記入）';

  return `【お問い合わせ】

■ ワークスペースID
${input.workspaceId}

■ 会社名
${input.companyName}

■ 担当者名
${input.contactPerson}

■ メールアドレス
${input.userEmail}

■ 電話番号
${phone}

■ ユーザー権限
${userRoleDisplay}

■ お問い合わせ種別
${input.type}

■ お問い合わせ内容
${input.content}`;
}

/**
 * 詳細 API が失敗したときでも一覧に載せるため、送信フォームから課題行を組み立てる。
 */
export function buildPendingContactIssueFromSubmit(
  input: PendingContactIssueFromSubmitInput,
): PendingContactIssueListRow {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const priorityName = input.priority.trim() || '中';
  const priorityId = CONTACT_PRIORITY_ID_BY_LABEL[priorityName] ?? 3;

  return {
    id: 0,
    issueKey: input.issueKey,
    summary: `【${getContactProductDisplayName(input.product)}】${input.type} - ${input.companyName} - ${input.contactPerson}`,
    description: formatPendingIssueDescription(input),
    status: {
      id: OPTIMISTIC_CONTACT_LIST_STATUS.id,
      name: OPTIMISTIC_CONTACT_LIST_STATUS.name,
    },
    priority: { id: priorityId, name: priorityName },
    created: createdAt,
    updated: createdAt,
  };
}

/**
 * 送信直後の一覧楽観表示用。詳細 API が一時的に誤ったステータスを返しても一覧では未対応として見せる。
 */
export function withOptimisticContactIssueListDisplay<
  T extends { status: { id: number; name: string } },
>(issue: T): T {
  return {
    ...issue,
    status: {
      id: OPTIMISTIC_CONTACT_LIST_STATUS.id,
      name: OPTIMISTIC_CONTACT_LIST_STATUS.name,
    },
  };
}

/**
 * 問い合わせ一覧に新規課題を先頭へ反映する（同一 issueKey は置き換え）。
 */
export function prependContactIssueDeduplicating<T extends { issueKey: string }>(
  current: readonly T[],
  incoming: T,
): T[] {
  const without = current.filter((item) => item.issueKey !== incoming.issueKey);
  return [incoming, ...without];
}

export type MergeContactHistoryWithPendingOptions = {
  /** true のときだけ API 一覧に pending の issueKey があれば pending を捨てる */
  allowClearPending: boolean;
};

export type MergeContactHistoryWithPendingResult<T extends { issueKey: string }> = {
  data: T[];
  shouldClearPending: boolean;
};

/**
 * 問い合わせ履歴 API の一覧と送信直後の pending をマージする。
 * 通常の一覧再取得では allowClearPending: false とし、投稿直後の ensure フローでのみ pending をクリアする。
 */
export function mergeContactHistoryWithPending<T extends { issueKey: string }>(
  apiData: readonly T[],
  pending: T | null,
  options: MergeContactHistoryWithPendingOptions,
): MergeContactHistoryWithPendingResult<T> {
  if (!pending) {
    return { data: [...apiData], shouldClearPending: false };
  }

  const pendingInApi = apiData.some((item) => item.issueKey === pending.issueKey);

  if (!pendingInApi) {
    return {
      data: prependContactIssueDeduplicating(apiData, pending),
      shouldClearPending: false,
    };
  }

  if (options.allowClearPending) {
    return { data: [...apiData], shouldClearPending: true };
  }

  if (apiData[0]?.issueKey === pending.issueKey) {
    return { data: [...apiData], shouldClearPending: false };
  }

  return {
    data: prependContactIssueDeduplicating(apiData, pending),
    shouldClearPending: false,
  };
}
