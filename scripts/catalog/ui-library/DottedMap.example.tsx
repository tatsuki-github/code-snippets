import { DottedMap, WorldMap, type MapConnection } from "./DottedMap";

const tokyo = { lat: 35.7, lon: 139.7, label: "東京" };
const connections: MapConnection[] = [
  { from: tokyo, to: { lat: 37.8, lon: -122.4, label: "サンフランシスコ" } },
  { from: tokyo, to: { lat: 51.5, lon: -0.1, label: "ロンドン" } },
  { from: tokyo, to: { lat: -33.9, lon: 151.2, label: "シドニー" } },
  {
    from: { lat: 51.5, lon: -0.1, label: "ロンドン" },
    to: { lat: -23.5, lon: -46.6, label: "サンパウロ" },
  },
];

export default function Demo() {
  return (
    <div className="space-y-6 p-4">
      <WorldMap
        aria-label="東京から各拠点への接続を示す世界地図"
        connections={connections}
      />
      <DottedMap
        aria-label="営業所のある都市"
        markers={[
          tokyo,
          { lat: 34.7, lon: 135.5, label: "大阪" },
          { lat: 1.35, lon: 103.8, label: "シンガポール" },
        ]}
        dotColor="#94a3b8"
        className="rounded-xl bg-slate-900 p-4"
      />
    </div>
  );
}
