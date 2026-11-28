import {
  Notification,
  NotificationsProvider,
  useNotifications,
} from "./Notification";

const btn =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100";

function Buttons() {
  const n = useNotifications();

  function save() {
    const id = n.show({
      title: "保存しています",
      message: "スニペットをアップロード中です",
      loading: true,
      withCloseButton: false,
    });
    window.setTimeout(() => {
      n.update(id, {
        title: "保存しました",
        message: "3 件のスニペットを保存しました",
        loading: false,
        color: "green",
        icon: "✓",
        withCloseButton: true,
        autoClose: 3000,
      });
    }, 1500);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={btn}
        onClick={() =>
          n.show({
            title: "新しいコメント",
            message: "山田さんが Button.tsx にコメントしました",
            icon: "💬",
          })
        }
      >
        通知を出す
      </button>
      <button type="button" className={btn} onClick={save}>
        保存（読み込み → 完了）
      </button>
      <button
        type="button"
        className={btn}
        onClick={() =>
          n.show({
            title: "同期に失敗しました",
            message: "ネットワークを確認してください",
            color: "red",
            icon: "!",
            autoClose: false,
          })
        }
      >
        エラー（消えない）
      </button>
      <button
        type="button"
        className={btn}
        onClick={() => n.message("コピーしました", { type: "success" })}
      >
        メッセージ
      </button>
      <button type="button" className={btn} onClick={() => n.clean()}>
        すべて消す
      </button>
    </div>
  );
}

export default function Demo() {
  return (
    <NotificationsProvider position="top-right" limit={4}>
      <div className="max-w-md space-y-4">
        <Buttons />
        <div className="space-y-2">
          <Notification title="お知らせ" withCloseButton={false}>
            11/30 2:00〜4:00 はメンテナンスのため停止します。
          </Notification>
          <Notification
            title="バックアップ完了"
            color="green"
            icon="✓"
            onClose={() => undefined}
          >
            すべてのスニペットを保存しました。
          </Notification>
          <Notification title="読み込み中" loading withCloseButton={false}>
            サンプル株式会社のデータを取得しています…
          </Notification>
        </div>
      </div>
    </NotificationsProvider>
  );
}
