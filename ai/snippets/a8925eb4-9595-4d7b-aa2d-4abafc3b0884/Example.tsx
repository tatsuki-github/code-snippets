import {
  Message,
  MessageAction,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from "./Message";

const bubble = (text: string, mine = false) => (
  <div
    className={
      mine
        ? "max-w-[80%] rounded-2xl rounded-br-md bg-blue-600 px-3 py-2 text-sm text-white"
        : "max-w-[80%] rounded-2xl rounded-bl-md bg-slate-100 px-3 py-2 text-sm text-slate-900"
    }
  >
    {text}
  </div>
);

export default function Demo() {
  return (
    <div className="max-w-lg space-y-4">
      <MessageGroup>
        <Message>
          <MessageAvatar name="佐藤 美咲" />
          <MessageContent>
            <MessageHeader>
              <span className="font-medium text-slate-700">佐藤 美咲</span>
              <time dateTime="2026-11-28T10:02">10:02</time>
            </MessageHeader>
            {bubble("見積もりの件、確認しました。")}
          </MessageContent>
        </Message>
        <Message>
          <MessageAvatar name="佐藤 美咲" />
          <MessageContent>{bubble("金曜までにお返事します。")}</MessageContent>
        </Message>
      </MessageGroup>
      <Message align="end">
        <MessageAvatar name="自分" fallback="私" />
        <MessageContent>
          {bubble("ありがとうございます。よろしくお願いします。", true)}
          <MessageFooter>
            <span>既読</span>
            <MessageAction label="コピー">⧉</MessageAction>
          </MessageFooter>
        </MessageContent>
      </Message>
    </div>
  );
}
