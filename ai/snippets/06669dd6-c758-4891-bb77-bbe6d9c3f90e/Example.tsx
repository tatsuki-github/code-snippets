import { useState } from "react";
import {
  CloseButton,
  IconButton,
  IconButtonVariant,
  UnstyledButton,
} from "./IconButton";

const Heart = (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 21s-7.5-4.6-9.5-9.2C1 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5 18.8 5 21 8.4 21.5 11.8 19.5 16.4 12 21 12 21z" />
  </svg>
);
const VARIANTS: IconButtonVariant[] = [
  "filled",
  "light",
  "outline",
  "subtle",
  "transparent",
];

export default function Demo() {
  const [liked, setLiked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [closed, setClosed] = useState(false);
  const [clicks, setClicks] = useState(0);
  return (
    <div className="space-y-5 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        {VARIANTS.map((v) => (
          <IconButton
            key={v}
            variant={v}
            color="indigo"
            aria-label={`お気に入り（${v}）`}
          >
            {Heart}
          </IconButton>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["xs", "sm", "md", "lg", "xl"] as const).map((s) => (
          <IconButton
            key={s}
            size={s}
            variant="light"
            color="red"
            radius="full"
            aria-label={`いいね（${s}）`}
            aria-pressed={liked}
            onClick={() => setLiked((v) => !v)}
          >
            {Heart}
          </IconButton>
        ))}
        <IconButton
          aria-label="保存"
          variant="filled"
          color="green"
          loading={saving}
          onClick={() => {
            setSaving(true);
            setTimeout(() => setSaving(false), 1200);
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M5 12l5 5L20 7" />
          </svg>
        </IconButton>
      </div>
      {!closed ? (
        <div className="flex max-w-sm items-start justify-between gap-3 rounded-lg border border-slate-200 p-3">
          <p>新しい機能が追加されました。</p>
          <CloseButton
            size="sm"
            onClick={() => setClosed(true)}
            aria-label="お知らせを閉じる"
          />
        </div>
      ) : (
        <button
          type="button"
          className="text-indigo-600 underline"
          onClick={() => setClosed(false)}
        >
          お知らせを戻す
        </button>
      )}
      <UnstyledButton
        as="div"
        onClick={() => setClicks((c) => c + 1)}
        className="block max-w-sm rounded-lg border border-dashed border-slate-300 p-3 hover:bg-slate-50"
      >
        UnstyledButton（div でも Enter / Space で押せます）: {clicks} 回
      </UnstyledButton>
    </div>
  );
}
