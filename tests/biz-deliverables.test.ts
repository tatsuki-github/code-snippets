import { readFileSync } from "node:fs";
import { join } from "node:path";
import jsQrModule from "jsqr";
import { describe, expect, it } from "vitest";
import {
  CatalogService,
  LOW_CONFIDENCE_NOTE,
  search,
} from "../backend/src/catalog/service";
import { CatalogStore, projectRoot } from "../backend/src/catalog/store";
import { rankSnippets } from "../shared/search";
import { renderInvoice } from "../scripts/catalog/biz-library/invoiceHtml";
import { renderLandingPage } from "../scripts/catalog/biz-library/landingPage";
import {
  markdownToHtml,
  renderSlides,
} from "../scripts/catalog/biz-library/mdSlides";
import {
  capacityBytes,
  encodeQr,
  qrToSvg,
  type EccLevel,
  type QrCode,
} from "../scripts/catalog/biz-library/qrCode";
import {
  parseSchema,
  toMarkdownSpec,
  toMermaidEr,
} from "../scripts/catalog/biz-library/sqlToMermaid";
import { barChart } from "../scripts/catalog/biz-library/svgChart";
import {
  readXlsx,
  sheetToObjects,
} from "../scripts/catalog/biz-library/xlsxRead";
import {
  objectsToSheet,
  writeXlsx,
} from "../scripts/catalog/biz-library/xlsxWrite";

const jsQR = ((jsQrModule as unknown as { default?: unknown }).default ??
  jsQrModule) as (
  data: Uint8ClampedArray,
  width: number,
  height: number,
) => { data: string } | null;
const service = new CatalogService(
  new CatalogStore(join(projectRoot, "data/snippets")),
);
const snippets = await service.store.list();
const top = (query: string) => search(snippets, query, { limit: 3 });

describe("xlsxWrite → xlsxRead の読み戻し", () => {
  it("文字列・数値・真偽・日付・空セル・複数シートが同じ値で戻る", () => {
    const at = new Date("2026-03-31T15:30:00Z"); // 日本時間 2026-04-01 00:30
    const bytes = writeXlsx([
      {
        name: "受注 & <一覧>",
        rows: [
          ["番号", "取引先", "金額", "受注日", "済", "更新"],
          [
            "0012",
            "株式会社サンプル\n営業部",
            128000,
            { value: "2026-04-01", format: "date" },
            true,
            at,
          ],
          [
            "=1+1",
            ' 😀 & <b> "x" ',
            { value: -0.5, format: "percent" },
            null,
            false,
            { value: "2024-02-29T23:59:59", format: "datetime" },
          ],
          [],
          [null, null, 1e21],
        ],
      },
      { name: "空", header: false, rows: [] },
    ]);
    const [first, second] = readXlsx(bytes);
    expect(first).toEqual({
      name: "受注 & <一覧>",
      rows: [
        ["番号", "取引先", "金額", "受注日", "済", "更新"],
        [
          "0012",
          "株式会社サンプル\n営業部",
          128000,
          "2026-04-01",
          true,
          "2026-04-01T00:30:00",
        ],
        ["=1+1", ' 😀 & <b> "x" ', -0.5, null, false, "2024-02-29T23:59:59"],
        [],
        [null, null, 1e21],
      ],
    });
    expect(second).toEqual({ name: "空", rows: [] });
    expect(readXlsx(bytes, { dates: "serial" })[0]!.rows[1]![3]).toBe(46113);
  });

  it("objectsToSheet で作った表を sheetToObjects で戻せる（先頭の 0 が残る）", () => {
    const items = [
      { code: "00123", name: "りんご", price: 150 },
      { code: "00045", name: "みかん", price: 80 },
    ];
    const sheet = readXlsx(
      writeXlsx([
        objectsToSheet("商品", items, [
          { key: "code", label: "コード" },
          { key: "name", label: "品名" },
          { key: "price", label: "単価", format: "yen" },
        ]),
      ]),
    )[0]!;
    expect(sheetToObjects(sheet)).toEqual([
      { コード: "00123", 品名: "りんご", 単価: 150 },
      { コード: "00045", 品名: "みかん", 単価: 80 },
    ]);
  });

  it("1 万行でも読み戻せる", () => {
    const rows = Array.from({ length: 10_000 }, (_, i) => [
      `行${i}`,
      i,
      i % 2 === 0,
    ]);
    const back = readXlsx(writeXlsx([{ name: "big", header: false, rows }]))[0]!
      .rows;
    expect(back).toHaveLength(10_000);
    expect(back[9_999]).toEqual(["行9999", 9999, false]);
  });
});

describe("qrCode を独立したデコーダー（jsQR）で読み取る", () => {
  const decode = (qr: QrCode, scale = 4) => {
    const margin = 4,
      n = (qr.size + margin * 2) * scale;
    const pixels = new Uint8ClampedArray(n * n * 4).fill(255);
    qr.modules.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (!dark) return;
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) {
            const i =
              (((y + margin) * scale + dy) * n + (x + margin) * scale + dx) * 4;
            pixels[i] = pixels[i + 1] = pixels[i + 2] = 0;
          }
      }),
    );
    return jsQR(pixels, n, n)?.data;
  };
  const text = (length: number, seed: number) =>
    Array.from({ length }, (_, i) =>
      String.fromCharCode(33 + ((i * 7 + seed) % 90)),
    ).join("");

  it("日本語・URL・全マスク", () => {
    for (const value of [
      "https://example.com/reception/2026-0412?t=abc123&x=1",
      "熊本県熊本市中央区 受付票 №12 🎫",
      "a",
      "0123456789".repeat(20),
    ])
      expect(decode(encodeQr(value))).toBe(value);
    for (let mask = 0; mask < 8; mask++)
      expect(
        decode(encodeQr("マスクの確認 mask", { mask })),
        `mask ${mask}`,
      ).toBe("マスクの確認 mask");
  });

  it("型番 1〜40 × 誤り訂正 4 種を、容量いっぱいのデータで読み取れる", () => {
    for (let version = 1; version <= 40; version++)
      for (const ecc of ["L", "M", "Q", "H"] as EccLevel[]) {
        // jsQR は型番 23 の位置合わせパターンの座標表に誤り（78 が 74）があり、誤り訂正 L では読めない（ZXing では読めることを確認済み）
        if (version === 23 && ecc === "L") continue;
        const value = text(capacityBytes(version, ecc), version);
        const qr = encodeQr(value, {
          ecc,
          minVersion: version,
          maxVersion: version,
        });
        expect(qr.version).toBe(version);
        expect(decode(qr), `型番 ${version}-${ecc}`).toBe(value);
      }
  }, 120_000);

  it("SVG のマス目が元の配列と一致する", () => {
    const qr = encodeQr("svg");
    const cells = new Set<string>();
    for (const m of qrToSvg(qr, { margin: 0 }).matchAll(
      /M(\d+) (\d+)h(\d+)v1/g,
    ))
      for (let k = 0; k < Number(m[3]); k++)
        cells.add(`${Number(m[1]) + k},${m[2]}`);
    qr.modules.forEach((row, y) =>
      row.forEach((dark, x) => expect(cells.has(`${x},${y}`)).toBe(dark)),
    );
  });
});

describe("成果物の部品を組み合わせる", () => {
  it("SQL → ER 図とテーブル定義 → スライド、グラフと QR を載せた帳票・LP", () => {
    const schema = readFileSync(
      join(projectRoot, "scripts/catalog/scaffold-library/billing_schema.sql"),
      "utf8",
    );
    const tables = parseSchema(schema);
    expect(tables.length).toBeGreaterThanOrEqual(3);
    const er = toMermaidEr(tables);
    expect(
      er.split("\n").filter((l) => /--o[{|]/.test(l)).length,
    ).toBeGreaterThanOrEqual(2);
    for (const t of tables)
      for (const fk of t.foreignKeys)
        expect(
          fk.refColumns.length,
          `${t.name} → ${fk.refTable}`,
        ).toBeGreaterThan(0);
    const spec = toMarkdownSpec(tables);
    for (const t of tables) expect(spec).toContain(`## ${t.name}`);
    // 表の行は、どの行も列数がそろっている（定義書が崩れない）
    for (const block of spec.split("\n\n").filter((b) => b.startsWith("| # |")))
      expect(
        new Set(block.split("\n").map((l) => l.split(/(?<!\\)\|/).length)).size,
      ).toBe(1);
    const slides = renderSlides(
      `# 設計レビュー\n\n---\n\n## テーブル\n\n${tables.map((t) => `- ${t.name}（${t.columns.length} 列）`).join("\n")}`,
    );
    expect(slides.match(/<section /g)).toHaveLength(2);
    expect(markdownToHtml(spec)).toContain("<table>");
    const chart = barChart({
      categories: tables.map((t) => t.name),
      series: [{ name: "列数", values: tables.map((t) => t.columns.length) }],
    });
    expect(chart.match(/<rect [^>]*><title>/g)).toHaveLength(tables.length);
  });

  it("他の案件用スキーマ（rbac・監査ログ）も読める", () => {
    for (const file of ["rbac_schema.sql", "audit_log.sql"]) {
      const tables = parseSchema(
        readFileSync(
          join(projectRoot, "scripts/catalog/scaffold-library", file),
          "utf8",
        ),
      );
      expect(tables.length, file).toBeGreaterThan(0);
      for (const t of tables) {
        expect(t.columns.length, `${file} ${t.name}`).toBeGreaterThan(0);
        for (const c of t.columns)
          expect(c.type, `${file} ${t.name}.${c.name}`).not.toBe("unknown");
      }
      expect(toMermaidEr(tables).startsWith("erDiagram")).toBe(true);
    }
  });

  it("請求書の合計は jpTax の集計と一致し、LP と同じく script を含まない", () => {
    const { html, summary } = renderInvoice({
      number: "A-1",
      issueDate: "2026-04-30",
      seller: { name: "売り手", registrationNumber: "T1234567890123" },
      buyer: { name: "買い手" },
      items: [
        { description: "a", quantity: 3, unitPrice: 333, rate: 10 },
        { description: "b", quantity: 1, unitPrice: 105, rate: 8 },
      ],
    });
    expect(summary).toEqual({
      byRate: [
        { rate: 10, subtotal: 999, tax: 99, total: 1098 },
        { rate: 8, subtotal: 105, tax: 8, total: 113 },
      ],
      subtotal: 1104,
      tax: 107,
      total: 1211,
    });
    expect(html).not.toContain("<script");
    expect(
      renderLandingPage({
        title: "t",
        description: "d",
        brand: "b",
        hero: { heading: "h", cta: { label: "c", href: "#x" } },
      }),
    ).not.toContain("<script");
  });
});

describe("文書テンプレート（提案書・要件定義書・基本設計書・テスト計画書・運用手順書）", () => {
  const read = (f: string) =>
    readFileSync(
      join(projectRoot, "scripts/catalog/scaffold-library", f),
      "utf8",
    );
  const files = [
    "proposal-template.md",
    "requirements-spec-template.md",
    "basic-design-template.md",
    "test-plan-template.md",
    "operations-runbook-template.md",
  ] as const;

  it("章番号が 1 から連続し、必要な章がある", () => {
    const required: Record<(typeof files)[number], string[]> = {
      "proposal-template.md": [
        "現状と課題",
        "成功の基準",
        "対象外",
        "費用",
        "リスク",
        "次の一歩",
      ],
      "requirements-spec-template.md": [
        "機能要件",
        "非機能要件",
        "受入基準",
        "未決事項",
        "外部連携",
        "データ",
      ],
      "basic-design-template.md": [
        "システム構成",
        "画面",
        "データ",
        "API",
        "権限",
        "例外",
        "セキュリティ",
        "運用・監視",
      ],
      "test-plan-template.md": [
        "開始・終了の基準",
        "テスト項目",
        "不具合の扱い",
        "環境とデータ",
        "期待結果",
      ],
      "operations-runbook-template.md": [
        "連絡先",
        "定常作業",
        "切り戻し",
        "監視とアラート",
        "障害対応",
        "バックアップと復元",
      ],
    };
    for (const f of files) {
      const t = read(f);
      const numbers = [...t.matchAll(/^## (\d+)\. /gm)].map((m) =>
        Number(m[1]),
      );
      expect(numbers.length, f).toBeGreaterThanOrEqual(7);
      expect(numbers, f).toEqual(numbers.map((_, i) => i + 1));
      for (const word of required[f])
        expect(t, `${f}: ${word}`).toContain(word);
      expect(t.match(/^# /gm), f).toHaveLength(1);
      expect(t, f).toContain("> 使い方:");
    }
  });

  it("表の列数がそろい、コードブロック・チェックボックス・置き換え箇所の形式が崩れていない", () => {
    for (const f of [
      ...files,
      ...files.map((x) => x.replace(".md", ".example.md")),
    ]) {
      const lines = read(f).split("\n");
      let inFence = false,
        columns = 0;
      lines.forEach((line, i) => {
        if (/^```/.test(line)) {
          inFence = !inFence;
          columns = 0;
          return;
        }
        if (inFence) return;
        if (/^\|/.test(line)) {
          const n = line.replace(/`[^`]*`/g, "").split("|").length;
          if (columns === 0) {
            columns = n;
            expect(lines[i + 1], `${f}:${i + 1} 区切り行`).toMatch(
              /^\|(?:\s*:?-{3,}:?\s*\|)+$/,
            );
          }
          expect(n, `${f}:${i + 1} 列数`).toBe(columns);
          expect(line.endsWith("|"), `${f}:${i + 1}`).toBe(true);
        } else columns = 0;
        if (/^\s*- \[/.test(line))
          expect(line, `${f}:${i + 1}`).toMatch(/^\s*- \[ \] \S/);
        expect(
          (line.match(/〔/g) ?? []).length,
          `${f}:${i + 1} 〔〕の対応`,
        ).toBe((line.match(/〕/g) ?? []).length);
      });
      expect(inFence, `${f} の閉じていないコードブロック`).toBe(false);
      expect(read(f), f).not.toMatch(
        /sk_live_|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|xox[bp]-[0-9a-z-]{10,}|ghp_[A-Za-z0-9]{20,}|password\s*[:=]\s*\S/i,
      );
      expect(read(f).endsWith("\n"), f).toBe(true);
    }
  });

  it("要件定義書の ID をテスト計画書が引用し、基本設計書の Mermaid が種類つきで書かれている", () => {
    const ids = new Set(
      [
        ...read("requirements-spec-template.md").matchAll(
          /\b(?:FR|NFR)-\d{3}\b/g,
        ),
      ].map((m) => m[0]),
    );
    expect(ids.size).toBeGreaterThanOrEqual(8);
    for (const m of read("test-plan-template.md").matchAll(
      /\b(?:FR|NFR)-\d{3}\b/g,
    ))
      expect(ids.has(m[0]), m[0]).toBe(true);
    const blocks = [
      ...read("basic-design-template.md").matchAll(
        /```mermaid\n([\s\S]*?)```/g,
      ),
    ].map((m) => m[1]!.split("\n")[0]!.trim());
    expect(blocks).toEqual(["flowchart LR", "erDiagram"]);
    // 説明の中で案内している他のテンプレート・部品が、カタログに実在する
    const names = new Set(
      snippets.flatMap((s) =>
        s.files.map((f) => f.name.replace(/\.(ts|md)$/, "")),
      ),
    );
    for (const f of files)
      for (const m of read(f.replace(".md", ".example.md")).matchAll(
        /\b([a-z]+(?:-[a-z]+)+-(?:template|checklist|sheet))\.md|\b(sqlToMermaid|mdSlides)\b/g,
      ))
        expect(names.has((m[1] ?? m[2])!), `${f}: ${m[0]}`).toBe(true);
  });
});

describe("成果物の依頼文から部品が見つかる", () => {
  const cases: [string, string][] = [
    ["Excelの帳票を出力したい", "xlsxWrite.ts"],
    ["エクセル出力", "xlsxWrite.ts"],
    ["PDFの請求書を出力したい", "invoiceHtml.ts"],
    ["見積書を作る", "invoiceHtml.ts"],
    ["営業資料のスライドを作りたい", "mdSlides.ts"],
    ["markdown を HTML に変換", "markdown.ts"], // 専用の Markdown → HTML（以前は mdSlides が先頭）
    ["ランディングページを作る", "landingPage.ts"],
    ["LP制作", "landingPage.ts"],
    ["CLIツールを作りたい", "cliArgs.ts"],
    ["コマンドライン 引数", "cliArgs.ts"],
    ["ダッシュボードにグラフを表示", "svgChart.ts"],
    ["円グラフ", "svgChart.ts"],
    ["QRコード", "qrCode.ts"],
    ["ER図 設計書", "sqlToMermaid.ts"],
    ["テーブル定義書", "sqlToMermaid.ts"],
    ["提案書", "proposal-template.md"],
    ["要件定義書", "requirements-spec-template.md"],
    ["基本設計書", "basic-design-template.md"],
    ["テスト計画書", "test-plan-template.md"],
    ["運用手順書", "operations-runbook-template.md"],
    ["障害対応手順", "operations-runbook-template.md"],
  ];
  it.each(cases)("%s → %s", (query, file) => {
    const [first] = top(query);
    expect(snippets.find((s) => s.id === first!.id)!.files[0]!.name).toBe(file);
    expect(first!.match.confidence).not.toBe("low");
    expect(first!.readiness).toBe("ready");
  });

  it("同梱テストを持ち、型検査と単体テストの検証記録がある", () => {
    for (const name of [
      "xlsxWrite",
      "svgChart",
      "qrCode",
      "cliArgs",
      "invoiceHtml",
      "mdSlides",
      "sqlToMermaid",
      "landingPage",
    ]) {
      const s = snippets.find((x) => x.files[0]!.name === `${name}.ts`)!;
      expect(
        s.files.some((f) => f.role === "test" && f.name === `${name}.test.ts`),
        name,
      ).toBe(true);
      expect(s.tags, name).toContain("成果物・出力");
      const [hit] = search(snippets, name, {
        verifiedOnly: true,
        hasTests: true,
      });
      expect(hit?.id, name).toBe(s.id);
      expect(hit!.freshness.kinds, name).toEqual(
        expect.arrayContaining(["typecheck", "unit"]),
      );
    }
  });
});

describe("検索の精度: 短い英数字と確からしさ", () => {
  it("3 文字以下の英数字は単語としてだけ一致する", () => {
    const titles = (query: string) =>
      rankSnippets(snippets, query).map((e) => e.snippet.title);
    expect(titles("er").some((t) => t.includes("useForm"))).toBe(false);
    expect(titles("qr").every((t) => !t.includes("FASTQ"))).toBe(true);
    // cli は client / click には一致しない
    const cli = rankSnippets(snippets, "cli");
    expect(cli.length).toBeGreaterThan(0);
    for (const e of cli) {
      const text = [
        e.snippet.title,
        e.snippet.description,
        e.snippet.reuse.purpose,
        ...e.snippet.reuse.aliases,
        ...e.snippet.tags,
        ...e.snippet.reuse.useCases,
        ...e.snippet.reuse.limitations,
        ...e.snippet.reuse.exports.map((x) => x.name),
        ...e.snippet.files
          .filter((f) => f.role === "implementation")
          .map((f) => f.code),
      ]
        .join("\n")
        .normalize("NFKC")
        .toLowerCase();
      expect(/(?<![a-z0-9])cli(?![a-z0-9])/.test(text), e.snippet.title).toBe(
        true,
      );
    }
    // 既存の短い語は引き続き見つかる
    for (const q of ["jwt", "s3", "csv", "sse", "rag", "pin"])
      expect(rankSnippets(snippets, q).length, q).toBeGreaterThan(0);
    expect(titles("s3")[0]).toContain("S3");
    // 4 文字以上は従来どおり部分一致
    expect(titles("webhook").length).toBeGreaterThan(10);
  });

  it("確からしさ: 名前に当たれば high、該当する部品がない依頼は low と注意書き", () => {
    expect(top("JWT の署名と検証（HS256）")[0]!.match).toMatchObject({
      confidence: "high",
    });
    expect(top("jwt")[0]!.match).toEqual({
      mode: "all",
      confidence: "high",
      matchedTerms: 1,
      totalTerms: 1,
    });
    expect(top("")[0]!.match).toMatchObject({
      mode: "filter",
      confidence: "high",
    });
    for (const query of [
      "Kubernetes Operator の開発",
      "Ansible のプレイブック",
      "ブロックチェーンのスマートコントラクト",
    ]) {
      const results = top(query);
      for (const r of results)
        expect(r.match, `${query}: ${r.title}`).toMatchObject({
          confidence: "low",
          note: LOW_CONFIDENCE_NOTE,
        });
    }
    // Terraform のクラウド部品を追加したので、「Terraform AWS」は該当あり（low ではない）
    expect(top("Terraform AWS")[0]!.match.confidence).not.toBe("low");
    // 製品名（英数字の語）が一致していなければ、一般的な語が当たっていても low
    expect(
      top("Kubernetes の機能を拡張").every(
        (r) =>
          r.match.confidence === "low" ||
          /kubernetes/i.test(r.title + r.purpose + r.tags.join(" ")),
      ),
    ).toBe(true);
    // 2 語のうち 1 語が説明文に出てくるだけの部品は high にしない
    const slack = top("Slack bot");
    expect(
      slack.find((r) => r.title.startsWith("LINE Bot"))?.match.confidence ??
        "medium",
    ).toBe("medium");
    for (const r of top("請求書"))
      if (r.match.confidence !== "low")
        expect(r.match).not.toHaveProperty("note");
  });

  it("MCP と同じ入口（service.search）でも confidence が返る", async () => {
    const [first] = await service.search("QRコード", { limit: 1 });
    expect(first).toMatchObject({
      title: expect.stringContaining("QR コード"),
      match: { mode: "all", confidence: "high" },
    });
  });
});
