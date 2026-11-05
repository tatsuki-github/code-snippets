const REFERENCE_SECTION_RE = /^##\s*参考(?:文献|資料)\s*$/;

export const REFERENCE_HEADING = '## 参考文献';

/** 参考セクション内とみなす行（箇条書き・空行・ソースラベル）。通常の本文段落は含めない */
export function isReferenceSectionBodyLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed === '') {
    return true;
  }
  // ベクトル / Web 両方あるときの区分ラベル
  if (trimmed === '**ベクトルストア**' || trimmed === '**Web**') {
    return true;
  }
  // 箇条書き（リンク有無・プレーンタイトルのみ含む）
  if (/^[-*•]\s+/.test(trimmed)) {
    return true;
  }
  // インデント付きの続き行や素の URL 行
  if (/^https?:\/\//i.test(trimmed)) {
    return true;
  }
  return false;
}

/** Markdown リンクラベル内の `[` `]` を全角に置換し、リンク構文を壊さない */
export function escapeMarkdownLinkLabel(title: string): string {
  return title.replace(/\[/g, '［').replace(/\]/g, '］');
}

/** リンク先 URL の `)` を %29 にし、`](url)` の終端判定を壊さない */
export function escapeMarkdownLinkUrl(url: string): string {
  return url.replace(/\)/g, '%29');
}

export function formatReferenceMarkdownLine(title: string, url: string): string {
  return `- [${escapeMarkdownLinkLabel(title)}](${escapeMarkdownLinkUrl(url)})`;
}

/** 旧形式互換: `- [title](#)` */
export function formatVectorPlaceholderMarkdownLine(title: string): string {
  return `- [${escapeMarkdownLinkLabel(title)}](#)`;
}

/** 番号付きベクトル根拠行: `- [n] [title](#?vs=n)` */
export function formatVectorEvidenceMarkdownLine(index: number, title: string): string {
  const label = escapeMarkdownLinkLabel(title);
  return `- [${index}] [${label}](#?vs=${index})`;
}

/** 番号付き Web 根拠行: `- [n] [title](url)`（旧 [Wn] は読み取り互換） */
export function formatWebEvidenceMarkdownLine(index: number, title: string, url: string): string {
  const label = escapeMarkdownLinkLabel(title);
  return `- [${index}] [${label}](${escapeMarkdownLinkUrl(url)})`;
}

/**
 * `## 参考文献` / `## 参考資料` の見出しと、その直下の参照リスト行だけを除去する。
 * リストの後に続く通常本文は残す（strip による本文欠落を防ぐ）。
 */
export function stripAllReferenceSections(message: string): string {
  if (!message) {
    return message;
  }

  const lines = message.split('\n');
  const out: string[] = [];
  let inReferenceSection = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (REFERENCE_SECTION_RE.test(trimmed)) {
      inReferenceSection = true;
      continue;
    }
    if (inReferenceSection) {
      if (/^##\s+\S/.test(trimmed) && !REFERENCE_SECTION_RE.test(trimmed)) {
        inReferenceSection = false;
        out.push(line);
        continue;
      }
      if (isReferenceSectionBodyLine(line)) {
        continue;
      }
      // 参照リスト以外の本文 → セクション終了として残す
      inReferenceSection = false;
      out.push(line);
      continue;
    }
    out.push(line);
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
}
