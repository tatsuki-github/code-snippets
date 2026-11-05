export const KC_LIBRARY_AGENTS_DOC_ID = "kc-library-agents";

export type KCLibraryAgent = {
  id: string;
  name: string;
  description: string;
  slugs: string[];
  skillIds: string[];
  missingSlugs: string[];
  agentId: string;
  agentVersion: number;
};

export type KCLibraryAgentsStore = {
  id: typeof KC_LIBRARY_AGENTS_DOC_ID;
  updatedAt: string;
  agents: Record<string, KCLibraryAgent>;
};

export type SeedKCLibraryAgentsReport = {
  total: number;
  ready: number;
  created: number;
  updated: number;
  skipped: number;
  missingSlugs: Array<{ id: string; slugs: string[] }>;
};
