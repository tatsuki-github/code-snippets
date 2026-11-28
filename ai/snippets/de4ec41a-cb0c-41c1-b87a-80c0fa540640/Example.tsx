import { ImagesBadge } from "./ImagesBadge";

const thumb = (h: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 56"><rect width="44" height="56" fill="hsl(${h},75%,60%)"/><circle cx="22" cy="22" r="9" fill="#fff" fill-opacity=".7"/></svg>`)}`;

export default function Demo() {
  return (
    <div className="flex flex-wrap items-center gap-6 px-6 pb-6 pt-24">
      <ImagesBadge images={[thumb(10), thumb(200), thumb(280)]} href="#gallery">
        作品集 3 点
      </ImagesBadge>
      <ImagesBadge
        images={[thumb(40), thumb(120), thumb(170), thumb(230), thumb(320)]}
      >
        新着の写真
      </ImagesBadge>
    </div>
  );
}
