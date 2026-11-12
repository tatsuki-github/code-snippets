import { barChart, lineChart, pieChart, svgDataUri } from './svgChart';

const months = ['4月', '5月', '6月', '7月'];
const yen = (v: number) => `¥${v.toLocaleString('ja-JP')}`;

// 月次レポートの HTML に、そのまま差し込める
export const sales = barChart({ title: '月別売上', categories: months, series: [{ name: '店舗', values: [120000, 98000, 143000, 151000] }, { name: 'EC', values: [40000, 52000, 61000, 58000] }], stacked: true, formatValue: yen, yLabel: '円' });
export const trend = lineChart({ title: '解約率の推移', categories: months, series: [{ name: '解約率', values: [2.1, 1.8, null, 1.5] }], formatValue: (v) => `${v}%` }); // 6月は欠損（線を切る）
export const share = pieChart({ title: '問い合わせの内訳', slices: [{ label: '料金', value: 42 }, { label: '使い方', value: 31 }, { label: '不具合', value: 12 }], donut: true });

// メール本文では <img src="data:..."> として埋め込む（メールクライアントの対応は事前に確認する）
export const html = `<h1>月次レポート</h1>${sales}<img alt="解約率の推移" src="${svgDataUri(trend)}">`;
