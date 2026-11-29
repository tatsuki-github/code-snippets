import {
  bannerText,
  maintenanceStatus,
  type MaintenanceWindow,
} from "./maintenanceWindow";

const JST = 540;
const windows: MaintenanceWindow[] = [
  {
    kind: "weekly",
    id: "weekly-db",
    title: "定期メンテナンス",
    weekday: 3,
    startMinute: 2 * 60,
    durationMinutes: 60,
  }, // 毎週水曜 2:00〜3:00（日本時間）
  {
    kind: "once",
    id: "upgrade",
    title: "基盤の更新",
    start: Date.UTC(2026, 5, 14, 15, 0),
    end: Date.UTC(2026, 5, 14, 18, 0),
  },
];
const now = Date.UTC(2026, 5, 9, 16, 30); // 日本時間 6/10（水）1:30
const status = maintenanceStatus(windows, { now, timezoneOffsetMinutes: JST });
console.log(status.state, bannerText(status, JST)); // upcoming: 6/10 02:00 〜 …
