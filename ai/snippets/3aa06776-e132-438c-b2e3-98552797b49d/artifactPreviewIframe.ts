/**
 * Artifacts プレビュー iframe 用ユーティリティ。
 *
 * スライド・電卓等のインタラクティブ HTML を動かすため、sandbox で allow-scripts を許可し
 * インライン script/style を再注入する。allow-same-origin は付けず、親 DOM への
 * サンドボックス回避を防ぐ（一意オリジン）。
 *
 * ネスト iframe 等は静かに除去する（バナーは出さない）。
 * form は残すが送信による srcdoc 破壊を防ぐ。外部 script src は許可しない。
 */

export type ExtractedScript = {
  /** 許可された属性のみ（例: `type="module"`）。src 等は落とす */
  attrs: string;
  body: string;
};

const ALLOWED_SCRIPT_ATTR_NAMES = new Set(['type']);

export function getArtifactPreviewIframeSandbox(): string {
  // allow-scripts: スライド・電卓等の JS。
  // allow-forms は付けない（送信によるナビ／srcdoc 破壊を防ぐ。form マークアップは残す）。
  // allow-same-origin は付けない（親 DOM へのサンドボックス回避防止）。
  return 'allow-scripts allow-downloads';
}

export function parseHtmlContent(htmlContent: string): {
  html: string;
  scripts: ExtractedScript[];
} {
  const scriptRegex = /<script(\b[^>]*)>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  const scripts: ExtractedScript[] = [];

  while ((match = scriptRegex.exec(htmlContent)) !== null) {
    scripts.push({
      attrs: sanitizeScriptTagAttributes(match[1] ?? ''),
      body: match[2] ?? '',
    });
  }
  const html = htmlContent.replace(scriptRegex, '');

  return { html, scripts };
}

/**
 * `<script>` 属性を allowlist 化し、外部 src 等を落とす。
 */
export function sanitizeScriptTagAttributes(rawAttrs: string): string {
  const trimmed = rawAttrs.trim();
  if (!trimmed) return '';

  const kept: string[] = [];
  const attrRegex = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/gi;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(trimmed)) !== null) {
    const name = (match[1] ?? '').toLowerCase();
    if (!ALLOWED_SCRIPT_ATTR_NAMES.has(name)) continue;
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    // type は module / 空 / javascript 系のみ
    if (name === 'type') {
      const normalized = value.trim().toLowerCase();
      if (
        normalized &&
        normalized !== 'module' &&
        normalized !== 'text/javascript' &&
        normalized !== 'application/javascript'
      ) {
        continue;
      }
      if (normalized) {
        kept.push(`type="${normalized === 'module' ? 'module' : 'text/javascript'}"`);
      }
    }
  }
  return kept.join(' ');
}

/**
 * `<style>` ブロックを抽出しマークアップから除去する。
 */
export function extractStyleBlocks(htmlContent: string): {
  html: string;
  cssText: string;
  styleBlockCount: number;
} {
  const styleRegex = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  const cssParts: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = styleRegex.exec(htmlContent)) !== null) {
    cssParts.push(match[1]);
  }
  return {
    html: htmlContent.replace(styleRegex, ''),
    cssText: cssParts.join('\n'),
    styleBlockCount: cssParts.length,
  };
}

/** @deprecated extractStyleBlocks を使用。互換のため残す */
export function stripStyleTags(htmlContent: string): { html: string; styleBlockCount: number } {
  const { html, styleBlockCount } = extractStyleBlocks(htmlContent);
  return { html, styleBlockCount };
}

/** 外部スタイル読込経路を塞ぎ、</style> 早期終了も防ぐ */
export function sanitizeArtifactPreviewCss(css: string): string {
  return css
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(/<\/style/gi, '<\\/style');
}

/**
 * form 送信で srcdoc が消えないよう、ナビゲーション属性を除去し onsubmit を無効化する。
 * type 未指定の button は type="button" にし、デフォルト submit を避ける。
 */
export function neutralizePreviewForms(htmlContent: string): string {
  let html = htmlContent.replace(/<form\b([^>]*)>/gi, (_full, rawAttrs: string) => {
    const cleaned = String(rawAttrs)
      .replace(/\s+(?:action|method|target|enctype|formenctype|formaction|formmethod|formtarget)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s+onsubmit\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    return `<form${cleaned} onsubmit="return false;">`;
  });

  html = html.replace(/<button\b([^>]*)>/gi, (full, rawAttrs: string) => {
    if (/\btype\s*=/i.test(rawAttrs)) return full;
    return `<button type="button"${rawAttrs}>`;
  });

  return html;
}

/**
 * ネスト frame / 埋め込みを除去し、プレビュー外への迂回を抑止する。
 * form は電卓等で使うため除去しない（送信は neutralizePreviewForms で無効化）。
 */
export function stripEmbeddedBrowsingContexts(htmlContent: string): {
  html: string;
  removedCount: number;
} {
  let html = htmlContent;
  let removedCount = 0;
  const pairedTags = ['iframe', 'object', 'embed', 'frame', 'frameset'] as const;
  for (const tag of pairedTags) {
    const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const pairedMatches = html.match(paired);
    removedCount += pairedMatches?.length ?? 0;
    html = html.replace(paired, '');
    const singular = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    const singularMatches = html.match(singular);
    removedCount += singularMatches?.length ?? 0;
    html = html.replace(singular, '');
  }
  const voidLike = /<\/?(?:meta|base|link)\b[^>]*>/gi;
  const voidMatches = html.match(voidLike);
  removedCount += voidMatches?.length ?? 0;
  html = html.replace(voidLike, '');
  return { html, removedCount };
}

/** srcdoc 内のインライン script で </script> が早期終了しないようエスケープ */
export function escapeArtifactPreviewInlineScript(source: string): string {
  return source.replace(/<\/script/gi, '<\\/script');
}

function rebuildStyleTags(cssText: string): string {
  const sanitized = sanitizeArtifactPreviewCss(cssText).trim();
  if (!sanitized) return '';
  return `<style>${sanitized}</style>`;
}

function rebuildScriptTags(scripts: ExtractedScript[]): string {
  return scripts
    .map(({ attrs, body }) => {
      const safe = escapeArtifactPreviewInlineScript(body);
      const attrPart = attrs ? ` ${attrs}` : '';
      return `<script${attrPart}>${safe}</script>`;
    })
    .join('\n');
}

/**
 * プレビュー用 HTML を組み立てる。
 * style / script は再注入して実行・適用する。埋め込みタグは静かに除去（バナーなし）。
 */
export function buildArtifactPreviewSrcdoc(rawContent: string): string {
  return buildArtifactPreviewDocument(rawContent).srcdoc;
}

export const ARTIFACT_PREVIEW_PAGE = '/artifact-preview.html';
export const ARTIFACT_PREVIEW_MESSAGE_TYPE = 'narekomu-artifact-preview';

export type ArtifactPreviewMessage = {
  type: typeof ARTIFACT_PREVIEW_MESSAGE_TYPE;
  html: string;
  css: string;
  scripts: ExtractedScript[];
};

export type ArtifactPreviewDocument = {
  srcdoc: string;
};

export function buildArtifactPreviewMessage(rawContent: string): ArtifactPreviewMessage {
  const { html: withoutScripts, scripts } = parseHtmlContent(rawContent);
  const { html: withoutStyles, cssText } = extractStyleBlocks(withoutScripts);
  const { html: withoutEmbeds } = stripEmbeddedBrowsingContexts(withoutStyles);
  const html = neutralizePreviewForms(withoutEmbeds);
  return {
    type: ARTIFACT_PREVIEW_MESSAGE_TYPE,
    html,
    css: sanitizeArtifactPreviewCss(cssText),
    scripts: scripts.map((script) => ({
      attrs: script.attrs,
      body: escapeArtifactPreviewInlineScript(script.body),
    })),
  };
}

export function buildArtifactPreviewDocument(rawContent: string): ArtifactPreviewDocument {
  const message = buildArtifactPreviewMessage(rawContent);
  const styleTags = rebuildStyleTags(message.css);
  const scriptTags = rebuildScriptTags(message.scripts);

  const srcdoc = `<!DOCTYPE html><html lang="ja" style="height:100%"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"><title>Artifacts preview</title>${styleTags}</head><body style="margin:0;padding:0;overflow:auto;height:100%">${message.html}
${scriptTags}
</body></html>`;

  return { srcdoc };
}

/**
 * sandbox 付き iframe のオリジンは不透明で、targetOrigin に "null" を渡すと
 * Chrome が Invalid target origin で例外にする。本文は、自分で開いた
 * プレビュー文書の load の中でだけ "*" に送る。
 */
function artifactPreviewTargetOrigin(): string {
  return '*';
}

let artifactPreviewLoadSerial = 0;

export function writeToIframe(iframe: HTMLIFrameElement | null, rawContent: string): void {
  if (!iframe) return;
  const message = buildArtifactPreviewMessage(rawContent);
  const targetOrigin = artifactPreviewTargetOrigin();
  const send = () => {
    iframe.contentWindow?.postMessage(message, targetOrigin);
  };
  if (typeof iframe.addEventListener === 'function') {
    iframe.addEventListener('load', () => send(), { once: true });
  }
  artifactPreviewLoadSerial += 1;
  iframe.src = `${ARTIFACT_PREVIEW_PAGE}?v=${artifactPreviewLoadSerial}`;
}
