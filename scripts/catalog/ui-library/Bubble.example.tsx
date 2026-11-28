import { useState } from "react";
import {
  Bubble,
  BubbleContent,
  BubbleGroup,
  BubbleReactions,
  type Reaction,
} from "./Bubble";

export default function Demo() {
  const [reactions, setReactions] = useState<Reaction[]>([
    { emoji: "👍", label: "いいね", count: 2, active: false },
    { emoji: "🎉", label: "お祝い", count: 1, active: true },
  ]);
  const toggle = (emoji: string) =>
    setReactions((rs) =>
      rs.map((r) =>
        r.emoji === emoji
          ? {
              ...r,
              active: !r.active,
              count: (r.count ?? 0) + (r.active ? -1 : 1),
            }
          : r,
      ),
    );
  return (
    <div className="flex max-w-lg flex-col gap-4">
      <BubbleGroup>
        <Bubble variant="secondary">
          <BubbleContent>リリースは来週の火曜で確定です。</BubbleContent>
        </Bubble>
        <Bubble variant="secondary">
          <BubbleContent>手順書は共有フォルダに置きました。</BubbleContent>
          <BubbleReactions
            reactions={reactions}
            onToggle={toggle}
            align="start"
          />
        </Bubble>
      </BubbleGroup>
      <Bubble align="end">
        <BubbleContent>了解です。確認します。</BubbleContent>
      </Bubble>
      <Bubble variant="outline">
        <BubbleContent onClick={() => undefined}>
          候補: 「金曜の午後で調整してください」
        </BubbleContent>
      </Bubble>
      <Bubble variant="destructive" align="end">
        <BubbleContent>
          送信できませんでした。通信状況を確認してください。
        </BubbleContent>
      </Bubble>
      <Bubble variant="ghost">
        <BubbleContent>
          ghost
          は背景がなく、幅の上限もありません。長い回答や表を含む応答に使います。
        </BubbleContent>
      </Bubble>
    </div>
  );
}
