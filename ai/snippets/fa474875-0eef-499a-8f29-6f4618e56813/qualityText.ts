export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function translateComment(c: string): string {
  if (!c) return c
  if (c === 'OK') return '問題なし'
  if (c === 'OK (deep)') return '問題なし（深層）'
  return c
    .replace(/NG expressions? found/g, '件のNG表現を検出')
    .replace(/"弊社" used (\d+) time\(s\)/g, '「弊社」が$1回使用')
    .replace(/-- consider replacement/g, '— 置換を推奨')
    .replace(/X post exceeds 280 chars/g, 'X投稿が280文字超過')
    .replace(/No clear CTA.*found/g, 'CTAが見つかりません')
    .replace(/No quantitative data found.*/g, '定量データがありません')
    .replace(/Customer name detected.*/g, '顧客名を検出 — 許諾確認')
    .replace(/Use of "弊社"/g, '「弊社」の使用')
    .replace(/Unqualified "first in industry" claim/g, '根拠なしの「業界初」')
    .replace(/Subjective superlative/g, '主観的な最上級表現')
    .replace(/Replace with concrete numbers/g, '具体的な数値に置換')
    .replace(/Cite supporting evidence/g, '裏付け証拠を引用')
}
