export function auditUnifiedDiff(text: string) {
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  if (!lines[0]?.startsWith('--- ') || !lines[1]?.startsWith('+++ ')) throw new SyntaxError('Missing unified diff file headers');
  const hunks: { oldStart: number; oldCount: number; newStart: number; newCount: number; added: number; removed: number }[] = [];
  let added = 0, removed = 0;
  for (let cursor = 2; cursor < lines.length;) {
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: .*)?$/.exec(lines[cursor++]);
    if (!match) throw new SyntaxError('Invalid unified diff hunk header');
    const [oldStart, oldCount, newStart, newCount] = [match[1], match[2] ?? '1', match[3], match[4] ?? '1'].map(Number);
    if (![oldStart, oldCount, newStart, newCount].every(Number.isSafeInteger) ||
        (!oldStart && oldCount) || (!newStart && newCount) || (!oldCount && !newCount)) throw new SyntaxError('Invalid unified diff range');
    let oldSeen = 0, newSeen = 0, plus = 0, minus = 0;
    while (cursor < lines.length && !lines[cursor].startsWith('@@ ')) {
      const line = lines[cursor++];
      if (line === '\\ No newline at end of file' && oldSeen + newSeen > 0) continue;
      if (line.startsWith('+')) { newSeen++; plus++; }
      else if (line.startsWith('-')) { oldSeen++; minus++; }
      else if (line.startsWith(' ')) { oldSeen++; newSeen++; }
      else throw new SyntaxError('Invalid unified diff hunk line');
      if (oldSeen > oldCount || newSeen > newCount) throw new SyntaxError('Unified diff line count mismatch');
    }
    if (oldSeen !== oldCount || newSeen !== newCount) throw new SyntaxError('Unified diff line count mismatch');
    hunks.push({ oldStart, oldCount, newStart, newCount, added: plus, removed: minus });
    added += plus;
    removed += minus;
  }
  if (!hunks.length) throw new SyntaxError('Missing unified diff hunks');
  return { added, removed, hunks };
}
