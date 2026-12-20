// 하단 탭(휴대폰) / 상단 오른쪽 탭(PC): 지도·내 예산·관심단지·임장기·안내
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { call } from "./bridge";

const TABS: [string, string, string][] = [
  ["map", "🗺️", "지도"],
  ["bud", "💰", "내 예산"],
  ["fav", "⭐", "관심단지"],
  ["blog", "📝", "임장기"],
  ["info", "ℹ️", "안내"],
];

export function TabBar() {
  const [cur, setCur] = useState("map");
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
          <b>{ic}</b>
          {name}
        </button>
      ))}
    </div>,
    host,
  );
}
