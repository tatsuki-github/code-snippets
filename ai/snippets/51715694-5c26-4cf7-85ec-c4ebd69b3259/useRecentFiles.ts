"use client";

import { useState, useCallback, useEffect } from "react";
import { RecentFile } from "./types";

const STORAGE_KEY = "ghe:recentFiles";
const MAX_ENTRIES = 10;

export function useRecentFiles() {
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recentFiles));
    } catch {}
  }, [recentFiles]);

  const addRecentFile = useCallback(
    (file: Pick<RecentFile, "path" | "name" | "repoId" | "repoName">) => {
      const key = `${file.repoId}:${file.path}`;
      setRecentFiles((prev) => {
        const filtered = prev.filter((f) => `${f.repoId}:${f.path}` !== key);
        return [{ ...file, openedAt: Date.now() }, ...filtered].slice(0, MAX_ENTRIES);
      });
    },
    []
  );

  return { recentFiles, addRecentFile };
}
