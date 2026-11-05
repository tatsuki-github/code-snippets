import { extractCodeTextFromRenderedBlock } from './codeBlockCopy';

function getCodeBlockLanguage(block: Element): string {
  const fromData = block.getAttribute('data-language')?.trim();
  if (fromData) return fromData;

  const headerLabel = block.querySelector(':scope > div:first-child span')?.textContent?.trim();
  if (headerLabel) return headerLabel;

  return 'text';
}

function buildClipboardCodeBlock(language: string, codeText: string): HTMLDivElement {
  const normalizedLanguage = language.toLowerCase();
  const container = document.createElement('div');
  container.setAttribute(
    'style',
    'margin: 12px 0; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;'
  );

  const header = document.createElement('div');
  header.setAttribute(
    'style',
    'background-color: #111827; color: #ffffff; padding: 6px 12px; font-size: 11px; font-weight: 600; letter-spacing: 0.05em;'
  );
  header.textContent = language.toUpperCase();

  const pre = document.createElement('pre');
  pre.setAttribute(
    'style',
    'margin: 0; padding: 12px; background-color: #1b1d27; color: #f8f8f2; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; line-height: 1.5; white-space: pre; overflow-x: auto;'
  );

  const code = document.createElement('code');
  if (normalizedLanguage && normalizedLanguage !== 'text') {
    code.className = `language-${normalizedLanguage}`;
  }
  code.setAttribute('style', 'white-space: pre; font-family: inherit;');
  code.textContent = codeText;

  pre.appendChild(code);
  container.appendChild(header);
  container.appendChild(pre);
  return container;
}

function normalizePreLineBreaks(pre: HTMLPreElement): void {
  const lineNodes = Array.from(pre.querySelectorAll(':scope > div'));
  if (lineNodes.length === 0) return;

  const codeText = lineNodes.map((line) => line.textContent ?? '').join('\n');
  pre.textContent = codeText;
  pre.style.whiteSpace = 'pre';
}

function normalizeCodeBlocksForClipboard(root: HTMLElement): void {
  root.querySelectorAll('.static-code-block').forEach((block) => {
    const language = getCodeBlockLanguage(block);
    const codeText = extractCodeTextFromRenderedBlock(block);
    block.replaceWith(buildClipboardCodeBlock(language, codeText));
  });

  root.querySelectorAll('pre').forEach((pre) => {
    normalizePreLineBreaks(pre as HTMLPreElement);
  });
}

function prepareCloneForClipboard(root: HTMLElement): void {
  normalizeCodeBlocksForClipboard(root);
  root.querySelectorAll('.streaming-dots').forEach((el) => el.remove());
}

function wrapHtmlFragment(html: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><!--StartFragment-->${html}<!--EndFragment--></body></html>`;
}

function normalizePlainText(text: string): string {
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

function buildPlainTextFromClone(clone: HTMLElement, markdownFallback?: string): string {
  if (markdownFallback?.trim()) {
    return markdownFallback.trim();
  }
  return normalizePlainText(clone.innerText);
}

export interface CopyRichHtmlOptions {
  /** Markdown source used for plain-text clipboard (preserves ``` fences and line breaks). */
  markdownFallback?: string;
}

/**
 * Copy rendered DOM content with rich formatting (HTML + plain text), similar to
 * selecting and copying from a chat message in ChatGPT.
 */
export async function copyRichHtmlFromElement(
  element: HTMLElement,
  options: CopyRichHtmlOptions = {}
): Promise<void> {
  const clone = element.cloneNode(true) as HTMLElement;
  prepareCloneForClipboard(clone);

  const html = wrapHtmlFragment(clone.innerHTML);
  const plain = buildPlainTextFromClone(clone, options.markdownFallback);
  if (!plain) return;

  if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ]);
      return;
    } catch {
      // Fall through to execCommand / writeText.
    }
  }

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.innerHTML = clone.innerHTML;
  document.body.appendChild(container);

  const selection = window.getSelection();
  if (selection) {
    const range = document.createRange();
    range.selectNodeContents(container);
    selection.removeAllRanges();
    selection.addRange(range);

    const copied = document.execCommand('copy');
    selection.removeAllRanges();
    document.body.removeChild(container);

    if (copied) return;
  } else {
    document.body.removeChild(container);
  }

  await navigator.clipboard.writeText(plain);
}
