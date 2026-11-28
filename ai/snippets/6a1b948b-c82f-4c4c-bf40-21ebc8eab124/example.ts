import { ogpSvg } from './ogpCard';

// /og/[slug] のハンドラで返す（Content-Type: image/svg+xml）。PNG にするなら resvg などで変換
const svg = ogpSvg({ title: '請求書の締め日と支払サイトを正しく計算する方法', site: 'Example Blog', author: '山田 太郎' });
console.log(svg.startsWith('<svg'));
