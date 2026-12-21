// 단지·동·구 검색칸과 결과 목록(.sbox 안). 찾기는 기존 코드(searchFind)가 하고 목록만 여기서 그린다
import { createPortal } from "react-dom";
import { useRef, useState } from "react";
import { call } from "./bridge";
import { Icon } from "./viz";

interface Found { ls: { i: number; t: string }[]; as: { gi: number; li: number; nm: string; sub: string }[] }

export function SearchBox() {
  const [res, setRes] = useState<Found | "wait" | null>(null);
  const inp = useRef<HTMLInputElement>(null);
  const host = document.querySelector(".sbox");
  const run = () => {
    const s = inp.current!.value.trim();
    if (!s) { setRes(null); return; }
    // 검색 자료를 처음 불러오는 중이면 null → 다 받으면 지금 칸의 글자로 다시 찾음
    const r = call("searchFind", s, run) as Found | null;
    setRes(r ?? "wait");
  };
  if (!host) return null;
  const hide = () => setRes(null);
  return createPortal(
    <>
      <input id="q" ref={inp} placeholder="단지·동·구 검색" autoComplete="off" onChange={run} />
      <button className="sfind" onClick={() => { hide(); call("rankSheet", "top"); }} aria-label="내 조건으로 찾기" title="내 조건으로 찾기"><Icon n="sliders" s={18} /></button>
      <div id="sres" style={{ display: res ? "block" : "none" }}>
        {res === "wait" ? <div>불러오는 중…</div>
          : res && (res.ls.length + res.as.length ? (
            <>
              {res.ls.map((l) => <div key={"l" + l.i} onClick={() => { hide(); inp.current!.blur(); call("goLeaf", l.i); }}><em className="kd">지역</em>{l.t}</div>)}
              {res.as.map((a) => <div key={"a" + a.gi} onClick={() => { hide(); call("goApt", a.gi, a.li); }}><em className="kd">단지</em>{a.nm}<small>{a.sub}</small></div>)}
            </>
          ) : <div>결과 없음</div>)}
      </div>
    </>,
    host,
  );
}
