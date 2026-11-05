import { divider, escapeSlack, fields, header, linkButton, postToSlack, section } from './slack';

const userInput = '<!channel> 全員に通知してしまう文字列';
await postToSlack(process.env.SLACK_WEBHOOK_URL ?? 'https://hooks.slack.com/services/T000/B000/XXXX', {
  text: '新規お問い合わせ', // 通知プレビュー用（blocks があっても必須）
  blocks: [header('新規お問い合わせ'), section(`内容: ${escapeSlack(userInput)}`), fields([['会社', '株式会社サンプル'], ['担当', '山田']]), divider(), linkButton('管理画面で開く', 'https://admin.example.com/inquiries/1')],
});
