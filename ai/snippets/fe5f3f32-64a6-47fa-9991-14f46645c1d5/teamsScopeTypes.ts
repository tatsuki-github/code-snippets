export type TeamsScope = {
  workspaceId: string;
  groupId: string;
  ownerEmail: string;
};

export function isTeamsScope(value: unknown): value is TeamsScope {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.workspaceId === "string" &&
    v.workspaceId.trim() !== "" &&
    typeof v.groupId === "string" &&
    v.groupId.trim() !== "" &&
    typeof v.ownerEmail === "string" &&
    v.ownerEmail.trim() !== ""
  );
}

export function teamsSettingsDocId(scope: TeamsScope): string {
  return `teams-settings:${scope.workspaceId}:${scope.groupId}:${scope.ownerEmail}`;
}
