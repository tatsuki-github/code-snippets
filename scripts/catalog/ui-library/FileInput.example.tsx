import { useRef, useState } from "react";
import { FileButton, FileInput, formatFileNames } from "./FileInput";

export default function Demo() {
  const [docs, setDocs] = useState<File[]>([]);
  const [rejected, setRejected] = useState("");
  const [avatar, setAvatar] = useState<File[]>([]);
  const resetRef = useRef<(() => void) | null>(null);
  return (
    <div className="max-w-sm space-y-6 text-sm text-slate-700">
      <FileInput
        label="添付資料"
        description="PDF・画像（1 ファイル 5 MB まで、複数可）"
        accept=".pdf,image/*"
        multiple
        maxSize={5 * 1024 * 1024}
        value={docs}
        onChange={(f) => {
          setDocs(f);
          setRejected("");
        }}
        onReject={(f) =>
          setRejected(`${formatFileNames(f)} は 5 MB を超えるため外しました`)
        }
        error={rejected || undefined}
        name="attachments"
      />
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="size-12 rounded-full bg-gradient-to-br from-sky-400 to-indigo-500"
        />
        <FileButton
          accept="image/png,image/jpeg"
          onChange={setAvatar}
          resetRef={resetRef}
        >
          {(props) => (
            <button
              type="button"
              {...props}
              className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50"
            >
              プロフィール画像を選ぶ
            </button>
          )}
        </FileButton>
        {avatar.length > 0 && (
          <button
            type="button"
            className="text-xs text-red-600 underline"
            onClick={() => {
              setAvatar([]);
              resetRef.current?.();
            }}
          >
            取り消す
          </button>
        )}
      </div>
      <p className="text-xs text-slate-500">
        画像: {avatar.length ? formatFileNames(avatar) : "未選択"}
      </p>
    </div>
  );
}
