import { capacityBytes, encodeQr, qrToSvg, qrToText } from './qrCode';

// 受付票の URL を QR にして、HTML の帳票へ埋め込む
const qr = encodeQr('https://example.com/reception/2026-0412?t=abc123', { ecc: 'M' });
export const svg = qrToSvg(qr, { scale: 4, title: '受付票の QR コード' }); // そのまま HTML に差し込める。印刷では 1 マス 0.33mm 以上を目安にする
console.log(qr.version, qr.size, capacityBytes(qr.version, 'M'));
console.log(qrToText(qr)); // 端末での確認用

// ロゴを中央に重ねる場合は誤り訂正を H にし、隠す面積を全体の 2 割未満にして実機で読み取りを確認する
export const withLogo = qrToSvg(encodeQr('https://example.com/', { ecc: 'H' }), { scale: 6 });
