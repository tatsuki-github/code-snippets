import { EncryptedText, HyperText } from "./HyperText";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-5 rounded-lg bg-slate-950 p-6 text-slate-100">
      <HyperText
        as="h2"
        className="font-mono text-3xl font-bold tracking-widest"
      >
        HYPER TEXT
      </HyperText>
      <p className="text-sm text-slate-400">
        ↑ マウスを乗せるともう一度再生します
      </p>
      <HyperText as="p" className="text-2xl font-bold">
        ようこそ、山田さん
      </HyperText>
      <EncryptedText
        as="p"
        className="font-mono text-lg"
        revealedClassName="text-emerald-300"
        encryptedClassName="text-slate-500"
      >
        アクセスキーを確認しました。ACCESS GRANTED
      </EncryptedText>
    </div>
  );
}
