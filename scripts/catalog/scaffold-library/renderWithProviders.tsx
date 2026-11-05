import { render, type RenderOptions, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType, ReactElement, ReactNode } from "react";

/** React Testing Library 用の共通ヘルパー: Provider（認証・テーマ・Toast など）をまとめて包み、userEvent を併せて返す。 */
export type ProviderComponent = ComponentType<{ children: ReactNode }>;

export function renderWithProviders(ui: ReactElement, options: { providers?: ProviderComponent[] } & Omit<RenderOptions, "wrapper"> = {}): RenderResult & { user: ReturnType<typeof userEvent.setup> } {
  const { providers = [], ...rest } = options;
  // 先頭の Provider が最も外側になる
  const Wrapper = ({ children }: { children: ReactNode }) => providers.reduceRight<ReactNode>((acc, P) => <P>{acc}</P>, children) as ReactElement;
  return { user: userEvent.setup(), ...render(ui, { wrapper: Wrapper, ...rest }) };
}

/** 非同期で消えるまで待たずに「存在しないこと」を確認するときの補助（ロールで探す）。 */
export const queryAllTextContents = (container: HTMLElement, selector: string): string[] => [...container.querySelectorAll(selector)].map((e) => e.textContent ?? "");
