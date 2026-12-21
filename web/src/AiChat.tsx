// AI로 찾기(참고용): 오른쪽 아래 둥근 버튼 → 대화 창. 말한 조건을 AI가 조건 칩으로 바꾸고(앱스 스크립트, 한 메시지에 한 번),
// 거르기·점수·지도 표시는 '내 조건으로 찾기'와 같은 코드(rankCore.ts · map/rank.ts)로 한다. 봇 글은 계산값으로 정해진 문장만 쓴다(요약 AI 호출 없음)
// - 대화는 이 화면(React 상태)에만 있고 새로 고치면 지워짐. 밖으로 보내는 것은 AI 길에 보내는 한 줄(q)뿐
// - 집값 예측·매수 추천을 묻는 말은 AI를 부르지 않고 앱이 하지 않는 일이라고 답함(하루 사용량 아낌)
import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { call, useYN } from "./bridge";
import { Icon } from "./viz";
import { FBON } from "./feedback";
import { eokM } from "./map/util";
import { PRI0, chipTxt, keyFacts, mergeChips, mergePri, type Chip, type Pri, type Ranked, type RRow } from "./map/rank";
import { ASKBAN, QMAX, parseChips, priGiven, type Places } from "./map/ai";
import { ai, goMap, markFit, rankWith, runScope } from "./rankCore";
import { fitTxt, priLine } from "./RankSheet";

type Msg =
  | { k: "me"; t: string }
  | { k: "hi" }
  | { k: "txt"; t: string; pick?: boolean; got?: Chip[] }
  | { k: "res"; got: Chip[]; all: Chip[]; pri: Pri | null; dropped: number; note?: string; R: Ranked | null; area: string; err?: string };

const EX = ["판교 출퇴근 40분, 5억 이하", "부천 역세권 신축", "초등학교 가까운 6억 이하"];
const ASK_HOME = "집 조건(지역·가격·출퇴근·역·학교·연식 등)으로 말해 주세요";
const RESET = /^\s*(처음부터|다시|초기화|리셋|새로)\s*(시작|할래|하자|해|해줘|해 줘)?\s*[.!]?\s*$/;
const mob = () => matchMedia("(max-width:820px)").matches;
const sheetOpen = () => /peek|full/.test(document.getElementById("sheet")?.className || "");

const Pills = ({ cs }: { cs: Chip[] }) => (
  <div className="acp">{cs.map((c, k) => <span key={k} className={c.t === "miss" ? "miss" : ""}>{c.t === "miss" ? `찾지 못함: ${c.v}` : chipTxt(c)}</span>)}</div>
);

export function AiChat() {
  const yn = useYN();
  const S = yn?.S;
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ k: "hi" }]);
  const [cur, setCur] = useState<{ chips: Chip[]; pri: Pri }>({ chips: [], pri: PRI0 });
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const inp = useRef<HTMLInputElement>(null);
  const toTop = useRef(false);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", k);
    if (!mob()) inp.current?.focus();
    return () => removeEventListener("keydown", k);
  }, [open]);
  // 새 봇 결과는 그 메시지 첫 줄이 보이게, 나머지는 맨 아래로
  useEffect(() => {
    const b = body.current;
    if (!b) return;
    const bs = b.querySelectorAll<HTMLElement>(".am-bot:not(.typing)"), last = bs[bs.length - 1];
    if (toTop.current && last) { b.scrollTop = last.offsetTop - 8; toTop.current = false; } else b.scrollTop = b.scrollHeight;
  }, [msgs.length, busy, open]);

  const add = (...m: Msg[]) => setMsgs((o) => [...o, ...m]);
  const bot = (m: Msg) => { toTop.current = true; add(m); };
  const top10 = (R: Ranked | null) => call("rankMark", R ? R.hits.map((h) => h.r.i) : [], false);

  /** 조건으로 찾기(지도 코드로 단지 값 → rank.ts). 결과 메시지로 */
  const find = async (all: Chip[], pri: Pri, m: Omit<Extract<Msg, { k: "res" }>, "k" | "all" | "pri" | "R" | "area" | "err"> & { pri?: Pri | null }) => {
    setCur({ chips: all, pri });
    const r = await runScope(all, S);
    if (!r || "err" in r || !S) { bot({ k: "res", ...m, pri: m.pri ?? null, all, R: null, area: "", err: r && "err" in r ? r.err : "자료를 불러오지 못했어요" }); return; }
    const R = rankWith(r.rows, all, pri, S, 10);
    top10(R);
    bot({ k: "res", ...m, pri: m.pri ?? null, all, R, area: r.area });
  };

  const send = async (raw: string) => {
    const t = raw.trim().slice(0, QMAX);
    if (!t || busy) return;
    setQ("");
    add({ k: "me", t });
    if (RESET.test(t)) { setCur({ chips: [], pri: PRI0 }); call("findClear"); bot({ k: "txt", t: "처음부터 다시 할게요. 원하는 집 조건을 말해 주세요" }); return; }
    if (ASKBAN.test(t)) { bot({ k: "txt", t: `이 앱은 집값을 예측하거나 살 곳을 골라 드리지 않아요. ${ASK_HOME}` }); return; }
    // 장소 목록(구·시·역·사업장)은 지도 자료를 다 받은 뒤에 차므로 보낼 때마다 새로 받음
    const P = yn ? (call("rankPlaces") as Places) : null;
    if (!P || !P.lv.length || !P.st.length || !S) { bot({ k: "txt", t: "지도 자료를 불러오는 중이에요. 잠시 뒤 다시 보내 주세요" }); return; }
    setBusy(true);
    try {
      const r = await ai({ t: "ai", k: "chips", q: t });
      if (!r.ok) {
        bot({ k: "txt", pick: true, t: r.why === "limit" ? "오늘 AI 사용량이 다 찼어요. 조건을 직접 골라 찾을 수 있어요" : r.why === "off" ? "지금은 AI를 쓸 수 없어요. 조건을 직접 골라 찾을 수 있어요" : "AI 답을 받지 못했어요. 다시 보내거나 조건을 직접 골라 주세요" });
        return;
      }
      const p = parseChips(r.out, P);
      const real = p ? p.chips.filter((c) => c.t !== "miss") : [];
      if (!p || (!real.length && !p.pri)) {
        const miss = p ? p.chips.filter((c) => c.t === "miss") : [];
        bot(miss.length ? { k: "txt", got: miss, t: `앱 자료로는 찾을 수 없는 조건이에요. ${ASK_HOME}` } : { k: "txt", t: ASK_HOME });
        return;
      }
      const keys = priGiven(r.out);
      const pri = mergePri(cur.pri, p.pri, keys);
      await find(mergeChips(cur.chips, p.chips), pri, { got: p.chips, dropped: p.dropped, pri: keys.length && p.pri ? pri : null });
    } finally { setBusy(false); }
  };

  const relax = async (c: Chip) => {
    if (busy) return;
    setBusy(true);
    try { await find(cur.chips.filter((x) => x !== c), cur.pri, { got: [], dropped: 0, note: `'${chipTxt(c)}' 조건을 뺐어요` }); } finally { setBusy(false); }
  };
  const detail = (useCur = true) => { setOpen(false); call("rankSheet", "chat", useCur && cur.chips.length ? { chips: cur.chips, pri: cur.pri } : undefined); };
  /** 휴대폰: 대화 창을 내리고 단지로. PC: 창은 두고, 단지가 창 왼쪽 지도에 보이게 한 번 더 옮김(단지 화면이 먼저 옮긴 뒤) */
  const toMap = (r: RRow) => {
    if (mob()) { setOpen(false); goMap(r); return; }
    Promise.resolve(goMap(r)).then(() => setTimeout(() => {
      const m = window.YN?.map, box = document.querySelector(".aic")?.getBoundingClientRect(), mr = document.getElementById("map")?.getBoundingClientRect();
      if (!m || !box || !mr) return;
      const pt = m.latLngToContainerPoint([r.lat, r.lng]), x = (box.left - mr.left) / 2;
      if (pt.x > box.left - mr.left - 40) m.panBy([pt.x - x, 0]);
    }, 450));
  };
  const showAll = (R: Ranked) => {
    const rows = R.hits.map((h) => h.r);
    if (mob()) { setOpen(false); markFit(rows, [[40, 120], [40, 150]]); } else markFit(rows, [[80, 90], [(sheetOpen() ? 440 : 0) + 420, 40]]);
  };

  const host = document.getElementById("app");
  if (!host) return null;
  const last = msgs.length - 1;
  const render = (m: Msg, i: number): ReactNode => {
    if (m.k === "me") return <div key={i} className="am-me">{m.t}</div>;
    if (m.k === "hi") return (
      <div key={i} className="am-bot">
        <p>원하는 집 조건을 말해 주세요. 앱 자료로 맞는 단지를 찾아 드려요.</p>
        <div className="aex">{EX.map((x) => <button key={x} className="qb" disabled={busy} onClick={() => send(x)}>{x}</button>)}</div>
      </div>
    );
    if (m.k === "txt") return (
      <div key={i} className="am-bot">
        {m.got && <Pills cs={m.got} />}
        <p>{m.t}</p>
        {m.pick && <div className="aact"><button className="qb" onClick={() => detail()}>조건 직접 고르기</button></div>}
      </div>
    );
    const R = m.R, same = m.got.length === m.all.length && m.got.every((c) => m.all.includes(c));
    return (
      <div key={i} className="am-bot">
        {m.note ? <p>{m.note}</p> : <><p className="ah">이렇게 이해했어요</p><Pills cs={m.got} /></>}
        {m.pri && <p className="as">우선순위 {priLine(m.pri)}</p>}
        {!same && m.all.length > 0 && <><p className="ah">지금 조건</p><Pills cs={m.all} /></>}
        {m.dropped > 0 && <p className="as">쓸 수 없는 값 {m.dropped}개는 뺐어요</p>}
        {m.err ? <p>{m.err}</p> : R && R.hits.length > 0 ? (
          <>
            <p className="as">{R.pass.toLocaleString()}곳 맞음 · {m.area}</p>
            <div className="acards">
              {R.hits.slice(0, 5).map((h) => {
                const ft = fitTxt(h.fit);
                return (
                  <div key={h.r.i} className="acd">
                    <div className="rkh"><b className="rkr">{h.rank}</b><span className="rkt">{h.r.name}</span><span className="rkp">{eokM(h.p)}</span></div>
                    <div className="rkf">
                      <span>{keyFacts(h).join(" · ")}{ft && <em className={h.fit}>{ft}</em>}</span>
                      <span className="rka">
                        <button className="qb" onClick={() => toMap(h.r)} aria-label={`${h.r.name} 지도에서 보기`}>지도</button>
                        <a className="qb" href={`https://search.naver.com/search.naver?query=${h.r.q}`} target="_blank" rel="noopener" aria-label={`${h.r.name} 매물 보기`}>매물</a>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="aact">
              <button className="qb" onClick={() => showAll(R)}>지도에서 {R.hits.length}곳 보기</button>
              <button className="qb" onClick={() => detail()}>자세히 조정</button>
            </div>
          </>
        ) : R ? (
          <>
            <p>{R.total ? "조건에 맞는 단지가 없어요." : "이 범위에 가격 자료가 있는 단지가 없어요. 지역을 말하거나 지도를 옮겨 주세요."}
              {R.relax ? ` '${chipTxt(R.relax.c)}' 조건을 빼면 ${R.relax.n.toLocaleString()}곳이 맞아요.` : ""}</p>
            <div className="aact">
              {R.relax && i === last && <button className="qb" disabled={busy} onClick={() => relax(R.relax!.c)}>이 조건 빼고 다시</button>}
              <button className="qb" onClick={() => detail()}>자세히 조정</button>
            </div>
          </>
        ) : null}
      </div>
    );
  };

  return createPortal(
    <>
      {!open && (
        <button className="aifab" onClick={() => setOpen(true)} aria-label="AI로 찾기" title="AI로 찾기">
          <Icon n="ask" s={24} /><span>AI</span>
        </button>
      )}
      {open && (
        <div className="aic" role="dialog" aria-label="AI로 단지 찾기">
          <div className="aic-h">
            <b>AI로 단지 찾기</b><small>참고용</small>
            <button className="aic-x" onClick={() => setOpen(false)} aria-label="닫기">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div className="aic-body" ref={body}>
            {msgs.map(render)}
            {busy && <div className="am-bot typing" aria-label="찾는 중"><i /><i /><i /></div>}
          </div>
          <form className="aic-in" onSubmit={(e) => { e.preventDefault(); send(q); }}>
            <input ref={inp} value={q} maxLength={QMAX} placeholder={FBON ? "예: 광명 7억 이하 역 가까운 곳" : "지금은 AI를 쓸 수 없어요"} disabled={!FBON}
              onChange={(e) => setQ(e.target.value)} aria-label="조건 말하기" />
            <small className="acnt">{q.length}/{QMAX}</small>
            <button type="submit" className="asend" disabled={busy || !q.trim() || !FBON} aria-label="보내기">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
            </button>
          </form>
          <div className="aic-f">대화는 저장하지 않아요 · 매물·시세 전망이나 매수 권유가 아니에요</div>
        </div>
      )}
    </>,
    host,
  );
}
