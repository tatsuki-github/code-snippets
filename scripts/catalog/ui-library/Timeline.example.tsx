import { Timeline } from "./Timeline";

export default function Demo() {
  return (
    <Timeline
      events={[
        { id: "1", title: "注文を受け付けました", time: "10/30 09:12", state: "done" },
        { id: "2", title: "発送しました", time: "10/31 14:03", description: "配送業者: ヤマト運輸", state: "done" },
        { id: "3", title: "配達中", time: "11/01 08:40", state: "current" },
        { id: "4", title: "お届け予定", description: "11/01 午後", state: "upcoming" },
      ]}
    />
  );
}
