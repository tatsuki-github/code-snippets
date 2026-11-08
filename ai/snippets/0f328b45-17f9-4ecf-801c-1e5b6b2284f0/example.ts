import { areaSquareMeters, bboxAround, bboxIntersects, bboxOf, geometryContainsPoint, lengthMeters, validateFeatureCollection, type Feature, type Geometry } from './geoJson';

// 1) 取り込み: 利用者がアップロードした GeoJSON は必ず検証する(緯度経度の取り違え・閉じていないリング・巨大入力)
const input: unknown = JSON.parse('{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"name":"公園"},"geometry":{"type":"Polygon","coordinates":[[[130.70,32.80],[130.72,32.80],[130.72,32.82],[130.70,32.82],[130.70,32.80]]]}}]}');
const errors = validateFeatureCollection(input, { maxFeatures: 1000, maxVertices: 50_000 });
if (errors.length) throw new Error(errors.join('\n'));

// 2) 範囲検索: まず bbox で絞り(DB の索引を使える)、必要なものだけ厳密に判定する
const park = (input as { features: Feature[] }).features[0]!.geometry as Geometry;
const around = bboxAround({ lat: 32.81, lng: 130.71 }, 500);
console.log(bboxIntersects(bboxOf(park), around)); // true → 次に厳密判定
console.log(geometryContainsPoint(park, [130.71, 32.81])); // true(公園の中)
console.log(Math.round(areaSquareMeters(park)), 'm2'); // 約 4,000,000 m2
console.log(Math.round(lengthMeters({ type: 'LineString', coordinates: [[130.70, 32.80], [130.72, 32.80]] })), 'm');
