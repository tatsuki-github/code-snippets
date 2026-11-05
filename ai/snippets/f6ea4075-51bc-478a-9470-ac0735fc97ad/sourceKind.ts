import { detectDisplayMode } from './detectDisplayMode';

export type SourceKind = 'markdown' | 'html' | 'plain';

/**
 * Map FlowViewer display mode → conversion source kind.
 * Uses the same classifier as OutputBlock / OutputTab (detectDisplayMode).
 * Extension hints are ignored: json/py/etc. are plain text for PDF/DOCX.
 */
export const resolveSourceKind = (content: string, _sourceHint?: string): SourceKind => {
  const mode = detectDisplayMode(content);
  switch (mode) {
    case 'html':
      return 'html';
    case 'markdown':
      return 'markdown';
    default:
      return 'plain';
  }
};
