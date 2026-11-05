/**
 * 簡易AIエージェントの「誰が編集できるか」を Chat 画面・一覧ダイアログそれぞれの仕様で判定する。
 */

export function canUserEditExistingSimpleAiAgentInChat(
  userEmail: string,
  createdBy: string | undefined,
  editors: readonly string[] | undefined,
): boolean {
  const currentUser = userEmail.trim().toLowerCase();
  if (!currentUser) return false;
  const owner = (createdBy ?? '').trim().toLowerCase();
  const normalizedEditors = (editors ?? [])
    .map((email) => String(email).trim().toLowerCase())
    .filter(Boolean);
  return owner === currentUser || normalizedEditors.includes(currentUser);
}

export type SimpleAiAgentListEditPermissionInput = {
  userEmail: string;
  createdBy?: string;
  agentUserEmail?: string;
  lastUpdatedBy?: string;
  editors?: readonly string[];
  /** editors が空のとき、現在ユーザーがエージェントのグループに属するか */
  userIsInAgentGroup: boolean;
};

export function canUserEditSimpleAiAgentInListDialog(
  input: SimpleAiAgentListEditPermissionInput,
): boolean {
  const currentUser = input.userEmail.trim().toLowerCase();
  if (!currentUser) return false;
  const normalizedEditors = (input.editors ?? [])
    .map((email) => String(email).trim().toLowerCase())
    .filter(Boolean);
  const ownerEmail = String(input.createdBy || input.agentUserEmail || '').trim().toLowerCase();
  const lastUpdater = String(input.lastUpdatedBy || '').trim().toLowerCase();

  if (ownerEmail === currentUser || lastUpdater === currentUser) {
    return true;
  }
  if (normalizedEditors.length === 0) {
    return input.userIsInAgentGroup;
  }
  return normalizedEditors.includes(currentUser);
}
