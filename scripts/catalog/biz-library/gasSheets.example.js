// スクリプトエディタで実行して動作確認する例（デプロイ済み Web アプリへは curl で POST する）
function demo() {
  var sheet = SpreadsheetApp.getActive().getSheetByName('顧客');
  appendRow_(sheet, { 名前: '山田', メール: 'taro@example.com' });
  Logger.log(readTable_(sheet));
}
// curl -L -X POST "$WEB_APP_URL" -H 'Content-Type: text/plain' -d '{"token":"...","record":{"名前":"山田"}}'
