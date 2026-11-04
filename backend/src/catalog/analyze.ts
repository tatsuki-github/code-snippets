import ts from 'typescript';
import { createHash } from 'node:crypto';
import type { Snippet, SnippetFile } from '../../../shared/snippet';
export function analyzeFiles(files:SnippetFile[]){
 const exports:Snippet['reuse']['exports']=[];const imports=new Set<string>();
 for(const file of files.filter(f=>f.role==='implementation')){
  const ast=ts.createSourceFile(file.name,file.code,ts.ScriptTarget.Latest,true,file.name.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  for(const node of ast.statements){
   if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier))imports.add(node.moduleSpecifier.text);
   if(ts.isExportAssignment(node)){exports.push({file:file.name,name:'default',declaration:'export default'});continue;}
   const mods=ts.canHaveModifiers(node)?ts.getModifiers(node):undefined;
   if(!mods?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword))continue;
   const names=ts.isVariableStatement(node)?node.declarationList.declarations.map(d=>d.name.getText(ast)):('name'in node&&node.name&&ts.isIdentifier(node.name as ts.Node)?[(node.name as ts.Identifier).text]:[]);
   for(const name of names){let declaration=node.getText(ast);if(ts.isVariableStatement(node)){const d=node.declarationList.declarations.find(d=>d.name.getText(ast)===name);declaration=`export const ${name}${d?.type?': '+d.type.getText(ast):''}`;const props=ast.statements.filter(n=>(ts.isInterfaceDeclaration(n)||ts.isTypeAliasDeclaration(n))&&n.name.text.endsWith('Props'));if(props.length)declaration+='\n// Local props types (not necessarily exported):\n'+props.map(n=>n.getText(ast)).join('\n');}if(ts.isClassDeclaration(node))declaration=`export class ${name}`;if(ts.isFunctionDeclaration(node)&&node.body)declaration=declaration.slice(0,node.body.pos-node.getStart(ast)).trim()+';';exports.push({file:file.name,name:mods?.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword)?'default':name,declaration});}
  }
 }
 return {exports,imports:[...imports]};
}
export function fingerprint(s:Snippet):string{
 return createHash('sha256').update(JSON.stringify({files:s.files,reuse:s.reuse})).digest('hex');
}
export function verificationState(s:Snippet){return !s.verification?'unverified':s.verification.fingerprint===fingerprint(s)?'current':'stale';}
