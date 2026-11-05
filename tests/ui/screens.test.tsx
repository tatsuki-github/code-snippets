// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataTable, type Column } from "../../scripts/catalog/ui-library/DataTable";
import { useForm } from "../../scripts/catalog/ui-library/useForm";
import { FormWizard } from "../../scripts/catalog/ui-library/FormWizard";
import { clearQueryCache, invalidateQueries, useMutation, useQuery } from "../../scripts/catalog/ui-library/useQuery";
import { AuthProvider, RequireAuth, useAuth, type AuthApi, type AuthUser } from "../../scripts/catalog/ui-library/AuthProvider";
import { DashboardLayout } from "../../scripts/catalog/ui-library/DashboardLayout";

type Row = { id: string; name: string; n: number | null };
const cols: Column<Row>[] = [{ key: "name", header: "名前", sortValue: (r) => r.name }, { key: "n", header: "数", align: "right", sortValue: (r) => r.n }, { key: "id", header: "ID" }];
const mk = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, name: `item${i + 1}`, n: i + 1 }));
const names = () => screen.getAllByRole("row").slice(1).map((r) => within(r).queryAllByRole("cell")[0]?.textContent ?? "");

describe("DataTable", () => {
  it("caption・ページング・件数表示・前へ/次への無効化", async () => {
    const user = userEvent.setup();
    render(<DataTable caption="一覧" columns={cols} rows={mk(25)} getRowId={(r) => r.id} pageSize={10} />);
    expect(screen.getByRole("table", { name: "一覧" })).toBeTruthy();
    expect(screen.getByText("1–10 / 25件")).toBeTruthy();
    expect((screen.getByRole("button", { name: "前へ" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "次へ" }));
    await user.click(screen.getByRole("button", { name: "次へ" }));
    expect(screen.getByText("21–25 / 25件")).toBeTruthy();
    expect(names()).toHaveLength(5);
    expect((screen.getByRole("button", { name: "次へ" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("並び替え: 昇順→降順→解除、自然順（item2 < item10）、空値は常に末尾、aria-sort", async () => {
    const user = userEvent.setup();
    const rows: Row[] = [{ id: "a", name: "item10", n: 5 }, { id: "b", name: "item2", n: null }, { id: "c", name: "item1", n: 9 }, { id: "d", name: "item3", n: 1 }];
    render(<DataTable caption="c" columns={cols} rows={rows} getRowId={(r) => r.id} />);
    expect(names()).toEqual(["item10", "item2", "item1", "item3"]);
    const nameBtn = screen.getByRole("button", { name: /名前/ });
    await user.click(nameBtn);
    expect(names()).toEqual(["item1", "item2", "item3", "item10"]);
    expect(screen.getByRole("columnheader", { name: /名前/ }).getAttribute("aria-sort")).toBe("ascending");
    await user.click(nameBtn);
    expect(names()).toEqual(["item10", "item3", "item2", "item1"]);
    await user.click(nameBtn);
    expect(names()).toEqual(["item10", "item2", "item1", "item3"]);
    const nBtn = screen.getByRole("button", { name: /数/ });
    await user.click(nBtn);
    expect(names()).toEqual(["item3", "item10", "item1", "item2"]); // 空値(item2)が末尾
    await user.click(nBtn);
    expect(names()).toEqual(["item1", "item10", "item3", "item2"]); // 降順でも空値は末尾
  });
  it("選択: 行・ページ全選択・不確定状態・選択件数の通知、行の入れ替えで消えた ID を外す", async () => {
    const user = userEvent.setup();
    const onSel = vi.fn();
    const { rerender } = render(<DataTable caption="c" columns={cols} rows={mk(12)} getRowId={(r) => r.id} pageSize={5} selectable onSelectionChange={onSel} />);
    await user.click(screen.getByLabelText("行 r1 を選択"));
    expect(onSel).toHaveBeenLastCalledWith(["r1"]);
    expect((screen.getByLabelText("このページの行をすべて選択") as HTMLInputElement).indeterminate).toBe(true);
    await user.click(screen.getByLabelText("このページの行をすべて選択"));
    expect(onSel).toHaveBeenLastCalledWith(["r1", "r2", "r3", "r4", "r5"]);
    expect((screen.getByLabelText("このページの行をすべて選択") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/5件選択中/)).toBeTruthy();
    await user.click(screen.getByLabelText("このページの行をすべて選択"));
    expect(onSel).toHaveBeenLastCalledWith([]);
    await user.click(screen.getByLabelText("行 r2 を選択"));
    rerender(<DataTable caption="c" columns={cols} rows={mk(12).filter((r) => r.id !== "r2")} getRowId={(r) => r.id} pageSize={5} selectable onSelectionChange={onSel} />);
    expect(onSel).toHaveBeenLastCalledWith([]);
  });
  it("データ件数が減ってページが範囲外になったら最終ページに戻る", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<DataTable caption="c" columns={cols} rows={mk(25)} getRowId={(r) => r.id} pageSize={10} />);
    await user.click(screen.getByRole("button", { name: "次へ" }));
    await user.click(screen.getByRole("button", { name: "次へ" }));
    rerender(<DataTable caption="c" columns={cols} rows={mk(5)} getRowId={(r) => r.id} pageSize={10} />);
    expect(screen.getByText("1–5 / 5件")).toBeTruthy();
    expect(names()).toHaveLength(5);
  });
  it("空・読み込み中の表示", () => {
    const { rerender } = render(<DataTable caption="c" columns={cols} rows={[]} getRowId={(r) => r.id} emptyText="なし" />);
    expect(screen.getByText("なし")).toBeTruthy();
    expect(screen.getByText("0–0 / 0件")).toBeTruthy();
    rerender(<DataTable caption="c" columns={cols} rows={[]} getRowId={(r) => r.id} loading />);
    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("読み込み中…")).toBeTruthy();
    expect(screen.queryByText("なし")).toBeNull();
  });
  it("render 関数と HTML を含む文字列はエスケープされる", () => {
    render(<DataTable caption="c" columns={[{ key: "name", header: "名前" }]} rows={[{ id: "1", name: "<img src=x onerror=alert(1)>" }]} getRowId={(r) => r.id} />);
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
  });
});

describe("useForm", () => {
  const setup = (onSubmit: (v: { email: string; agree: boolean }) => Promise<void> | void = vi.fn(async () => undefined)) =>
    renderHook(() => useForm({ initialValues: { email: "", agree: false }, validate: (v) => ({ ...(v.email.includes("@") ? {} : { email: "bad" }) }), onSubmit }), { wrapper: StrictMode });
  it("blur 前はエラーを出さず、blur 後・送信後に出す", () => {
    const { result } = setup();
    expect(result.current.errors).toEqual({});
    expect(result.current.isValid).toBe(false);
    act(() => result.current.handleBlur({ target: { name: "email" } } as never));
    expect(result.current.errors).toEqual({ email: "bad" });
  });
  it("不正なら onSubmit を呼ばず、正しければ現在値で 1 回呼ぶ。チェックボックスは boolean", async () => {
    const onSubmit = vi.fn(async () => undefined);
    const { result } = setup(onSubmit);
    await act(async () => { await result.current.handleSubmit(); });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(result.current.errors.email).toBe("bad");
    act(() => result.current.handleChange({ target: Object.assign(document.createElement("input"), { name: "agree", type: "checkbox", checked: true }) } as never));
    act(() => result.current.setValue("email", "a@b.co"));
    await act(async () => { await result.current.handleSubmit(); });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ email: "a@b.co", agree: true });
    expect(result.current.isDirty).toBe(true);
  });
  it("送信中の二重送信を防ぎ、失敗はメッセージにして再送信できる。リセットで初期状態", async () => {
    let calls = 0;
    let release: () => void = () => undefined;
    const onSubmit = vi.fn(() => new Promise<void>((resolve, reject) => { calls++; release = () => (calls === 1 ? reject(new Error("サーバーエラー")) : resolve()); }));
    const { result } = setup(onSubmit);
    act(() => result.current.setValue("email", "a@b.co"));
    await act(async () => { void result.current.handleSubmit(); void result.current.handleSubmit(); });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(result.current.isSubmitting).toBe(true);
    await act(async () => release());
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.submitError).toBe("サーバーエラー");
    await act(async () => { void result.current.handleSubmit(); });
    await act(async () => release());
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(result.current.submitError).toBeNull();
    act(() => result.current.reset());
    expect(result.current.values).toEqual({ email: "", agree: false });
    expect(result.current.isDirty).toBe(false);
  });
  it("アンマウント後に送信が完了しても警告を出さない", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let release: () => void = () => undefined;
    const { result, unmount } = setup(vi.fn(() => new Promise<void>((r) => (release = r))));
    act(() => result.current.setValue("email", "a@b.co"));
    await act(async () => { void result.current.handleSubmit(); });
    unmount();
    await act(async () => release());
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });
  it("実際のフォームでの入力と送信", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function F() {
      const f = useForm({ initialValues: { name: "" }, validate: (v) => (v.name ? {} : { name: "必須です" }), onSubmit });
      return <form onSubmit={f.handleSubmit}><input aria-label="名前" {...f.getFieldProps("name")} />{f.errors.name && <span role="alert">{f.errors.name}</span>}<button>送信</button></form>;
    }
    render(<F />);
    await user.click(screen.getByText("送信"));
    expect(screen.getByRole("alert").textContent).toBe("必須です");
    expect(screen.getByLabelText("名前").getAttribute("aria-invalid")).toBe("true");
    await user.type(screen.getByLabelText("名前"), "山田");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByText("送信"));
    expect(onSubmit).toHaveBeenCalledWith({ name: "山田" });
  });
});

describe("FormWizard", () => {
  const steps = (validate?: () => string | null | Promise<string | null>) => [{ id: "a", title: "A", validate, content: <p>step-a</p> }, { id: "b", title: "B", content: <p>step-b</p> }];
  it("進む/戻る・進捗の aria-current・最後で完了", async () => {
    const user = userEvent.setup();
    const onFinish = vi.fn();
    render(<FormWizard steps={steps()} onFinish={onFinish} />);
    expect(screen.getByText("step-a")).toBeTruthy();
    expect((screen.getByRole("button", { name: "戻る" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "次へ" }));
    expect(screen.getByText("step-b")).toBeTruthy();
    expect(document.querySelector("[aria-current=step]")?.textContent).toContain("B");
    await user.click(screen.getByRole("button", { name: "戻る" }));
    expect(screen.getByText("step-a")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "次へ" }));
    await user.click(screen.getByRole("button", { name: "完了" }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toContain("完了");
  });
  it("検証エラーでは進まず、非同期検証・例外もエラー表示。直すと進める", async () => {
    const user = userEvent.setup();
    let ok = false;
    render(<FormWizard steps={steps(async () => (ok ? null : "入力してください"))} onFinish={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "次へ" }));
    expect(screen.getByRole("alert").textContent).toBe("入力してください");
    expect(screen.getByText("step-a")).toBeTruthy();
    ok = true;
    await user.click(screen.getByRole("button", { name: "次へ" }));
    expect(screen.getByText("step-b")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("完了処理が失敗したらエラーを表示し、再試行できる。完了ボタンの連打は 1 回だけ", async () => {
    const user = userEvent.setup();
    let n = 0;
    const onFinish = vi.fn(async () => { n++; await new Promise((r) => setTimeout(r, 20)); if (n === 1) throw new Error("保存に失敗しました"); });
    render(<FormWizard steps={[{ id: "a", title: "A", content: <p>x</p> }]} onFinish={onFinish} />);
    const btn = screen.getByRole("button", { name: "完了" });
    fireEvent.click(btn); fireEvent.click(btn); fireEvent.click(btn);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("保存に失敗しました"));
    expect(onFinish).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "完了" }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    expect(onFinish).toHaveBeenCalledTimes(2);
  });
});

describe("useQuery / useMutation", () => {
  beforeEach(() => clearQueryCache());
  afterEach(() => vi.useRealTimers());
  const Q = ({ k, f, staleMs }: { k: string; f: (s: AbortSignal) => Promise<string>; staleMs?: number }) => {
    const q = useQuery(k, f, { staleMs });
    return <div>{q.isLoading ? "loading" : q.error ? `error:${q.error.message}` : `data:${q.data}`}{q.isFetching ? "(fetching)" : ""}<button onClick={() => void q.refetch()}>refetch</button></div>;
  };
  it("読み込み中 → データ。同じキーのコンポーネントが複数あっても取得は 1 回", async () => {
    const f = vi.fn(async () => "A");
    render(<><Q k="k1" f={f} /><Q k="k1" f={f} /></>);
    expect(screen.getAllByText(/loading/)).toHaveLength(2);
    await waitFor(() => expect(screen.getAllByText(/data:A/)).toHaveLength(2));
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("キャッシュ済みなら再マウントで即表示し、stale でなければ再取得しない。stale なら裏で再取得", async () => {
    const f = vi.fn(async () => `v${f.mock.calls.length}`);
    const a = render(<Q k="k2" f={f} staleMs={60_000} />);
    await waitFor(() => screen.getByText(/data:v1/));
    a.unmount();
    render(<Q k="k2" f={f} staleMs={60_000} />);
    expect(screen.getByText(/data:v1/)).toBeTruthy();
    await new Promise((r) => setTimeout(r, 20));
    expect(f).toHaveBeenCalledTimes(1);
    document.body.innerHTML = "";
    render(<Q k="k2" f={f} staleMs={0} />);
    await waitFor(() => screen.getByText(/data:v2/));
    await new Promise((r) => setTimeout(r, 50));
    expect(f).toHaveBeenCalledTimes(2); // staleMs=0 でも取得完了のたびに再取得し続けない
  });
  it("エラーは表示され、無限に再試行しない。refetch で復帰", async () => {
    let fail = true;
    const f = vi.fn(async () => { if (fail) throw new Error("boom"); return "ok"; });
    render(<Q k="k3" f={f} />);
    await waitFor(() => screen.getByText(/error:boom/));
    await new Promise((r) => setTimeout(r, 30));
    expect(f).toHaveBeenCalledTimes(1);
    fail = false;
    await userEvent.click(screen.getByText("refetch"));
    await waitFor(() => screen.getByText(/data:ok/));
  });
  it("invalidateQueries で表示中のクエリが再取得され、古い応答は捨てられる", async () => {
    const resolvers: ((v: string) => void)[] = [];
    const f = vi.fn(() => new Promise<string>((r) => resolvers.push(r)));
    render(<Q k="k4" f={f} />);
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    act(() => invalidateQueries("k4"));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
    await act(async () => { resolvers[1]!("new"); });
    await waitFor(() => screen.getByText(/data:new/));
    await act(async () => { resolvers[0]!("old"); });
    expect(screen.getByText(/data:new/)).toBeTruthy(); // 古い応答で上書きされない
  });
  it("アンマウントで進行中のリクエストを中止する", async () => {
    let signal: AbortSignal | undefined;
    const f = vi.fn((s: AbortSignal) => { signal = s; return new Promise<string>(() => undefined); });
    const { unmount } = render(<Q k="k5" f={f} />);
    await waitFor(() => expect(signal).toBeDefined());
    unmount();
    expect(signal!.aborted).toBe(true);
  });
  it("enabled=false では取得しない。prefix 無効化", async () => {
    const f = vi.fn(async () => "x");
    function D() { const q = useQuery("k6", f, { enabled: false }); return <p>{q.isLoading ? "loading" : "idle"}</p>; }
    render(<D />);
    await new Promise((r) => setTimeout(r, 20));
    expect(f).not.toHaveBeenCalled();
    expect(screen.getByText("idle")).toBeTruthy();
    const g = vi.fn(async () => "y");
    render(<Q k="list:1" f={g} />);
    await waitFor(() => screen.getByText(/data:y/));
    act(() => invalidateQueries("list:", { prefix: true }));
    await waitFor(() => expect(g).toHaveBeenCalledTimes(2));
  });
  it("useMutation: 成功で onSuccess、失敗で error、実行中は isPending", async () => {
    const onSuccess = vi.fn();
    let fail = false;
    const { result } = renderHook(() => useMutation(async (n: number) => { await new Promise((r) => setTimeout(r, 5)); if (fail) throw new Error("ng"); return n * 2; }, { onSuccess }));
    let p: Promise<number | undefined>;
    act(() => { p = result.current.mutate(4); });
    expect(result.current.isPending).toBe(true);
    await act(async () => { expect(await p).toBe(8); });
    expect(result.current).toMatchObject({ isPending: false, data: 8 });
    expect(onSuccess).toHaveBeenCalledWith(8, 4);
    fail = true;
    await act(async () => { expect(await result.current.mutate(1)).toBeUndefined(); });
    expect(result.current.error?.message).toBe("ng");
  });
});

describe("AuthProvider / RequireAuth", () => {
  type U = AuthUser & { name: string };
  const alice: U = { id: "1", name: "Alice", roles: ["member"] };
  const api = (over: Partial<AuthApi<U, { pw: string }>> = {}): AuthApi<U, { pw: string }> => ({ loadUser: async () => null, login: async () => alice, logout: async () => undefined, ...over });
  function App({ roles }: { roles?: string[] }) {
    const a = useAuth<U, { pw: string }>();
    return (
      <RequireAuth roles={roles} loading={<p>loading</p>} fallback={<button onClick={() => void a.login({ pw: "ok" }).catch(() => undefined)}>login</button>} forbidden={<p>forbidden</p>}>
        <p>hello {a.user?.name}</p><button onClick={() => void a.logout()}>logout</button>
      </RequireAuth>
    );
  }
  it("起動時に loading → 未ログインなら fallback。ログイン後に表示、ログアウトで戻る", async () => {
    const user = userEvent.setup();
    render(<AuthProvider api={api()}><App /></AuthProvider>);
    expect(screen.getByText("loading")).toBeTruthy();
    await user.click(await screen.findByText("login"));
    expect(await screen.findByText("hello Alice")).toBeTruthy();
    await user.click(screen.getByText("logout"));
    expect(await screen.findByText("login")).toBeTruthy();
  });
  it("セッションがあれば復元。loadUser が失敗したら未ログイン扱い", async () => {
    const { unmount } = render(<AuthProvider api={api({ loadUser: async () => alice })}><App /></AuthProvider>);
    expect(await screen.findByText("hello Alice")).toBeTruthy();
    unmount();
    render(<AuthProvider api={api({ loadUser: async () => { throw new Error("net"); } })}><App /></AuthProvider>);
    expect(await screen.findByText("login")).toBeTruthy();
  });
  it("ロール不足は forbidden、足りていれば表示", async () => {
    const { unmount } = render(<AuthProvider api={api({ loadUser: async () => alice })}><App roles={["admin"]} /></AuthProvider>);
    expect(await screen.findByText("forbidden")).toBeTruthy();
    unmount();
    render(<AuthProvider api={api({ loadUser: async () => alice })}><App roles={["admin", "member"]} /></AuthProvider>);
    expect(await screen.findByText("hello Alice")).toBeTruthy();
  });
  it("ログイン失敗は未ログインのまま・例外は呼び出し元へ。ログアウト通信が失敗しても画面は未ログインになる", async () => {
    const user = userEvent.setup();
    render(<AuthProvider api={api({ login: async () => { throw new Error("bad"); } })}><App /></AuthProvider>);
    await user.click(await screen.findByText("login"));
    expect(screen.getByText("login")).toBeTruthy();
    render(<AuthProvider api={api({ loadUser: async () => alice, logout: async () => { throw new Error("offline"); } })}><App /></AuthProvider>);
    const btns = await screen.findAllByText("logout");
    await user.click(btns[0]!);
    await waitFor(() => expect(screen.getAllByText("login").length).toBeGreaterThan(0));
  });
  it("ログイン前に開始した loadUser が遅れて返っても、ログイン状態を上書きしない", async () => {
    const user = userEvent.setup();
    let resolveLoad: (u: U | null) => void = () => undefined;
    render(<AuthProvider api={api({ loadUser: () => new Promise((r) => (resolveLoad = r)) })}><App /></AuthProvider>);
    expect(screen.getByText("loading")).toBeTruthy();
    // loading 中は fallback が出ないため、直接ログインを呼ぶ別のコンポーネントを使う
    function Btn() { const a = useAuth<U, { pw: string }>(); return <button onClick={() => void a.login({ pw: "x" })}>direct-login</button>; }
    render(<AuthProvider api={api({ loadUser: () => new Promise((r) => (resolveLoad = r)) })}><Btn /><App /></AuthProvider>);
    await user.click(screen.getByText("direct-login"));
    await act(async () => resolveLoad(null));
    expect((await screen.findAllByText("hello Alice")).length).toBeGreaterThan(0);
  });
  it("Provider の外で useAuth を使うと分かりやすいエラー", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderHook(() => useAuth())).toThrow(/AuthProvider/);
    err.mockRestore();
  });
});

describe("DashboardLayout", () => {
  const nav = [{ label: "ホーム", href: "/", active: true }, { label: "顧客", href: "/c" }];
  it("デスクトップのナビ・現在地の aria-current・スキップリンク・main", () => {
    render(<DashboardLayout title="管理" nav={nav} actions={<button>アカウント</button>}><p>本文</p></DashboardLayout>);
    expect(screen.getByRole("navigation", { name: "メインメニュー" })).toBeTruthy();
    expect(within(screen.getByRole("navigation", { name: "メインメニュー" })).getByText("ホーム").getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("main").textContent).toBe("本文");
    expect(screen.getByText("メインコンテンツへ移動").getAttribute("href")).toBe("#main");
    expect(screen.getByText("アカウント")).toBeTruthy();
  });
  it("モバイルメニュー: 開閉・aria-expanded・Esc で閉じてフォーカスを戻す・リンク選択で閉じる", async () => {
    const user = userEvent.setup();
    render(<DashboardLayout title="管理" nav={nav}><p>本文</p></DashboardLayout>);
    const btn = screen.getByRole("button", { name: "メニューを開く" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("navigation", { name: "モバイルメニュー" })?.children.length ?? 0).toBe(0);
    await user.click(btn);
    expect(screen.getByRole("button", { name: "メニューを閉じる" }).getAttribute("aria-expanded")).toBe("true");
    const mobile = screen.getByRole("navigation", { name: "モバイルメニュー", hidden: true });
    expect(within(mobile).getByText("顧客")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "メニューを開く" }).getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "メニューを開く" }));
    await user.click(screen.getByRole("button", { name: "メニューを開く" }));
    await user.click(within(screen.getByRole("navigation", { name: "モバイルメニュー", hidden: true })).getByText("顧客"));
    expect(screen.getByRole("button", { name: "メニューを開く" })).toBeTruthy();
  });
  it("renderLink でルーターのリンクに差し替えられる", () => {
    render(<DashboardLayout title="管理" nav={nav} renderLink={(item, p) => <a data-router href={item.href} {...p}>{item.label}</a>}><p>x</p></DashboardLayout>);
    expect(document.querySelectorAll("a[data-router]").length).toBe(2);
  });
});

describe("DataTable サーバー側ページング", () => {
  const pageRows = (page: number): Row[] => Array.from({ length: 5 }, (_, i) => ({ id: `r${page * 5 + i + 1}`, name: `item${page * 5 + i + 1}`, n: i }));
  it("total と page を親が管理し、前へ/次へで onPageChange を呼ぶ（rows は現在ページのみ）", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const { rerender } = render(<DataTable caption="c" columns={cols} rows={pageRows(0)} getRowId={(r) => r.id} pageSize={5} total={23} page={0} onPageChange={onPageChange} />);
    expect(screen.getByText("1–5 / 23件")).toBeTruthy();
    expect(screen.getByText("1 / 5")).toBeTruthy();
    expect((screen.getByRole("button", { name: "前へ" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "次へ" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    rerender(<DataTable caption="c" columns={cols} rows={pageRows(1)} getRowId={(r) => r.id} pageSize={5} total={23} page={1} onPageChange={onPageChange} />);
    expect(screen.getByText("6–10 / 23件")).toBeTruthy();
    expect(names()).toEqual(["item6", "item7", "item8", "item9", "item10"]);
    rerender(<DataTable caption="c" columns={cols} rows={pageRows(4).slice(0, 3)} getRowId={(r) => r.id} pageSize={5} total={23} page={4} onPageChange={onPageChange} />);
    expect(screen.getByText("21–23 / 23件")).toBeTruthy();
    expect((screen.getByRole("button", { name: "次へ" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("ページを移動しても他ページの選択を保持し、読み込み中は移動できない。範囲外の page は最終ページに丸める", async () => {
    const user = userEvent.setup();
    const onSel = vi.fn();
    const { rerender } = render(<DataTable caption="c" columns={cols} rows={pageRows(0)} getRowId={(r) => r.id} pageSize={5} total={12} page={0} onPageChange={() => undefined} selectable onSelectionChange={onSel} />);
    await user.click(screen.getByLabelText("行 r1 を選択"));
    rerender(<DataTable caption="c" columns={cols} rows={pageRows(1)} getRowId={(r) => r.id} pageSize={5} total={12} page={1} onPageChange={() => undefined} selectable onSelectionChange={onSel} />);
    await user.click(screen.getByLabelText("行 r6 を選択"));
    expect(onSel).toHaveBeenLastCalledWith(["r1", "r6"]);
    rerender(<DataTable caption="c" columns={cols} rows={pageRows(1)} getRowId={(r) => r.id} pageSize={5} total={12} page={1} onPageChange={() => undefined} selectable loading />);
    expect((screen.getByRole("button", { name: "次へ" }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<DataTable caption="c" columns={cols} rows={pageRows(2).slice(0, 2)} getRowId={(r) => r.id} pageSize={5} total={12} page={99} onPageChange={() => undefined} />);
    expect(screen.getByText("3 / 3")).toBeTruthy();
  });
});
