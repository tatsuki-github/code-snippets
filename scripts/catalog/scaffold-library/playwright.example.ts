// e2e/login.spec.ts — ログイン〜ダッシュボード表示の E2E 例
import { expect, test } from "@playwright/test";

test.describe("ログイン", () => {
  test("正しい資格情報でダッシュボードに遷移する", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("メールアドレス").fill(process.env.E2E_EMAIL ?? "demo@example.com");
    await page.getByLabel("パスワード").fill(process.env.E2E_PASSWORD ?? "demo-password-123");
    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: "ダッシュボード" })).toBeVisible();
  });

  test("誤ったパスワードではエラーを表示し、遷移しない", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("メールアドレス").fill("demo@example.com");
    await page.getByLabel("パスワード").fill("wrong-password");
    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(page.getByRole("alert")).toContainText("正しくありません");
    await expect(page).toHaveURL(/\/login/);
  });

  test("未ログインで保護ページを開くとログインへ戻される", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });
});
