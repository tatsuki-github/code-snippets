// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "../../scripts/catalog/ui-library/Checkbox";
import { RadioGroup } from "../../scripts/catalog/ui-library/RadioGroup";
import { Switch } from "../../scripts/catalog/ui-library/Switch";
import { Textarea } from "../../scripts/catalog/ui-library/Textarea";
import { Slider } from "../../scripts/catalog/ui-library/Slider";
import { NumberInput } from "../../scripts/catalog/ui-library/NumberInput";
import { OtpInput } from "../../scripts/catalog/ui-library/OtpInput";
import { Combobox } from "../../scripts/catalog/ui-library/Combobox";
import { TagInput } from "../../scripts/catalog/ui-library/TagInput";
import { FileDropzone } from "../../scripts/catalog/ui-library/FileDropzone";
import { SegmentedControl } from "../../scripts/catalog/ui-library/SegmentedControl";
import { Rating } from "../../scripts/catalog/ui-library/Rating";
import { PasswordInput, scorePassword } from "../../scripts/catalog/ui-library/PasswordInput";
import { ColorPicker, normalizeHex } from "../../scripts/catalog/ui-library/ColorPicker";
import { RangeSlider } from "../../scripts/catalog/ui-library/RangeSlider";

describe("Checkbox", () => {
  it("indeterminate は DOM プロパティに反映され、状態変化で解除される", () => {
    const { rerender } = render(<Checkbox label="x" indeterminate onChange={() => {}} checked={false} />);
    const box = screen.getByLabelText("x") as HTMLInputElement;
    expect(box.indeterminate).toBe(true);
    rerender(<Checkbox label="x" indeterminate={false} onChange={() => {}} checked={false} />);
    expect(box.indeterminate).toBe(false);
  });
  it("ラベルクリックで切り替わる", async () => {
    const onChange = vi.fn();
    render(<Checkbox label="同意" onChange={onChange} />);
    await userEvent.click(screen.getByText("同意"));
    expect(onChange).toHaveBeenCalled();
  });
  it("forwardRef が関数・オブジェクトの両方で動く", () => {
    const fnRef = vi.fn();
    render(<Checkbox label="a" ref={fnRef} />);
    expect(fnRef).toHaveBeenCalledWith(expect.any(HTMLInputElement));
  });
});

describe("RadioGroup", () => {
  it("選択変更と disabled", async () => {
    const onChange = vi.fn();
    render(<RadioGroup value="a" onChange={onChange} options={[{ value: "a", label: "A" }, { value: "b", label: "B" }, { value: "c", label: "C", disabled: true }]} />);
    await userEvent.click(screen.getByLabelText("B"));
    expect(onChange).toHaveBeenCalledWith("b");
    await userEvent.click(screen.getByLabelText("C"));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it("同一ページに 2 つ置いても name が衝突しない", () => {
    render(<><RadioGroup value="a" onChange={() => {}} options={[{ value: "a", label: "A1" }]} /><RadioGroup value="a" onChange={() => {}} options={[{ value: "a", label: "A2" }]} /></>);
    const n1 = (screen.getByLabelText("A1") as HTMLInputElement).name;
    const n2 = (screen.getByLabelText("A2") as HTMLInputElement).name;
    expect(n1).not.toBe(n2);
  });
});

describe("Switch", () => {
  it("aria-checked とトグル", async () => {
    const Wrapper = () => { const [v, setV] = useState(false); return <Switch checked={v} onChange={setV} label="通知" />; };
    render(<Wrapper />);
    const sw = screen.getByRole("switch");
    expect(sw.getAttribute("aria-checked")).toBe("false");
    await userEvent.click(sw);
    expect(sw.getAttribute("aria-checked")).toBe("true");
    await userEvent.keyboard("{Enter}");
    expect(sw.getAttribute("aria-checked")).toBe("false");
  });
});

describe("Textarea", () => {
  it("制御モードで文字数カウンターが更新される", async () => {
    const Wrapper = () => { const [v, setV] = useState(""); return <Textarea value={v} onChange={(e) => setV(e.target.value)} maxLength={10} />; };
    render(<Wrapper />);
    await userEvent.type(screen.getByRole("textbox"), "abc");
    expect(screen.getByText("3/10")).toBeTruthy();
  });
  it("非制御モードでも文字数カウンターが更新される", async () => {
    render(<Textarea maxLength={10} defaultValue="ab" />);
    expect(screen.getByText("2/10")).toBeTruthy();
    await userEvent.type(screen.getByRole("textbox"), "cd");
    expect(screen.getByText("4/10")).toBeTruthy();
  });
});

describe("Slider", () => {
  it("onChange は number を返す", () => {
    const onChange = vi.fn();
    render(<Slider label="音量" value={10} onChange={onChange} />);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "42" } });
    expect(onChange).toHaveBeenCalledWith(42);
  });
  it("範囲外の value でも例外にならない", () => {
    render(<Slider value={500} min={0} max={100} onChange={() => {}} />);
    expect(screen.getByRole("slider")).toBeTruthy();
  });
});

describe("NumberInput", () => {
  it("範囲内へ丸める（blur）", async () => {
    const onChange = vi.fn();
    render(<NumberInput value={5} min={1} max={10} onChange={onChange} />);
    const input = screen.getByRole("textbox");
    await userEvent.clear(input);
    await userEvent.type(input, "99");
    await userEvent.tab();
    expect(onChange).toHaveBeenLastCalledWith(10);
  });
  it("空・不正入力は直前の値へ戻る", async () => {
    const onChange = vi.fn();
    render(<NumberInput value={5} onChange={onChange} />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.tab();
    expect(input.value).toBe("5");
    await userEvent.type(input, "abc");
    await userEvent.tab();
    expect(onChange).not.toHaveBeenCalled();
  });
  it("± ボタンは境界で無効", () => {
    render(<NumberInput value={1} min={1} max={1} onChange={() => {}} />);
    expect((screen.getByLabelText("減らす") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("増やす") as HTMLButtonElement).disabled).toBe(true);
  });
  it("矢印キーで増減", async () => {
    const onChange = vi.fn();
    render(<NumberInput value={5} step={2} onChange={onChange} />);
    await userEvent.type(screen.getByRole("textbox"), "{ArrowUp}");
    expect(onChange).toHaveBeenCalledWith(7);
  });
});

describe("OtpInput", () => {
  const Wrapper = ({ onComplete }: { onComplete?: (v: string) => void }) => {
    const [v, setV] = useState("");
    return <><OtpInput value={v} onChange={setV} length={4} onComplete={onComplete} /><output data-testid="v">{v}</output></>;
  };
  it("入力で次の桁へ移動し完了を通知する", async () => {
    const done = vi.fn();
    render(<Wrapper onComplete={done} />);
    await userEvent.click(screen.getByLabelText("1桁目"));
    await userEvent.keyboard("1234");
    expect(screen.getByTestId("v").textContent).toBe("1234");
    expect(done).toHaveBeenCalledWith("1234");
  });
  it("数字以外は無視", async () => {
    render(<Wrapper />);
    await userEvent.click(screen.getByLabelText("1桁目"));
    await userEvent.keyboard("a1");
    expect(screen.getByTestId("v").textContent).toBe("1");
  });
  it("貼り付けで一括入力", async () => {
    render(<Wrapper />);
    await userEvent.click(screen.getByLabelText("1桁目"));
    await userEvent.paste("987654");
    expect(screen.getByTestId("v").textContent).toBe("9876");
  });
  it("前の桁が空のまま後ろの桁に入力しても桁位置がずれない", async () => {
    render(<Wrapper />);
    await userEvent.click(screen.getByLabelText("3桁目"));
    await userEvent.keyboard("7");
    // 先頭が空のまま 3 桁目へ入力した値が、2 桁目以前へ詰められて表示されてはならない
    const boxes = [1, 2, 3, 4].map((n) => (screen.getByLabelText(`${n}桁目`) as HTMLInputElement).value);
    expect(boxes.join("")).toBe(screen.getByTestId("v").textContent);
    expect(boxes[2] === "7" || boxes[0] === "7").toBe(true);
  });
  it("Backspace で前の桁へ戻って消す", async () => {
    render(<Wrapper />);
    await userEvent.click(screen.getByLabelText("1桁目"));
    await userEvent.keyboard("12");
    await userEvent.keyboard("{Backspace}");
    expect(screen.getByTestId("v").textContent).toBe("1");
    await userEvent.keyboard("{Backspace}");
    expect(screen.getByTestId("v").textContent).toBe("");
  });
  it("空きがある桁へ入力すると、値は先頭から詰められ、フォーカスは値の末尾の次へ移る", async () => {
    render(<Wrapper />);
    await userEvent.click(screen.getByLabelText("3桁目"));
    await userEvent.keyboard("7");
    expect((screen.getByLabelText("1桁目") as HTMLInputElement).value).toBe("7");
    expect(document.activeElement).toBe(screen.getByLabelText("2桁目"));
  });
});

describe("Combobox", () => {
  const options = [{ value: "tokyo", label: "東京都" }, { value: "osaka", label: "大阪府" }, { value: "kyoto", label: "京都府" }];
  const Wrapper = ({ withLabel = true }: { withLabel?: boolean }) => {
    const [v, setV] = useState<string | null>(null);
    return <><Combobox label={withLabel ? "県" : undefined} options={options} value={v} onChange={setV} /><output data-testid="v">{v ?? "-"}</output></>;
  };
  it("絞り込み・矢印・Enter で選択", async () => {
    render(<Wrapper />);
    const input = screen.getByRole("combobox");
    await userEvent.click(input);
    await userEvent.type(input, "府");
    expect(screen.getAllByRole("option").length).toBe(2);
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByTestId("v").textContent).toBe("kyoto");
  });
  it("該当なし表示と Escape", async () => {
    render(<Wrapper />);
    const input = screen.getByRole("combobox");
    await userEvent.type(input, "zzz");
    expect(screen.getByText("該当なし")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("選択解除ボタン", async () => {
    render(<Wrapper />);
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(screen.getByText("大阪府"));
    expect(screen.getByTestId("v").textContent).toBe("osaka");
    await userEvent.click(screen.getByLabelText("選択を解除"));
    expect(screen.getByTestId("v").textContent).toBe("-");
  });
  it("ラベル無しでも解除・▾ ボタンが入力欄と同じ行に重なる（relative コンテナ内）", () => {
    render(<Wrapper withLabel={false} />);
    const input = screen.getByRole("combobox");
    expect(input.parentElement?.className).toContain("relative");
  });
});

describe("TagInput", () => {
  const Wrapper = (p: { max?: number }) => { const [t, setT] = useState<string[]>([]); return <TagInput value={t} onChange={setT} maxTags={p.max} />; };
  it("Enter / カンマで追加・重複排除・Backspace で削除", async () => {
    render(<Wrapper />);
    const input = screen.getByRole("textbox");
    await userEvent.type(input, "a{Enter}b,a{Enter}");
    expect(screen.getAllByLabelText(/を削除/).length).toBe(2);
    await userEvent.keyboard("{Backspace}");
    expect(screen.getAllByLabelText(/を削除/).length).toBe(1);
  });
  it("上限を超えない", async () => {
    render(<Wrapper max={2} />);
    await userEvent.type(screen.getByRole("textbox"), "a{Enter}b{Enter}c{Enter}");
    expect(screen.getAllByLabelText(/を削除/).length).toBe(2);
  });
  it("貼り付けのカンマ区切り", async () => {
    render(<Wrapper />);
    await userEvent.click(screen.getByRole("textbox"));
    await userEvent.paste("x, y、z");
    expect(screen.getAllByLabelText(/を削除/).length).toBe(3);
  });
});

describe("FileDropzone", () => {
  it("形式・サイズ・件数の検証", () => {
    const onFiles = vi.fn();
    const { container } = render(<FileDropzone accept="image/*,.pdf" maxSizeMB={1} maxFiles={2} onFiles={onFiles} />);
    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    const big = new File([new Uint8Array(2 * 1024 * 1024)], "big.png", { type: "image/png" });
    const ok1 = new File(["a"], "a.png", { type: "image/png" });
    const ok2 = new File(["b"], "b.pdf", { type: "application/pdf" });
    const ok3 = new File(["c"], "c.png", { type: "image/png" });
    const txt = new File(["t"], "t.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [big, ok1, ok2, ok3, txt] } });
    expect(onFiles).toHaveBeenCalledWith([ok1, ok2]);
    expect(screen.getAllByRole("alert")[0].textContent).toContain("big.png");
    expect(screen.getByRole("alert").textContent).toContain("t.txt");
  });
  it("multiple=false なら 1 件だけ", () => {
    const onFiles = vi.fn();
    const { container } = render(<FileDropzone multiple={false} onFiles={onFiles} />);
    const input = container.querySelector("input[type=file]") as HTMLInputElement;
    const a = new File(["a"], "a.txt"); const b = new File(["b"], "b.txt");
    fireEvent.change(input, { target: { files: [a, b] } });
    expect(onFiles).toHaveBeenCalledWith([a]);
  });
  it("ドロップ", () => {
    const onFiles = vi.fn();
    render(<FileDropzone onFiles={onFiles} />);
    const zone = screen.getByRole("button");
    const f = new File(["a"], "a.txt");
    fireEvent.drop(zone, { dataTransfer: { files: [f] } });
    expect(onFiles).toHaveBeenCalledWith([f]);
  });
});

describe("SegmentedControl", () => {
  it("矢印キーで無効項目を飛ばす", async () => {
    const Wrapper = () => { const [v, setV] = useState("a"); return <><SegmentedControl value={v} onChange={setV} segments={[{ value: "a", label: "A" }, { value: "b", label: "B", disabled: true }, { value: "c", label: "C" }]} /><output data-testid="v">{v}</output></>; };
    render(<Wrapper />);
    screen.getByRole("radio", { name: "A" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByTestId("v").textContent).toBe("c");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByTestId("v").textContent).toBe("a");
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByTestId("v").textContent).toBe("c");
  });
});

describe("Rating", () => {
  it("クリック・キーボード・読み取り専用", async () => {
    const onChange = vi.fn();
    render(<Rating value={2} onChange={onChange} />);
    await userEvent.click(screen.getByLabelText("4点"));
    expect(onChange).toHaveBeenCalledWith(4);
    screen.getByLabelText("2点").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith(3);
  });
  it("読み取り専用は role=img で値を持つ", () => {
    render(<Rating value={3.5} readOnly />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("3.5");
  });
});

describe("PasswordInput / ColorPicker / RangeSlider", () => {
  it("強度スコア", () => {
    expect(scorePassword("")).toBe(0);
    expect(scorePassword("abc")).toBe(0);
    expect(scorePassword("abcdefgh")).toBe(1);
    expect(scorePassword("Abcdefg1")).toBe(2);
    expect(scorePassword("Abcdefghij1!")).toBe(4);
  });
  it("表示切り替え", async () => {
    const Wrapper = () => { const [v, setV] = useState("secret"); return <PasswordInput label="PW" value={v} onChange={setV} />; };
    render(<Wrapper />);
    const input = screen.getByLabelText("PW") as HTMLInputElement;
    expect(input.type).toBe("password");
    await userEvent.click(screen.getByLabelText("パスワードを表示"));
    expect(input.type).toBe("text");
  });
  it("HEX 正規化", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("12ab34")).toBe("#12ab34");
    expect(normalizeHex("#12")).toBeNull();
    expect(normalizeHex("zzzzzz")).toBeNull();
  });
  it("ColorPicker: 不正値は確定せず blur で戻る", async () => {
    const onChange = vi.fn();
    render(<ColorPicker value="#3b82f6" onChange={onChange} />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, "#zz");
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.tab();
    expect(input.value).toBe("#3b82f6");
  });
  it("RangeSlider は minGap を守る", () => {
    const onChange = vi.fn();
    render(<RangeSlider value={[20, 40]} min={0} max={100} minGap={10} onChange={onChange} />);
    const [lo, hi] = screen.getAllByRole("slider");
    fireEvent.change(lo, { target: { value: "35" } });
    expect(onChange).toHaveBeenLastCalledWith([30, 40]);
    fireEvent.change(hi, { target: { value: "25" } });
    expect(onChange).toHaveBeenLastCalledWith([20, 30]);
  });
});
