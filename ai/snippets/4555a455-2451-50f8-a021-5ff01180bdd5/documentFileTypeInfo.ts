export interface DocumentFileTypeInfo {
  ext: string;
  color: string;
  label: string;
}

export const DOCUMENT_SUPPORTED_MIME_TYPES: { [key: string]: DocumentFileTypeInfo } = {
  'application/pdf': { ext: 'pdf', color: '#e74c3c', label: 'PDF' },
  'text/plain': { ext: 'txt', color: '#3498db', label: 'TXT' },
  'text/csv': { ext: 'csv', color: '#27ae60', label: 'CSV' },
  'text/markdown': { ext: 'md', color: '#9b59b6', label: 'MD' },
  'application/json': { ext: 'json', color: '#f39c12', label: 'JSON' },
  'text/x-python': { ext: 'py', color: '#3776ab', label: 'PY' },
  'text/javascript': { ext: 'js', color: '#f7df1e', label: 'JS' },
  'text/typescript': { ext: 'ts', color: '#3178c6', label: 'TS' },
  'text/x-java': { ext: 'java', color: '#f89820', label: 'JAVA' },
  'text/x-c': { ext: 'c', color: '#555555', label: 'C' },
  'text/x-go': { ext: 'go', color: '#00add8', label: 'GO' },
  'text/x-rust': { ext: 'rs', color: '#ce422b', label: 'RS' },
  'text/yaml': { ext: 'yaml', color: '#cb171e', label: 'YAML' },
  'text/xml': { ext: 'xml', color: '#e34c26', label: 'XML' },
  'text/html': { ext: 'html', color: '#e44d26', label: 'HTML' },
  'text/css': { ext: 'css', color: '#264de4', label: 'CSS' },
  'text/x-sh': { ext: 'sh', color: '#89e051', label: 'SH' },
  'text/x-sql': { ext: 'sql', color: '#00758f', label: 'SQL' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    ext: 'pptx',
    color: '#e67e22',
    label: 'PPTX',
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    ext: 'xlsx',
    color: '#2ecc71',
    label: 'XLSX',
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: 'docx',
    color: '#3498db',
    label: 'DOCX',
  },
};

export function getMimeTypeFromExtension(filename: string): string | null {
  const ext = filename.split('.').pop()?.toLowerCase();

  const mimeTypeMap: Record<string, string> = {
    pdf: 'application/pdf',
    txt: 'text/plain',
    csv: 'text/csv',
    md: 'text/markdown',
    markdown: 'text/markdown',
    json: 'application/json',
    py: 'text/x-python',
    js: 'text/javascript',
    jsx: 'text/javascript',
    ts: 'text/typescript',
    tsx: 'text/typescript',
    java: 'text/x-java',
    c: 'text/x-c',
    cpp: 'text/x-c',
    h: 'text/x-c',
    hpp: 'text/x-c',
    go: 'text/x-go',
    rs: 'text/x-rust',
    yaml: 'text/yaml',
    yml: 'text/yaml',
    xml: 'text/xml',
    html: 'text/html',
    htm: 'text/html',
    css: 'text/css',
    sh: 'text/x-sh',
    bash: 'text/x-sh',
    sql: 'text/x-sql',
    log: 'text/plain',
    ini: 'text/plain',
    conf: 'text/plain',
    config: 'text/plain',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };

  return ext && mimeTypeMap[ext] ? mimeTypeMap[ext] : null;
}

const DEFAULT_DOC_INFO: DocumentFileTypeInfo = { ext: 'doc', color: '#7f8c8d', label: 'DOC' };

/** Resolve type badge (color + label) from MIME and/or filename — same logic as DocumentNode preview. */
export function getDocumentFileTypeInfo(mimeType: string, fileName: string): DocumentFileTypeInfo {
  if (mimeType && DOCUMENT_SUPPORTED_MIME_TYPES[mimeType]) {
    return DOCUMENT_SUPPORTED_MIME_TYPES[mimeType];
  }
  const fromName = getMimeTypeFromExtension(fileName);
  if (fromName && DOCUMENT_SUPPORTED_MIME_TYPES[fromName]) {
    return DOCUMENT_SUPPORTED_MIME_TYPES[fromName];
  }
  return DEFAULT_DOC_INFO;
}

/**
 * `<input accept>` and drag/drop validation — extensions plus Office MIME types (aligned with DocumentNode).
 */
export const DOCUMENT_FILE_ACCEPT =
  '.pdf,.txt,.csv,.md,.markdown,.json,.py,.js,.jsx,.ts,.tsx,.java,.c,.cpp,.h,.hpp,.go,.rs,.yaml,.yml,.xml,.html,.htm,.css,.sh,.bash,.sql,.log,.ini,.conf,.config,.docx,.xlsx,.pptx,application/pdf,text/plain,text/csv,text/markdown,application/json,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation';
