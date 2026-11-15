import type { Reuse } from "../../../shared/snippet";
const lists = [
  ["useCases", "利用場面"],
  ["notFor", "適さない場面"],
  ["aliases", "検索用の別名"],
  ["requirements", "前提条件"],
  ["steps", "導入手順"],
  ["adaptations", "調整できる箇所"],
  ["invariants", "維持する動作"],
  ["limitations", "制約・未確認事項"],
  ["checks", "導入先の確認項目"],
] as const;
export function ReuseFields({
  value,
  onChange,
}: {
  value: Reuse;
  onChange: (value: Reuse) => void;
}) {
  return (
    <details className="reuse-editor">
      <summary>AI向けの利用情報</summary>
      <label>
        整備状況
        <select
          value={value.status}
          onChange={(e) =>
            onChange({ ...value, status: e.target.value as Reuse["status"] })
          }
        >
          <option value="draft">下書き</option>
          <option value="ready">利用情報を整備済み</option>
        </select>
      </label>
      <label>
        用途
        <textarea
          value={value.purpose}
          onChange={(e) => onChange({ ...value, purpose: e.target.value })}
        />
      </label>
      <div className="form-row">
        <label>
          実行環境
          <select
            value={value.runtime}
            onChange={(e) =>
              onChange({
                ...value,
                runtime: e.target.value as Reuse["runtime"],
              })
            }
          >
            {["unknown", "universal", "browser", "node"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          SSR
          <select
            value={value.ssr}
            onChange={(e) =>
              onChange({ ...value, ssr: e.target.value as Reuse["ssr"] })
            }
          >
            {["unknown", "compatible", "client-only"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      {lists.map(([key, label]) => (
        <label key={key}>
          {label}（1行1項目）
          <textarea
            rows={3}
            value={value[key].join("\n")}
            onChange={(e) =>
              onChange({ ...value, [key]: e.target.value.split("\n") })
            }
          />
        </label>
      ))}
      <label>
        使用例ファイル名（1行1項目）
        <textarea
          value={value.exampleFiles.join("\n")}
          onChange={(e) =>
            onChange({
              ...value,
              // 入力中の空行は残す（ここで取り除くと Enter で次の行に進めない）。保存時にスキーマが空行を取り除く
              exampleFiles: e.target.value.split("\n"),
            })
          }
        />
      </label>
      <div className="files-title">
        依存パッケージ
        <button
          type="button"
          onClick={() =>
            onChange({
              ...value,
              dependencies: [
                ...value.dependencies,
                { name: "", range: null, kind: "runtime", notes: "" },
              ],
            })
          }
        >
          ＋追加
        </button>
      </div>
      {value.dependencies.map((d, i) => (
        <div className="file-form" key={i}>
          <label>
            名前
            <input
              value={d.name}
              onChange={(e) =>
                onChange({
                  ...value,
                  dependencies: value.dependencies.map((x, j) =>
                    i === j ? { ...x, name: e.target.value } : x,
                  ),
                })
              }
            />
          </label>
          <label>
            対応バージョン（未確認なら空欄）
            <input
              value={d.range ?? ""}
              onChange={(e) =>
                onChange({
                  ...value,
                  dependencies: value.dependencies.map((x, j) =>
                    i === j ? { ...x, range: e.target.value || null } : x,
                  ),
                })
              }
            />
          </label>
          <label>
            種別
            <select
              value={d.kind}
              onChange={(e) =>
                onChange({
                  ...value,
                  dependencies: value.dependencies.map((x, j) =>
                    i === j
                      ? { ...x, kind: e.target.value as typeof d.kind }
                      : x,
                  ),
                })
              }
            >
              {["runtime", "peer", "style", "builtin"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            注意事項
            <input
              value={d.notes}
              onChange={(e) =>
                onChange({
                  ...value,
                  dependencies: value.dependencies.map((x, j) =>
                    i === j ? { ...x, notes: e.target.value } : x,
                  ),
                })
              }
            />
          </label>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...value,
                dependencies: value.dependencies.filter((_, j) => i !== j),
              })
            }
          >
            この依存を削除
          </button>
        </div>
      ))}
      <p>
        出典は保持されます。コードや利用条件を変更した場合、検証記録は未更新扱いになります。
      </p>
    </details>
  );
}
export function ReuseSummary({ value }: { value: Reuse }) {
  return (
    <details className="reuse-summary">
      <summary>利用条件・AI向け導入情報</summary>
      <p>{value.purpose}</p>
      <p>
        実行環境: {value.runtime} / SSR: {value.ssr} /{" "}
        {value.status === "ready" ? "整備済み" : "下書き"}
      </p>
      <h4>依存関係</h4>
      <ul>
        {value.dependencies.map((d, i) => (
          <li key={`${i}:${d.name}`}>
            {d.name} {d.range ?? "互換バージョン未確認"} — {d.notes}
          </li>
        ))}
      </ul>
      {lists
        .filter(([key]) => key !== "aliases")
        .map(([key, label]) => (
          <section key={key}>
            <h4>{label}</h4>
            <ul>
              {value[key].map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </section>
        ))}
    </details>
  );
}
