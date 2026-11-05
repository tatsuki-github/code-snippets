import { BudgetExceededError, CostTracker } from './llmCost';

// 単価は公式の料金ページで最新の値を確認して設定する（以下は例示用のダミー値）
const tracker = new CostTracker({ inputPerMTok: 3, outputPerMTok: 15, cacheReadPerMTok: 0.3 }, { perKey: 5, total: 100 });
try {
  tracker.assertWithin('tenant-1'); // API 呼び出しの前
  tracker.record('tenant-1', { input_tokens: 12_000, output_tokens: 800 }); // 呼び出し後に response.usage を渡す
} catch (e) {
  if (e instanceof BudgetExceededError) console.log('上限超過: 429 を返す');
}
console.log(tracker.report());
