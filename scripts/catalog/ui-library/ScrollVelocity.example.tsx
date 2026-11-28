import { ScrollVelocity } from "./ScrollVelocity";

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-2 rounded-lg bg-white py-6">
      <ScrollVelocity baseVelocity={50}>
        {["つくる・ためす・ふりかえる ・", "BUILD ・ TRY ・ LEARN ・"]}
      </ScrollVelocity>
      <p className="px-6 text-sm text-slate-500">
        ページをスクロールすると、速さと向きが変わります
      </p>
    </div>
  );
}
