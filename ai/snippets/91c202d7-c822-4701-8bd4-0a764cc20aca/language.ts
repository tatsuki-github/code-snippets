const extensionMap: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  py: "python",
  rb: "ruby",
  go: "go",
  rs: "rust",
  java: "java",
  kt: "kotlin",
  cs: "csharp",
  cpp: "cpp",
  cc: "cpp",
  c: "c",
  h: "c",
  hpp: "cpp",
  swift: "swift",
  php: "php",
  scala: "scala",
  r: "r",
  dart: "dart",
  lua: "lua",
  html: "html",
  htm: "html",
  css: "css",
  scss: "scss",
  sass: "scss",
  less: "less",
  vue: "html",
  svelte: "html",
  json: "json",
  yaml: "yaml",
  yml: "yaml",
  toml: "ini",
  xml: "xml",
  ini: "ini",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  ps1: "powershell",
  bat: "bat",
  md: "markdown",
  mdx: "markdown",
  txt: "plaintext",
  sql: "sql",
  graphql: "graphql",
  gql: "graphql",
  dockerfile: "dockerfile",
  makefile: "makefile",
  tf: "hcl",
  env: "ini",
  gitignore: "ini",
  editorconfig: "ini",
};

const filenameMap: Record<string, string> = {
  Dockerfile: "dockerfile",
  Makefile: "makefile",
  Jenkinsfile: "groovy",
  Vagrantfile: "ruby",
  Gemfile: "ruby",
  Rakefile: "ruby",
  ".gitignore": "ini",
  ".env": "ini",
  ".env.local": "ini",
  ".editorconfig": "ini",
  ".prettierrc": "json",
  ".eslintrc": "json",
};

export function getLanguageFromPath(filePath: string): string {
  const fileName = filePath.split("/").pop() || "";
  if (filenameMap[fileName]) return filenameMap[fileName];
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  return extensionMap[ext] || "plaintext";
}

export function getFileIcon(fileName: string, isDirectory: boolean): string {
  if (isDirectory) return "";
  const lang = getLanguageFromPath(fileName);
  const iconMap: Record<string, string> = {
    typescript: "📘",
    javascript: "📒",
    python: "🐍",
    ruby: "💎",
    go: "🔵",
    rust: "🦀",
    java: "☕",
    html: "🌐",
    css: "🎨",
    scss: "🎨",
    json: "📋",
    yaml: "⚙️",
    markdown: "📝",
    shell: "🖥️",
    dockerfile: "🐳",
    sql: "🗄️",
    ini: "⚙️",
  };
  return iconMap[lang] || "📄";
}
