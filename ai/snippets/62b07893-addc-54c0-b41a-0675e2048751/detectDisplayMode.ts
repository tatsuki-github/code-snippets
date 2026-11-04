export type DisplayMode = 'text' | 'markdown' | 'html';

export const isHtmlContent = (content: string): boolean => {
  if (!content) return false;

  const trimmed = content.trim();
  const hasDoctype = /^\s*<!DOCTYPE\s+html\s*>/i.test(trimmed);
  const startsWithHtmlTag = /^\s*(?:<!DOCTYPE\s+html\s*>\s*)?<html\b/i.test(trimmed);
  const endsWithHtmlTag = /<\/html\s*>\s*$/i.test(trimmed);
  const hasHtmlTags = /<[^>]+>/i.test(trimmed);
  const commonHtmlTags =
    /<(html|head|body|div|span|p|h[1-6]|ul|ol|li|table|tr|td|th|form|input|button|img|a|script|style)\b/i;

  return (
    (hasDoctype && endsWithHtmlTag) ||
    (startsWithHtmlTag && endsWithHtmlTag) ||
    (hasHtmlTags && commonHtmlTags.test(trimmed))
  );
};

export const extractHtmlFromMarkdown = (content: string): string | null => {
  if (!content) return null;

  const htmlCodeBlockMatch = content.match(/```html\s*\n([\s\S]*?)\n```/i);
  if (htmlCodeBlockMatch) {
    return htmlCodeBlockMatch[1].trim();
  }

  const codeBlockMatch = content.match(/```\s*\n([\s\S]*?)\n```/);
  if (codeBlockMatch) {
    const innerContent = codeBlockMatch[1].trim();
    if (isHtmlContent(innerContent)) {
      return innerContent;
    }
  }

  return null;
};

export const isCompleteHtmlDocument = (content: string): boolean => {
  if (!content) return false;

  const trimmedContent = content.trim();
  const startsWithHtmlCodeBlock = /^```html\s*\n/i.test(trimmedContent);
  const endsWithCodeBlock = /```\s*$/i.test(trimmedContent);

  if (startsWithHtmlCodeBlock && endsWithCodeBlock) {
    const extractedHtml = extractHtmlFromMarkdown(trimmedContent);
    return extractedHtml !== null && isHtmlContent(extractedHtml);
  }

  const hasDoctype = /^\s*<!DOCTYPE\s+html\s*>/i.test(trimmedContent);
  const startsWithHtmlTag = /^\s*(?:<!DOCTYPE\s+html\s*>\s*)?<html\b/i.test(trimmedContent);
  const endsWithHtmlTag = /<\/html\s*>\s*$/i.test(trimmedContent);
  const isInCodeBlock = /```[\w]*\s*\n<!DOCTYPE\s+html\s*>/i.test(trimmedContent);

  return (hasDoctype || startsWithHtmlTag) && endsWithHtmlTag && !isInCodeBlock;
};

export const isDefinitelyMarkdown = (content: string): boolean => {
  if (!content) return false;
  const trimmed = content.trim();

  try {
    JSON.parse(trimmed);
    return false;
  } catch {
    // not JSON
  }

  const patterns = [
    /^#{1,6}\s.+/m,
    /(^|\n)(\s*[-*+]\s+.+)/,
    /(^|\n)(\s*\d+\.\s+.+)/,
    /```[\s\S]*```/,
    /`[^`\n]+`/,
    /\[.+?\]\(.+?\)/,
    /!\[.*?\]\(.+?\)/,
    /(^|\n)>\s.+/,
    /(^|\n)(---|\*\*\*|___)\s*$/,
  ];

  return patterns.some((re) => re.test(trimmed));
};

/**
 * Shared content classifier used by FlowViewer preview and PDF/DOCX conversion.
 */
export const detectDisplayMode = (content: string): DisplayMode => {
  if (!content) return 'text';

  const trimmed = content.trim();

  if (isCompleteHtmlDocument(trimmed)) {
    return 'html';
  }
  if (isDefinitelyMarkdown(trimmed)) {
    return 'markdown';
  }
  if (trimmed.includes('<') && trimmed.includes('>') && isHtmlContent(trimmed)) {
    return 'html';
  }
  if (trimmed.includes('# ') || trimmed.includes('## ') || trimmed.includes('**')) {
    return 'markdown';
  }
  return 'text';
};
