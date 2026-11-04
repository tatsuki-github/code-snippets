/**
 * Markdown fence safety for CI display (CommonMark §4.5).
 * Keep in sync with backend/src/codeInterpreter/markdownFenceSafety.ts (no shared package).
 */

export type MarkdownFenceOpen = {
  char: '`' | '~';
  length: number;
};

type FenceLine = {
  char: '`' | '~';
  length: number;
  info: string;
  isCloserCandidate: boolean;
};

export function longestBacktickRun(text: string): number {
  let max = 0;
  let run = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '`') {
      run += 1;
      if (run > max) max = run;
    } else {
      run = 0;
    }
  }
  return max;
}

/**
 * Wrap body in a fence whose marker is longer than any backtick run inside the body.
 */
export function wrapWithMarkdownFence(body: string, infoString = ''): string {
  const source = typeof body === 'string' ? body : '';
  const tickCount = Math.max(3, longestBacktickRun(source) + 1);
  const ticks = '`'.repeat(tickCount);
  const info = String(infoString ?? '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const inner = source.replace(/\r\n/g, '\n').replace(/^\n/, '').replace(/\n$/, '');
  return `\n${ticks}${info}\n${inner}\n${ticks}\n`;
}

function parseFenceLine(line: string): FenceLine | null {
  const m = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
  if (!m) return null;
  const marker = m[2];
  const char = marker[0] as '`' | '~';
  const length = marker.length;
  const rest = m[3] ?? '';
  if (char === '`' && rest.includes('`')) return null;
  const info = rest.trim();
  return { char, length, info, isCloserCandidate: info === '' };
}

export function nextMarkdownFenceState(
  open: MarkdownFenceOpen | null,
  line: string,
): MarkdownFenceOpen | null {
  const parsed = parseFenceLine(line);
  if (!open) {
    if (!parsed) return null;
    return { char: parsed.char, length: parsed.length };
  }
  if (
    parsed &&
    parsed.char === open.char &&
    parsed.length >= open.length &&
    parsed.isCloserCandidate
  ) {
    return null;
  }
  return open;
}

export function scanMarkdownFenceState(
  text: string,
  start: MarkdownFenceOpen | null = null,
): MarkdownFenceOpen | null {
  if (!text) return start;
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  let open = start;
  for (const line of lines) {
    open = nextMarkdownFenceState(open, line);
  }
  return open;
}

export function closeUnclosedMarkdownFences(text: string): string {
  if (!text) return text;
  const open = scanMarkdownFenceState(text, null);
  if (!open) return text;
  const closer = open.char.repeat(open.length);
  return text.endsWith('\n') ? `${text}${closer}` : `${text}\n${closer}`;
}

export function unwrapMarkdownFence(block: string): { info: string; inner: string } | null {
  if (!block) return null;
  const trimmed = block.replace(/\r\n/g, '\n').replace(/^\n+/, '').replace(/\n+$/, '');
  const lines = trimmed.split('\n');
  if (lines.length < 1) return null;
  const open = parseFenceLine(lines[0]);
  if (!open) return null;
  if (lines.length === 1) return { info: open.info, inner: '' };
  const last = parseFenceLine(lines[lines.length - 1]);
  if (
    last &&
    last.char === open.char &&
    last.length >= open.length &&
    last.isCloserCandidate
  ) {
    return { info: open.info, inner: lines.slice(1, -1).join('\n') };
  }
  return { info: open.info, inner: lines.slice(1).join('\n') };
}

export function normalizeCodeForMatch(s: string): string {
  return s
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

function isWs(c: string): boolean {
  return c === ' ' || c === '\t' || c === '\n' || c === '\r';
}

function matchNormalizedFrom(hay: string, start: number, target: string): number | null {
  let hi = start;
  let ti = 0;
  while (hi < hay.length && ti < target.length) {
    const h = hay[hi];
    const t = target[ti];
    if (isWs(h) && isWs(t)) {
      while (hi < hay.length && isWs(hay[hi])) hi += 1;
      while (ti < target.length && isWs(target[ti])) ti += 1;
      continue;
    }
    if (h === t) {
      hi += 1;
      ti += 1;
      continue;
    }
    if (isWs(h)) {
      hi += 1;
      continue;
    }
    return null;
  }
  return ti === target.length ? hi : null;
}

function findNormalizedSpan(haystack: string, needle: string): { start: number; end: number } | null {
  const hay = haystack.replace(/\r\n/g, '\n');
  const trimmedNeedle = needle.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
  if (!trimmedNeedle) return null;
  const exact = hay.indexOf(trimmedNeedle);
  if (exact >= 0) {
    return { start: exact, end: exact + trimmedNeedle.length };
  }

  const target = normalizeCodeForMatch(needle);
  if (!target) return null;
  for (let i = 0; i < hay.length; i += 1) {
    if (i > 0 && hay[i - 1] !== '\n') continue;
    let start = i;
    while (start < hay.length && (hay[start] === ' ' || hay[start] === '\t')) start += 1;
    const end = matchNormalizedFrom(hay, start, target);
    if (end != null) return { start, end };
  }
  return null;
}

function findNormalizedSpanAnywhere(
  haystack: string,
  needle: string,
): { start: number; end: number } | null {
  const hay = haystack.replace(/\r\n/g, '\n');
  const trimmedNeedle = needle.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
  if (!trimmedNeedle) return null;
  const exact = hay.indexOf(trimmedNeedle);
  if (exact >= 0) {
    return { start: exact, end: exact + trimmedNeedle.length };
  }
  const target = normalizeCodeForMatch(needle);
  if (!target) return null;
  for (let i = 0; i < hay.length; i += 1) {
    const end = matchNormalizedFrom(hay, i, target);
    if (end != null) return { start: i, end };
  }
  return null;
}

function removeMatchingFencedBlocks(text: string, innerNormalized: string): string {
  const hay = text.replace(/\r\n/g, '\n');
  const lines = hay.split('\n');
  const keep = lines.map(() => true);
  let i = 0;
  while (i < lines.length) {
    const open = parseFenceLine(lines[i]);
    if (!open) {
      i += 1;
      continue;
    }
    let j = i + 1;
    let closed = false;
    while (j < lines.length) {
      const maybe = parseFenceLine(lines[j]);
      if (
        maybe &&
        maybe.char === open.char &&
        maybe.length >= open.length &&
        maybe.isCloserCandidate
      ) {
        closed = true;
        break;
      }
      j += 1;
    }
    if (closed) {
      const inner = lines.slice(i + 1, j).join('\n');
      if (normalizeCodeForMatch(inner) === innerNormalized) {
        for (let k = i; k <= j; k += 1) keep[k] = false;
        i = j + 1;
        continue;
      }
      i = j + 1;
      continue;
    }
    const inner = lines.slice(i + 1).join('\n');
    if (normalizeCodeForMatch(inner) === innerNormalized) {
      for (let k = i; k < lines.length; k += 1) keep[k] = false;
      break;
    }
    i += 1;
  }
  return lines.filter((_, idx) => keep[idx]).join('\n');
}

export function markdownHasFencedEquivalent(message: string, inner: string): boolean {
  const target = normalizeCodeForMatch(inner);
  if (!target || !message) return false;
  const hay = message.replace(/\r\n/g, '\n');
  const lines = hay.split('\n');
  let i = 0;
  while (i < lines.length) {
    const open = parseFenceLine(lines[i]);
    if (!open) {
      i += 1;
      continue;
    }
    let j = i + 1;
    let closed = false;
    while (j < lines.length) {
      const maybe = parseFenceLine(lines[j]);
      if (
        maybe &&
        maybe.char === open.char &&
        maybe.length >= open.length &&
        maybe.isCloserCandidate
      ) {
        closed = true;
        break;
      }
      j += 1;
    }
    const body = closed ? lines.slice(i + 1, j).join('\n') : lines.slice(i + 1).join('\n');
    if (normalizeCodeForMatch(body) === target) return true;
    i = closed ? j + 1 : i + 1;
  }
  return false;
}

/**
 * Remove executed source that is recapped in `text` as a fenced block or as raw prose.
 * Whitespace (including newline vs space) is normalized for matching.
 */
export function stripExecutedCodeRecap(text: string, executedCodes: Iterable<string>): string {
  if (!text) return text;
  const codes = Array.from(executedCodes)
    .filter((c) => typeof c === 'string' && c.trim())
    .sort((a, b) => b.length - a.length);
  if (codes.length === 0) return text;

  let result = text.replace(/\r\n/g, '\n');
  let changed = false;
  for (const code of codes) {
    const target = normalizeCodeForMatch(code);
    if (!target) continue;
    const beforeFence = result;
    result = removeMatchingFencedBlocks(result, target);
    if (result !== beforeFence) {
      changed = true;
    }
    const span = findNormalizedSpan(result, code);
    if (span) {
      result = `${result.slice(0, span.start)}${result.slice(span.end)}`;
      changed = true;
    }
  }
  if (!changed) return text;
  return result.replace(/\n{3,}/g, '\n\n');
}

function isErrorLikeOutput(normalized: string): boolean {
  return /^(Cell In\[|Traceback|SyntaxError|NameError|TypeError|ValueError|Error:|Exception:)/m.test(
    normalized,
  );
}

/** Short stdout (e.g. "2") must not be stripped from prose like "The answer is 2." */
function shouldUseAnywhereRecapMatch(normalized: string): boolean {
  if (normalized.length >= 24) return true;
  if (normalized.includes('\n')) return true;
  return isErrorLikeOutput(normalized);
}

function findOutputRecapSpan(
  haystack: string,
  output: string,
  normalized: string,
): { start: number; end: number } | null {
  if (shouldUseAnywhereRecapMatch(normalized)) {
    return findNormalizedSpanAnywhere(haystack, output);
  }
  const hay = haystack.replace(/\r\n/g, '\n');
  const trimmedOut = output.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
  if (!trimmedOut) return null;
  if (hay.trim() === trimmedOut) {
    return { start: 0, end: hay.length };
  }
  let offset = 0;
  for (const line of hay.split('\n')) {
    const trimmedLine = line.trim();
    if (trimmedLine === trimmedOut) {
      const start = offset + line.indexOf(trimmedLine);
      return { start, end: start + trimmedOut.length };
    }
    offset += line.length + 1;
  }
  return null;
}

/**
 * Remove execution stdout/stderr that is recapped in Final response (fenced or raw, including glued prose).
 */
export function stripExecutedOutputRecap(text: string, executedOutputs: Iterable<string>): string {
  if (!text) return text;
  const outputs = Array.from(executedOutputs)
    .filter((o) => typeof o === 'string' && o.trim())
    .sort((a, b) => b.length - a.length);
  if (outputs.length === 0) return text;

  let result = text.replace(/\r\n/g, '\n');
  let changed = false;
  for (const output of outputs) {
    const target = normalizeCodeForMatch(output);
    if (!target) continue;
    const beforeFence = result;
    result = removeMatchingFencedBlocks(result, target);
    if (result !== beforeFence) {
      changed = true;
    }
    const span = findOutputRecapSpan(result, output, target);
    if (span) {
      result = `${result.slice(0, span.start)}${result.slice(span.end)}`;
      changed = true;
    }
  }
  if (!changed) return text;
  return result.replace(/\n{3,}/g, '\n\n');
}

/** Tracks fence open state across streamed visible chunks (line-aware). */
export class MarkdownFenceStreamTracker {
  private carry = '';
  private open: MarkdownFenceOpen | null = null;

  pushVisible(chunk: string): void {
    if (!chunk) return;
    const combined = this.carry + chunk.replace(/\r\n/g, '\n');
    const lines = combined.split('\n');
    this.carry = lines.pop() ?? '';
    for (const line of lines) {
      this.open = nextMarkdownFenceState(this.open, line);
    }
  }

  closeRemainder(): string {
    if (this.carry) {
      this.open = nextMarkdownFenceState(this.open, this.carry);
      this.carry = '';
    }
    if (!this.open) return '';
    const closer = this.open.char.repeat(this.open.length);
    this.open = null;
    return closer;
  }
}
