export type WorkspaceMgmtRole = 'owner' | 'admin' | 'user';

export function canAccessWorkspaceManagement(
  workspaceRole: WorkspaceMgmtRole | null,
): boolean {
  return workspaceRole === 'owner' || workspaceRole === 'admin';
}

/**
 * User-menu role: selected workspace when in one; otherwise `admin` if the user
 * is owner/admin of any membership workspace.
 */
export function getAgentStudioMenuWorkspaceRole(
  currentWorkspaceRole: WorkspaceMgmtRole | null,
  membershipRoles: ReadonlyArray<WorkspaceMgmtRole>,
): WorkspaceMgmtRole | null {
  if (currentWorkspaceRole) return currentWorkspaceRole;
  if (membershipRoles.some((role) => role === 'owner' || role === 'admin')) {
    return 'admin';
  }
  return null;
}

/** Platform role for the account menu badge (not per-workflow editor/viewer). */
export function getAgentStudioMenuRoleLabel(
  workspaceRole: WorkspaceMgmtRole | null,
): string {
  return workspaceRole ?? 'user';
}

/** Roles passed to UserAccountMenu for `restrictTo` gating. */
export function getAgentStudioMenuAccess(
  workspaceRole: WorkspaceMgmtRole | null,
): { roles: readonly WorkspaceMgmtRole[] } {
  return { roles: workspaceRole ? [workspaceRole] : [] };
}
