import { extractCodeTextFromRenderedBlock } from './codeBlockCopy';

const languageAliasMap: Record<string, string> = {
  ts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  jsx: 'jsx',
  py: 'python',
  md: 'markdown',
  html: 'markup',
  xml: 'markup',
};

/** Map fence language → DownloadDialog extension values (aliases / multi-name langs). */
const languageToExtension: Record<string, string> = {
  html: 'html',
  markup: 'html',
  xml: 'html',
  js: 'js',
  javascript: 'js',
  jsx: 'js',
  ts: 'ts',
  typescript: 'ts',
  tsx: 'ts',
  py: 'py',
  python: 'py',
  java: 'java',
  md: 'md',
  markdown: 'md',
  json: 'json',
  csv: 'csv',
  txt: 'txt',
  text: 'txt',
  plaintext: 'txt',
  shell: 'sh',
  bash: 'sh',
  zsh: 'sh',
  powershell: 'ps1',
  pwsh: 'ps1',
  batch: 'bat',
  cmd: 'bat',
  dos: 'bat',
  csharp: 'cs',
  'c#': 'cs',
  cpp: 'cpp',
  'c++': 'cpp',
  golang: 'go',
  rust: 'rs',
  ruby: 'rb',
  yaml: 'yml',
  yml: 'yml',
  dockerfile: 'dockerfile',
  docker: 'dockerfile',
};

/**
 * Sanitize a fence language into a safe file extension.
 * Unknown languages pass through (e.g. bat → bat) instead of falling back to txt.
 */
export const resolveCodeBlockDownloadExtension = (language?: string): string => {
  if (!language) return 'txt';
  const key = language.toLowerCase().trim().replace(/^\.+/, '');
  if (!key) return 'txt';

  const mapped = languageToExtension[key] || languageToExtension[languageAliasMap[key]];
  if (mapped) return mapped;

  // Allow any simple fence tag as the extension (bat, go, rs, sql, ...)
  const sanitized = key.replace(/[^a-z0-9_+-]/g, '');
  if (!sanitized || sanitized === 'text' || sanitized === 'plaintext') return 'txt';
  return sanitized;
};

export const CODE_BLOCK_DOWNLOAD_EVENT = 'narekomu:code-block-download';

export type CodeBlockDownloadDetail = {
  content: string;
  language?: string;
  defaultFileName?: string;
};

export const requestCodeBlockDownload = (detail: CodeBlockDownloadDetail): void => {
  window.dispatchEvent(new CustomEvent(CODE_BLOCK_DOWNLOAD_EVENT, { detail }));
};

/**
 * Event-delegation handler for `.code-download-btn` (works with SSR/static HTML code blocks).
 */
export const tryHandleCodeBlockDownloadClick = (container: HTMLElement, event: Event): boolean => {
  const target = event.target as HTMLElement | null;
  if (!target) return false;

  const button = target.closest('.code-download-btn') as HTMLButtonElement | null;
  if (!button || !container.contains(button)) return false;

  event.preventDefault();
  event.stopPropagation();

  const wrapper = button.closest('.static-code-block');
  if (!wrapper) return true;

  const codeText = extractCodeTextFromRenderedBlock(wrapper);
  const language = wrapper.getAttribute('data-language') || '';

  requestCodeBlockDownload({
    content: codeText,
    language,
    defaultFileName: 'code',
  });

  return true;
};
