// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  initials,
  Message,
  MessageAction,
  MessageAvatar,
  MessageContent,
  MessageGroup,
  MessageHeader,
} from "../../scripts/catalog/ui-library/Message";
import {
  Bubble,
  BubbleContent,
  BubbleReactions,
  describeReactions,
} from "../../scripts/catalog/ui-library/Bubble";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
  fileKind,
  formatBytes,
} from "../../scripts/catalog/ui-library/Attachment";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "../../scripts/catalog/ui-library/Marker";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "../../scripts/catalog/ui-library/Trace";
import {
  anchorSpacer,
  appendedAnchor,
  currentAnchor,
  distanceToEnd,
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerVisibility,
  visibleIds,
  type ScrollPosition,
} from "../../scripts/catalog/ui-library/MessageScroller";

describe("Message", () => {
  it("頭文字: 姓名の先頭、1 語なら先頭 2 文字、空なら ?", () => {
    expect(initials("佐藤 美咲")).toBe("佐美");
    expect(initials("Misaki Sato")).toBe("MS");
    expect(initials("bob")).toBe("BO");
    expect(initials("  ")).toBe("?");
  });
  it("end は左右を反転し、連続した発言の 2 件目以降のアバターは隠す", () => {
    const { container } = render(
      <MessageGroup>
        <Message align="end" data-testid="m1">
          <MessageAvatar name="佐藤 美咲" />
          <MessageContent>
            <MessageHeader>佐藤</MessageHeader>一つ目
          </MessageContent>
        </Message>
        <Message align="end">
          <MessageAvatar name="佐藤 美咲" />
          <MessageContent>二つ目</MessageContent>
        </Message>
      </MessageGroup>,
    );
    expect(screen.getByTestId("m1").className).toContain("flex-row-reverse");
    expect(screen.getAllByRole("img", { name: "佐藤 美咲" })).toHaveLength(1);
    expect(container.querySelectorAll(".invisible")).toHaveLength(1);
  });
  it("画像が読み込めないときは頭文字に切り替える。操作ボタンには名前が付く", () => {
    render(
      <>
        <MessageAvatar name="田中 一郎" src="https://example.com/x.png" />
        <MessageAction label="コピー">⧉</MessageAction>
      </>,
    );
    fireEvent.error(screen.getByRole("img", { name: "田中 一郎" }));
    expect(screen.getByRole("img", { name: "田中 一郎" }).textContent).toBe(
      "田一",
    );
    expect(screen.getByRole("button", { name: "コピー" })).toBeTruthy();
  });
});

describe("Bubble", () => {
  it("variant と align で見た目と寄せる側が変わる。ghost は幅の制限なし", () => {
    const { container } = render(
      <>
        <Bubble align="end">
          <BubbleContent>自分</BubbleContent>
        </Bubble>
        <Bubble variant="ghost">
          <BubbleContent>ghost</BubbleContent>
        </Bubble>
      </>,
    );
    const [mine, ghost] = Array.from(container.children) as HTMLElement[];
    expect(mine.className).toContain("self-end");
    expect(mine.className).toContain("max-w-[80%]");
    expect(screen.getByText("自分").className).toContain("rounded-br-md");
    expect(ghost.className).toContain("max-w-full");
  });
  it("href でリンク、onClick でボタンになる", async () => {
    const onClick = vi.fn();
    render(
      <>
        <Bubble>
          <BubbleContent href="https://example.com">リンク</BubbleContent>
        </Bubble>
        <Bubble>
          <BubbleContent onClick={onClick}>候補</BubbleContent>
        </Bubble>
      </>,
    );
    expect(
      screen.getByRole("link", { name: "リンク" }).getAttribute("href"),
    ).toBe("https://example.com");
    await userEvent.click(screen.getByRole("button", { name: "候補" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it("リアクション: 押せないときはまとめて読み上げ、押せるときは aria-pressed のボタン", async () => {
    const reactions = [
      { emoji: "👍", label: "いいね", count: 3 },
      { emoji: "🎉", label: "お祝い", count: 1, active: true },
    ];
    expect(describeReactions(reactions)).toBe("いいね 3 件、お祝い");
    const onToggle = vi.fn();
    const { rerender } = render(<BubbleReactions reactions={reactions} />);
    expect(
      screen.getByRole("img", { name: "リアクション: いいね 3 件、お祝い" }),
    ).toBeTruthy();
    rerender(<BubbleReactions reactions={reactions} onToggle={onToggle} />);
    const party = screen.getByRole("button", { name: "お祝い 1 件" });
    expect(party.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "いいね 3 件" }));
    expect(onToggle).toHaveBeenCalledWith("👍");
    rerender(<BubbleReactions reactions={[]} />);
    expect(screen.queryByRole("group")).toBeNull();
  });
});

describe("Attachment", () => {
  it("バイト数と種類の表示", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 * 1024 * 12.4)).toBe("12 MB");
    expect(formatBytes(-1)).toBe("");
    expect(fileKind("見積書.PDF")).toBe("PDF");
    expect(fileKind("README")).toBe("FILE");
  });
  it("送信中は aria-busy と進み具合、失敗は赤枠と文で伝える", () => {
    const { container, rerender } = render(
      <Attachment state="uploading" progress={140}>
        <AttachmentMedia name="a.docx" />
        <AttachmentContent>
          <AttachmentTitle>a.docx</AttachmentTitle>
        </AttachmentContent>
      </Attachment>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "100",
    );
    expect(screen.getByText("a.docx").className).toContain("animate-pulse");
    rerender(
      <Attachment state="error">
        <AttachmentContent>
          <AttachmentTitle>a.docx</AttachmentTitle>
          <AttachmentDescription>大きすぎます</AttachmentDescription>
        </AttachmentContent>
      </Attachment>,
    );
    expect(root.getAttribute("aria-busy")).toBeNull();
    expect(root.className).toContain("border-red-300");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
  it("カード全体のボタンと個別の操作をそれぞれ押せる。画像が読めないときはアイコンへ", async () => {
    const open = vi.fn();
    const remove = vi.fn();
    render(
      <Attachment>
        <AttachmentMedia
          variant="image"
          src="https://example.com/a.png"
          alt="写真"
        />
        <AttachmentTrigger label="写真を開く" onClick={open} />
        <AttachmentActions>
          <AttachmentAction label="写真を削除" onClick={remove}>
            ✕
          </AttachmentAction>
        </AttachmentActions>
      </Attachment>,
    );
    fireEvent.error(screen.getByRole("img", { name: "写真" }));
    expect(screen.queryByRole("img")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "写真を削除" }));
    await userEvent.click(screen.getByRole("button", { name: "写真を開く" }));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe("Marker", () => {
  it("区切り・状態表示・ボタンになる。アイコンは読み上げない", async () => {
    const onClick = vi.fn();
    render(
      <>
        <Marker variant="separator">
          <MarkerContent>11月28日</MarkerContent>
        </Marker>
        <Marker role="status">
          <MarkerIcon>●</MarkerIcon>
          <MarkerContent shimmer>作成中</MarkerContent>
        </Marker>
        <Marker onClick={onClick}>参加しました</Marker>
        <Marker href="https://example.com">リンク</Marker>
      </>,
    );
    expect(screen.queryByRole("separator")).toBeNull();
    expect(screen.getByText("11月28日").parentElement!.dataset.variant).toBe(
      "separator",
    );
    expect(screen.getByRole("status").textContent).toBe("●作成中");
    expect(screen.getByText("●").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("作成中").className).toContain("animate-pulse");
    await userEvent.click(screen.getByRole("button", { name: "参加しました" }));
    expect(onClick).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "リンク" })).toBeTruthy();
  });
});

describe("Trace", () => {
  it("状態は読み上げ用の文字でも伝え、アイコンは隠す", () => {
    render(
      <Trace>
        <TraceLine status="error">
          <TraceIcon />
          <TraceTitle>接続</TraceTitle>
        </TraceLine>
        <TraceLine>
          <TraceIcon />
          <TraceTitle>整理</TraceTitle>
        </TraceLine>
        <TraceLine status="running" srStatus={false}>
          <TraceTitle>作成中です</TraceTitle>
        </TraceLine>
      </Trace>,
    );
    expect(screen.getByText("（エラー）").className).toBe("sr-only");
    expect(screen.queryByText("（完了）")).toBeNull();
    expect(screen.queryByText("（実行中）")).toBeNull();
    expect(screen.getByText("接続").className).toContain("text-red-700");
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("折りたたみ: aria-expanded と aria-controls、keepMounted なら閉じても残る。制御もできる", async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <TraceCollapsible onOpenChange={onOpenChange}>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceTitle>検索</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>詳細</TraceCollapsibleContent>
      </TraceCollapsible>,
    );
    const btn = screen.getByRole("button", { name: /検索/ });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("詳細")).toBeNull();
    await userEvent.click(btn);
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(
      document.getElementById(btn.getAttribute("aria-controls")!)!.textContent,
    ).toBe("詳細");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    rerender(
      <TraceCollapsible open={false}>
        <TraceCollapsibleTrigger>検索</TraceCollapsibleTrigger>
        <TraceCollapsibleContent keepMounted>詳細</TraceCollapsibleContent>
      </TraceCollapsible>,
    );
    expect((screen.getByText("詳細") as HTMLElement).hidden).toBe(true);
  });
  it("TraceCollapsible の外で使うと分かりやすいエラー", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(<TraceCollapsibleTrigger>x</TraceCollapsibleTrigger>),
    ).toThrow(/TraceCollapsible の中/);
    err.mockRestore();
  });
});

describe("MessageScroller の計算", () => {
  it("末尾までの距離・質問をそろえる余白・見えている項目", () => {
    expect(
      distanceToEnd({ scrollTop: 700, scrollHeight: 1000, clientHeight: 300 }),
    ).toBe(0);
    expect(
      distanceToEnd(
        { scrollTop: 700, scrollHeight: 1100, clientHeight: 300 },
        100,
      ),
    ).toBe(0);
    expect(anchorSpacer(1000, 48, 300, 1100)).toBe(152);
    expect(anchorSpacer(100, 48, 300, 1100)).toBe(0);
    const items = [0, 1, 2, 3].map((i) => ({
      id: `m${i}`,
      top: i * 100,
      bottom: i * 100 + 100,
      anchor: i % 2 === 0,
    }));
    expect(visibleIds(items, 150, 350)).toEqual(["m1", "m2", "m3"]);
    expect(currentAnchor(items, 150, 350, 48)).toBe("m0");
    expect(currentAnchor(items, 160, 360, 48)).toBe("m2");
    expect(
      currentAnchor(
        [{ id: "a", top: 500, bottom: 600, anchor: true }],
        0,
        300,
        0,
      ),
    ).toBeNull();
  });
  it("末尾に増えた質問だけを拾い、先頭に増えたものは拾わない", () => {
    const prev = new Set(["a", "b"]);
    expect(appendedAnchor(prev, ["a", "b", "q", "r"], new Set(["q"]))).toBe(
      "q",
    );
    expect(appendedAnchor(prev, ["q", "a", "b"], new Set(["q"]))).toBeNull();
    expect(appendedAnchor(prev, ["a", "b", "c"], new Set(["q"]))).toBeNull();
  });
});

// ---- jsdom で簡易な配置を再現する（各項目 100px、表示領域 300px） ----
const H = 100;
const VIEW = 300;
function fakeLayout() {
  const orig = HTMLElement.prototype.getBoundingClientRect;
  const vp = () => document.querySelector<HTMLElement>('[role="region"]')!;
  const items = () =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-message-id]"));
  const spacerH = () =>
    parseFloat(
      (
        document.querySelector<HTMLElement>('[role="log"]')!
          .nextElementSibling as HTMLElement
      ).style.height || "0",
    );
  const rect = (top: number, h: number) =>
    ({
      top,
      bottom: top + h,
      height: h,
      left: 0,
      right: 100,
      width: 100,
      x: 0,
      y: top,
      toJSON() {},
    }) as DOMRect;
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const v = vp();
    if (!v) return orig.call(this);
    if (this === v) return rect(0, VIEW);
    const st = v.scrollTop;
    const idx = items().indexOf(this);
    if (idx >= 0) return rect(idx * H - st, H);
    if (this.previousElementSibling?.getAttribute("role") === "log")
      return rect(items().length * H - st, spacerH());
    return orig.call(this);
  };
  let top = 0;
  const install = () => {
    const v = vp();
    Object.defineProperty(v, "clientHeight", {
      configurable: true,
      get: () => VIEW,
    });
    Object.defineProperty(v, "scrollHeight", {
      configurable: true,
      get: () => items().length * H + spacerH(),
    });
    Object.defineProperty(v, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (t: number) =>
        void (top = Math.max(
          0,
          Math.min(t, items().length * H + spacerH() - VIEW),
        )),
    });
  };
  return {
    install,
    restore: () => void (HTMLElement.prototype.getBoundingClientRect = orig),
    scrollBy: (t: number) => {
      top = t;
    },
  };
}

type M = { id: string; anchor?: boolean };
let api: ReturnType<typeof useMessageScroller> | null = null;
let setList: (fn: (m: M[]) => M[]) => void = () => {};
function Harness({
  initial,
  position = "end",
}: {
  initial: M[];
  position?: ScrollPosition;
}) {
  const [list, set] = useState(initial);
  setList = set;
  function Inner() {
    api = useMessageScroller();
    const { currentAnchorId } = useMessageScrollerVisibility();
    return <span data-testid="current">{currentAnchorId ?? ""}</span>;
  }
  return (
    <MessageScrollerProvider defaultScrollPosition={position}>
      <Inner />
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent>
            {list.map((m) => (
              <MessageScrollerItem
                key={m.id}
                messageId={m.id}
                scrollAnchor={m.anchor}
              >
                {m.id}
              </MessageScrollerItem>
            ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
const ten = (): M[] =>
  Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, anchor: i % 2 === 0 }));

describe("MessageScroller の動き", () => {
  let layout: ReturnType<typeof fakeLayout>;
  afterEach(() => layout?.restore());
  const mount = (initial: M[], position?: ScrollPosition) => {
    layout = fakeLayout();
    // 描画前に寸法を差し替えるため、空で描画してから中身を入れる
    const r = render(<Harness initial={[]} position={position} />);
    layout.install();
    act(() => setList(() => initial));
    return { ...r, vp: screen.getByRole("region", { name: "メッセージ" }) };
  };
  const userScroll = (vp: HTMLElement, t: number) => {
    fireEvent.wheel(vp);
    layout.scrollBy(t);
    fireEvent.scroll(vp);
  };

  it("表示領域は名前付き region で、中身は role=log", () => {
    const { vp } = mount(ten());
    expect(vp.tabIndex).toBe(0);
    const log = screen.getByRole("log");
    expect(log.getAttribute("aria-relevant")).toBe("additions");
  });
  it("開いたときは末尾。末尾を見ている間は追記に追従し、最新へボタンは出ない", () => {
    const { vp } = mount(ten());
    expect(vp.scrollTop).toBe(700);
    const btn = screen.getByText("↓ 最新へ") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute("aria-hidden")).toBe("true");
    act(() => setList((l) => [...l, { id: "x1" }]));
    expect(vp.scrollTop).toBe(800);
  });
  it("上へ戻って読んでいる間は追記しても動かず、ボタンで末尾へ戻れる", () => {
    const { vp } = mount(ten());
    act(() => userScroll(vp, 250));
    act(() => setList((l) => [...l, { id: "x1" }]));
    expect(vp.scrollTop).toBe(250);
    const btn = screen.getByRole("button", {
      name: "↓ 最新へ",
    }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    expect(vp.scrollTop).toBe(800);
  });
  it("先頭に履歴を足しても、見ている項目の位置を変えない", () => {
    const { vp } = mount(ten());
    act(() => userScroll(vp, 250));
    act(() => setList((l) => [{ id: "old1" }, { id: "old2" }, ...l]));
    expect(vp.scrollTop).toBe(450);
  });
  it("新しい質問を上端（直前の項目を 48px 見せる）にそろえ、足りない高さを余白で補う", () => {
    const { vp } = mount(ten());
    act(() => setList((l) => [...l, { id: "q", anchor: true }]));
    expect(vp.scrollTop).toBe(1000 - 48);
    expect(screen.getByTestId("current").textContent).toBe("q");
    // 回答が伸びても質問の位置は変わらない
    act(() => setList((l) => [...l, { id: "a" }]));
    expect(vp.scrollTop).toBe(952);
    act(() => setList((l) => [...l, { id: "a2" }, { id: "a3" }]));
    expect(vp.scrollTop).toBe(952);
  });
  it("start・last-anchor で開ける。指定の発言へ移動できる", () => {
    const { vp, unmount } = mount(ten(), "start");
    expect(vp.scrollTop).toBe(0);
    act(() => void api!.scrollToMessage("m6"));
    expect(vp.scrollTop).toBe(600 - 48);
    expect(api!.scrollToMessage("none")).toBe(false);
    unmount();
    layout.restore();
    const second = mount(ten(), "last-anchor");
    expect(second.vp.scrollTop).toBe(800 - 48);
  });
});
