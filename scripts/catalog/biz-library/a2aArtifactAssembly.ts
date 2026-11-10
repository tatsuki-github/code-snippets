type Part = { seq: number; artifact: string; append: boolean; lastChunk: boolean; text: string };

export function assembleA2ATextArtifact(id: string, parts: readonly Part[], maxChars = 50_000) {
  if (!id || !Number.isSafeInteger(maxChars) || maxChars < 1) throw new TypeError('Invalid A2A artifact target');
  let size = 0, complete = false;
  const output: string[] = [];
  for (const [index, part] of parts.entries()) {
    if (complete || part.artifact !== id || part.seq !== index + 1 || part.append !== (index > 0) ||
        typeof part.lastChunk !== 'boolean' || typeof part.text !== 'string') throw new TypeError('Invalid A2A artifact chunk');
    size += part.text.length;
    if (size > maxChars) throw new RangeError('A2A artifact exceeds character limit');
    output.push(part.text);
    complete = part.lastChunk;
  }
  return { id, complete, text: complete ? output.join('') : null };
}
