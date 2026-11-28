import { useEffect, useState } from "react";
import { UploadList, type UploadFile } from "./UploadList";

const svgThumb = (from: string, to: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="40" height="40" fill="url(#g)"/><circle cx="28" cy="12" r="5" fill="#fff" opacity=".8"/></svg>`,
  )}`;

const initial: UploadFile[] = [
  {
    uid: "1",
    name: "スクリーンショット.png",
    size: 284_000,
    status: "done",
    thumbUrl: svgThumb("#60a5fa", "#a78bfa"),
  },
  {
    uid: "2",
    name: "設計メモ.pdf",
    size: 1_520_000,
    status: "uploading",
    percent: 35,
  },
  {
    uid: "3",
    name: "ロゴ案.svg",
    size: 12_400,
    status: "uploading",
    percent: 70,
    thumbUrl: svgThumb("#34d399", "#fbbf24"),
  },
  {
    uid: "4",
    name: "議事録.docx",
    size: 48_200,
    status: "error",
    error: "サーバーが応答しません",
  },
];

export default function Demo() {
  const [files, setFiles] = useState(initial);
  const [type, setType] = useState<"text" | "picture" | "picture-card">(
    "picture",
  );

  // アップロードの進み具合を疑似的に進める
  useEffect(() => {
    const t = window.setInterval(() => {
      setFiles((fs) =>
        fs.map((f): UploadFile => {
          if (f.status !== "uploading") return f;
          const percent = Math.min(100, (f.percent ?? 0) + 7);
          return percent >= 100
            ? { ...f, percent, status: "done" }
            : { ...f, percent };
        }),
      );
    }, 500);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="max-w-lg space-y-3">
      <div className="flex gap-2 text-xs">
        {(["text", "picture", "picture-card"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={type === t}
            onClick={() => setType(t)}
            className={[
              "rounded border px-2 py-1",
              type === t
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white",
            ].join(" ")}
          >
            {t}
          </button>
        ))}
      </div>
      <UploadList
        files={files}
        listType={type}
        onRetry={(f) =>
          setFiles((fs) =>
            fs.map((x): UploadFile =>
              x.uid === f.uid
                ? { ...x, status: "uploading", percent: 0, error: undefined }
                : x,
            ),
          )
        }
        onRemove={(f) => setFiles((fs) => fs.filter((x) => x.uid !== f.uid))}
      />
    </div>
  );
}
