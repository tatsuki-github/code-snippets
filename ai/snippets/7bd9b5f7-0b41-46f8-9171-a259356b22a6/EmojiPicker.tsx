/**
 * EmojiPicker — 絵文字の選択パネル（カテゴリタブ・日本語／英語キーワード検索・最近使った・矢印キー移動）
 *
 * 設計参考: Mantine EmojiPicker（emoji-mart 系の UI）
 * - 絵文字データは部品内の小さな表（約 170 個、日本語名・ひらがな／英語キーワード付き）。外部データを読まない
 * - 検索は全角半角・大文字小文字・カタカナ／ひらがなを揃えてから部分一致（「ネコ」でも「ねこ」でも「cat」でも当たる）
 * - 絵文字の格子は矢印キー・Home/End で移動し、Enter/Space で選ぶ（roving tabindex）。カテゴリは role="tablist"
 * - 選んだ絵文字は「最近使った」の先頭に入る（重複は前に詰める・上限あり）。storageKey を渡すと localStorage に保存
 */

import {
  KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type EmojiCategory =
  | "smileys"
  | "people"
  | "nature"
  | "food"
  | "activities"
  | "travel"
  | "objects"
  | "symbols";

export interface EmojiEntry {
  emoji: string;
  /** 日本語の名前（読み上げ・プレビューに使う） */
  name: string;
  keywords: string[];
  category: EmojiCategory;
}

export const EMOJI_CATEGORIES: {
  id: EmojiCategory;
  label: string;
  icon: string;
}[] = [
  { id: "smileys", label: "顔", icon: "😀" },
  { id: "people", label: "人・手", icon: "👍" },
  { id: "nature", label: "動物・自然", icon: "🐶" },
  { id: "food", label: "食べ物", icon: "🍙" },
  { id: "activities", label: "スポーツ・遊び", icon: "⚽" },
  { id: "travel", label: "乗り物・場所・天気", icon: "🚃" },
  { id: "objects", label: "もの", icon: "💡" },
  { id: "symbols", label: "記号", icon: "❤️" },
];

// 絵文字|英語キーワード|日本語キーワード（先頭が名前）
const RAW: Record<EmojiCategory, string> = {
  smileys: `😀|grinning smile|にっこり 笑顔 えがお
😃|smiley happy|笑顔 うれしい
😄|smile laugh|笑い わらい
😁|grin beaming|にやり 歯を見せて笑う
😆|laughing squint|大笑い おおわらい
😅|sweat smile|苦笑い 汗
🤣|rofl rolling laughing|笑い転げる 爆笑
😂|joy tears laughing|うれし泣き 爆笑 涙
🙂|slight smile|ほほえみ
😉|wink|ウインク
😊|blush happy|にこにこ 照れ
😇|innocent halo angel|天使 無邪気
🥰|love hearts smiling|大好き ハート
😍|heart eyes love|目がハート 好き
🤩|star struck|目が星 感激
😘|kiss blow|投げキス キス
😋|yum delicious|おいしい
😎|cool sunglasses|サングラス かっこいい
🤔|thinking hmm|考え中 考える うーん
😐|neutral face|無表情
😴|sleeping zzz|寝る 眠い ねむい
😢|cry sad tear|泣く 悲しい かなしい
😭|sob crying loud|号泣 大泣き
😡|angry rage|怒り おこる
😱|scream fear|叫び 恐怖 びっくり
🥳|party celebrate|お祝い パーティー`,
  people: `👍|thumbs up like ok|いいね グッド 了解
👎|thumbs down dislike|よくない バッド
👏|clap applause|拍手 はくしゅ
🙌|raising hands hooray|ばんざい 万歳
🙏|pray thanks please|お願い ありがとう 感謝
👋|wave hello bye|手を振る こんにちは バイバイ
✌️|victory peace|ピース
👌|ok hand|オーケー
🤝|handshake deal|握手 あくしゅ
💪|muscle strong flex|力こぶ 筋肉 がんばる
✋|raised hand stop|手 ストップ
👀|eyes look|目 見る
🧠|brain smart|脳 頭 かしこい
🏃|runner running|走る人 はしる ランニング ランナー
🚶|walking|歩く人 散歩
🧘|yoga meditation|ヨガ 瞑想
💃|dancer dance|ダンス 踊る
👨‍💻|technologist developer coder|プログラマー エンジニア 開発
👶|baby|赤ちゃん
👪|family|家族`,
  nature: `🐶|dog puppy|犬 いぬ
🐱|cat kitten|猫 ねこ
🐭|mouse|ねずみ
🐹|hamster|ハムスター
🐰|rabbit bunny|うさぎ
🦊|fox|きつね
🐻|bear|くま
🐼|panda|パンダ
🐨|koala|コアラ
🐯|tiger|とら
🦁|lion|ライオン
🐮|cow|牛 うし
🐷|pig|ぶた
🐸|frog|かえる
🐵|monkey|さる
🐔|chicken|にわとり
🐧|penguin|ペンギン
🐦|bird|鳥 とり
🐢|turtle|かめ
🐟|fish|魚 さかな
🐳|whale|くじら
🦋|butterfly|蝶 ちょう
🌸|cherry blossom sakura flower|桜 さくら 花
🌻|sunflower|ひまわり
🌲|tree evergreen|木 き`,
  food: `🍎|apple|りんご
🍊|orange tangerine|みかん オレンジ
🍌|banana|バナナ
🍇|grapes|ぶどう
🍓|strawberry|いちご
🍑|peach|桃 もも
🍉|watermelon|すいか
🍞|bread|パン
🍙|rice ball onigiri|おにぎり
🍣|sushi|寿司 すし
🍜|ramen noodles|ラーメン
🍛|curry rice|カレー
🍱|bento|弁当 べんとう
🍕|pizza|ピザ
🍔|hamburger burger|ハンバーガー
🍰|cake shortcake|ケーキ
🍩|doughnut donut|ドーナツ
🍦|ice cream|ソフトクリーム アイス
☕|coffee|コーヒー
🍵|tea green|お茶 緑茶
🍺|beer|ビール`,
  activities: `⚽|soccer football|サッカー
⚾|baseball|野球 やきゅう
🏀|basketball|バスケットボール
🎾|tennis|テニス
🏐|volleyball|バレーボール
🏓|ping pong table tennis|卓球
🏸|badminton|バドミントン
🥇|gold medal first|金メダル 1位 優勝
🥈|silver medal second|銀メダル 2位
🥉|bronze medal third|銅メダル 3位
🏆|trophy win|トロフィー 優勝
🎽|running shirt|ランニングシャツ 陸上
👟|running shoe sneaker|スニーカー 靴 ランニングシューズ
⏱️|stopwatch timer|ストップウォッチ タイム
🎮|video game|ゲーム
🎨|art palette|絵の具 アート 絵
🎵|music note|音符 音楽
🎉|party popper tada|クラッカー お祝い
🎁|gift present|プレゼント ギフト
🎂|birthday cake|誕生日ケーキ 誕生日`,
  travel: `🚗|car|車 くるま
🚕|taxi|タクシー
🚌|bus|バス
🚃|train railway|電車 でんしゃ
🚄|shinkansen bullet train|新幹線
✈️|airplane flight|飛行機
🚀|rocket launch|ロケット
🚲|bicycle bike|自転車
🗻|mount fuji mountain|富士山 山
🏠|house home|家 いえ
🏢|office building|ビル 会社
🏫|school|学校
⛩️|shrine torii|鳥居 神社
🌏|globe earth world|地球 世界
☀️|sun sunny|晴れ 太陽
☁️|cloud|くもり 雲
☔|umbrella rain|雨 傘
❄️|snow snowflake|雪 ゆき
🌙|moon night|月 夜
⚡|lightning thunder|かみなり 稲妻`,
  objects: `💻|laptop computer pc|ノートパソコン パソコン
⌨️|keyboard|キーボード
🖥️|desktop monitor|モニター デスクトップ
📱|mobile phone smartphone|スマホ 携帯
📷|camera photo|カメラ 写真
💡|bulb idea|電球 アイデア ひらめき
📚|books|本 ほん 勉強
📝|memo note|メモ ノート
📎|paperclip attach|クリップ 添付
📌|pin pushpin|ピン 固定
📅|calendar date|カレンダー 予定
📦|package box|箱 荷物
🔑|key|鍵 かぎ
🔒|lock locked|ロック 施錠
🔧|wrench tool fix|レンチ 工具 修理
🐛|bug insect|バグ 虫
⚙️|gear settings|歯車 設定
✉️|envelope mail email|封筒 メール 手紙
🔔|bell notification|ベル 通知
💰|money bag|お金 おかね`,
  symbols: `❤️|red heart love|ハート 好き 愛
💙|blue heart|青いハート
💚|green heart|緑のハート
⭐|star|星 ほし
✨|sparkles shine|キラキラ
🔥|fire hot lit|炎 火 ほのお
💯|hundred perfect|100点 満点
✅|check done|チェック 完了 済み
❌|cross no|バツ だめ
⚠️|warning caution|注意 警告
❓|question|はてな 質問
❗|exclamation|びっくりマーク 重要
➕|plus add|プラス 追加
🆗|ok button|OKボタン オーケー
🆕|new|NEW 新しい
🔴|red circle|赤丸
🟢|green circle|緑丸
⏰|alarm clock|目覚まし時計 時計 アラーム`,
};

export const EMOJIS: EmojiEntry[] = (
  Object.keys(RAW) as EmojiCategory[]
).flatMap((category) =>
  RAW[category].split("\n").map((line) => {
    const [emoji, en, ja] = line.split("|");
    const jaWords = ja.trim().split(/\s+/);
    return {
      emoji,
      name: jaWords[0],
      keywords: [...jaWords, ...en.trim().split(/\s+/)],
      category,
    };
  }),
);

/** 検索用に揃える: 全角英数→半角（NFKC）、小文字、カタカナ→ひらがな */
export function normalizeKana(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

/** 空白で区切った全部の語が、名前かキーワードのどこかに含まれる絵文字を返す */
export function searchEmojis(
  query: string,
  data: EmojiEntry[] = EMOJIS,
): EmojiEntry[] {
  const words = normalizeKana(query).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return data.filter((e) => {
    const hay = normalizeKana([e.name, ...e.keywords].join(" "));
    return words.every((w) => hay.includes(w) || e.emoji === w);
  });
}

/** 最近使った一覧の先頭に入れる（重複は前に詰め、max 件まで） */
export function pushRecent(list: string[], emoji: string, max = 16): string[] {
  return [emoji, ...list.filter((e) => e !== emoji)].slice(0, Math.max(1, max));
}

/** 格子の中での移動先（範囲外には出ない） */
export function gridMove(
  index: number,
  key: string,
  cols: number,
  count: number,
): number {
  if (count <= 0) return -1;
  const last = count - 1;
  switch (key) {
    case "ArrowRight":
      return Math.min(last, index + 1);
    case "ArrowLeft":
      return Math.max(0, index - 1);
    case "ArrowDown":
      return index + cols <= last ? index + cols : index;
    case "ArrowUp":
      return index - cols >= 0 ? index - cols : index;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return index;
  }
}

type TabId = "recent" | EmojiCategory;

export interface EmojiPickerProps {
  onEmojiSelect: (emoji: string, entry?: EmojiEntry) => void;
  /** 最近使った（制御する場合） */
  recent?: string[];
  defaultRecent?: string[];
  onRecentChange?: (recent: string[]) => void;
  /** 指定すると最近使ったを localStorage に保存する */
  storageKey?: string;
  maxRecent?: number;
  columns?: number;
  "aria-label"?: string;
  className?: string;
}

export function EmojiPicker({
  onEmojiSelect,
  recent,
  defaultRecent = [],
  onRecentChange,
  storageKey,
  maxRecent = 16,
  columns = 8,
  "aria-label": ariaLabel = "絵文字",
  className,
}: EmojiPickerProps) {
  const id = useId();
  const [innerRecent, setInnerRecent] = useState<string[]>(defaultRecent);
  const recentList = recent ?? innerRecent;
  const [tab, setTab] = useState<TabId>(
    recentList.length ? "recent" : "smileys",
  );
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [preview, setPreview] = useState<EmojiEntry | null>(null);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // localStorage から読み込む（描画後。読めない環境では何もしない）
  useEffect(() => {
    if (!storageKey || recent !== undefined) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed))
        setInnerRecent(
          parsed
            .filter((x): x is string => typeof x === "string")
            .slice(0, maxRecent),
        );
    } catch {
      /* 保存領域が使えない */
    }
  }, [storageKey, recent, maxRecent]);

  const byEmoji = useMemo(() => new Map(EMOJIS.map((e) => [e.emoji, e])), []);
  const searching = query.trim() !== "";
  const list: EmojiEntry[] = searching
    ? searchEmojis(query)
    : tab === "recent"
      ? recentList.map(
          (e) =>
            byEmoji.get(e) ?? {
              emoji: e,
              name: e,
              keywords: [],
              category: "symbols" as const,
            },
        )
      : EMOJIS.filter((e) => e.category === tab);
  const activeIndex = Math.min(active, Math.max(0, list.length - 1));

  useEffect(() => setActive(0), [tab, query]);

  function select(entry: EmojiEntry) {
    const next = pushRecent(recentList, entry.emoji, maxRecent);
    if (recent === undefined) setInnerRecent(next);
    onRecentChange?.(next);
    if (storageKey) {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* 保存できなくても選択は続ける */
      }
    }
    onEmojiSelect(entry.emoji, entry);
  }

  function onCellKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const next = gridMove(i, e.key, columns, list.length);
    if (next === i || next < 0) return;
    e.preventDefault();
    setActive(next);
    cellRefs.current[next]?.focus();
  }

  const tabs: { id: TabId; label: string; icon: string }[] = [
    { id: "recent", label: "最近使った", icon: "🕘" },
    ...EMOJI_CATEGORIES,
  ];

  function onTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setTab(tabs[next].id);
    setQuery("");
    tabRefs.current[next]?.focus();
  }

  const panelLabel = searching
    ? `「${query.trim()}」の検索結果`
    : tabs.find((t) => t.id === tab)?.label;
  const shown = preview ?? list[activeIndex] ?? null;

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cx(
        "w-80 rounded-xl border border-slate-200 bg-white shadow-lg",
        className,
      )}
    >
      <div className="p-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && list.length) {
              e.preventDefault();
              cellRefs.current[activeIndex]?.focus();
            }
          }}
          placeholder="検索（例: ねこ, cat）"
          aria-label="絵文字を検索"
          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>
      <div
        role="tablist"
        aria-label="カテゴリ"
        className="flex border-b border-slate-200 px-1"
      >
        {tabs.map((t, i) => {
          const sel = !searching && t.id === tab;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              id={`${id}-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={sel}
              aria-controls={`${id}-panel`}
              aria-label={t.label}
              title={t.label}
              tabIndex={t.id === tab ? 0 : -1}
              onClick={() => {
                setTab(t.id);
                setQuery("");
              }}
              onKeyDown={(e) => onTabKeyDown(e, i)}
              className={cx(
                "flex-1 border-b-2 py-1.5 text-base focus:outline-none focus-visible:bg-slate-100",
                sel
                  ? "border-blue-600"
                  : "border-transparent opacity-60 hover:opacity-100",
              )}
            >
              <span aria-hidden="true">{t.icon}</span>
            </button>
          );
        })}
      </div>
      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-label={panelLabel}
        className="h-52 overflow-y-auto p-2"
      >
        <p className="mb-1 px-1 text-xs font-medium text-slate-500">
          {panelLabel}
        </p>
        {list.length === 0 ? (
          <p className="px-1 py-6 text-center text-sm text-slate-400">
            {searching ? "見つかりませんでした" : "まだありません"}
          </p>
        ) : (
          <div
            className="grid gap-0.5"
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
          >
            {list.map((e, i) => (
              <button
                key={`${e.emoji}-${i}`}
                ref={(el) => {
                  cellRefs.current[i] = el;
                }}
                type="button"
                aria-label={e.name}
                tabIndex={i === activeIndex ? 0 : -1}
                onClick={() => select(e)}
                onKeyDown={(ev) => onCellKeyDown(ev, i)}
                onFocus={() => setActive(i)}
                onMouseEnter={() => setPreview(e)}
                onMouseLeave={() => setPreview(null)}
                className="flex aspect-square items-center justify-center rounded-md text-xl hover:bg-slate-100 focus:outline-none focus-visible:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {e.emoji}
              </button>
            ))}
          </div>
        )}
      </div>
      <div
        aria-hidden="true"
        className="flex h-10 items-center gap-2 border-t border-slate-200 px-3 text-sm text-slate-600"
      >
        {shown && (
          <>
            <span className="text-xl">{shown.emoji}</span>
            <span className="truncate">{shown.name}</span>
          </>
        )}
      </div>
    </div>
  );
}
