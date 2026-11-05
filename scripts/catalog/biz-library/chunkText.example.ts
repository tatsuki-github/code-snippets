import { chunkText } from './chunkText';

const doc = '第1章 はじめに。これは長い文書です。'.repeat(200);
const chunks = chunkText(doc, { maxChars: 500, overlap: 50 });
console.log(chunks.length, chunks[0]!.text.length <= 500);
// 各チャンクを埋め込み(embedding)化してベクトル DB へ保存する。start/end で元文書の位置に戻れる
