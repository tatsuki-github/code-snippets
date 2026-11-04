export type MarkdownCodeKind = 'block' | 'inline';

export type MarkdownCodeFenceProps = {
  className?: string;
  'data-md-code'?: unknown;
  dataMdCode?: unknown;
  node?: {
    properties?: object | null;
  } | null;
};

function asMarkdownCodeKind(value: unknown): MarkdownCodeKind | undefined {
  return value === 'block' || value === 'inline' ? value : undefined;
}

function readProperty(properties: object | null | undefined, key: string): unknown {
  if (!properties) return undefined;
  return (properties as Record<string, unknown>)[key];
}

function readMarkdownCodeKind(props: MarkdownCodeFenceProps): MarkdownCodeKind {
  return (
    asMarkdownCodeKind(props['data-md-code']) ??
    asMarkdownCodeKind(props.dataMdCode) ??
    asMarkdownCodeKind(readProperty(props.node?.properties, 'data-md-code')) ??
    asMarkdownCodeKind(readProperty(props.node?.properties, 'dataMdCode')) ??
    'inline'
  );
}

/** HAST 注釈のみでフェンス判定する。className の有無は使わない。 */
export function isMarkdownFencedCode(props: MarkdownCodeFenceProps): boolean {
  return readMarkdownCodeKind(props) === 'block';
}

/**
 * CommonMark info string 相当。`language-` 接頭辞を剥がし、最初のトークンを返す。
 * `c++` / `c#` など `\w+` に収まらない識別子も保持する。
 */
export function parseMarkdownCodeLanguage(className?: string): string {
  if (!className) return '';
  for (const token of className.split(/\s+/)) {
    if (token.startsWith('language-')) {
      return token.slice('language-'.length);
    }
  }
  return '';
}
