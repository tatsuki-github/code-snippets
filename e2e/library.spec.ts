import { expect, test, type APIRequestContext } from "@playwright/test";
const fixture = (title: string, extra: Record<string, unknown> = {}) => ({
  title,
  description: "browser fixture",
  technologies: ["TypeScript"],
  category: "Utilities",
  tags: [],
  files: [
    {
      name: "Preview.tsx",
      language: "typescript",
      code: "export default function Demo(){return <button>Preview works</button>}",
      role: "implementation",
    },
  ],
  favorite: false,
  ...extra,
});
async function create(
  request: APIRequestContext,
  title: string,
  extra: Record<string, unknown> = {},
) {
  const response = await request.post("/api/snippets", {
    data: fixture(title, extra),
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}
test("create, edit, preview and delete without reloading the full library", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let listRequests = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/snippets" && r.method() === "GET")
      listRequests++;
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "スニペットライブラリ" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "新規作成" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("タイトル").fill("Browser CRUD");
  await dialog.getByLabel("ファイル名", { exact: true }).fill("Preview.tsx");
  await dialog
    .getByPlaceholder("コードを入力...")
    .fill(
      "export default function Demo(){return <button>Preview works</button>}",
    );
  await dialog.getByRole("button", { name: "保存する" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Browser CRUD" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "プレビュー", exact: true }).click();
  await expect(
    page.frameLocator("iframe").getByRole("button", { name: "Preview works" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "編集", exact: true }).click();
  await dialog.getByLabel("タイトル").fill("Browser edited");
  await dialog.getByRole("button", { name: "保存する" }).click();
  await expect(
    page.getByRole("heading", { name: "Browser edited" }),
  ).toBeVisible();
  expect(listRequests).toBe(1);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Browser edited" }),
  ).not.toBeVisible();
  expect(listRequests).toBe(1);
  expect(errors).toEqual([]);
});
test("server search preserves relevance, explicit ordering and code matches", async ({
  page,
  request,
}) => {
  const exact = await create(request, "Searchneedle");
  await create(request, "ZZZ weak", {
    description: "Searchneedle",
    files: [
      {
        name: "value.ts",
        language: "typescript",
        code: "export const unique_body_marker=1",
        role: "implementation",
      },
    ],
  });
  const summaries = await (await request.get("/api/snippets")).json();
  expect(
    summaries.every(
      (s: Record<string, unknown>) => !("files" in s) && !("reuse" in s),
    ),
  ).toBe(true);
  await page.goto("/?q=Searchneedle");
  await expect(page.locator(".snippet-card").first()).toContainText(
    "Searchneedle",
  );
  await page.getByRole("combobox", { name: "並び順" }).selectOption("updated");
  await expect(page.locator(".snippet-card").first()).toContainText("ZZZ weak");
  await page.getByPlaceholder("スニペットを検索...").fill("unique_body_marker");
  await expect(page.locator(".snippet-card")).toHaveCount(1);
  await expect(page.locator(".snippet-card")).toContainText("ZZZ weak");
  const detail = await (await request.get(`/api/snippets/${exact.id}`)).json();
  expect(detail.files[0].code).toContain("Preview works");
});
test("keeps a conflicting edit and traps focus until Escape closes the editor", async ({
  page,
  request,
}) => {
  const original = await create(request, "Conflict fixture");
  await page.goto("/?q=Conflict fixture");
  await page.locator(".snippet-card").click();
  await page.getByRole("button", { name: "編集", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("タイトル").fill("My unsaved title");
  const newer = await request.put(`/api/snippets/${original.id}`, {
    data: { ...original, title: "Other writer" },
  });
  expect(newer.status()).toBe(200);
  const response = page.waitForResponse((r) => r.request().method() === "PUT");
  await dialog.getByRole("button", { name: "保存する" }).click();
  expect((await response).status()).toBe(409);
  await expect(dialog.getByRole("alert")).toContainText("別の画面で更新");
  await expect(dialog.getByLabel("タイトル")).toHaveValue("My unsaved title");
  await dialog.getByRole("button", { name: "保存する" }).focus();
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() => !!document.activeElement?.closest("dialog")),
  ).toBe(true);
  page.once("dialog", (d) => d.accept());
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "編集", exact: true }),
  ).toBeFocused();
});

test("a delayed detail response cannot replace a newer selection", async ({
  page,
  request,
}) => {
  const first = await create(request, "Switch first");
  await create(request, "Switch second");
  let release!: () => void, intercepted!: () => void, finished!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    intercepted = resolve;
  });
  const done = new Promise<void>((resolve) => {
    finished = resolve;
  });
  await page.route(`**/api/snippets/${first.id}`, async (route) => {
    const response = await route.fetch();
    intercepted();
    await gate;
    try {
      await route.fulfill({ response });
    } finally {
      finished();
    }
  });
  await page.goto("/?q=Switch");
  await page
    .locator(".snippet-card")
    .filter({ hasText: "Switch first" })
    .click();
  await started;
  await page
    .locator(".snippet-card")
    .filter({ hasText: "Switch second" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Switch second", exact: true }),
  ).toBeVisible();
  release();
  await done;
  await expect(
    page.getByRole("heading", { name: "Switch second", exact: true }),
  ).toBeVisible();
});
