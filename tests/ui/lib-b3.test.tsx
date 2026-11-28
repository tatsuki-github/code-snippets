// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  RadarChart,
  radarPoint,
  radarPolygon,
} from "../../scripts/catalog/ui-library/RadarChart";
import {
  BubbleChart,
  ScatterChart,
  bubbleRadius,
  scatterTicks,
} from "../../scripts/catalog/ui-library/ScatterChart";
import {
  FunnelChart,
  formatRate,
  funnelRates,
} from "../../scripts/catalog/ui-library/FunnelChart";
import {
  Sparkline,
  sparkPath,
  sparkPoints,
  sparkTrend,
} from "../../scripts/catalog/ui-library/Sparkline";
import {
  BulletChart,
  GaugeChart,
  RadialBarChart,
  arcPath,
  bulletBand,
  gaugeAngle,
} from "../../scripts/catalog/ui-library/GaugeChart";
import {
  Treemap,
  WaffleChart,
  squarify,
  waffleCells,
} from "../../scripts/catalog/ui-library/Treemap";
import {
  SankeyChart,
  sankeyLayout,
} from "../../scripts/catalog/ui-library/SankeyChart";
import {
  PieChart,
  SunburstChart,
  nodeValue,
  pieAngles,
  sunburstArcs,
} from "../../scripts/catalog/ui-library/SunburstChart";
import {
  CandlestickChart,
  candleKind,
  priceRange,
} from "../../scripts/catalog/ui-library/CandlestickChart";
import {
  BarsList,
  barsListRows,
} from "../../scripts/catalog/ui-library/BarsList";
import {
  MatrixChart,
  colorScale,
  matrixDomain,
  textColorOn,
} from "../../scripts/catalog/ui-library/MatrixChart";
import {
  AreaChart,
  CompositeChart,
  smoothPath,
  stackSeries,
} from "../../scripts/catalog/ui-library/AreaChart";
import {
  AgendaView,
  DayView,
  WeekView,
  eventsForDay,
  groupByDay,
  layoutOverlaps,
  minutesOf,
  weekDates,
  type ScheduleEvent,
} from "../../scripts/catalog/ui-library/WeekSchedule";
import {
  ResourceSchedule,
  assignLanes,
  timePercent,
} from "../../scripts/catalog/ui-library/ResourceSchedule";
import {
  YearCalendar,
  countByDate,
  yearMonthGrid,
} from "../../scripts/catalog/ui-library/YearCalendar";
import {
  CodeDiff,
  diffLines,
  diffStats,
  foldRanges,
  splitRows,
} from "../../scripts/catalog/ui-library/CodeDiff";

const near = (a: number, b: number, eps = 1e-6) =>
  expect(Math.abs(a - b)).toBeLessThan(eps);

describe("RadarChart", () => {
  it("軸は 12 時から時計回り。値を正規化した多角形を作る", () => {
    const [x0, y0] = radarPoint(0, 4, 1, 100, 0, 0);
    near(x0, 0);
    near(y0, -100);
    const [x1, y1] = radarPoint(1, 4, 1, 100, 0, 0);
    near(x1, 100);
    near(y1, 0);
    expect(radarPolygon([5, 5, 5, 20], 10, 100, 0, 0)).toBe(
      "0,-50 50,0 0,50 -100,0",
    );
  });
  it("凡例で系列を隠し、←→ で軸ごとの値を出す", () => {
    render(
      <RadarChart
        title="評価"
        axes={["価格", "性能", "品質"]}
        series={[
          { name: "A", values: [1, 2, 3] },
          { name: "B", values: [3, 2, 1] },
        ]}
      />,
    );
    const svg = screen.getByRole("img", { name: /評価/ });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(screen.getByRole("status").textContent).toContain("価格");
    const legendA = screen.getByRole("button", { name: "A" });
    expect(legendA.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(legendA);
    expect(legendA.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("status").textContent).not.toContain("A");
    expect(screen.getByRole("table")).toBeTruthy();
  });
});

describe("ScatterChart / BubbleChart", () => {
  it("目盛りは切りのよい刻み。バブルの面積は z に比例", () => {
    expect(scatterTicks(0, 95)).toEqual([0, 20, 40, 60, 80, 100]);
    near(bubbleRadius(0, 0, 10, 4, 28), 4);
    near(bubbleRadius(10, 0, 10, 4, 28), 28);
    near(bubbleRadius(5, 0, 10, 4, 28), 20);
    expect(bubbleRadius(3, 2, 2, 4, 28)).toBe(16);
  });
  it("←→ で点を選ぶと値を出す", () => {
    render(
      <ScatterChart
        title="散布"
        xLabel="身長"
        yLabel="体重"
        series={[
          {
            name: "S",
            points: [
              { x: 160, y: 50 },
              { x: 170, y: 60 },
            ],
          },
        ]}
      />,
    );
    const svg = screen.getByRole("img", { name: /散布/ });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(screen.getByRole("status").textContent).toContain("160");
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(screen.getByRole("status").textContent).toContain("170");
    fireEvent.keyDown(svg, { key: "Escape" });
    expect(screen.queryByRole("status")).toBeNull();
  });
  it("バブルは z の値もツールチップに出す", () => {
    render(
      <BubbleChart
        title="泡"
        zLabel="店舗数"
        series={[{ name: "S", points: [{ x: 1, y: 2, z: 7, label: "北" }] }]}
      />,
    );
    fireEvent.keyDown(screen.getByRole("img", { name: /泡/ }), {
      key: "ArrowRight",
    });
    expect(screen.getByRole("status").textContent).toContain("店舗数: 7");
  });
});

describe("FunnelChart", () => {
  it("最初の段と前の段に対する通過率", () => {
    const r = funnelRates([1000, 400, 100]);
    expect(r.map((x) => x.ofFirst)).toEqual([1, 0.4, 0.1]);
    expect(r.map((x) => x.ofPrev)).toEqual([1, 0.4, 0.25]);
    expect(funnelRates([0, 0])[1]).toEqual({ value: 0, ofFirst: 0, ofPrev: 0 });
    expect(formatRate(0.25)).toBe("25%");
  });
  it("↑↓ で段を選ぶと読み上げ用の文が変わる", () => {
    render(
      <FunnelChart
        title="流れ"
        stages={[
          { label: "訪問", value: 100 },
          { label: "登録", value: 20 },
        ]}
      />,
    );
    const svg = screen.getByRole("img", { name: /流れ/ });
    fireEvent.keyDown(svg, { key: "ArrowDown" });
    expect(screen.getByRole("status").textContent).toContain("訪問");
    fireEvent.keyDown(svg, { key: "ArrowDown" });
    expect(screen.getByRole("status").textContent).toContain("前の段から 20%");
  });
});

describe("Sparkline", () => {
  it("増減の判定と座標・欠損での区切り", () => {
    expect(sparkTrend([1, 2, 3])).toBe("up");
    expect(sparkTrend([3, null, 1])).toBe("down");
    expect(sparkTrend([2, 2])).toBe("flat");
    expect(sparkTrend([5])).toBe("flat");
    expect(sparkPoints([0, 10], 100, 20, 0)).toEqual([
      [0, 20],
      [100, 0],
    ]);
    const { line } = sparkPath(sparkPoints([1, 2, null, 3, 4], 40, 10, 0), 10);
    expect(line.match(/M/g)).toHaveLength(2);
  });
  it("増減で色を変え、aria-label で内容を伝える", () => {
    render(
      <Sparkline
        label="売上"
        data={[1, 3, 2, 5]}
        trendColors={{ up: "#00ff00", down: "#ff0000" }}
        fill
      />,
    );
    const svg = screen.getByRole("img", { name: /売上: 最新 5/ });
    expect(svg.getAttribute("data-trend")).toBe("up");
    expect(svg.getAttribute("aria-label")).toContain("増加");
    expect(svg.querySelector("path[stroke='#00ff00']")).toBeTruthy();
    expect(svg.querySelector("linearGradient")).toBeTruthy();
  });
});

describe("GaugeChart / RadialBarChart / BulletChart", () => {
  it("角度・弧・評価帯の計算", () => {
    expect(gaugeAngle(50, 0, 100)).toBe(0);
    expect(gaugeAngle(-10, 0, 100)).toBe(-90);
    expect(gaugeAngle(150, 0, 100)).toBe(90);
    expect(arcPath(0, 0, 10, -90, 90)).toBe("M-10 0A10 10 0 0 1 10 0");
    const ranges = [
      { to: 50, label: "低" },
      { to: 80, label: "中" },
      { to: 100, label: "高" },
    ];
    expect(bulletBand(70, ranges)).toBe(1);
    expect(bulletBand(120, ranges)).toBe(2);
  });
  it("値・目標・評価を aria-label で伝える", () => {
    render(
      <>
        <GaugeChart label="CPU" value={68} />
        <RadialBarChart
          title="達成度"
          data={[{ label: "契約", value: 80, max: 100 }]}
        />
        <BulletChart
          label="売上"
          value={70}
          target={80}
          ranges={[
            { to: 50, label: "不足" },
            { to: 100, label: "良好" },
          ]}
        />
      </>,
    );
    expect(screen.getByRole("img", { name: /CPU: 68/ })).toBeTruthy();
    expect(screen.getByRole("img", { name: /達成度.*契約 80/ })).toBeTruthy();
    expect(
      screen.getByRole("img", {
        name: /売上: 70（目標 80、達成率 88%）、評価 良好/,
      }),
    ).toBeTruthy();
    fireEvent.focus(screen.getByRole("button", { name: /契約/ }));
    expect(screen.getByRole("img", { name: /達成度/ }).textContent).toContain(
      "80",
    );
  });
});

describe("Treemap / WaffleChart", () => {
  it("squarify は面積が値に比例し、枠からはみ出さない", () => {
    const values = [6, 6, 4, 3, 2, 2, 1, 0];
    const rects = squarify(values, 0, 0, 6, 4);
    expect(rects).toHaveLength(values.length);
    rects.forEach((r, i) => {
      near(r.w * r.h, values[i], 1e-9);
      expect(r.x).toBeGreaterThanOrEqual(-1e-9);
      expect(r.y).toBeGreaterThanOrEqual(-1e-9);
      expect(r.x + r.w).toBeLessThanOrEqual(6 + 1e-9);
      expect(r.y + r.h).toBeLessThanOrEqual(4 + 1e-9);
    });
    expect(rects[7].w).toBe(0);
  });
  it("waffleCells は最大剰余法で升目の合計をそろえる", () => {
    expect(waffleCells([1, 1, 1], 10)).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2, 2]);
    expect(waffleCells([46, 21, 18, 15])).toHaveLength(100);
    expect(waffleCells([0, 0], 4)).toEqual([-1, -1, -1, -1]);
  });
  it("Treemap は ←→ で項目を選び、Waffle は凡例に割合を出す", () => {
    render(
      <>
        <Treemap
          title="予算"
          data={[
            { label: "開発", value: 3 },
            { label: "営業", value: 1 },
          ]}
        />
        <WaffleChart
          title="手段"
          data={[
            { label: "電車", value: 3 },
            { label: "徒歩", value: 1 },
          ]}
        />
      </>,
    );
    fireEvent.keyDown(screen.getByRole("img", { name: /予算/ }), {
      key: "ArrowRight",
    });
    expect(screen.getByRole("status").textContent).toContain("75%");
    expect(screen.getByRole("button", { name: /徒歩/ }).textContent).toContain(
      "25%",
    );
  });
});

describe("SankeyChart", () => {
  const nodes = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const links = [
    { source: "a", target: "b", value: 10 },
    { source: "b", target: "c", value: 6 },
    { source: "a", target: "c", value: 4 },
    { source: "a", target: "zz", value: 5 },
  ];
  it("列を最長の深さで決め、太さを流量に比例させる", () => {
    const l = sankeyLayout(nodes, links, {
      width: 300,
      height: 140,
      nodePadding: 0,
    });
    expect(l.columns).toBe(3);
    expect(l.nodes.map((n) => n.column)).toEqual([0, 1, 2]);
    expect(l.nodes.map((n) => n.value)).toEqual([14, 10, 10]);
    near(l.nodes[0].h, 140);
    expect(l.links).toHaveLength(3);
    const ab = l.links.find((x) => x.target === 1)!;
    const ac = l.links.find((x) => x.source === 0 && x.target === 2)!;
    near(ab.width / ac.width, 2.5);
    // 出発側は相手の上下順に積む
    expect(Math.min(ab.sy, ac.sy)).toBe(l.nodes[0].y);
    near(ab.width + ac.width, l.nodes[0].h);
  });
  it("←→ でリンクを選ぶと「元 → 先: 値」を出す", () => {
    render(
      <SankeyChart
        title="流れ"
        nodes={[
          { id: "a", label: "検索" },
          { id: "b", label: "登録" },
        ]}
        links={[{ source: "a", target: "b", value: 12 }]}
      />,
    );
    fireEvent.keyDown(screen.getByRole("img", { name: /流れ/ }), {
      key: "ArrowRight",
    });
    expect(screen.getByRole("status").textContent).toBe("検索 → 登録: 12");
  });
});

describe("SunburstChart / PieChart", () => {
  it("親の角度を子の値で按分する", () => {
    expect(
      nodeValue({
        label: "x",
        children: [
          { label: "a", value: 2 },
          { label: "b", value: 3 },
        ],
      }),
    ).toBe(5);
    const arcs = sunburstArcs([
      {
        label: "A",
        children: [
          { label: "a1", value: 1 },
          { label: "a2", value: 3 },
        ],
      },
      { label: "B", value: 4 },
    ]);
    expect(arcs.map((a) => a.path.join("/"))).toEqual([
      "A",
      "A/a1",
      "A/a2",
      "B",
    ]);
    expect(arcs.map((a) => a.depth)).toEqual([0, 1, 1, 0]);
    near(arcs[0].end, Math.PI);
    near(arcs[1].end, Math.PI / 4);
    near(arcs[3].start, Math.PI);
    expect(arcs[2].root).toBe(0);
    const p = pieAngles([1, 3, -2]);
    expect(p.map((x) => x.ratio)).toEqual([0.25, 0.75, 0]);
  });
  it("←→ で扇形を選ぶと経路と割合を出す。円グラフは割合を伝える", () => {
    render(
      <>
        <SunburstChart
          title="内訳"
          data={[
            {
              label: "食品",
              children: [
                { label: "生鮮", value: 1 },
                { label: "飲料", value: 1 },
              ],
            },
            { label: "衣料", value: 2 },
          ]}
        />
        <PieChart
          title="端末"
          slices={[
            { label: "スマホ", value: 1 },
            { label: "PC", value: 3 },
          ]}
        />
      </>,
    );
    const svg = screen.getByRole("img", { name: /内訳/ });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(screen.getByRole("status").textContent).toContain("食品 / 生鮮");
    expect(screen.getByRole("status").textContent).toContain("25%");
    expect(
      screen.getByRole("img", { name: /端末.*スマホ 25%.*PC 75%/ }),
    ).toBeTruthy();
  });
});

describe("CandlestickChart", () => {
  const data = [
    { date: "1日", open: 100, high: 120, low: 90, close: 110 },
    { date: "2日", open: 110, high: 115, low: 80, close: 85 },
  ];
  it("陽線・陰線と価格の範囲", () => {
    expect(candleKind(data[0])).toBe("up");
    expect(candleKind(data[1])).toBe("down");
    expect(priceRange(data)).toEqual([80, 120]);
  });
  it("←→ で足を選ぶと 4 本値と前日比を出す", () => {
    const { container } = render(<CandlestickChart title="株価" data={data} />);
    expect(container.querySelectorAll("[data-kind='up']")).toHaveLength(1);
    const svg = screen.getByRole("img", { name: /株価/ });
    fireEvent.keyDown(svg, { key: "End" });
    const s = screen.getByRole("status").textContent ?? "";
    expect(s).toContain("陰線");
    expect(s).toContain("始値110");
    expect(s).toContain("前日比−25");
  });
});

describe("BarsList", () => {
  it("大きい順に並べ、最大比と合計比を出す", () => {
    const rows = barsListRows([
      { name: "a", value: 1 },
      { name: "b", value: 3 },
    ]);
    expect(rows.map((r) => r.name)).toEqual(["b", "a"]);
    expect(rows[1].ratio).toBeCloseTo(1 / 3);
    expect(rows[1].share).toBe(0.25);
    expect(
      barsListRows(
        [
          { name: "a", value: 1 },
          { name: "b", value: 3 },
        ],
        "none",
      )[0].name,
    ).toBe("a");
  });
  it("limit を超える分は「すべて表示」で開き、行を押せる", async () => {
    const onItemClick = vi.fn();
    render(
      <BarsList
        label="参照元"
        limit={1}
        onItemClick={onItemClick}
        data={[
          { name: "検索", value: 10 },
          { name: "SNS", value: 5 },
        ]}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    const more = screen.getByRole("button", { name: "すべて表示（2 件）" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(more);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: /SNS/ }));
    expect(onItemClick).toHaveBeenCalledWith(
      expect.objectContaining({ name: "SNS" }),
    );
  });
});

describe("MatrixChart", () => {
  it("色の補間・文字色・範囲", () => {
    expect(colorScale(["#000000", "#ffffff"], 0.5)).toBe("#808080");
    expect(colorScale(["#000000", "#ff0000", "#ffffff"], 0.5)).toBe("#ff0000");
    expect(colorScale(["#000000", "#ffffff"], 2)).toBe("#ffffff");
    expect(textColorOn("#ffffff")).toBe("#0f172a");
    expect(textColorOn("#000000")).toBe("#ffffff");
    expect(
      matrixDomain([
        [1, null],
        [5, 3],
      ]),
    ).toEqual([1, 5]);
    expect(matrixDomain([[null]])).toEqual([0, 1]);
  });
  it("矢印キーで升目を選ぶ", () => {
    render(
      <MatrixChart
        title="件数"
        rows={["月", "火"]}
        cols={["朝", "夜"]}
        values={[
          [1, 2],
          [3, null],
        ]}
      />,
    );
    const svg = screen.getByRole("img", { name: /件数/ });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(screen.getByRole("status").textContent).toBe("月 × 朝: 1");
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    fireEvent.keyDown(svg, { key: "ArrowDown" });
    expect(screen.getByRole("status").textContent).toBe("火 × 夜: データなし");
  });
});

describe("AreaChart / CompositeChart", () => {
  it("積み上げ・100% 積み上げ・重ね", () => {
    expect(
      stackSeries(
        [
          [1, 2],
          [3, null],
        ],
        "stacked",
      ),
    ).toEqual([
      [
        [0, 1],
        [0, 2],
      ],
      [
        [1, 4],
        [2, 2],
      ],
    ]);
    expect(
      stackSeries(
        [
          [1, 1],
          [1, 3],
        ],
        "percent",
      ),
    ).toEqual([
      [
        [0, 50],
        [0, 25],
      ],
      [
        [50, 100],
        [25, 100],
      ],
    ]);
    expect(stackSeries([[1, null]], "default")).toEqual([[[0, 1], null]]);
    expect(
      smoothPath([
        [0, 0],
        [10, 10],
      ]),
    ).toBe("M0 0L10 10");
    expect(
      smoothPath(
        [
          [0, 0],
          [10, 10],
        ],
        true,
      ),
    ).toMatch(/^M0 0C/);
  });
  it("←→ で全系列の値を出し、凡例で隠せる", () => {
    render(
      <>
        <AreaChart
          title="契約"
          labels={["4月", "5月"]}
          type="percent"
          series={[
            { name: "A", values: [1, 1] },
            { name: "B", values: [1, 3] },
          ]}
        />
        <CompositeChart
          title="複合"
          labels={["4月", "5月"]}
          series={[
            { name: "来店", type: "bar", values: [4, 5] },
            { name: "目標", type: "line", values: [5, 5] },
          ]}
        />
      </>,
    );
    fireEvent.keyDown(screen.getByRole("img", { name: /契約/ }), {
      key: "ArrowRight",
    });
    expect(screen.getByRole("status").textContent).toContain("50%");
    const b = screen.getByRole("button", { name: "目標" });
    fireEvent.click(b);
    expect(b.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("WeekSchedule", () => {
  const events: ScheduleEvent[] = [
    {
      id: "1",
      title: "設計レビュー",
      start: "2026-11-24T10:00",
      end: "2026-11-24T12:00",
      location: "会議室 A",
    },
    {
      id: "2",
      title: "1on1",
      start: "2026-11-24T11:00",
      end: "2026-11-24T11:30",
    },
    {
      id: "3",
      title: "出張",
      start: "2026-11-26T13:00",
      end: "2026-11-27T12:00",
    },
  ];
  it("時刻・週・重なりの列分け・日またぎ", () => {
    expect(minutesOf("2026-11-24T10:30")).toBe(630);
    expect(minutesOf("09:05")).toBe(545);
    expect(weekDates("2026-11-26", 1)[0]).toBe("2026-11-23");
    expect(weekDates("2026-11-26", 0)[0]).toBe("2026-11-22");
    const placed = layoutOverlaps([
      { id: "A", start: 0, end: 60 },
      { id: "B", start: 30, end: 90 },
      { id: "C", start: 60, end: 120 },
      { id: "D", start: 200, end: 210 },
    ]);
    const by = Object.fromEntries(
      placed.map((p) => [p.item.id, [p.col, p.cols]]),
    );
    expect(by).toEqual({ A: [0, 2], B: [1, 2], C: [0, 2], D: [0, 1] });
    expect(
      eventsForDay("2026-11-26", events).map((x) => [x.start, x.end]),
    ).toEqual([[780, 1440]]);
    expect(
      eventsForDay("2026-11-27", events).map((x) => [x.start, x.end]),
    ).toEqual([[0, 720]]);
    expect(
      groupByDay(events).map((g) => [g.date, g.events.map((e) => e.id)]),
    ).toEqual([
      ["2026-11-24", ["1", "2"]],
      ["2026-11-26", ["3"]],
    ]);
  });
  it("DayView は予定をボタンで出し、現在時刻の線と日の移動がある", async () => {
    const onEventClick = vi.fn();
    const { container } = render(
      <DayView
        events={events}
        date="2026-11-24"
        now="2026-11-24T11:40"
        onEventClick={onEventClick}
      />,
    );
    expect(container.querySelector("[data-now-line]")).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", {
        name: "10:00〜12:00 設計レビュー（会議室 A）",
      }),
    );
    expect(onEventClick).toHaveBeenCalledWith(events[0]);
    expect(
      screen.getByRole("group", { name: /11月24日（火）、予定 2 件/ }),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "次の日" }));
    expect(screen.getByRole("heading").textContent).toContain("11月25日");
    expect(container.querySelector("[data-now-line]")).toBeNull();
  });
  it("WeekView は 7 日、AgendaView は日ごとの一覧", () => {
    render(
      <>
        <WeekView events={events} date="2026-11-24" now="2026-11-24T09:00" />
        <AgendaView events={events} from="2026-11-24" days={7} />
      </>,
    );
    expect(
      screen.getAllByRole("group", { name: /2026|11月/ }).length,
    ).toBeGreaterThanOrEqual(7);
    expect(
      screen.getByRole("group", { name: /11月27日（金）、予定 1 件/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "11月26日（木）" }),
    ).toBeTruthy();
  });
});

describe("ResourceSchedule", () => {
  it("時間の割合と段分け", () => {
    expect(timePercent("13:30", 9, 18)).toBe(50);
    expect(timePercent("07:00", 9, 18)).toBe(0);
    expect(timePercent("20:00", 9, 18)).toBe(100);
    expect(
      assignLanes([
        { start: "09:00", end: "10:00" },
        { start: "09:30", end: "10:30" },
        { start: "10:00", end: "11:00" },
      ]),
    ).toEqual({ lanes: [0, 1, 0], count: 2 });
  });
  it("資源ごとの行・予定と空き枠のボタン", async () => {
    const onSlotClick = vi.fn();
    const onEventClick = vi.fn();
    const { container } = render(
      <ResourceSchedule
        resources={[{ id: "a", label: "会議室 A" }]}
        events={[
          {
            id: "1",
            resourceId: "a",
            title: "定例",
            start: "09:30",
            end: "10:30",
          },
        ]}
        now="12:00"
        onSlotClick={onSlotClick}
        onEventClick={onEventClick}
      />,
    );
    expect(
      screen.getByRole("group", { name: "会議室 A、予定 1 件" }),
    ).toBeTruthy();
    expect(container.querySelector("[data-now-line]")).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "会議室 A 09:30〜10:30 定例" }),
    );
    expect(onEventClick).toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "会議室 A 13:00 から予約" }),
    );
    expect(onSlotClick).toHaveBeenCalledWith(
      { id: "a", label: "会議室 A" },
      "13:00",
    );
  });
});

describe("YearCalendar", () => {
  it("月の 6 週 × 7 日と日付ごとの件数", () => {
    const g = yearMonthGrid(2026, 11, 0);
    expect(g).toHaveLength(42);
    expect(g[0]).toBe("2026-11-01");
    expect(g[29]).toBe("2026-11-30");
    expect(g[30]).toBeNull();
    expect(yearMonthGrid(2026, 11, 1)[6]).toBe("2026-11-01");
    expect(
      countByDate([
        { date: "2026-04-01" },
        { date: "2026-04-01" },
        { date: "2026-05-01" },
      ]),
    ).toEqual({ "2026-04-01": 2, "2026-05-01": 1 });
  });
  it("押すと選択し、矢印キーで日付と年を移る", () => {
    const onSelect = vi.fn();
    render(
      <YearCalendar
        year={2026}
        today="2026-12-28"
        events={[{ date: "2026-04-01" }]}
        holidays={{ "2026-11-03": "文化の日" }}
        onSelect={onSelect}
      />,
    );
    expect(screen.getAllByRole("table")).toHaveLength(12);
    const day = screen.getByRole("button", { name: "4月1日、予定 1 件" });
    fireEvent.click(day);
    expect(day.getAttribute("aria-pressed")).toBe("true");
    expect(onSelect).toHaveBeenCalledWith("2026-04-01");
    expect(
      screen.getByRole("button", { name: "11月3日 文化の日" }),
    ).toBeTruthy();
    const today = screen.getByRole("button", { name: "12月28日" });
    expect(today.getAttribute("aria-current")).toBe("date");
    fireEvent.keyDown(day, { key: "ArrowRight" });
    expect((document.activeElement as HTMLElement).dataset.date).toBe(
      "2026-04-02",
    );
    fireEvent.keyDown(document.activeElement as HTMLElement, {
      key: "PageDown",
    });
    expect((document.activeElement as HTMLElement).dataset.date).toBe(
      "2026-05-02",
    );
    fireEvent.click(today);
    fireEvent.keyDown(today, { key: "ArrowDown" });
    expect(screen.getByRole("heading").textContent).toBe("2027年");
    expect((document.activeElement as HTMLElement).dataset.date).toBe(
      "2027-01-04",
    );
  });
});

describe("CodeDiff", () => {
  it("LCS による行差分・並列の行・たたむ範囲", () => {
    const lines = diffLines("a\nb\nc", "a\nx\nc\nd");
    expect(lines).toEqual([
      { type: "same", text: "a", oldNo: 1, newNo: 1 },
      { type: "del", text: "b", oldNo: 2 },
      { type: "add", text: "x", newNo: 2 },
      { type: "same", text: "c", oldNo: 3, newNo: 3 },
      { type: "add", text: "d", newNo: 4 },
    ]);
    expect(diffStats(lines)).toEqual({ added: 2, removed: 1 });
    const rows = splitRows(lines);
    expect(rows).toHaveLength(4);
    expect(rows[1].left?.text).toBe("b");
    expect(rows[1].right?.text).toBe("x");
    expect(rows[3].left).toBeNull();
    expect(
      diffLines("a ", "a", { ignoreTrailingSpace: true }).map((l) => l.type),
    ).toEqual(["same"]);
    expect(diffLines("", "a")).toEqual([{ type: "add", text: "a", newNo: 1 }]);
    const changed = [
      false,
      false,
      false,
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ];
    expect(foldRanges(changed, 1)).toEqual([
      [0, 3],
      [6, 10],
    ]);
  });
  it("表示の切り替えと、たたんだ行の展開", async () => {
    const before = ["1", "2", "3", "4", "5", "6", "x"].join("\n");
    const after = ["1", "2", "3", "4", "5", "6", "y"].join("\n");
    render(<CodeDiff oldCode={before} newCode={after} context={1} />);
    expect(
      screen
        .getByRole("button", { name: "並べて表示" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    const unified = screen.getByRole("button", { name: "まとめて表示" });
    await userEvent.click(unified);
    expect(unified.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("削除:")).toBeTruthy();
    expect(screen.getByText("追加:")).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "変更のない 5 行を表示" }),
    );
    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /変更のない/ })).toBeNull();
  });
});
