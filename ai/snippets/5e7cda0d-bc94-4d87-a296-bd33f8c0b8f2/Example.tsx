import { KnowledgeGraphExplorer, type ExplorerNode } from "./KnowledgeGraphExplorer";
import type { GraphEdge } from "./KnowledgeGraph";

const nodes: ExplorerNode[] = [
  { id: "p1", label: "佐藤 美咲", type: "人", aliases: ["Misaki Sato"], description: "R&D 部。検索基盤の刷新の責任者。", properties: { 役割: "リーダー" } },
  { id: "p2", label: "高橋 健", type: "人", properties: { 役割: "開発" } },
  { id: "p3", label: "伊藤 彩", type: "人", properties: { 役割: "サポート" } },
  { id: "t1", label: "検索基盤の刷新", type: "案件", description: "全文検索からベクトル検索と Graph RAG の併用へ切り替える。", properties: { 状態: "進行中", 期限: "2027-03-31" } },
  { id: "t2", label: "問い合わせ自動応答", type: "案件", properties: { 状態: "検証中" } },
  {
    id: "d1",
    label: "検索基盤 設計書 v2",
    type: "文書",
    sources: [{ title: "設計書（社内 Wiki）", url: "https://example.com/wiki/search-v2", excerpt: "文書から人・案件・技術を抽出し、関係をグラフに格納する。" }],
  },
  { id: "d2", label: "評価レポート 10月", type: "文書" },
  { id: "d3", label: "議事録 11/12", type: "文書" },
  { id: "k1", label: "ベクトル検索", type: "技術", aliases: ["Vector Search"] },
  { id: "k2", label: "Graph RAG", type: "技術", aliases: ["グラフRAG"] },
  { id: "k3", label: "Neo4j", type: "技術", aliases: ["グラフDB"] },
  { id: "o1", label: "R&D 部", type: "組織", aliases: ["研究開発部"] },
  { id: "o2", label: "カスタマーサポート部", type: "組織" },
];

const edges: GraphEdge[] = [
  { source: "p1", target: "o1", label: "所属" },
  { source: "p2", target: "o1", label: "所属" },
  { source: "p3", target: "o2", label: "所属" },
  { source: "p1", target: "t1", label: "担当" },
  { source: "p2", target: "t1", label: "担当" },
  { source: "p2", target: "t2", label: "担当" },
  { source: "p3", target: "t2", label: "依頼" },
  { source: "t1", target: "d1", label: "成果物" },
  { source: "t2", target: "d2", label: "成果物" },
  { source: "d3", target: "t1", label: "言及" },
  { source: "d3", target: "t2", label: "言及" },
  { source: "t1", target: "k1", label: "採用" },
  { source: "t1", target: "k3", label: "採用" },
  { source: "t2", target: "k2", label: "採用" },
  { source: "k2", target: "k3", label: "利用" },
  { source: "k2", target: "k1", label: "組み合わせ" },
  { source: "p1", target: "p2", label: "上長" },
];

export default function Demo() {
  return <KnowledgeGraphExplorer title="社内ナレッジグラフ" nodes={nodes} edges={edges} height={440} />;
}
