// ========================================
// GitHub Web Editor - 型定義
// ========================================

export interface GitHubUser {
  login: string;
  avatar_url: string;
  name: string | null;
  bio: string | null;
}

export interface Repository {
  id: number;
  name: string;
  full_name: string;
  owner: {
    login: string;
    avatar_url: string;
  };
  private: boolean;
  description: string | null;
  default_branch: string;
  language: string | null;
  updated_at: string;
  stargazers_count: number;
}

export interface TreeEntry {
  path: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
}

export interface FileNode {
  name: string;
  path: string;
  type: "file" | "directory";
  sha: string;
  size?: number;
  children?: FileNode[];
}

export interface FileContent {
  content: string;
  sha: string;
  name: string;
  path: string;
  size: number;
}

export interface Branch {
  name: string;
  protected: boolean;
}

export interface OpenFile {
  path: string;
  name: string;
  content: string;
  originalContent: string;
  sha: string;
  language: string;
}

export interface RecentFile {
  path: string;
  name: string;
  repoId: number;
  repoName: string;
  openedAt: number;
}
