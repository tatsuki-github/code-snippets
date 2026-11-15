import { jsonToXml, xmlToJson } from './xmlConvert';

const xml = `<?xml version="1.0"?>
<order id="A1" xmlns:x="urn:ext">
  <customer>田中</customer>
  <item sku="p1" qty="2">りんご</item>
  <item sku="p2">みかん</item>
  <x:note>急ぎ</x:note>
  <memo/>
</order>`;

const json = xmlToJson(xml); // DOCTYPE・ENTITY は拒否（XXE・エンティティ展開爆弾の対策）
console.log(JSON.stringify(json, null, 2));
// { order: { '@id': 'A1', '@xmlns:x': 'urn:ext', customer: '田中',
//            item: [ { '@sku': 'p1', '@qty': '2', '#text': 'りんご' }, { '@sku': 'p2', '#text': 'みかん' } ],
//            'x:note': '急ぎ', memo: null } }

console.log(jsonToXml({ root: { '@v': '1', item: ['a', 'b'], note: '<特殊文字 & 記号>' } })); // 値はエスケープされ、名前は XML の名前として検査される
console.log(xmlToJson('<a><b>1</b></a>', { alwaysArray: ['b'] })); // { a: { b: ['1'] } }（要素が 1 つでも配列にする）
