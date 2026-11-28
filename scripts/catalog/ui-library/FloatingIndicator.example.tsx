import { useEffect, useRef, useState } from "react";
import { AnimatedTabs, FloatingIndicator } from "./FloatingIndicator";

const views = ["日", "週", "月", "年"];

export default function Demo() {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [view, setView] = useState("週");
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setTarget(refs.current[view] ?? null), [view]);

  return (
    <div className="max-w-lg space-y-8">
      <AnimatedTabs
        aria-label="スニペットの表示"
        tabs={[
          {
            value: "code",
            label: "コード",
            content: (
              <p className="text-sm text-slate-600">
                ソースコードを表示します。
              </p>
            ),
          },
          {
            value: "preview",
            label: "プレビュー",
            content: (
              <p className="text-sm text-slate-600">描画結果を表示します。</p>
            ),
          },
          {
            value: "test",
            label: "テスト",
            content: (
              <p className="text-sm text-slate-600">
                テストの実行結果を表示します。
              </p>
            ),
          },
          { value: "history", label: "履歴", content: null, disabled: true },
        ]}
      />

      <AnimatedTabs
        variant="underline"
        aria-label="設定"
        defaultValue="notify"
        tabs={[
          {
            value: "profile",
            label: "プロフィール",
            content: (
              <p className="text-sm text-slate-600">
                表示名やアイコンを変更します。
              </p>
            ),
          },
          {
            value: "notify",
            label: "通知",
            content: (
              <p className="text-sm text-slate-600">
                メール通知の頻度を選びます。
              </p>
            ),
          },
          {
            value: "security",
            label: "セキュリティ",
            content: (
              <p className="text-sm text-slate-600">
                ログイン履歴を確認します。
              </p>
            ),
          },
        ]}
      />

      <div>
        <p className="mb-2 text-xs text-slate-500">
          FloatingIndicator 単体（任意のボタン群に使う）
        </p>
        <div
          ref={setRoot}
          className="relative inline-flex rounded-lg border border-slate-200 bg-white p-1"
        >
          <FloatingIndicator
            target={target}
            parent={root}
            className="rounded-md bg-blue-600"
          />
          {views.map((v) => (
            <button
              key={v}
              ref={(el) => {
                refs.current[v] = el;
              }}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={[
                "relative z-10 w-12 rounded-md py-1.5 text-sm font-medium transition-colors",
                view === v
                  ? "text-white"
                  : "text-slate-600 hover:text-slate-900",
              ].join(" ")}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
