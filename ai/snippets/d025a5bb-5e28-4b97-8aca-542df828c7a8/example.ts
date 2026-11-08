import { callClaude, textOf } from './claudeClient';
import { summarizeMeeting } from './meetingNotes';

const transcript = `
[00:00:05] 田中: 今月のリリースは 11/20 で進めたいです。
[00:00:30] 佐藤: 了解です。テスト環境の準備は私が来週金曜までにやります。
[00:01:10] 田中: 決まりですね。見積の修正は鈴木さんにお願いします。
`;

// 音声の文字起こしは別サービス（Whisper 等）で作り、この関数に渡す
const ask = async (prompt: string) =>
  textOf(await callClaude({ model: 'claude-sonnet-5-5', max_tokens: 2000, messages: [{ role: 'user', content: prompt }] }, { apiKey: process.env.ANTHROPIC_API_KEY! }));

const notes = await summarizeMeeting(ask, transcript, { today: '2026-11-09' });
console.log(notes.actionItems); // [{ owner: '佐藤', task: 'テスト環境の準備', due: '2026-11-13' }, ...]
// 結果は必ず参加者が確認してから共有する（担当者・期限の誤りがありうる）
