import { HashRing } from './consistentHash';

const ring = new HashRing(['cache-a', 'cache-b', 'cache-c']);
console.log(ring.get('user:1001')); // 同じキーは常に同じノード
console.log(ring.getN('user:1001', 2)); // 複製先を含めた 2 ノード

// ノードを足しても、移動するキーは約 1/4 だけ（単純な hash % N だと約 3/4 が移動する）
ring.add('cache-d');
ring.add('cache-big', 2); // 容量が 2 倍のノードには 2 倍のキーを
ring.remove('cache-a'); // 障害で外す → cache-a が担当していたキーだけが移る
