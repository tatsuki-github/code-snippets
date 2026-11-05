export interface SessionLike {
  sessionId: string
  title?: string
  menu?: string
  [key: string]: unknown
}

export function removeDuplicateSessions<T extends SessionLike>(sessions: ReadonlyArray<T>): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  for (const s of sessions) {
    const id = s.sessionId
    if (typeof id !== 'string') continue
    if (seen.has(id)) continue
    seen.add(id)
    result.push(s)
  }
  return result
}

export function mapSessionsWithTitle<T extends SessionLike>(sessions: ReadonlyArray<T>): T[] {
  return sessions.map(s => ({ ...s, title: s.title || s.menu }))
}

export function selectTotalNeeded(isAiAgent: boolean): number {
  return isAiAgent ? 10 : 20
}

export function shouldReloadSessions(
  previousGroupId: string,
  selectedGroupId: string,
  sessionListLength: number,
  aiAgentSessionListLength: number,
): boolean {
  const isGroupChanged = previousGroupId !== '' && previousGroupId !== selectedGroupId
  return isGroupChanged || sessionListLength === 0 || aiAgentSessionListLength === 0
}

