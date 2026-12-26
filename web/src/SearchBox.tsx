// 단지·동·구 검색칸과 결과 목록(.sbox 안). 찾기는 기존 코드(searchFind)가 하고 목록만 여기서 그린다
// 오른쪽 버튼 = 필터 판(지도 거르기 + 맨 위 '내 조건으로 찾기'). 거르기가 켜져 있으면 점 표시
// 결과에서 단지·구를 고르면 지금 기록 칸에 검색어·목록 스크롤을 적어 두고(srchLeave), 그 화면에서 뒤로 가면 같은 결과 목록을 다시 연다(지도 코드가 yn:srch로 알림)
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { call, useYN, usePop } from "./bridge";
import { active } from "./RightMenu";
import { Icon } from "./viz";

/** 바로 열기 링크(#go=cost·#go=jeonse)로 검색칸이 열렸을 때 목록 자리에 보이는 한 줄. 글자를 적으면 결과로 바뀜 */
const ASK: Record<string, string> = { cost: "단지를 고르면 필요한 돈을 보여 줘요", jeonse: "단지를 고르면 전세 위험 신호를 보여 줘요" };
interface Found { ls: { i: number; t: string }[]; as: { gi: number; li: number; nm: string; sub: string }[] }
/** 검색 자료(data/search.json)를 못 받았을 때 searchFind가 주는 값 */
interface Fail { err: 1 }

export function SearchBox() {
  const [res, setRes] = useState<Found | Fail | "wait" | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const inp = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  /** 뒤로 가기로 다시 열 때 맞출 결과 목록 스크롤 */
  const reSy = useRef<number | null>(null);
  const yn = useYN(), open = usePop() === "filter", on = !!yn && active(yn.S).filter;
  const host = document.querySelector(".sbox");
  // 결과 목록이 열려 있으면 윗줄을 레이어·내 위치·AI 버튼보다 위로(목록이 버튼 밑에 깔리지 않게)
  const show = !!(res || ask);
  useEffect(() => { document.querySelector(".top")?.classList.toggle("sopen", show); }, [show]);
  const run = () => {
    const s = inp.current!.value.trim();
    if (!s) { setRes(null); return; }
    // 검색 자료를 처음 불러오는 중이면 null → 다 받으면 지금 칸의 글자로 다시 찾음
    const r = call("searchFind", s, run) as Found | Fail | null;
    setRes(r ?? "wait");
  };
  // 지도 코드가 여닫음: 고른 화면에서 뒤로 오면 같은 검색어로 다시 열고(그때 스크롤), 앞으로 가면 닫음
  useEffect(() => {
    const f = (e: Event) => {
      const o = (e as CustomEvent<{ q: string; sy?: number; go?: string } | null>).detail;
      setAsk((o?.go && ASK[o.go]) || null);
      if (!o) { setRes(null); return; }
      if (inp.current && (o.q || o.go)) inp.current.value = o.q;
      if (o.go && !o.q) inp.current?.focus();
      reSy.current = o.sy ?? 0;
      run();
    };
    addEventListener("yn:srch", f);
    return () => removeEventListener("yn:srch", f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (reSy.current != null && res && res !== "wait" && box.current) { box.current.scrollTop = reSy.current; reSy.current = null; } }, [res]);
  if (!host) return null;
  const hide = () => { setRes(null); setAsk(null); };
  /** 고른 화면에서 뒤로 오면 이 결과 목록으로 돌아오게 지금 기록 칸에 적음 */
  const leave = () => { call("srchLeave", inp.current?.value.trim() ?? "", box.current?.scrollTop ?? 0); hide(); };
  return createPortal(
    <>
      <input id="q" ref={inp} placeholder="단지·동·구 검색" autoComplete="off" onChange={() => { call("ovClear", "srch"); run(); }} />
      <button className={`sfind${open ? " open" : ""}${on ? " act" : ""}`} onClick={() => { hide(); call("ovClear", "srch"); call(open ? "closePop" : "openPop", "filter"); }} aria-label="필터·내 조건으로 찾기" aria-expanded={open} title="필터·내 조건으로 찾기"><Icon n="sliders" s={18} /></button>
      <div id="sres" ref={box} style={{ display: show ? "block" : "none" }}>
        {res === "wait" ? <div>불러오는 중…</div>
          : res && "err" in res ? (
            <div className="serr">검색 자료를 불러오지 못했어요 <button type="button" onClick={() => { call("searchRetry"); run(); }}>다시 시도</button></div>
          ) : res && (res.ls.length + res.as.length ? (
            <>
              {res.ls.map((l) => <div key={"l" + l.i} onClick={() => { leave(); inp.current!.blur(); call("goLeaf", l.i); }}><em className="kd">지역</em>{l.t}</div>)}
              {res.as.map((a) => <div key={"a" + a.gi} onClick={() => { leave(); call("goApt", a.gi, a.li); }}><em className="kd">단지</em>{a.nm}<small>{a.sub}</small></div>)}
            </>
          ) : <div>결과 없음</div>)}
        {!res && ask && <div className="sask">{ask}</div>}
      </div>
    </>,
    host,
  );
}
