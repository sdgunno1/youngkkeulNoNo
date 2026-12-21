// 하단 탭(휴대폰) / 상단 오른쪽 탭(PC): 지도·내 예산·관심단지·임장기·안내
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { call, useYN } from "./bridge";
import { Icon } from "./viz";

const TABS: [string, string, string][] = [
  ["map", "map", "지도"],
  ["bud", "won", "내 예산"],
  ["fav", "star", "관심단지"],
  ["blog", "note", "임장기"],
  ["info", "info", "안내"],
];

export function TabBar() {
  const [cur, setCur] = useState("map");
  const nNews = useYN()?.CHIP.news ?? 0;
  useEffect(() => {
    const on = (e: Event) => setCur((e as CustomEvent<string>).detail);
    addEventListener("yn:tab", on);
    return () => removeEventListener("yn:tab", on);
  }, []);
  const host = document.getElementById("app");
  if (!host) return null;
  return createPortal(
    <div className="tabbar">
      {TABS.map(([t, ic, name]) => (
        <button key={t} data-t={t} className={cur === t ? "on" : ""} onClick={() => call("goTab", t)}>
          <b><Icon n={ic} /></b>
          {name}
          {t === "fav" && nNews > 0 && <i className="tbadge" aria-label={`새 거래가 있는 관심단지 ${nNews}곳`}>{nNews}</i>}
        </button>
      ))}
    </div>,
    host,
  );
}
