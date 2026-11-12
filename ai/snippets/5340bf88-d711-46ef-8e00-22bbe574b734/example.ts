import { DatabricksSqlError, query, type DbxSqlConfig } from './databricksSql';

const config: DbxSqlConfig = {
  host: process.env.DATABRICKS_HOST!, // https://adb-xxxx.azuredatabricks.net
  token: process.env.DATABRICKS_TOKEN!, // サービスプリンシパルの OAuth トークンを推奨（個人のトークンを本番で使わない）
  warehouseId: process.env.DATABRICKS_WAREHOUSE_ID!,
  catalog: 'prod_sales',
  schema: 'gold',
};

type DailySales = { order_date: string; shop: string; orders: number; amount: string }; // DECIMAL は文字列（桁落ちさせない）

export async function dailySales(from: string, to: string, shop: string | null) {
  try {
    // 値はすべてパラメーターで渡す。表名は固定の文字列だけを使う
    const result = await query<DailySales>(
      config,
      'SELECT order_date, shop, orders, amount FROM daily_sales WHERE order_date BETWEEN :from AND :to AND (:shop IS NULL OR shop = :shop) ORDER BY order_date, shop',
      { from: { value: from, type: 'DATE' }, to: { value: to, type: 'DATE' }, shop },
      { timeoutMs: 30_000, rowLimit: 10_000 },
    );
    if (result.truncated) console.warn('結果が上限で切られました。期間を短くしてください');
    return result.rows;
  } catch (error) {
    if (error instanceof DatabricksSqlError && error.code === 'timeout') return []; // 画面には「集計中」と出すなど
    throw error;
  }
}
