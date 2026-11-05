export type TeamMessage = {
  role: "user" | "assistant";
  content: string;
  attachments?: TeamAttachedFile[];
  deliverables?: TeamOutputFile[];
  /** KC Library department id at response time (assistant only). */
  kcLibraryAgentId?: string;
};

const AIDEV_UI_TASK_AUTO = "auto";

export function teamAssistantMessageFields(
  conversation: Pick<TeamConversation, "kcLibraryAgentId" | "aidevUiTask">,
): Pick<TeamMessage, "kcLibraryAgentId"> {
  if (conversation.aidevUiTask === AIDEV_UI_TASK_AUTO) {
    return { kcLibraryAgentId: AIDEV_UI_TASK_AUTO };
  }
  return conversation.kcLibraryAgentId
    ? { kcLibraryAgentId: conversation.kcLibraryAgentId }
    : {};
}

export type TeamAttachedFile = {
  fileId: string;
  name: string;
  mimeType?: string;
};

export type TeamOutputFile = {
  fileId: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
};

export type TeamConversation = {
  id: string;
  kind: "teams";
  title: string;
  agentId: string;
  sessionId: string;
  skillIds: string[];
  kcLibraryAgentId?: string;
  /** AIDEV UI task key (e.g. "auto") — distinct from backend kcLibraryAgentId. */
  aidevUiTask?: string;
  agentVersion?: number;
  pendingHistoryReplay?: boolean;
  messages: TeamMessage[];
  attachedFiles?: TeamAttachedFile[];
  outputFiles?: TeamOutputFile[];
  updatedAt: string;
  ownerEmail?: string;
  workspaceId?: string;
  groupId?: string;
};

export type TeamsStore = {
  activeId: string | null;
  conversations: TeamConversation[];
};

export const TEAMS_SETTINGS_DOC_ID = "teams-settings";
export const MAX_TEAM_SKILLS_PER_REQUEST = 20;

export function createTeamConversation(params: {
  agentId: string;
  sessionId: string;
  skillIds: string[];
  agentVersion: number;
  kcLibraryAgentId?: string;
  aidevUiTask?: string;
  title?: string;
  ownerEmail?: string;
  workspaceId?: string;
  groupId?: string;
}): TeamConversation {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    kind: "teams",
    title: params.title?.trim() || "新しい会話",
    agentId: params.agentId,
    sessionId: params.sessionId,
    skillIds: params.skillIds,
    ...(params.kcLibraryAgentId ? { kcLibraryAgentId: params.kcLibraryAgentId } : {}),
    ...(params.aidevUiTask ? { aidevUiTask: params.aidevUiTask } : {}),
    agentVersion: params.agentVersion,
    messages: [],
    attachedFiles: [],
    outputFiles: [],
    updatedAt: now,
    ...(params.ownerEmail ? { ownerEmail: params.ownerEmail } : {}),
    ...(params.workspaceId ? { workspaceId: params.workspaceId } : {}),
    ...(params.groupId ? { groupId: params.groupId } : {}),
  };
}

export function teamSkillIdsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((id, i) => id === sortedB[i]);
}

export function parseMessageAttachments(
  body: unknown,
): TeamAttachedFile[] | undefined {
  if (!body || typeof body !== "object") return undefined;
  const raw = (body as { attachments?: unknown }).attachments;
  if (!Array.isArray(raw) || raw.length === 0) return undefined;

  const out: TeamAttachedFile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const f = item as TeamAttachedFile;
    if (typeof f.fileId !== "string" || typeof f.name !== "string") continue;
    out.push({
      fileId: f.fileId,
      name: f.name,
      ...(typeof f.mimeType === "string" ? { mimeType: f.mimeType } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

export function titleFromTeamMessage(content: string): string {
  const trimmed = content.trim();
  if (!trimmed) return "新しい会話";
  return trimmed.length > 30 ? `${trimmed.slice(0, 30)}…` : trimmed;
}

export function isValidTeamConversation(
  body: unknown,
): body is TeamConversation {
  if (!body || typeof body !== "object") return false;
  const c = body as TeamConversation;
  if (
    typeof c.id !== "string" ||
    c.kind !== "teams" ||
    typeof c.title !== "string" ||
    typeof c.agentId !== "string" ||
    typeof c.sessionId !== "string" ||
    typeof c.updatedAt !== "string" ||
    !Array.isArray(c.skillIds) ||
    !Array.isArray(c.messages)
  ) {
    return false;
  }
  if (c.skillIds.length > MAX_TEAM_SKILLS_PER_REQUEST) {
    return false;
  }
  for (const id of c.skillIds) {
    if (typeof id !== "string" || !id.trim()) return false;
  }
  for (const m of c.messages) {
    if (
      (m.role !== "user" && m.role !== "assistant") ||
      typeof m.content !== "string"
    ) {
      return false;
    }
    if (m.attachments !== undefined) {
      if (!Array.isArray(m.attachments)) return false;
      for (const file of m.attachments) {
        if (!file || typeof file !== "object") return false;
        if (typeof file.fileId !== "string" || typeof file.name !== "string") {
          return false;
        }
      }
    }
    if (m.deliverables !== undefined) {
      if (!Array.isArray(m.deliverables)) return false;
      for (const file of m.deliverables) {
        if (!file || typeof file !== "object") return false;
        if (typeof file.fileId !== "string" || typeof file.name !== "string") {
          return false;
        }
      }
    }
    if (
      m.kcLibraryAgentId !== undefined &&
      typeof m.kcLibraryAgentId !== "string"
    ) {
      return false;
    }
  }
  if (
    c.kcLibraryAgentId !== undefined &&
    typeof c.kcLibraryAgentId !== "string"
  ) {
    return false;
  }
  if (
    c.aidevUiTask !== undefined &&
    typeof c.aidevUiTask !== "string"
  ) {
    return false;
  }
  if (
    c.agentVersion !== undefined &&
    typeof c.agentVersion !== "number"
  ) {
    return false;
  }
  if (
    c.pendingHistoryReplay !== undefined &&
    typeof c.pendingHistoryReplay !== "boolean"
  ) {
    return false;
  }
  if (c.attachedFiles !== undefined) {
    if (!Array.isArray(c.attachedFiles)) return false;
    for (const file of c.attachedFiles) {
      if (!file || typeof file !== "object") return false;
      if (typeof file.fileId !== "string" || typeof file.name !== "string") {
        return false;
      }
      if (
        file.mimeType !== undefined &&
        typeof file.mimeType !== "string"
      ) {
        return false;
      }
    }
  }
  if (c.outputFiles !== undefined) {
    if (!Array.isArray(c.outputFiles)) return false;
    for (const file of c.outputFiles) {
      if (!file || typeof file !== "object") return false;
      if (typeof file.fileId !== "string" || typeof file.name !== "string") {
        return false;
      }
      if (
        file.mimeType !== undefined &&
        typeof file.mimeType !== "string"
      ) {
        return false;
      }
      if (
        file.sizeBytes !== undefined &&
        typeof file.sizeBytes !== "number"
      ) {
        return false;
      }
    }
  }
  return true;
}
