import { stabilizeMarkdown } from './streamingMarkdown';

// ストリーミングで届いた途中の文字列を、描画の前に整える（届くたびに全文を渡す）
const chunks = ['## 手順\n\n1. **設定画', '面を開く**\n2. 次の', 'コマンドを実行:\n\n```bash\nnpm run bu', 'ild\n```\n\n詳しくは[マニュアル](https://example.com/do', 'cs)を参照。'];
let text = '';
for (const c of chunks) {
  text += c;
  console.log('---\n' + stabilizeMarkdown(text));
}
// "1. **設定画**"           ← 太字を閉じて表示（** がそのまま出ない）
// "```bash\nnpm run bu\n```" ← コードを閉じて表示
// "詳しくはマニュアル"         ← URL が届くまでリンクにしない
console.log(stabilizeMarkdown(text, { done: true }) === text); // true（完成したら手を加えない）
