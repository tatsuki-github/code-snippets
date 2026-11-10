import { chunkText, type Chunk } from './chunkText';

export function chunkRagMarkdown(markdown: string, maxChars: number, overlap?: number) {
  if (markdown.length > 2_000_000 || !Number.isInteger(maxChars) || maxChars < 10 ||
      (overlap !== undefined && (!Number.isInteger(overlap) || overlap < 0 || overlap >= maxChars / 2))) {
    throw new RangeError('Invalid Markdown chunk settings');
  }
  const output: (Chunk & { headings: string[] })[] = [];
  const headings: { level: number; text: string }[] = [];
  let start = 0, fence = '';
  const append = (end: number) => {
    for (const chunk of chunkText(markdown.slice(start, end), { maxChars, overlap })) {
      output.push({ text: chunk.text, start: start + chunk.start, end: start + chunk.end, headings: headings.map(({ text }) => text) });
    }
  };
  for (const match of markdown.matchAll(/[^\n]*(?:\n|$)/g)) {
    if (!match[0]) continue;
    const line = match[0].replace(/\r?\n$/, '');
    const marker = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = '';
      continue;
    }
    const heading = fence ? null : /^ {0,3}(#{1,6})[ \t]+(.+)$/.exec(line);
    if (!heading) continue;
    append(match.index);
    const level = heading[1].length;
    while (headings.length && headings.at(-1)!.level >= level) headings.pop();
    headings.push({ level, text: heading[2].replace(/\s+#+\s*$/, '').trim() });
    start = match.index + match[0].length;
  }
  append(markdown.length);
  return output;
}
