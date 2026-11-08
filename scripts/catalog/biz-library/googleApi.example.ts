import { createGoogleClient } from './googleApi';

// サービスアカウントの JSON から client_email / private_key だけを環境変数へ入れる（スプレッドシートはそのメールアドレスに共有しておく）
const google = createGoogleClient({
  clientEmail: process.env.GOOGLE_CLIENT_EMAIL!,
  privateKey: process.env.GOOGLE_PRIVATE_KEY!,
  scopes: ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/calendar'],
});

const sheetId = process.env.SHEET_ID!;
await google.sheetsAppend(sheetId, 'Sheet1!A:D', [[new Date().toISOString(), '山田太郎', 'yamada@example.com', '=HYPERLINK("http://evil")']]); // RAW なので数式は文字列のまま
console.log((await google.sheetsGet(sheetId, 'Sheet1!A1:D10')).values);

await google.calendarInsert('primary', { summary: '打ち合わせ', start: '2026-11-10T10:00:00+09:00', end: '2026-11-10T11:00:00+09:00' });
