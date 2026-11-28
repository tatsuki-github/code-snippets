import { FollowingPointer, Pointer, SmoothCursor } from "./CustomCursor";

const Card = ({
  title,
  text,
  tone,
}: {
  title: string;
  text: string;
  tone: string;
}) => (
  <div
    className={["flex h-40 flex-col justify-end rounded-2xl p-5", tone].join(
      " ",
    )}
  >
    <p className="font-semibold text-slate-900">{title}</p>
    <p className="text-sm text-slate-600">{text}</p>
  </div>
);

export default function Demo() {
  return (
    <div className="grid gap-4 p-4 md:grid-cols-3">
      <Pointer cursor={<span className="block text-2xl">👆</span>}>
        <Card
          title="Pointer"
          text="この中ではカーソルが指の絵になります"
          tone="bg-amber-100"
        />
      </Pointer>
      <SmoothCursor>
        <Card
          title="SmoothCursor"
          text="ばねで少し遅れて付いてきます"
          tone="bg-sky-100"
        />
      </SmoothCursor>
      <FollowingPointer name="山田">
        <Card
          title="FollowingPointer"
          text="名前付きの矢印が付いてきます"
          tone="bg-emerald-100"
        />
      </FollowingPointer>
    </div>
  );
}
