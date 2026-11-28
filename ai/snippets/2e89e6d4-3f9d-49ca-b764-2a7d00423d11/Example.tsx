import { LampHeader, LightRays, Spotlight, SpotlightNew } from "./Spotlight";

export default function Demo() {
  return (
    <div className="grid max-w-4xl gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Spotlight
          className="h-48 rounded-xl bg-slate-950"
          fill="rgb(255 255 255)"
        >
          <p className="p-5 text-lg font-bold text-white">
            斜めのスポットライト
          </p>
        </Spotlight>
        <SpotlightNew className="h-48 rounded-xl bg-slate-950">
          <p className="p-5 text-lg font-bold text-white">左右から揺れる光</p>
        </SpotlightNew>
        <LightRays
          className="h-48 rounded-xl bg-slate-900"
          color="rgb(250 204 21 / 0.3)"
        >
          <p className="flex h-48 items-end p-5 text-lg font-bold text-white">
            上から差す光の筋
          </p>
        </LightRays>
      </div>
      <LampHeader>
        <h2 className="bg-gradient-to-br from-slate-200 to-slate-500 bg-clip-text py-4 text-4xl font-bold tracking-tight text-transparent">
          道具をそろえて、
          <br />
          正しく作る
        </h2>
      </LampHeader>
    </div>
  );
}
