import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "./Trace";

export default function Demo() {
  return (
    <Trace className="max-w-md" aria-label="作業の経過">
      <TraceLine>
        <TraceIcon />
        <TraceTitle>依頼内容を整理</TraceTitle>
      </TraceLine>
      <TraceCollapsible defaultOpen>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceIcon />
            <TraceTitle>社内規程を検索</TraceTitle>
            <TraceDescription>3 件</TraceDescription>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <ul className="space-y-1 py-1 text-xs">
            <li>就業規則 第12条（休暇）</li>
            <li>旅費規程 第4条（精算期限）</li>
            <li>経費精算マニュアル 2.3</li>
          </ul>
        </TraceCollapsibleContent>
      </TraceCollapsible>
      <TraceLine status="error">
        <TraceIcon />
        <TraceTitle>勤怠システムに接続</TraceTitle>
        <TraceDescription>認証の期限切れ</TraceDescription>
      </TraceLine>
      <TraceLine status="running">
        <TraceIcon />
        <TraceTitle>回答を作成中</TraceTitle>
      </TraceLine>
      <TraceLine status="pending">
        <TraceIcon />
        <TraceTitle>出典を確認</TraceTitle>
      </TraceLine>
    </Trace>
  );
}
