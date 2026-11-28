import { Globe, type GlobeArc, type GlobeMarker } from "./Globe";

const markers: GlobeMarker[] = [
  { label: "東京", lat: 35.7, lon: 139.7 },
  { label: "シンガポール", lat: 1.35, lon: 103.8 },
  { label: "シドニー", lat: -33.9, lon: 151.2 },
  { label: "サンフランシスコ", lat: 37.8, lon: -122.4 },
  { label: "ロンドン", lat: 51.5, lon: -0.1 },
];

const arcs: GlobeArc[] = [
  { from: [35.7, 139.7], to: [1.35, 103.8] },
  { from: [35.7, 139.7], to: [-33.9, 151.2] },
  { from: [35.7, 139.7], to: [37.8, -122.4] },
  { from: [1.35, 103.8], to: [51.5, -0.1] },
];

export default function Demo() {
  return (
    <div className="rounded-2xl bg-slate-950 p-6">
      <Globe
        aria-label="拠点をつなぐ地球儀（東京・シンガポール・シドニー・サンフランシスコ・ロンドン）"
        markers={markers}
        arcs={arcs}
        size={340}
      />
      <p className="mt-3 text-center text-xs text-slate-400">
        ドラッグ、または矢印キーで回せます
      </p>
    </div>
  );
}
