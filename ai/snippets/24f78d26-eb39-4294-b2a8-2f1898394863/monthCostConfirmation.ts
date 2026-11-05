export type MonthConfirmationRow = {
  workspaceId: string;
};

/**
 * A workspace is confirmed only when its `workspace_billing` snapshot for the
 * month is closed (`isPeriodClosed`). The month badge is confirmed only when
 * every listed workspace is closed.
 */
export function isAdminMonthCostConfirmed(
  rows: MonthConfirmationRow[],
  closedWorkspaceIds: ReadonlySet<string>
): boolean {
  if (rows.length === 0) return false;

  const workspaceIds = new Set<string>();
  for (const row of rows) {
    const id = row.workspaceId.trim();
    if (id) workspaceIds.add(id);
  }
  if (workspaceIds.size === 0) return false;

  for (const id of workspaceIds) {
    if (!closedWorkspaceIds.has(id)) return false;
  }
  return true;
}
