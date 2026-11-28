import { BackgroundImage } from "./BackgroundImage";

// 外部画像の代わりに、夕暮れの街並み風 SVG を data URI で用意する
const city = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e3a8a"/><stop offset=".6" stop-color="#f472b6"/><stop offset="1" stop-color="#fdba74"/></linearGradient></defs><rect width="400" height="200" fill="url(#s)"/><circle cx="300" cy="120" r="30" fill="#fde68a"/><path d="M0 200V130h30v-30h25v40h20V90h30v50h25v-60h35v70h20v-40h30v40h25V110h30v30h25v-50h40v40h20v-20h25v90z" fill="#0f172a"/></svg>',
)}`;

export default function Demo() {
  return (
    <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <BackgroundImage
        src={city}
        radius="lg"
        minHeight={180}
        overlay={{
          gradient:
            "linear-gradient(to top, rgba(15,23,42,.85), rgba(15,23,42,.1))",
        }}
        className="flex flex-col justify-end p-5 sm:col-span-2"
      >
        <h3 className="text-xl font-bold text-white">夕暮れの街を走る</h3>
        <p className="mt-1 text-sm text-white/80">
          背景画像の上に見出しとボタンを重ねた例です。
        </p>
        <button
          type="button"
          className="mt-3 self-start rounded-md bg-white px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100"
        >
          詳しく見る
        </button>
      </BackgroundImage>
      <BackgroundImage
        src={city}
        radius="md"
        minHeight={120}
        overlay={{ color: "#000", opacity: 0.35 }}
        className="flex items-center justify-center p-4"
      >
        <span className="text-lg font-semibold text-white">暗幕 35%</span>
      </BackgroundImage>
      <BackgroundImage
        src="data:image/png;base64,AAAA"
        radius="md"
        minHeight={120}
        fallbackColor="#e2e8f0"
        className="flex items-center justify-center p-4"
      >
        <span className="text-sm text-slate-600">
          読み込めないときは背景色で表示
        </span>
      </BackgroundImage>
    </div>
  );
}
