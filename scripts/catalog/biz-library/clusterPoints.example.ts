import { clusterPoints } from './clusterPoints';

const shops = [
  { id: 'a', lat: 35.6812, lng: 139.7671 }, // 東京駅
  { id: 'b', lat: 35.6896, lng: 139.7006 }, // 新宿駅
  { id: 'c', lat: 35.6905, lng: 139.7010 }, // 新宿駅のすぐ近く
  { id: 'd', lat: 34.7025, lng: 135.4959 }, // 大阪駅
];
console.log(clusterPoints(shops, 8).map((c) => `${c.count}件 ${c.members}`)); // 広域: 東京周辺は 1 つにまとまる
console.log(clusterPoints(shops, 14).map((c) => `${c.count}件 ${c.members}`)); // 拡大: 新宿の b と c だけがまとまる
console.log(clusterPoints(shops, 18).length); // 最大ズーム: 4（まとめない）
