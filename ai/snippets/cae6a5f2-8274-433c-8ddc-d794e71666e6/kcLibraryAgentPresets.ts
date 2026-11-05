export type KCLibraryAgentPresetDef = {
  id: string;
  name: string;
  description: string;
  slugs: string[];
  system?: string;
};

export const KC_LIBRARY_AGENT_SHARED_SYSTEM = `## 成果物の提示
ファイルを生成したターンでは、応答本文の末尾に「## 完成した成果物」見出しを置き、ダウンロード可能なファイル名を箇条書きで列挙すること。列挙するファイル名は、実際に作成したファイル名と一致させること。`;

export function buildKCLibraryAgentSystem(
  preset: KCLibraryAgentPresetDef,
): string {
  return [KC_LIBRARY_AGENT_SHARED_SYSTEM, preset.system]
    .filter(Boolean)
    .join("\n\n");
}

export const KC_LIBRARY_AGENT_PRESETS: KCLibraryAgentPresetDef[] = [
  {
    id: "capture",
    name: "Capture — ドキュメント入力",
    description: "顧客資料をテキスト化し、後続工程で分析可能な形にする。",
    slugs: [
      "pdf-convert",
      "md-to-pdf",
      "slide-gen",
      "kc-slide-gen",
      "deck",
      "kc-deck",
    ],
  },
  {
    id: "design",
    name: "Design — 上流設計",
    description: "要件の整理・構造化からアーキテクチャ設計、図面生成まで。",
    slugs: [
      "distill",
      "story-map",
      "diagram",
      "drm",
      "data-arch",
      "software-architecture",
      "flow-architecture",
      "decision-framework",
      "product-discovery",
      "product-strategy",
      "feedback-synthesizer",
      "sprint-ops",
    ],
  },
  {
    id: "development",
    name: "Development — 実装支援",
    description: "各メソッドのベストプラクティスで保守性の高いコードを書く。",
    slugs: [
      "effective-typescript",
      "robust-python",
      "ui-design",
      "ux-psychology",
      "front-design",
      "agent-craft",
      "ai-agents",
      "comm-craft",
      "project-ops",
      "devops-pipeline",
    ],
  },
  {
    id: "quality-assurance",
    name: "Quality Assurance — 品質保証",
    description:
      "データ・テスト・セキュリティ・パフォーマンス等の多角的検証。",
    slugs: [
      "data-validation",
      "test",
      "review",
      "code-review",
      "perf-test",
      "security-audit",
      "accessibility-audit",
      "observability",
      "incident-response",
      "agent-ops",
      "browser-qa",
      "deploy-verify",
      "cross-validate",
      "qc",
    ],
  },
  {
    id: "governance-security",
    name: "Governance & Security — ガバナンス・セキュリティ",
    description: "AI エージェントのポリシー設計・暴走検出・SRE ガバナンス。",
    slugs: [
      "agent-governance",
      "compliance-audit",
      "compliance-check",
      "rogue-agent-detection",
      "sre-governance",
    ],
  },
  {
    id: "marketing",
    name: "Marketing — マーケティング",
    description: "マーケティング戦略からコピー、SEO、グロースまで。",
    slugs: [
      "marketing-context",
      "ad-creative",
      "marketing-copy",
      "seo-analytics",
      "growth-ops",
      "brand-design",
      "content-strategy",
    ],
  },
  {
    id: "data-platform",
    name: "Data Platform — データプラットフォーム",
    description: "Databricks を中心としたデータ基盤の設計・構築・最適化。",
    slugs: [
      "databricks",
      "databricks-cloud-arch",
      "delta-lake",
      "unity-catalog",
    ],
  },
  {
    id: "business-development",
    name: "Business Development — ビジネス開発",
    description: "案件アセスメント・提案書作成・営業プロセス。",
    slugs: ["bd-skills", "sales-ops"],
  },
  {
    id: "learning-support",
    name: "Learning Support — 学習支援",
    description: "オンボーディング・メンタリング・用語統一・知識蓄積。",
    slugs: [
      "onboarding",
      "ask-sensei",
      "plain-speak",
      "term-wiki",
      "developer-advocacy",
      "knowledge-evolution",
    ],
  },
  {
    id: "forge-orchestration",
    name: "Forge & Orchestration — スキル開発・オーケストレーション",
    description: "スキル鋳造・検索・ワークフロー実行。",
    slugs: [
      "skill-forge",
      "skill-finder",
      "skill-list",
      "skill-reviewer",
      "workflow-runner",
    ],
  },
];

export function kcLibraryAgentAnthropicName(preset: KCLibraryAgentPresetDef): string {
  return `KCLibraryAgent — ${preset.name}`;
}
