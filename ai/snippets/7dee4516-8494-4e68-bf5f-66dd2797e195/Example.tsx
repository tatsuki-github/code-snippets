import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./Select";

const plans = {
  free: "無料",
  pro: "プロ",
  team: "チーム",
  enterprise: "エンタープライズ",
};
const zones = {
  tokyo: "東京（Asia/Tokyo）",
  seoul: "ソウル（Asia/Seoul）",
  london: "ロンドン（Europe/London）",
  ny: "ニューヨーク（America/New_York）",
};

export default function Demo() {
  const [plan, setPlan] = useState<string | null>("pro");
  return (
    <form
      className="flex max-w-xs flex-col gap-4"
      onSubmit={(e) => e.preventDefault()}
    >
      <div className="flex flex-col gap-1.5">
        <span id="select-demo-plan" className="text-sm font-medium">
          プラン
        </span>
        <Select value={plan} onValueChange={setPlan} items={plans} name="plan">
          <SelectTrigger aria-labelledby="select-demo-plan">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="free" description="3 人まで">
              無料
            </SelectItem>
            <SelectItem value="pro" description="月 1,200 円">
              プロ
            </SelectItem>
            <SelectItem value="team" description="月 980 円 / 人">
              チーム
            </SelectItem>
            <SelectItem
              value="enterprise"
              disabled
              description="営業にお問い合わせください"
            >
              エンタープライズ
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <span id="select-demo-zone" className="text-sm font-medium">
          タイムゾーン
        </span>
        <Select items={zones} invalid>
          <SelectTrigger aria-labelledby="select-demo-zone">
            <SelectValue placeholder="選んでください" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>アジア</SelectLabel>
              <SelectItem value="tokyo">東京（Asia/Tokyo）</SelectItem>
              <SelectItem value="seoul">ソウル（Asia/Seoul）</SelectItem>
            </SelectGroup>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>ヨーロッパ・アメリカ</SelectLabel>
              <SelectItem value="london">ロンドン（Europe/London）</SelectItem>
              <SelectItem value="ny">
                ニューヨーク（America/New_York）
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <p className="text-xs text-red-600">タイムゾーンを選んでください</p>
      </div>
    </form>
  );
}
