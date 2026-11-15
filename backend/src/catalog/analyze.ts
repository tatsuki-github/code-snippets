import ts from "typescript";
import { createHash } from "node:crypto";
import type { Snippet, SnippetFile } from "../../../shared/snippet";

function isTsLike(name: string): boolean {
  return /\.(tsx?|jsx?)$/.test(name);
}

function analyzeTsFile(
  file: SnippetFile,
  exports: Snippet["reuse"]["exports"],
  imports: Set<string>,
): void {
  const ast = ts.createSourceFile(
    file.name,
    file.code,
    ts.ScriptTarget.Latest,
    true,
    file.name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  let moduleSyntax = false;
  for (const node of ast.statements) {
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isExportAssignment(node)
    )
      moduleSyntax = true;
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      imports.add(node.moduleSpecifier.text);
    }
    if (ts.isExportAssignment(node)) {
      exports.push({
        file: file.name,
        name: "default",
        declaration: "export default",
      });
      continue;
    }
    const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
    if (!mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    const names = ts.isVariableStatement(node)
      ? node.declarationList.declarations.map((d) => d.name.getText(ast))
      : "name" in node && node.name && ts.isIdentifier(node.name as ts.Node)
        ? [(node.name as ts.Identifier).text]
        : [];
    for (const name of names) {
      let declaration = node.getText(ast);
      if (ts.isVariableStatement(node)) {
        const d = node.declarationList.declarations.find(
          (d) => d.name.getText(ast) === name,
        );
        declaration = `export const ${name}${d?.type ? ": " + d.type.getText(ast) : ""}`;
        const props = ast.statements.filter(
          (n) =>
            (ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) &&
            n.name.text.endsWith("Props"),
        );
        if (props.length) {
          declaration +=
            "\n// Local props types (not necessarily exported):\n" +
            props.map((n) => n.getText(ast)).join("\n");
        }
      }
      if (ts.isClassDeclaration(node)) declaration = `export class ${name}`;
      if (ts.isFunctionDeclaration(node) && node.body) {
        declaration =
          declaration.slice(0, node.body.pos - node.getStart(ast)).trim() + ";";
      }
      exports.push({
        file: file.name,
        name: mods?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
          ? "default"
          : name,
        declaration,
      });
    }
    if (mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
      moduleSyntax = true;
  }
  // ES モジュールではない .js（Google Apps Script など）は、トップレベルの関数宣言を公開 API として扱う
  if (!moduleSyntax && file.name.endsWith(".js")) {
    for (const node of ast.statements) {
      if (!ts.isFunctionDeclaration(node) || !node.name || !node.body) continue;
      exports.push({
        file: file.name,
        name: node.name.text,
        declaration:
          node
            .getText(ast)
            .slice(0, node.body.pos - node.getStart(ast))
            .trim() + ";",
      });
    }
  }
}

/** Lightweight symbol extraction for non-TS languages. */
function analyzeTextFile(
  file: SnippetFile,
  exports: Snippet["reuse"]["exports"],
  imports: Set<string>,
): void {
  const lines = file.code.split(/\r?\n/);
  const ext = file.name.slice(file.name.lastIndexOf(".") + 1);
  let goBlock = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (ext === "go") {
      // import "fmt" / import str "strings" / import ( ... ) の各行（別名・_・. つき）
      if (goBlock) {
        if (trimmed.startsWith(")")) goBlock = false;
        const spec = trimmed.match(/^(?:[\w.]+\s+)?"([^"]+)"/);
        if (spec) imports.add(spec[1]!);
        continue;
      }
      if (/^import\s*\($/.test(trimmed)) {
        goBlock = true;
        continue;
      }
      const single = trimmed.match(/^import\s+(?:[\w.]+\s+)?"([^"]+)"/);
      if (single) {
        imports.add(single[1]!);
        continue;
      }
    }
    if (ext === "java" || ext === "kt" || ext === "swift") {
      // import java.util.List; / import static a.B.c; / import kotlinx.coroutines.* / import Foundation
      const jvm = trimmed.match(
        /^import\s+(?:static\s+)?([\w.]+?)(?:\.\*)?\s*(?:as\s+\w+)?;?$/,
      );
      if (jvm) {
        imports.add(jvm[1]!);
        continue;
      }
    }
    if (ext === "py") {
      // Python: `import os, sys as s` はカンマ区切りで複数のモジュール。`from a.b import c` は a.b
      const from = trimmed.match(/^from\s+(\S+)\s+import\b/);
      const plain = !from && trimmed.match(/^import\s+(.+)$/);
      if (from) {
        imports.add(from[1]!.replace(/\.+$/, ""));
        continue;
      }
      if (plain) {
        for (const part of plain[1]!.split(",")) {
          const name = part.trim().split(/\s+/)[0]?.replace(/\.+$/, "");
          if (name) imports.add(name);
        }
        continue;
      }
    }
    const def = trimmed.match(/^(?:async\s+)?def\s+([A-Za-z_][\w]*)\s*\(/);
    if (def) {
      exports.push({
        file: file.name,
        name: def[1],
        declaration: `def ${def[1]}(...)`,
      });
      continue;
    }
    const cls = trimmed.match(/^class\s+([A-Za-z_][\w]*)/);
    if (cls) {
      exports.push({
        file: file.name,
        name: cls[1],
        declaration: `class ${cls[1]}`,
      });
      continue;
    }
    const goFunc = trimmed.match(
      /^func\s+(?:\([^)]+\)\s+)?([A-Za-z_][\w]*)\s*\(/,
    );
    if (goFunc && file.name.endsWith(".go")) {
      exports.push({
        file: file.name,
        name: goFunc[1],
        declaration: `func ${goFunc[1]}(...)`,
      });
      continue;
    }
    const shFunc = trimmed.match(/^([A-Za-z_][\w]*)\s*\(\)\s*\{/);
    if (shFunc && /\.(sh|ps1)$/.test(file.name)) {
      exports.push({
        file: file.name,
        name: shFunc[1],
        declaration: `${shFunc[1]}()`,
      });
    }
  }
  if (!exports.some((e) => e.file === file.name)) {
    const stem = file.name.replace(/\.[^.]+$/, "");
    exports.push({
      file: file.name,
      name: stem,
      declaration: `# ${file.name}`,
    });
  }
}

export function analyzeFiles(files: SnippetFile[]) {
  const exports: Snippet["reuse"]["exports"] = [];
  const imports = new Set<string>();
  for (const file of files.filter((f) => f.role === "implementation")) {
    if (isTsLike(file.name)) analyzeTsFile(file, exports, imports);
    else analyzeTextFile(file, exports, imports);
  }
  return { exports, imports: [...imports] };
}

export function fingerprint(s: Snippet): string {
  return createHash("sha256")
    .update(JSON.stringify({ files: s.files, reuse: s.reuse }))
    .digest("hex");
}

export function verificationState(s: Snippet, currentFingerprint?: string) {
  return !s.verification
    ? "unverified"
    : s.verification.fingerprint === (currentFingerprint ?? fingerprint(s))
      ? "current"
      : "stale";
}
