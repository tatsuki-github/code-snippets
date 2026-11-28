import { useState } from "react";
import {
  Questionnaire,
  type Answers,
  type QuestionItem,
} from "./Questionnaire";

const items: QuestionItem[] = [
  {
    name: "purpose",
    type: "single",
    title: "導入の目的を教えてください",
    required: true,
    choices: [
      {
        value: "faq",
        label: "社内の問い合わせ対応",
        description: "総務・情シスへの質問を減らしたい",
      },
      {
        value: "search",
        label: "文書検索",
        description: "規程やマニュアルを探しやすくしたい",
      },
      { value: "other", label: "その他" },
    ],
  },
  {
    name: "otherDetail",
    type: "text",
    title: "具体的に教えてください",
    required: true,
    placeholder: "例: 営業日報の要約",
    when: (a) => a.purpose === "other",
  },
  {
    name: "sources",
    type: "multiple",
    title: "つなぎたいデータを選んでください",
    description: "2 個まで選べます。あとから増やせます。",
    max: 2,
    choices: [
      { value: "sharepoint", label: "SharePoint" },
      { value: "box", label: "Box" },
      { value: "notion", label: "Notion" },
      { value: "slack", label: "Slack" },
    ],
  },
  {
    name: "comment",
    type: "text",
    multiline: true,
    title: "ご要望があればお書きください",
    skippable: true,
    inputLabel: "ご要望",
  },
];

export default function Demo() {
  const [result, setResult] = useState<Answers | null>(null);
  if (result)
    return (
      <div className="max-w-md space-y-2">
        <p className="font-medium">ご回答ありがとうございました。</p>
        <pre className="rounded bg-slate-50 p-3 text-xs">
          {JSON.stringify(result, null, 2)}
        </pre>
      </div>
    );
  return (
    <Questionnaire className="max-w-md" items={items} onSubmit={setResult} />
  );
}
