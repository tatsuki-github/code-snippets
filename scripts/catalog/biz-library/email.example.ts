import { isValidEmail, renderTemplate, sendWithResend } from './email';

console.log(isValidEmail('taro@example.co.jp'), isValidEmail('a..b@example.com')); // true false

const html = renderTemplate('<p>{{name}} 様、ご登録ありがとうございます。</p>', { name: '<script>x</script>山田' }); // エスケープされる
await sendWithResend({ from: 'MyApp <noreply@example.com>', to: 'taro@example.co.jp', subject: 'ご登録完了', html }, { apiKey: process.env.RESEND_API_KEY ?? '', idempotencyKey: 'welcome-user-123' });
