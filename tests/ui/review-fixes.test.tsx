// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Combobox } from "../../scripts/catalog/ui-library/Combobox";
import { DatePicker } from "../../scripts/catalog/ui-library/DatePicker";
import { LoginForm } from "../../scripts/catalog/ui-library/LoginForm";
import { NumberInput } from "../../scripts/catalog/ui-library/NumberInput";
import { TagInput } from "../../scripts/catalog/ui-library/TagInput";
import { useMutation } from "../../scripts/catalog/ui-library/useQuery";

describe("ui-library のレビュー修正", () => {
  it("TagInput: IME 変換中の Enter ではタグを追加しない", () => {
    const onChange = vi.fn();
    render(<TagInput value={[]} onChange={onChange} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "にほん" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(["にほん"]);
  });

  it("Combobox: IME 変換中の Enter では選択せず、Tab で抜けたら閉じる", async () => {
    const onChange = vi.fn();
    render(<Combobox options={[{ value: "a", label: "あ" }]} value={null} onChange={onChange} />);
    const input = screen.getByRole("combobox");
    await userEvent.click(input);
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).not.toBeNull();
    await userEvent.tab();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("NumberInput: 小数のステップで浮動小数の誤差が出ない", async () => {
    const Wrapper = () => { const [v, setV] = useState(0.2); return <NumberInput value={v} onChange={setV} step={0.1} />; };
    render(<Wrapper />);
    await userEvent.click(screen.getByRole("button", { name: "増やす" }));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("0.3");
  });

  it("DatePicker: 手入力でも min / max の範囲外は確定しない", async () => {
    const onChange = vi.fn();
    render(<DatePicker value={null} onChange={onChange} min={new Date(2030, 0, 1)} max={new Date(2030, 11, 31)} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "2000-01-01" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(input, { target: { value: "2030-06-15" } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("LoginForm: 8 文字未満のパスワードでもログインを試せる（長さの検証は登録側）", async () => {
    const onSubmit = vi.fn();
    render(<LoginForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/メールアドレス/), "a@b.co");
    await userEvent.type(screen.getByLabelText(/パスワード/), "short");
    await userEvent.click(screen.getByRole("button", { name: "ログイン" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("useMutation: onSuccess が例外を投げても更新の失敗にはしない", async () => {
    const { result } = renderHook(() => useMutation(async (n: number) => n * 2, { onSuccess: () => { throw new Error("cb"); } }));
    let r: number | undefined;
    await act(async () => { await expect(result.current.mutate(2)).rejects.toThrow("cb"); });
    expect(result.current.error).toBeUndefined();
    expect(result.current.data).toBe(4);
    void r;
  });
});

import { AppBar } from "../../scripts/catalog/ui-library/AppBar";
import { Breadcrumb } from "../../scripts/catalog/ui-library/Breadcrumb";

describe("ui-library のセキュリティ修正", () => {
  it("リンクの href に javascript: などが入っていても出力しない（http(s)・相対パスは通す）", () => {
    render(<Breadcrumb items={[{ label: "悪", href: "javascript:alert(1)" }, { label: "改行", href: "java\tscript:alert(1)" }, { label: "良", href: "/ok" }, { label: "現在" }]} />);
    expect(screen.getByText("悪").closest("a")?.getAttribute("href") ?? null).toBeNull();
    expect(screen.getByText("改行").closest("a")?.getAttribute("href") ?? null).toBeNull();
    expect(screen.getByText("良").closest("a")?.getAttribute("href")).toBe("/ok");
    render(<AppBar brand="b" links={[{ value: "x", label: "X-Link", href: "data:text/html,<script>1</script>" }, { value: "y", label: "Y-Link", href: "https://example.com/" }]} current="y" />);
    expect(screen.getAllByText("X-Link")[0]!.closest("a")?.getAttribute("href")).toBe("#");
    expect(screen.getAllByText("Y-Link")[0]!.closest("a")?.getAttribute("href")).toBe("https://example.com/");
  });
});

import { AuthProvider, useAuth } from "../../scripts/catalog/ui-library/AuthProvider";

describe("AuthProvider.onUserChange", () => {
  const A = { id: "a", roles: [] }, B = { id: "b", roles: [] };
  it("起動時の復元では呼ばれず、ログアウト・別の人のログインで呼ばれる", async () => {
    const calls: (string | null)[] = [];
    const api = { loadUser: async () => A, login: async () => B, logout: async () => undefined };
    let auth!: ReturnType<typeof useAuth>;
    const Probe = () => { auth = useAuth(); return <span>{auth.status}</span>; };
    render(<AuthProvider api={api} onUserChange={(u) => calls.push(u?.id ?? null)}><Probe /></AuthProvider>);
    await screen.findByText("authenticated");
    expect(calls).toEqual([]);
    await act(async () => { await auth.logout(); });
    await act(async () => { await auth.login(undefined); });
    expect(calls).toEqual([null, "b"]);
  });
});
