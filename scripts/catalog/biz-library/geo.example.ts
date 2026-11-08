import { distanceMeters, isValidLocalGovCode, nearest, normalizeAddress, prefectureCode, splitPrefecture, withinRadius } from './geo';

console.log(splitPrefecture('東京都千代田区千代田１－１')); // { prefecture: '東京都', rest: '千代田区千代田1-1' }
console.log(normalizeAddress('東京都千代田区１丁目２番３号　コーポ・ビル')); // 東京都千代田区1-2-3 コーポ・ビル
console.log(prefectureCode('京都')); // 26
console.log(isValidLocalGovCode('131016')); // true（千代田区）

const tokyo = { lat: 35.6812, lng: 139.7671 };
const osaka = { lat: 34.7025, lng: 135.4959 };
console.log(Math.round(distanceMeters(tokyo, osaka) / 1000), 'km'); // 約 403km（直線距離）

const stores = [{ name: '丸の内店', lat: 35.68, lng: 139.765 }, { name: '梅田店', ...osaka }];
console.log(nearest(tokyo, stores, { limit: 1, maxMeters: 5000 })); // 丸の内店のみ
console.log(withinRadius(tokyo, stores[0]!, 3000)); // 配送エリア判定
