import { describe, expect, it } from "vitest";
import {
  TemplateError,
  escapeHtml,
  missingVariables,
  pickMessage,
  pickPlural,
  render,
  templateVariables,
  translate,
  type Catalog,
} from "./messageTemplate";

const catalog: Catalog = {
  ja: {
    welcome: "{{user.name|お客様}}、注文番号は {{order.id}} です",
    items_other: "{{count}} 件",
  },
  en: {
    welcome: "Welcome {{user.name|guest}}, order {{order.id}}",
    items_one: "1 item",
    items_other: "{{count}} items",
    only_en: "only english",
  },
};

describe("messageTemplate", () => {
  it("差し込み: 入れ子の値・空白の許容・数値や日付の文字列化", () => {
    expect(
      render("{{ a }} / {{b.c}} / {{n}}", { a: "x", b: { c: "y" }, n: 0 }),
    ).toBe("x / y / 0");
    expect(render("{{d}}", { d: new Date("2026-01-02T03:04:05Z") })).toBe(
      "2026-01-02T03:04:05.000Z",
    );
  });
  it("既定値: 値が無い（undefined・null）ときだけ使う。空文字は有効な値", () => {
    expect(render("{{n|お客様}}", {})).toBe("お客様");
    expect(render("{{n|お客様}}", { n: null })).toBe("お客様");
    expect(render("[{{n|お客様}}]", { n: "" })).toBe("[]");
  });
  it("未指定の変数は既定で例外、strict:false なら空文字", () => {
    expect(() => render("{{x}}", {})).toThrow("x");
    expect(render("a{{x}}b", {}, { strict: false })).toBe("ab");
  });
  it("プロトタイプの値（constructor・__proto__）は変数として読まない", () => {
    expect(() => render("{{constructor}}", {})).toThrow(TemplateError);
    expect(render("{{__proto__.x|none}}", {})).toBe("none");
  });
  it("HTML メール: 差し込む値だけをエスケープする", () => {
    expect(
      render("<b>{{n}}</b>", { n: '<img onerror="x">&' }, { html: true }),
    ).toBe("<b>&lt;img onerror=&quot;x&quot;&gt;&amp;</b>");
    expect(escapeHtml(`a'b`)).toBe("a&#39;b");
  });
  it("変数の一覧と、足りない変数（既定値つきは除く）", () => {
    const t = "{{a}} {{b|x}} {{c.d}} {{a}}";
    expect(templateVariables(t)).toEqual(["a", "b", "c.d"]);
    expect(missingVariables(t, { a: 1 })).toEqual(["c.d"]);
  });
  it("言語の選択: ja-JP → ja → 既定の言語。どこにも無ければ例外", () => {
    expect(pickMessage(catalog, "welcome", "ja-JP").locale).toBe("ja");
    expect(pickMessage(catalog, "welcome", "fr").locale).toBe("en");
    expect(pickMessage(catalog, "only_en", "ja").locale).toBe("en");
    expect(() => pickMessage(catalog, "nope", "ja")).toThrow("nope");
  });
  it("複数形: 1 は _one、それ以外は _other（_one が無い言語は _other）", () => {
    expect(pickPlural(catalog, "items", 1, "en").template).toBe("1 item");
    expect(pickPlural(catalog, "items", 3, "en").template).toBe(
      "{{count}} items",
    );
    expect(pickPlural(catalog, "items", 1, "ja").template).toBe("{{count}} 件");
  });
  it("translate: 言語の選択と差し込みを一度に", () => {
    expect(
      translate(catalog, "welcome", { order: { id: "A1" } }, "ja-JP"),
    ).toBe("お客様、注文番号は A1 です");
    expect(
      translate(
        catalog,
        "welcome",
        { user: { name: "Taro" }, order: { id: "A1" } },
        "fr",
      ),
    ).toBe("Welcome Taro, order A1");
  });
});
