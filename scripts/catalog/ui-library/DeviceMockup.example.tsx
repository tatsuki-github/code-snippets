import {
  BrowserMockup,
  CodeMockup,
  PhoneMockup,
  WindowMockup,
} from "./DeviceMockup";

const Screen = ({ label }: { label: string }) => (
  <div className="flex h-full min-h-40 flex-col gap-3 bg-gradient-to-br from-sky-50 to-indigo-100 p-5">
    <div className="h-3 w-1/2 rounded bg-indigo-300/70" />
    <div className="h-2 w-3/4 rounded bg-slate-300/70" />
    <div className="h-2 w-2/3 rounded bg-slate-300/70" />
    <p className="mt-auto text-xs text-slate-500">{label}</p>
  </div>
);

export default function Demo() {
  return (
    <div className="grid gap-8 p-4 lg:grid-cols-2">
      <BrowserMockup url="https://example.com/dashboard">
        <Screen label="ダッシュボード" />
      </BrowserMockup>
      <WindowMockup title="メモ帳" dark>
        <p className="p-5 text-sm">
          今日やること: 資料の確認、山田さんへの返信
        </p>
      </WindowMockup>
      <div className="flex justify-center gap-6">
        <PhoneMockup width={180}>
          <Screen label="iPhone 風" />
        </PhoneMockup>
        <PhoneMockup variant="android" width={180} aria-label="Android の画面">
          <Screen label="Android 風" />
        </PhoneMockup>
      </div>
      <CodeMockup
        lines={[
          "npm create sample-app@latest",
          {
            prefix: ">",
            code: "依存パッケージをインストールしています…",
            tone: "muted",
          },
          { prefix: ">", code: "完了しました", tone: "success" },
          "npm run dev",
        ]}
      />
    </div>
  );
}
