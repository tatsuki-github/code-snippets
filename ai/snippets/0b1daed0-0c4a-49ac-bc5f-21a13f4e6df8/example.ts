import { escapeXml, parseXml, pick, tag, textOf, XmlError } from './xmlLite';

const doc = parseXml('<?xml version="1.0"?><a:Order xmlns:a="urn:x"><a:Item id="1"><a:Name>りんご &amp; みかん</a:Name></a:Item></a:Order>');
console.log(doc.name, doc.ns); // Order urn:x（接頭辞を除いた名前と、解決した名前空間）
console.log(textOf(doc, 'Item/Name')); // りんご & みかん
console.log(pick(doc, 'Item')?.attrs.id); // 1
try { parseXml('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x>&e;</x>'); } catch (e) { console.log(e instanceof XmlError); } // true（DOCTYPE・ENTITY は拒否）
console.log(tag('cbc:ID', { schemeID: '0188' }, 'A&B')); // <cbc:ID schemeID="0188">A&amp;B</cbc:ID>
console.log(escapeXml('<x>')); // &lt;x&gt;
