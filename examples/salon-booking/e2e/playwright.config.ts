import { defineConfig, devices } from "@playwright/test";

/** E2E テスト（Playwright）の設定。CI では失敗時のみトレースを保存し、再試行を有効にする。ブラウザは `npx playwright install --with-deps chromium` で取得する。 */
const PORT = Number(process.env.PORT ?? 5173);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI, // test.only の混入を CI で検出する
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } }, // レスポンシブの確認
  ],
  // E2E_BASE_URL を指定した場合（ステージング等）は開発サーバーを起動しない
  webServer: process.env.E2E_BASE_URL ? undefined : { command: "npm run dev -- --host 127.0.0.1", url: baseURL, reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
