// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { centerOn, fitView, forceLayout, neighborsOf, pathPairs, seededRandom, shortestPath, zoomAt } from "../../scripts/catalog/ui-library/graphLayout";
import { edgeGeometry, edgeOffsets, KnowledgeGraph, nodeRadius, resolveTypeStyles, shapePath, type GraphEdge, type GraphNode } from "../../scripts/catalog/ui-library/KnowledgeGraph";
import { countByType, GraphLegend, soloHidden, toggleHidden, type LegendItem } from "../../scripts/catalog/ui-library/GraphLegend";
import { formatProperty, groupRelations, NodeDetailPanel, safeHref } from "../../scripts/catalog/ui-library/NodeDetailPanel";
import { GraphSearch, normalizeJa, searchNodes } from "../../scripts/catalog/ui-library/GraphSearch";
import { KnowledgeGraphExplorer } from "../../scripts/catalog/ui-library/KnowledgeGraphExplorer";

const nodes: GraphNode[] = [
  { id: "a", label: "佐藤", type: "人" },
  { id: "b", label: "検索基盤", type: "案件" },
  { id: "c", label: "Neo4j", type: "技術" },
  { id: "d", label: "設計書", type: "文書" },
  { id: "e", label: "孤立した文書", type: "文書" },
];
const edges: GraphEdge[] = [
  { source: "a", target: "b", label: "担当" },
  { source: "b", target: "c", label: "採用" },
  { source: "b", target: "d", label: "成果物" },
  { source: "d", target: "c", label: "言及" },
];
const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);

describe("graphLayout", () => {
  it("種つき乱数は同じ種で同じ列", () => {
    const r1 = seededRandom(42);
    const r2 = seededRandom(42);
    const a = [r1(), r1(), r1()];
    expect([r2(), r2(), r2()]).toEqual(a);
    expect(a.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(seededRandom(43)()).not.toBe(a[0]);
  });
  it("同じ入力・同じ種なら同じ配置。種を変えると変わる。座標はすべて有限", () => {
    const p1 = forceLayout(nodes, edges, { seed: 1 });
    expect(forceLayout(nodes, edges, { seed: 1 })).toEqual(p1);
    expect(forceLayout(nodes, edges, { seed: 2 })).not.toEqual(p1);
    expect(Object.values(p1).every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    expect(forceLayout([], [])).toEqual({});
  });
  it("つながったノードは近く、ノード同士は重ならない", () => {
    const p = forceLayout(nodes, edges);
    expect(dist(p.a, p.b)).toBeLessThan(dist(p.a, p.e));
    const ids = Object.keys(p);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) expect(dist(p[ids[i]], p[ids[j]])).toBeGreaterThan(15);
  });
  it("fixed のノードは動かず、initial の位置から続けられる", () => {
    const p = forceLayout([{ id: "a", fixed: { x: 500, y: -500 } }, { id: "b" }], [{ source: "a", target: "b" }]);
    expect(p.a).toEqual({ x: 500, y: -500 });
    const again = forceLayout([{ id: "x" }, { id: "y" }], [], { initial: { x: { x: 10, y: 0 }, y: { x: -10, y: 0 } }, iterations: 0 });
    expect(again).toEqual({ x: { x: 10, y: 0 }, y: { x: -10, y: 0 } });
  });
  it("同じ位置に重なった点も引き離す", () => {
    const p = forceLayout([{ id: "a" }, { id: "b" }], [], { initial: { a: { x: 0, y: 0 }, b: { x: 0, y: 0 } } });
    expect(dist(p.a, p.b)).toBeGreaterThan(10);
  });
  it("全体表示: 余白つきで画面に収まり、中央に置く。倍率の上限を守る", () => {
    const pts = [{ x: -100, y: -50 }, { x: 300, y: 150 }];
    const v = fitView(pts, 800, 400, 40);
    const screenPts = pts.map((p) => ({ x: p.x * v.k + v.x, y: p.y * v.k + v.y }));
    for (const s of screenPts) {
      expect(s.x).toBeGreaterThanOrEqual(39.99);
      expect(s.x).toBeLessThanOrEqual(760.01);
      expect(s.y).toBeGreaterThanOrEqual(39.99);
      expect(s.y).toBeLessThanOrEqual(360.01);
    }
    expect((screenPts[0].x + screenPts[1].x) / 2).toBeCloseTo(400);
    expect(fitView([{ x: 5, y: 5 }], 800, 400, 40, 2).k).toBe(2);
    expect(fitView([], 800, 400)).toEqual({ x: 400, y: 200, k: 1 });
  });
  it("カーソル位置を固定して拡大し、倍率は範囲内に収める", () => {
    const v = { x: 10, y: 20, k: 1 };
    const z = zoomAt(v, 2, 100, 100);
    const worldBefore = { x: (100 - v.x) / v.k, y: (100 - v.y) / v.k };
    expect(worldBefore.x * z.k + z.x).toBeCloseTo(100);
    expect(worldBefore.y * z.k + z.y).toBeCloseTo(100);
    expect(zoomAt(v, 100, 0, 0).k).toBe(4);
    expect(zoomAt(v, 0.0001, 0, 0).k).toBe(0.1);
    const c = centerOn(v, { x: 50, y: 50 }, 400, 300, 2);
    expect([50 * c.k + c.x, 50 * c.k + c.y]).toEqual([400, 300]);
  });
  it("隣接ノードと最短経路（向きあり・なし・つながらない）", () => {
    expect([...neighborsOf("b", edges)].sort()).toEqual(["a", "c", "d"]);
    expect(shortestPath(edges, "a", "c")).toEqual(["a", "b", "c"]);
    expect(shortestPath(edges, "c", "a")).toEqual(["c", "b", "a"]);
    expect(shortestPath(edges, "c", "a", true)).toBeNull();
    expect(shortestPath(edges, "a", "e")).toBeNull();
    expect(shortestPath(edges, "a", "a")).toEqual(["a"]);
    expect([...pathPairs(["c", "b", "a"])]).toEqual(["b|c", "a|b"]);
  });
});

describe("KnowledgeGraph の計算", () => {
  it("種類の色・形は出現順。指定があれば優先", () => {
    const s = resolveTypeStyles(nodes, { 技術: { color: "#123456", label: "技術要素" } });
    expect(Object.keys(s)).toEqual(["人", "案件", "技術", "文書"]);
    expect(s["人"].shape).toBe("circle");
    expect(s["案件"].shape).toBe("square");
    expect(s["技術"]).toEqual({ color: "#123456", shape: "diamond", label: "技術要素" });
    expect(resolveTypeStyles([{ id: "x", label: "x" }])[""].label).toBe("その他");
  });
  it("形の path と半径", () => {
    for (const shape of ["circle", "square", "diamond", "hexagon", "triangle"] as const) expect(shapePath(shape, 10)).toMatch(/^M.*Z?$/);
    expect(nodeRadius(undefined, 0)).toBe(7);
    expect(nodeRadius(undefined, 100)).toBe(16);
    expect(nodeRadius(2, 100)).toBe(11);
  });
  it("同じ 2 ノード間の往復の関係は反対側に曲げ、端はノードの外周で止める", () => {
    const pair: GraphEdge[] = [{ source: "a", target: "b" }, { source: "b", target: "a" }, { source: "a", target: "c" }];
    const o = edgeOffsets(pair);
    expect(o[2]).toBe(0);
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    const g1 = edgeGeometry(a, b, o[0], 10, 10);
    const g2 = edgeGeometry(b, a, o[1], 10, 10);
    expect(Math.sign(g1.label.y)).toBe(-Math.sign(g2.label.y));
    expect(g1.label.y).not.toBe(0);
    const straight = edgeGeometry(a, b, 0, 10, 10);
    expect(straight.d).toBe("M10,0L88,0");
    expect(straight.dir).toEqual({ x: 1, y: 0 });
  });
});

describe("KnowledgeGraph", () => {
  function Harness(props: { hiddenTypes?: string[]; highlightPath?: string[] | null; onSelect?: (id: string | null) => void }) {
    const [sel, setSel] = useState<string | null>(null);
    return (
      <>
        <p data-testid="sel">{sel ?? "なし"}</p>
        <KnowledgeGraph
          title="テストのグラフ"
          nodes={nodes}
          edges={edges}
          selectedId={sel}
          onSelect={(id) => {
            setSel(id);
            props.onSelect?.(id);
          }}
          hiddenTypes={props.hiddenTypes}
          highlightPath={props.highlightPath}
        />
      </>
    );
  }
  const nodeEl = (c: HTMLElement, id: string) => c.querySelector(`[data-node-id="${id}"]`) as SVGGElement;

  it("ノードを押すと選択、もう一度で解除、背景を押しても解除。ドラッグは選択しない", () => {
    const { container } = render(<Harness />);
    const svg = container.querySelector("svg") as SVGSVGElement;
    fireEvent.pointerDown(nodeEl(container, "b"), { clientX: 10, clientY: 10, button: 0, pointerType: "mouse" });
    fireEvent.pointerUp(svg, { clientX: 10, clientY: 10 });
    expect(screen.getByTestId("sel").textContent).toBe("b");
    fireEvent.pointerDown(svg, { clientX: 5, clientY: 5, button: 0, pointerType: "mouse" });
    fireEvent.pointerUp(svg, { clientX: 5, clientY: 5 });
    expect(screen.getByTestId("sel").textContent).toBe("なし");
    const before = nodeEl(container, "c").getAttribute("transform");
    fireEvent.pointerDown(nodeEl(container, "c"), { clientX: 10, clientY: 10, button: 0, pointerType: "mouse" });
    fireEvent.pointerMove(svg, { clientX: 60, clientY: 40 });
    fireEvent.pointerUp(svg, { clientX: 60, clientY: 40 });
    expect(screen.getByTestId("sel").textContent).toBe("なし");
    expect(nodeEl(container, "c").getAttribute("transform")).not.toBe(before);
  });
  it("背景のドラッグでパン、ボタンで拡大・全体表示", async () => {
    const { container } = render(<Harness />);
    const svg = container.querySelector("svg") as SVGSVGElement;
    const layer = () => (svg.querySelector("g[transform^='translate(']") as SVGGElement).getAttribute("transform");
    const fitted = layer();
    fireEvent.pointerDown(svg, { clientX: 0, clientY: 0, button: 0, pointerType: "mouse" });
    fireEvent.pointerMove(svg, { clientX: 30, clientY: 0 });
    fireEvent.pointerUp(svg, { clientX: 30, clientY: 0 });
    expect(layer()).not.toBe(fitted);
    await userEvent.click(screen.getByRole("button", { name: "全体を表示" }));
    expect(layer()).toBe(fitted);
    await userEvent.click(screen.getByRole("button", { name: "拡大" }));
    expect(layer()).not.toBe(fitted);
  });
  it("ホイールで拡大縮小する（ページはスクロールしない）", () => {
    const { container } = render(<Harness />);
    const svg = container.querySelector("svg") as SVGSVGElement;
    const layer = () => (svg.querySelector("g[transform^='translate(']") as SVGGElement).getAttribute("transform") ?? "";
    const scale = () => Number(/scale\(([^)]+)\)/.exec(layer())?.[1]);
    const k0 = scale();
    const ev = new WheelEvent("wheel", { deltaY: -200, clientX: 100, clientY: 100, cancelable: true, bubbles: true });
    act(() => {
      svg.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
    expect(scale()).toBeGreaterThan(k0);
  });
  it("ホバーしたノードと隣接ノード以外を薄くする。経路を渡すと経路以外を薄くする", () => {
    const { container, rerender } = render(<Harness />);
    fireEvent.pointerOver(nodeEl(container, "a"));
    expect(nodeEl(container, "a").getAttribute("opacity")).toBe("1");
    expect(nodeEl(container, "b").getAttribute("opacity")).toBe("1");
    expect(nodeEl(container, "c").getAttribute("opacity")).toBe("0.2");
    fireEvent.pointerOut(nodeEl(container, "a"));
    rerender(<Harness highlightPath={["a", "b", "c"]} />);
    expect(nodeEl(container, "c").getAttribute("opacity")).toBe("1");
    expect(nodeEl(container, "d").getAttribute("opacity")).toBe("0.2");
  });
  it("キーボード: → で順に移動し Enter で選択、Esc で解除。読み上げ用の状態と関係の一覧", () => {
    render(<Harness />);
    const app = screen.getByRole("application", { name: "テストのグラフ" });
    fireEvent.keyDown(app, { key: "ArrowRight" });
    expect(screen.getByRole("status").textContent).toContain("佐藤（人）・つながり 1 件");
    fireEvent.keyDown(app, { key: "ArrowRight" });
    fireEvent.keyDown(app, { key: "Enter" });
    expect(screen.getByTestId("sel").textContent).toBe("b");
    fireEvent.keyDown(app, { key: "Escape" });
    expect(screen.getByTestId("sel").textContent).toBe("なし");
    const list = screen.getByRole("list", { name: "テストのグラフの関係" });
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toContain("佐藤 （担当）→ 検索基盤");
  });
  it("種類を隠すとノードと関係が消えるが、残ったノードの位置は変わらない", () => {
    const { container, rerender } = render(<Harness />);
    const pos = nodeEl(container, "a").getAttribute("transform");
    expect(screen.getByText("5 ノード・4 関係")).toBeTruthy();
    rerender(<Harness hiddenTypes={["技術"]} />);
    expect(nodeEl(container, "c")).toBeNull();
    expect(screen.getByText("4 ノード・2 関係")).toBeTruthy();
    expect(nodeEl(container, "a").getAttribute("transform")).toBe(pos);
    rerender(<Harness hiddenTypes={["人", "案件", "技術", "文書"]} />);
    expect(screen.getByText("表示するノードがありません")).toBeTruthy();
  });
  it("計算済みの layout を渡すとその座標で描く", () => {
    const { container } = render(<KnowledgeGraph title="g" nodes={[{ id: "x", label: "X" }, { id: "y", label: "Y" }]} edges={[]} layout={{ x: { x: 0, y: 0 }, y: { x: 100, y: 50 } }} />);
    expect(nodeEl(container, "y").getAttribute("transform")).toBe("translate(100,50)");
  });
});

describe("GraphLegend", () => {
  const items: LegendItem[] = [
    { type: "人", color: "#000", count: 2 },
    { type: "文書", color: "#111", shape: "square", count: 3 },
    { type: "技術", color: "#222", shape: "diamond" },
  ];
  it("件数と、隠す・これだけ・戻す", () => {
    expect(countByType([{ type: "人" }, { type: "人" }, {}])).toEqual({ 人: 2, "": 1 });
    expect(toggleHidden([], "人")).toEqual(["人"]);
    expect(toggleHidden(["人"], "人")).toEqual([]);
    expect(soloHidden(items, [], "文書")).toEqual(["人", "技術"]);
    expect(soloHidden(items, ["人", "技術"], "文書")).toEqual([]);
  });
  it("押すと aria-pressed が変わり、すべて表示で戻る", async () => {
    function H() {
      const [hidden, setHidden] = useState<string[]>([]);
      return <GraphLegend items={items} hidden={hidden} onChange={setHidden} />;
    }
    render(<H />);
    const btn = screen.getByRole("button", { name: /^文書\s*3$/ });
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(btn);
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("2/3")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "技術だけ表示" }));
    expect(screen.getByRole("button", { name: /^人\s*2$/ }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "技術" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "すべて表示" }));
    expect(screen.getByText("3/3")).toBeTruthy();
  });
});

describe("NodeDetailPanel", () => {
  const ns = [
    { id: "t", label: "案件T", type: "案件" },
    { id: "p", label: "佐藤", type: "人" },
    { id: "q", label: "高橋", type: "人" },
    { id: "d", label: "設計書", type: "文書" },
  ];
  const es = [
    { source: "p", target: "t", label: "担当" },
    { source: "q", target: "t", label: "担当" },
    { source: "t", target: "d", label: "成果物" },
    { source: "t", target: "t" },
  ];
  it("関係を関係名と向きでまとめ、件数の多い順", () => {
    const g = groupRelations("t", ns, es);
    const rows = g.map((x) => [x.direction, x.label, x.items.map((i) => i.label)]);
    expect(rows[0]).toEqual(["in", "担当", ["佐藤", "高橋"]]);
    expect(rows.slice(1)).toHaveLength(2);
    expect(rows.slice(1)).toEqual(expect.arrayContaining([["out", "成果物", ["設計書"]], ["out", "関連", ["案件T"]]]));
  });
  it("属性値の表示と安全なリンク", () => {
    expect(formatProperty(["a", "b"])).toBe("a、b");
    expect(formatProperty([])).toBeNull();
    expect(formatProperty(true)).toBe("はい");
    expect(formatProperty(1234567)).toBe("1,234,567");
    expect(formatProperty(" ")).toBeNull();
    expect(formatProperty(null)).toBeNull();
    expect(safeHref("https://example.com/a")).toBe("https://example.com/a");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("/relative")).toBeNull();
  });
  it("関係先を押すと移動、さらに n 件で展開、出典は http だけリンク", async () => {
    const onNavigate = vi.fn();
    render(
      <NodeDetailPanel
        node={{ id: "t", label: "案件T", type: "案件", properties: { 状態: "進行中", 空: "" }, sources: [{ title: "設計書", url: "https://example.com/d" }, { title: "危険", url: "javascript:alert(1)" }] }}
        nodes={ns}
        edges={es}
        onNavigate={onNavigate}
        maxPerGroup={1}
      />
    );
    expect(screen.getByText("進行中")).toBeTruthy();
    expect(screen.queryByText("空")).toBeNull();
    expect(screen.queryByRole("button", { name: "高橋" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "さらに 1 件" }));
    await userEvent.click(screen.getByRole("button", { name: "高橋" }));
    expect(onNavigate).toHaveBeenCalledWith("q");
    expect(screen.getByRole("link", { name: "設計書" }).getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.queryByRole("link", { name: "危険" })).toBeNull();
    expect(screen.getByText("危険")).toBeTruthy();
  });
  it("未選択なら案内を出す", () => {
    render(<NodeDetailPanel node={null} nodes={ns} edges={es} />);
    expect(screen.getByText(/ノードを選ぶと/)).toBeTruthy();
  });
});

describe("GraphSearch", () => {
  const ns = [
    { id: "1", label: "グラフRAG", type: "技術" },
    { id: "2", label: "ナレッジグラフ", type: "技術", aliases: ["KG"] },
    { id: "3", label: "Neo4j", type: "技術", aliases: ["グラフDB"] },
    { id: "4", label: "検索基盤", type: "案件", aliases: ["サーチ"] },
  ];
  it("全角半角・大小・かなの違いを無視し、元の文字位置を返す", () => {
    expect(normalizeJa("ＡＢｃ").text).toBe("abc");
    expect(normalizeJa("グラフ").text).toBe("ぐらふ");
    const hit = searchNodes(ns, "ｒａｇ")[0];
    expect(hit.node.id).toBe("1");
    expect(hit.node.label.slice(...hit.range)).toBe("RAG");
  });
  it("完全一致 → 前方一致 → 部分一致の順。別名でも当たる", () => {
    expect(searchNodes(ns, "ぐらふ").map((h) => h.node.id)).toEqual(["1", "3", "2"]);
    const kg = searchNodes(ns, "kg");
    expect(kg[0].node.id).toBe("2");
    expect(kg[0].viaAlias).toBe(true);
    expect(searchNodes(ns, "  ")).toEqual([]);
    expect(searchNodes(ns, "ぐらふ", 1)).toHaveLength(1);
  });
  it("↓ と Enter で選び、変換中の Enter では選ばない", async () => {
    const onPick = vi.fn();
    render(<GraphSearch nodes={ns} onPick={onPick} />);
    const input = screen.getByRole("combobox");
    await userEvent.type(input, "ぐらふ");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onPick).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onPick).toHaveBeenCalledWith("3");
    expect((input as HTMLInputElement).value).toBe("");
  });
  it("一致しないときは案内を出す", async () => {
    render(<GraphSearch nodes={ns} onPick={() => {}} />);
    await userEvent.type(screen.getByRole("combobox"), "zzz");
    expect(screen.getByText("「zzz」に一致するノードはありません")).toBeTruthy();
  });
});

describe("KnowledgeGraphExplorer", () => {
  it("検索で選ぶと詳細を出し、経路を選ぶとたどる順を出す", async () => {
    render(<KnowledgeGraphExplorer title="探索" nodes={nodes} edges={edges} />);
    const search = screen.getByRole("combobox", { name: "ノードを検索" });
    await userEvent.type(search, "neo");
    fireEvent.keyDown(search, { key: "Enter" });
    expect(screen.getByRole("heading", { name: "Neo4j" })).toBeTruthy();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "起点" }), "a");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "終点" }), "c");
    expect(screen.getByText("2 ステップ: 佐藤 → 検索基盤 → Neo4j")).toBeTruthy();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "終点" }), "e");
    expect(screen.getByText("表示中のノードではつながっていません。")).toBeTruthy();
  });
  it("隠した種類のノードを詳細から開くと、その種類を表示に戻す", async () => {
    render(<KnowledgeGraphExplorer title="探索" nodes={nodes} edges={edges} />);
    await userEvent.click(screen.getByRole("button", { name: /^技術\s*1$/ }));
    expect(screen.getByRole("button", { name: /^技術\s*1$/ }).getAttribute("aria-pressed")).toBe("false");
    await userEvent.type(screen.getByRole("combobox", { name: "ノードを検索" }), "neo");
    fireEvent.keyDown(screen.getByRole("combobox", { name: "ノードを検索" }), { key: "Enter" });
    expect(screen.getByRole("button", { name: /^技術\s*1$/ }).getAttribute("aria-pressed")).toBe("true");
  });
});
