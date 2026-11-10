type ThreadKey = { adapter: string; workspace: string; thread: string };
type Record = ThreadKey & { version: number; expiresAt: number; lastEventId: string };

export function recoverBotThread(expected: ThreadKey, saved: Record | null, version: number, now: number) {
  if (!expected.adapter || !expected.workspace || !expected.thread || !Number.isSafeInteger(version) ||
      version < 1 || !Number.isSafeInteger(now)) throw new TypeError('Invalid bot thread lookup');
  if (!saved) return { kind: 'empty' } as const;
  if (saved.adapter !== expected.adapter || saved.workspace !== expected.workspace || saved.thread !== expected.thread ||
      !Number.isSafeInteger(saved.expiresAt) || !Number.isSafeInteger(saved.version) || !saved.lastEventId) {
    throw new TypeError('Mismatched or invalid bot thread state');
  }
  if (saved.version !== version || saved.expiresAt <= now) return { kind: 'reauthorize' } as const;
  return { kind: 'resume', after: saved.lastEventId } as const;
}
