// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  DateField,
  TimeField,
  clampDate,
  daysInMonth,
  from12Hour,
  makeDate,
  parseTimeString,
  stepSegment,
  to12Hour,
  typeDigit,
} from "../../scripts/catalog/ui-library/DateField";
import {
  DateTimePicker,
  clampDateTime,
  combineDateTime,
  floorToStep,
} from "../../scripts/catalog/ui-library/DateTimePicker";
import {
  QuarterPicker,
  WeekPicker,
  isoWeek,
  quarterMonthsLabel,
  quarterOf,
  quarterRange,
  startOfIsoWeek,
  weekRange,
} from "../../scripts/catalog/ui-library/PeriodPicker";
import {
  TimeGrid,
  TimeValue,
  formatTimeValue,
  timeRange,
  timeToSeconds,
} from "../../scripts/catalog/ui-library/TimeGrid";
import {
  MiniCalendar,
  ensureVisible,
  inDayRange,
  stripDays,
} from "../../scripts/catalog/ui-library/MiniCalendar";
import {
  AlphaSlider,
  ColorArea,
  HueSlider,
  hexToHsv,
  hexToRgba,
  hsvToHex,
  hsvToRgb,
  pointToSv,
  rgbToHex,
  rgbToHsv,
  type Hsv,
} from "../../scripts/catalog/ui-library/ColorArea";
import {
  ColorSwatch,
  ColorSwatchPicker,
  hasAlpha,
  luminance,
  readableOn,
} from "../../scripts/catalog/ui-library/ColorSwatch";
import {
  TagGroup,
  focusAfterRemove,
  toggleSelection,
  type TagItem,
} from "../../scripts/catalog/ui-library/TagGroup";
import {
  JsonInput,
  formatJson,
  minifyJson,
  positionToLineColumn,
  validateJson,
} from "../../scripts/catalog/ui-library/JsonInput";
import {
  MaskInput,
  applyMask,
  maskChange,
  maskLength,
  maskPlaceholder,
  toHalfWidth,
} from "../../scripts/catalog/ui-library/MaskInput";
import {
  PhoneInput,
  formatNational,
  isPossiblePhone,
  parseE164,
  toE164,
} from "../../scripts/catalog/ui-library/PhoneInput";
import {
  AngleSlider,
  angleFromPoint,
  nearestMark,
  normalizeAngle,
  snapAngle,
} from "../../scripts/catalog/ui-library/AngleSlider";
import {
  OverflowList,
  fitCount,
} from "../../scripts/catalog/ui-library/OverflowList";
import {
  RollingNumber,
  toDigitSlots,
} from "../../scripts/catalog/ui-library/RollingNumber";
import {
  FormatByte,
  FormatNumber,
  formatBytes,
  formatNumber,
} from "../../scripts/catalog/ui-library/FormatNumber";

/* ------------------------------------------------------------------ DateField */

describe("DateField / TimeField", () => {
  it("純粋関数: 月の日数・一周する増減・桁入力・範囲・12 時間変換", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(stepSegment(12, 1, 1, 12)).toBe(1);
    expect(stepSegment(1, -1, 1, 12)).toBe(12);
    expect(stepSegment(undefined, 1, 1, 12, 5)).toBe(5);
    // 月: 「1」はまだ 10〜12 があり得るので進まない、「3」は確定して進む
    expect(typeDigit("", "1", 1, 12, 2)).toEqual({
      value: 1,
      buffer: "1",
      done: false,
    });
    expect(typeDigit("1", "2", 1, 12, 2)).toEqual({
      value: 12,
      buffer: "",
      done: true,
    });
    expect(typeDigit("", "3", 1, 12, 2).done).toBe(true);
    expect(typeDigit("1", "5", 1, 12, 2)).toEqual({
      value: 5,
      buffer: "",
      done: true,
    });
    expect(typeDigit("0", "0", 1, 12, 2).value).toBe(1);
    expect(makeDate(5, 1, 1).getFullYear()).toBe(5);
    expect(
      clampDate(new Date(2019, 5, 1), new Date(2020, 0, 1)).getFullYear(),
    ).toBe(2020);
    expect(to12Hour(0)).toEqual({ hour: 12, pm: false });
    expect(to12Hour(13)).toEqual({ hour: 1, pm: true });
    expect(from12Hour(12, false)).toBe(0);
    expect(from12Hour(12, true)).toBe(12);
    expect(parseTimeString("9:05")).toEqual({ h: 9, m: 5, s: 0 });
    expect(parseTimeString("25:00")).toBeNull();
  });

  it("数字を打つと区切りが自動で進み、揃った日付を onChange で渡す", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateField label="誕生日" onChange={onChange} />);
    const [year, month, day] = screen.getAllByRole("spinbutton");
    expect(screen.getByRole("group", { name: "誕生日" })).toBeTruthy();
    await user.click(year);
    await user.keyboard("2026");
    expect(document.activeElement).toBe(month);
    await user.keyboard("2");
    expect(document.activeElement).toBe(day);
    await user.keyboard("31");
    // 2 月は 28 日までなので、31 は 3 → 1 と打ち直された扱い（最大を超えたら最後の数字から）
    expect(day.getAttribute("aria-valuemax")).toBe("28");
    const last = onChange.mock.calls.at(-1)?.[0] as Date;
    expect(last.getFullYear()).toBe(2026);
    expect(last.getMonth()).toBe(1);
  });

  it("↑↓ で増減し、範囲外は aria-invalid にして onChange に渡さない", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateField
        label="日付"
        defaultValue={new Date(2026, 0, 31)}
        max={new Date(2026, 0, 31)}
        onChange={onChange}
      />,
    );
    const [, month, day] = screen.getAllByRole("spinbutton");
    await user.click(day);
    await user.keyboard("{ArrowDown}");
    expect(day.getAttribute("aria-valuenow")).toBe("30");
    expect((onChange.mock.calls.at(-1)?.[0] as Date).getDate()).toBe(30);
    await user.click(month);
    await user.keyboard("{ArrowUp}");
    // 2 月へ → 日は 28 に丸め、範囲外なので null
    expect(day.getAttribute("aria-valuenow")).toBe("28");
    expect(screen.getByRole("group").getAttribute("aria-invalid")).toBe("true");
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("alert").textContent).toContain("範囲");
  });

  it("TimeField: 12 時間表記で午前／午後を切り替える", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <TimeField
        label="時刻"
        defaultValue="09:30"
        hourCycle={12}
        onChange={onChange}
      />,
    );
    const segs = screen.getAllByRole("spinbutton");
    expect(segs).toHaveLength(3);
    expect(segs[2].textContent).toBe("午前");
    await user.click(segs[2]);
    await user.keyboard("p");
    expect(onChange).toHaveBeenLastCalledWith("21:30");
    await user.click(segs[1]);
    await user.keyboard("{Backspace}");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

/* ------------------------------------------------------------ DateTimePicker */

describe("DateTimePicker", () => {
  it("純粋関数", () => {
    const d = combineDateTime(new Date(2026, 4, 1, 23, 59), 9, 15);
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([1, 9, 15]);
    expect(floorToStep(29, 15)).toBe(15);
    expect(
      clampDateTime(new Date(2026, 0, 1), new Date(2026, 5, 1)).getMonth(),
    ).toBe(5);
  });

  it("開いて時刻を選び、決定で onChange・Esc で閉じてボタンへ戻る", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateTimePicker
        label="開始"
        value={new Date(2026, 11, 3, 14, 30)}
        onChange={onChange}
        minuteStep={15}
      />,
    );
    const button = screen.getByRole("button", { name: /開始/ });
    await user.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const dialog = screen.getByRole("dialog");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "時" }),
      "10",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "分" }),
      "45",
    );
    await user.click(screen.getByRole("button", { name: "決定" }));
    const v = onChange.mock.calls[0][0] as Date;
    expect([v.getDate(), v.getHours(), v.getMinutes()]).toEqual([3, 10, 45]);
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(button);
    expect(dialog).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

/* ------------------------------------------------------------- PeriodPicker */

describe("WeekPicker / QuarterPicker", () => {
  it("ISO 週番号と四半期の計算", () => {
    expect(isoWeek(new Date(2026, 0, 1))).toEqual({ year: 2026, week: 1 }); // 木曜
    expect(isoWeek(new Date(2021, 0, 3))).toEqual({ year: 2020, week: 53 }); // 日曜
    expect(isoWeek(new Date(2024, 11, 30))).toEqual({ year: 2025, week: 1 });
    expect(startOfIsoWeek(new Date(2026, 10, 29)).getDate()).toBe(23); // 日曜 → 月曜
    expect(weekRange(new Date(2026, 10, 25)).end.getDate()).toBe(29);
    expect(quarterOf(new Date(2026, 4, 1))).toEqual({ year: 2026, quarter: 2 });
    expect(quarterOf(new Date(2027, 1, 1), 4)).toEqual({
      year: 2026,
      quarter: 4,
    });
    const q = quarterRange(2026, 4, 4);
    expect([
      q.start.getFullYear(),
      q.start.getMonth(),
      q.end.getMonth(),
      q.end.getDate(),
    ]).toEqual([2027, 0, 2, 31]);
    expect(quarterMonthsLabel(4, 4)).toBe("1〜3月");
  });

  it("WeekPicker: 週の行を押すと月曜〜日曜と週番号を返し、↓ で次の週へ", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <WeekPicker
        value={{ start: new Date(2026, 10, 23), end: new Date(2026, 10, 29) }}
        onChange={onChange}
      />,
    );
    const selected = screen.getByRole("radio", { checked: true });
    expect(selected.getAttribute("aria-label")).toContain("第48週");
    selected.focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement?.getAttribute("aria-label")).toContain(
      "第49週",
    );
    await user.keyboard("{Enter}");
    expect(onChange.mock.calls[0][0]).toMatchObject({ week: 49, year: 2026 });
    expect((onChange.mock.calls[0][0].start as Date).getDate()).toBe(30);
  });

  it("QuarterPicker: 4 月始まりの年度で Q を選び、矢印でフォーカス移動", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <QuarterPicker
        value={{ year: 2026, quarter: 1 }}
        onChange={onChange}
        fiscalStartMonth={4}
      />,
    );
    expect(screen.getByText("2026年度")).toBeTruthy();
    const radios = screen.getAllByRole("radio");
    radios[0].focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(radios[1]);
    await user.click(screen.getByRole("radio", { name: /Q3/ }));
    expect(onChange.mock.calls[0][0]).toMatchObject({ year: 2026, quarter: 3 });
    expect((onChange.mock.calls[0][0].start as Date).getMonth()).toBe(9);
    await user.click(screen.getByRole("button", { name: "次の年" }));
    expect(screen.getByText("2027年度")).toBeTruthy();
  });
});

/* ---------------------------------------------------------------- TimeGrid */

describe("TimeGrid / TimeValue", () => {
  it("枠の生成と時刻の表示", () => {
    expect(timeRange("09:00", "10:00", 20)).toEqual([
      "09:00",
      "09:20",
      "09:40",
      "10:00",
    ]);
    expect(timeRange("09:00", "x", 20)).toEqual([]);
    expect(timeToSeconds("01:02:03")).toBe(3723);
    expect(formatTimeValue("13:05", { format: "12h" })).toBe("午後 1:05");
    expect(formatTimeValue("00:00", { format: "12h" })).toBe("午前 12:00");
    expect(formatTimeValue("9:05", { withSeconds: true })).toBe("09:05:00");
    render(<TimeValue value="18:30" format="12h" />);
    expect(screen.getByText("午後 6:30").getAttribute("dateTime")).toBe(
      "18:30",
    );
  });

  it("無効な枠は押せず、矢印キーは無効な枠を飛ばし、allowDeselect で解除できる", async () => {
    const user = userEvent.setup();
    function Host() {
      const [v, setV] = useState<string | null>("09:00");
      return (
        <TimeGrid
          startTime="09:00"
          endTime="11:00"
          interval={30}
          value={v}
          onChange={setV}
          disableTime={["09:30"]}
          allowDeselect
          columns={5}
        />
      );
    }
    render(<Host />);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(5);
    expect((radios[1] as HTMLButtonElement).disabled).toBe(true);
    radios[0].focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(radios[2]);
    await user.click(radios[2]);
    expect(radios[2].getAttribute("aria-checked")).toBe("true");
    await user.click(radios[2]);
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  });
});

/* ------------------------------------------------------------ MiniCalendar */

describe("MiniCalendar", () => {
  it("純粋関数", () => {
    const days = stripDays(new Date(2026, 11, 30), 4);
    expect(days.map((d) => d.getDate())).toEqual([30, 31, 1, 2]);
    expect(inDayRange(new Date(2026, 0, 1), new Date(2026, 0, 2))).toBe(false);
    expect(
      ensureVisible(new Date(2026, 0, 1), 7, new Date(2026, 0, 8)).getDate(),
    ).toBe(2);
    expect(
      ensureVisible(new Date(2026, 0, 10), 7, new Date(2026, 0, 9)).getDate(),
    ).toBe(9);
  });

  it("前後送り・選択・→ で表示範囲がずれる", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <MiniCalendar
        value={null}
        onChange={onChange}
        numberOfDays={3}
        defaultStartDate={new Date(2026, 11, 1)}
      />,
    );
    let radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.textContent?.match(/\d+/)?.[0])).toEqual([
      "1",
      "2",
      "3",
    ]);
    await user.click(screen.getByRole("button", { name: "次の3日" }));
    radios = screen.getAllByRole("radio");
    expect(radios[0].textContent).toContain("4");
    await user.click(radios[1]);
    expect((onChange.mock.calls[0][0] as Date).getDate()).toBe(5);
    radios[2].focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getAllByRole("radio")[2].textContent).toContain("7");
  });
});

/* --------------------------------------------------------------- ColorArea */

describe("ColorArea / HueSlider / AlphaSlider", () => {
  it("色の変換", () => {
    expect(hsvToRgb({ h: 0, s: 100, v: 100 })).toEqual({ r: 255, g: 0, b: 0 });
    expect(hsvToHex({ h: 120, s: 100, v: 50 })).toBe("#008000");
    expect(rgbToHsv({ r: 0, g: 0, b: 255 })).toEqual({
      h: 240,
      s: 100,
      v: 100,
    });
    expect(hexToRgba("#f80")).toEqual({ r: 255, g: 136, b: 0, a: 1 });
    expect(hexToRgba("#00000080")?.a).toBe(0.5);
    expect(hexToRgba("nope")).toBeNull();
    expect(rgbToHex({ r: 255, g: 255, b: 255 }, 0.5)).toBe("#ffffff80");
    expect(hexToHsv("#ffffff")).toEqual({ h: 0, s: 0, v: 100 });
    expect(pointToSv(0.25, 0.1)).toEqual({ s: 25, v: 90 });
    expect(pointToSv(2, -1)).toEqual({ s: 100, v: 100 });
  });

  it("ColorArea は ←→ で彩度、↑↓ で明度（Shift で 10）", async () => {
    const user = userEvent.setup();
    function Host() {
      const [v, setV] = useState<Hsv>({ h: 200, s: 50, v: 50 });
      return <ColorArea value={v} onChange={setV} />;
    }
    render(<Host />);
    const thumb = screen.getByRole("slider", { name: "彩度と明度" });
    thumb.focus();
    await user.keyboard("{ArrowRight}{Shift>}{ArrowUp}{/Shift}");
    expect(thumb.getAttribute("aria-valuetext")).toBe("彩度 51%、明度 60%");
    await user.keyboard("{End}");
    expect(thumb.getAttribute("aria-valuenow")).toBe("100");
  });

  it("HueSlider と AlphaSlider のキー操作", async () => {
    const user = userEvent.setup();
    const hue = vi.fn();
    const alpha = vi.fn();
    render(
      <>
        <HueSlider value={355} onChange={hue} />
        <AlphaSlider value={50} onChange={alpha} color="#ff0000" />
      </>,
    );
    const [h, a] = screen.getAllByRole("slider");
    h.focus();
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(hue).toHaveBeenLastCalledWith(360);
    a.focus();
    await user.keyboard("{Home}");
    expect(alpha).toHaveBeenLastCalledWith(0);
    expect(a.getAttribute("aria-valuetext")).toBe("50%");
  });
});

/* ------------------------------------------------------------- ColorSwatch */

describe("ColorSwatch / ColorSwatchPicker", () => {
  it("透明度の判定と読みやすい文字色", () => {
    expect(hasAlpha("rgba(0,0,0,0.5)")).toBe(true);
    expect(hasAlpha("rgb(0 0 0 / 40%)")).toBe(true);
    expect(hasAlpha("rgba(0,0,0,1)")).toBe(false);
    expect(hasAlpha("#0008")).toBe(true);
    expect(hasAlpha("#000")).toBe(false);
    expect(hasAlpha("transparent")).toBe(true);
    expect(luminance("#ffffff")).toBeCloseTo(1);
    expect(readableOn("#ffffff")).toBe("#000000");
    expect(readableOn("#1e293b")).toBe("#ffffff");
  });

  it("label があれば img、無ければ aria-hidden", () => {
    const { container } = render(
      <>
        <ColorSwatch color="#ff0000" label="赤" />
        <ColorSwatch color="rgba(0,0,0,.2)" />
      </>,
    );
    expect(screen.getByRole("img", { name: "赤" })).toBeTruthy();
    const hidden = container.querySelector('[aria-hidden="true"][data-alpha]');
    expect(hidden).toBeTruthy();
  });

  it("radiogroup: 矢印で移動して選択も移る", async () => {
    const user = userEvent.setup();
    function Host() {
      const [c, setC] = useState<string | null>("#ef4444");
      return (
        <ColorSwatchPicker
          aria-label="色"
          options={[
            { value: "#ef4444", label: "赤" },
            { value: "#22c55e", label: "緑" },
            "#3b82f6",
          ]}
          value={c}
          onChange={setC}
        />
      );
    }
    render(<Host />);
    expect(
      screen.getByRole("radio", { name: "赤" }).getAttribute("aria-checked"),
    ).toBe("true");
    screen.getByRole("radio", { name: "赤" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(
      screen.getByRole("radio", { name: "緑" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(document.activeElement).toBe(
      screen.getByRole("radio", { name: "緑" }),
    );
    await user.click(screen.getByRole("radio", { name: "#3b82f6" }));
    expect(
      screen
        .getByRole("radio", { name: "#3b82f6" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });
});

/* ---------------------------------------------------------------- TagGroup */

describe("TagGroup", () => {
  it("純粋関数", () => {
    expect([...toggleSelection(new Set(["a"]), "b", "multiple")]).toEqual([
      "a",
      "b",
    ]);
    expect([...toggleSelection(new Set(["a"]), "b", "single")]).toEqual(["b"]);
    expect([...toggleSelection(new Set(["a"]), "a", "single")]).toEqual([]);
    expect([...toggleSelection(new Set(["a"]), "b", "none")]).toEqual(["a"]);
    expect(focusAfterRemove(["a", "b", "c"], "b")).toBe("c");
    expect(focusAfterRemove(["a", "b", "c"], "c")).toBe("b");
    expect(focusAfterRemove(["a"], "a")).toBeNull();
  });

  it("Space で選択、Backspace で削除して隣へフォーカス、無効なタグは操作できない", async () => {
    const user = userEvent.setup();
    const onSel = vi.fn();
    function Host() {
      const [items, setItems] = useState<TagItem[]>([
        { id: "a", label: "東京" },
        { id: "b", label: "大阪" },
        { id: "c", label: "福岡", disabled: true },
      ]);
      return (
        <TagGroup
          label="地域"
          items={items}
          selectionMode="multiple"
          onSelectionChange={onSel}
          onRemove={(ids) =>
            setItems((xs) => xs.filter((x) => !ids.includes(x.id)))
          }
        />
      );
    }
    render(<Host />);
    const grid = screen.getByRole("grid", { name: "地域" });
    expect(grid.getAttribute("aria-multiselectable")).toBe("true");
    const tokyo = screen.getByRole("row", { name: "東京" });
    tokyo.focus();
    await user.keyboard(" ");
    expect(onSel).toHaveBeenLastCalledWith(["a"]);
    expect(tokyo.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(
      screen.getByRole("row", { name: "大阪" }),
    );
    await user.keyboard("{Backspace}");
    expect(screen.queryByRole("row", { name: "大阪" })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("row", { name: "福岡" }),
    );
    await user.keyboard("{Delete}");
    expect(screen.getByRole("row", { name: "福岡" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "東京を削除" }));
    expect(screen.queryByRole("row", { name: "東京" })).toBeNull();
  });
});

/* --------------------------------------------------------------- JsonInput */

describe("JsonInput", () => {
  it("検証・整形・圧縮", () => {
    expect(validateJson("").ok).toBe(true);
    expect(validateJson('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
    const bad = validateJson('{\n  "a": 1,\n}');
    expect(bad.ok).toBe(false);
    if (!bad.ok && bad.line !== undefined)
      expect(bad.line).toBeGreaterThanOrEqual(2);
    expect(positionToLineColumn("ab\ncd", 4)).toEqual({ line: 2, column: 2 });
    expect(formatJson('{"a":[1,2]}')).toBe(
      '{\n  "a": [\n    1,\n    2\n  ]\n}',
    );
    expect(minifyJson('{ "a" : 1 }')).toBe('{"a":1}');
    expect(formatJson("{bad")).toBe("{bad");
  });

  it("ぼかしで誤りを出し、formatOnBlur で整形する。ボタンで圧縮", async () => {
    const user = userEvent.setup();
    render(<JsonInput label="設定" defaultValue='{"a":1}' formatOnBlur />);
    const box = screen.getByLabelText("設定") as HTMLTextAreaElement;
    await user.click(box);
    await user.tab();
    expect(box.value).toBe('{\n  "a": 1\n}');
    await user.click(screen.getByRole("button", { name: "圧縮" }));
    expect(box.value).toBe('{"a":1}');
    await user.clear(box);
    await user.type(box, "{{bad");
    expect(box.getAttribute("aria-invalid")).toBeNull();
    await user.tab();
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain(
      "JSON の形式が正しくありません",
    );
    expect(
      (screen.getByRole("button", { name: "整形" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});

/* --------------------------------------------------------------- MaskInput */

describe("MaskInput", () => {
  it("applyMask: 区切りを差し込み、合わない文字は捨て、全角も受け付ける", () => {
    expect(applyMask("1234567", "999-9999")).toEqual({
      value: "123-4567",
      raw: "1234567",
      complete: true,
    });
    expect(applyMask("123", "999-9999")).toEqual({
      value: "123",
      raw: "123",
      complete: false,
    });
    expect(applyMask("123-", "999-9999").value).toBe("123-");
    expect(applyMask("2125550123", "(999) 999-9999").value).toBe(
      "(212) 555-0123",
    );
    expect(applyMask("(212) 555", "(999) 999-9999").value).toBe("(212) 555");
    expect(applyMask("ab12x34", "aa-9999").value).toBe("ab-1234");
    expect(applyMask("１２３４５６７", "999-9999").value).toBe("123-4567");
    expect(applyMask("12a", "999").value).toBe("12");
    expect(toHalfWidth("ＡＢ１")).toBe("AB1");
    expect(maskPlaceholder("(999) 999")).toBe("(___) ___");
    expect(maskLength("999-9999")).toBe(7);
  });

  it("maskChange: 途中の区切りだけを消したら手前の文字を消し、カーソル位置を保つ", () => {
    // "123-4567" の「-」の直後で Backspace → ブラウザは "1234567"（カーソル 3）を渡す
    expect(maskChange("123-4567", "1234567", 3, "999-9999")).toEqual({
      value: "124-567",
      raw: "124567",
      complete: false,
      caret: 2,
    });
    // 先頭に数字を挿入 → 後ろへずれ、カーソルは挿入した文字の後ろ
    expect(maskChange("123-4567", "9123-4567", 1, "999-9999")).toMatchObject({
      value: "912-3456",
      caret: 1,
    });
    // 区切りの位置で打つと区切りを差し込み、カーソルは打った文字の後ろ
    expect(maskChange("123", "1234", 4, "999-9999")).toMatchObject({
      value: "123-4",
      caret: 5,
    });
  });

  it("打つと整形され、Backspace で末尾の区切りも消せる", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<MaskInput label="郵便番号" mask="999-9999" onChange={onChange} />);
    const input = screen.getByLabelText("郵便番号") as HTMLInputElement;
    expect(input.placeholder).toBe("___-____");
    await user.type(input, "1234");
    expect(input.value).toBe("123-4");
    expect(onChange).toHaveBeenLastCalledWith("123-4", "1234", false);
    await user.keyboard("{Backspace}");
    expect(input.value).toBe("123-");
    await user.keyboard("{Backspace}");
    expect(input.value).toBe("123");
    await user.type(input, "4567");
    expect(onChange).toHaveBeenLastCalledWith("123-4567", "1234567", true);
  });
});

/* -------------------------------------------------------------- PhoneInput */

describe("PhoneInput", () => {
  it("E.164 との変換と国内表記の区切り", () => {
    expect(toE164("JP", "090-1234-5678")).toBe("+819012345678");
    expect(toE164("JP", "０３−１２３４−５６７８")).toBe("+81312345678");
    expect(toE164("US", "(201) 555-0123")).toBe("+12015550123");
    expect(toE164("JP", "")).toBe("");
    expect(parseE164("+819012345678")).toMatchObject({
      national: "09012345678",
    });
    expect(parseE164("+886912345678")?.country.code).toBe("TW");
    expect(parseE164("+12015550123")?.country.code).toBe("US");
    expect(parseE164("09012345678")).toBeNull();
    expect(isPossiblePhone("JP", "090-1234-5678")).toBe(true);
    expect(isPossiblePhone("JP", "090-1234")).toBe(false);
    expect(formatNational("JP", "09012345678")).toBe("090-1234-5678");
    expect(formatNational("JP", "0312345678")).toBe("03-1234-5678");
    expect(formatNational("FR", "0612345678")).toBe("06 12 34 56 78");
  });

  it("入力で E.164 を返し、+ から貼ると国が切り替わる。桁が足りなければぼかしで警告", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PhoneInput label="電話" onChange={onChange} />);
    const input = screen.getByLabelText("電話") as HTMLInputElement;
    const select = screen.getByRole("combobox", {
      name: "国・地域",
    }) as HTMLSelectElement;
    expect(select.value).toBe("JP");
    await user.type(input, "09012345678");
    expect(input.value).toBe("090-1234-5678");
    expect(onChange).toHaveBeenLastCalledWith("+819012345678", {
      country: "JP",
      national: "09012345678",
      valid: true,
    });
    await user.clear(input);
    await user.click(input);
    await user.paste("+1 201 555 0123");
    expect(select.value).toBe("US");
    expect(onChange).toHaveBeenLastCalledWith(
      "+12015550123",
      expect.objectContaining({ country: "US", valid: true }),
    );
    await user.clear(input);
    await user.type(input, "201");
    await user.tab();
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });
});

/* ------------------------------------------------------------- AngleSlider */

describe("AngleSlider", () => {
  it("角度の計算", () => {
    expect(angleFromPoint(50, 50, 50, 0)).toBe(0);
    expect(angleFromPoint(50, 50, 100, 50)).toBe(90);
    expect(angleFromPoint(50, 50, 50, 100)).toBe(180);
    expect(angleFromPoint(50, 50, 0, 50)).toBe(270);
    expect(normalizeAngle(-30)).toBe(330);
    expect(snapAngle(358, 5)).toBe(0);
    expect(snapAngle(47, 15)).toBe(45);
    expect(nearestMark(350, [0, 90, 180, 270])).toBe(0);
    expect(nearestMark(140, [0, 90, 180, 270])).toBe(180);
  });

  it("矢印キーは step で一周し、restrictToMarks は目盛りだけを移動する", async () => {
    const user = userEvent.setup();
    function Host({ marks }: { marks?: boolean }) {
      const [a, setA] = useState(marks ? 90 : 355);
      return (
        <AngleSlider
          value={a}
          onChange={setA}
          step={5}
          marks={
            marks
              ? [{ value: 0 }, { value: 90 }, { value: 180 }, { value: 270 }]
              : []
          }
          restrictToMarks={marks}
          aria-label={marks ? "方位" : "角度"}
        />
      );
    }
    render(
      <>
        <Host />
        <Host marks />
      </>,
    );
    const free = screen.getByRole("slider", { name: "角度" });
    free.focus();
    await user.keyboard("{ArrowRight}");
    expect(free.getAttribute("aria-valuenow")).toBe("0");
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(free.getAttribute("aria-valuenow")).toBe("350");
    expect(free.getAttribute("aria-valuetext")).toBe("350度");
    const marked = screen.getByRole("slider", { name: "方位" });
    marked.focus();
    await user.keyboard("{ArrowRight}");
    expect(marked.getAttribute("aria-valuenow")).toBe("180");
    await user.keyboard("{End}");
    expect(marked.getAttribute("aria-valuenow")).toBe("270");
  });
});

/* ------------------------------------------------------------ OverflowList */

describe("OverflowList", () => {
  it("fitCount: 全部入れば全部、入らなければ +N の分を空けて詰める", () => {
    expect(fitCount([50, 50, 50], 200, 10, 30)).toBe(3);
    expect(fitCount([50, 50, 50, 50], 200, 10, 30)).toBe(2); // 30 + 10+50 + 10+50 = 150、次は 210
    expect(fitCount([300], 200, 10, 30)).toBe(0);
    expect(fitCount([300], 200, 10, 30, 1)).toBe(1);
    expect(fitCount([50, 50], 0, 10, 30)).toBe(2);
  });

  it("幅が足りないと +N を出し、押すと残りを表示、Esc で閉じる", async () => {
    const user = userEvent.setup();
    const widths = new Map<string, number>();
    const spy = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return widths.get(this.textContent ?? "") ?? 40;
      });
    const cw = vi
      .spyOn(Element.prototype, "clientWidth", "get")
      .mockImplementation(() => 150);
    render(
      <OverflowList
        items={["A", "B", "C", "D"]}
        getKey={(x) => x}
        gap={10}
        renderItem={(x) => <span>{x}</span>}
      />,
    );
    // 40 + 10 + 40 + 10 + 40 = 140 ≦ 150 で 3 個、+N（40）を足すと 2 個
    const more = screen.getByRole("button", { name: "ほか 2 件を表示" });
    expect(more.textContent).toBe("+2");
    await user.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(
      ["C", "D"],
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("list")).toBeNull();
    spy.mockRestore();
    cw.mockRestore();
  });
});

/* ----------------------------------------------------------- RollingNumber */

describe("RollingNumber", () => {
  it("toDigitSlots は右から数えた key を付ける", () => {
    const a = toDigitSlots("1,234");
    expect(a.map((s) => s.digit)).toEqual([1, null, 2, 3, 4]);
    expect(a.map((s) => s.key)).toEqual(["d3", "s0-,", "d2", "d1", "d0"]);
    // 桁が増えても下の桁の key は同じ
    expect(toDigitSlots("12,345").at(-1)?.key).toBe("d0");
  });

  it("読み上げ用の文字列は 1 回だけ、見た目の列は aria-hidden。reduced-motion で transition を止める", () => {
    const mm = vi.spyOn(window, "matchMedia").mockImplementation(
      (q: string) =>
        ({
          matches: q.includes("reduce"),
          media: q,
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    );
    const { container, rerender } = render(<RollingNumber value={1234} live />);
    const live = container.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe("1,234");
    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
    const col = container.querySelector<HTMLElement>("[data-rolling-col]");
    expect(col?.style.transition).toBe("none");
    rerender(<RollingNumber value={1239} live />);
    const cols = container.querySelectorAll<HTMLElement>("[data-rolling-col]");
    expect(cols[cols.length - 1].style.transform).toBe("translateY(-10.8em)");
    mm.mockRestore();
  });
});

/* ------------------------------------------------------------ FormatNumber */

describe("FormatNumber / FormatByte", () => {
  it("formatNumber と formatBytes", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(0.256, { style: "percent" })).toBe("26%");
    expect(
      formatNumber(1500, {
        style: "currency",
        currency: "USD",
        locale: "en-US",
      }),
    ).toBe("$1,500.00");
    expect(formatNumber(Number.NaN)).toBe("—");
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1500)).toBe("1.5 KB");
    expect(formatBytes(1536, { standard: "binary" })).toBe("1.5 KiB");
    expect(formatBytes(999_960)).toBe("1 MB"); // 丸めで 1000 KB にならない
    expect(formatBytes(5_300_000_000, { unitDisplay: "long" })).toBe(
      "5.3ギガバイト",
    );
    expect(formatBytes(-2048, { standard: "binary" })).toBe("-2 KiB");
  });

  it("<data> に元の値を残し、prefix / suffix を付ける", () => {
    const { container } = render(
      <>
        <FormatNumber
          value={12000}
          notation="compact"
          prefix="約"
          suffix="人"
        />
        <FormatByte value={1024} standard="binary" />
      </>,
    );
    const [n, b] = container.querySelectorAll("data");
    expect(n.getAttribute("value")).toBe("12000");
    expect(n.textContent).toBe("約1.2万人");
    expect(b.textContent).toBe("1 KiB");
  });
});
