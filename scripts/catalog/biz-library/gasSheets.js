/**
 * Google Apps Script 用: スプレッドシートをテーブルとして扱うヘルパー、排他制御つき追記、簡易 Web API (doPost)。
 * clasp / スクリプトエディタにそのまま貼り付けて使う。
 */

/** 1 行目をヘッダーとして、データ行をオブジェクト配列で返す（空行は除外）。 */
function readTable_(sheet) {
  var values = sheet.getDataRange().getValues();
  if (values.length < 1) return [];
  var header = values[0].map(String);
  return values
    .slice(1)
    .filter(function (row) {
      return row.some(function (c) {
        return c !== '';
      });
    })
    .map(function (row) {
      var obj = {};
      header.forEach(function (h, i) {
        obj[h] = row[i];
      });
      return obj;
    });
}

/** 文字列が数式として解釈されないようにする（外部入力の =IMPORTXML(...) 等による情報流出・改ざん対策）。数値として読める文字列はそのまま。 */
function guardFormula_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) && !/^[+-]?\d+(\.\d+)?$/.test(v) ? "'" + v : v;
}

/** 文字列を一定時間で比較する（トークン照合で、先頭から何文字合っているかを応答時間から推測されないように）。 */
function safeEqual_(a, b) {
  a = String(a);
  b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** ヘッダー名に合わせて 1 行追記する。LockService で同時実行時の行の混在・上書きを防ぐ。 */
function appendRow_(sheet, record) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    var row = header.map(function (h) {
      return record[h] === undefined ? '' : guardFormula_(record[h]);
    });
    sheet.appendRow(row);
  } finally {
    lock.releaseLock();
  }
}

/** 一時的な失敗（クォータ・タイムアウト）を指数バックオフで再試行する。 */
function withRetry_(fn, retries) {
  var max = retries === undefined ? 3 : retries;
  for (var attempt = 0; ; attempt++) {
    try {
      return fn();
    } catch (e) {
      if (attempt >= max) throw e;
      Utilities.sleep(Math.pow(2, attempt) * 500);
    }
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Web アプリ (POST) の例。スクリプトプロパティ API_TOKEN と SHEET_NAME を設定する。
 * 注意: Web アプリは任意の HTTP ヘッダーを読めないため、トークンは本文に含めて照合する。
 */
function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var body = JSON.parse(e.postData.contents);
    var expected = props.getProperty('API_TOKEN');
    if (!body.token || !expected || !safeEqual_(body.token, expected)) return json_({ ok: false, error: 'unauthorized' });
    if (typeof body.record !== 'object' || body.record === null) return json_({ ok: false, error: 'record is required' });
    var sheet = SpreadsheetApp.getActive().getSheetByName(props.getProperty('SHEET_NAME'));
    if (!sheet) return json_({ ok: false, error: 'sheet not found' });
    withRetry_(function () {
      appendRow_(sheet, body.record);
    });
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'internal error' });
  }
}
