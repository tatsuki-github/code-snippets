import { chunkRagMarkdown } from './ragMarkdownSections';

export function run(s: { markdown: string; maxChars: number }) {
  return chunkRagMarkdown(s.markdown, s.maxChars, 0);
}
