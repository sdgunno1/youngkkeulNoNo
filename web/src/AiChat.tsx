// AI로 찾기(참고용): 오른쪽 아래 둥근 버튼 → 대화 창. 말한 조건을 AI가 조건 칩으로 바꾸고(앱스 스크립트, 한 메시지에 한 번),
// 거르기·점수·지도 표시는 '내 조건으로 찾기'와 같은 코드(rankCore.ts · map/rank.ts)로 한다. 봇 글은 계산값으로 정해진 문장만 쓴다(요약 AI 호출 없음)
// - 대화는 이 화면(React 상태)에만 있고 새로 고치면 지워짐. 밖으로 보내는 것은 AI 길에 보내는 한 줄(q)과 남용 막기용 무작위 번호(c, 한국 날짜마다 바뀜)뿐
// - 집값 예측·매수 추천을 묻는 말은 AI를 부르지 않고 앱이 하지 않는 일이라고 답함(하루 사용량 아낌)
import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { call, useYN } from "./bridge";
import { Icon } from "./viz";
import { FBON } from "./feedback";
import { eokM } from "./map/util";
import { budView } from "./map/budget";
import { PRI0, chipTxt, keyFacts, mergeChips, mergePri, type Chip, type Pri, type Ranked, type RRow } from "./map/rank";
import { ASKBAN, QMAX, STN_ASK, findPlace, localChips, parseChips, parseMoney, parseWork, priGiven, stripRec, type Places } from "./map/ai";
import { ai, goMap, markFit, rankWith, runScope } from "./rankCore";
import { fitTxt, priLine } from "./RankSheet";

type Msg =
  | { k: "me"; t: string }
  | { k: "hi" }
  | { k: "txt"; t: string; pick?: boolean; got?: Chip[] }
  | { k: "res"; got: Chip[]; all: Chip[]; pri: Pri | null; dropped: number; note?: string; info?: string[]; R: Ranked | null; area: string; err?: string };

const EX = ["광명 7억 이하 역 가까운 곳", "부천 역세권 신축", "초등학교 가까운 6억 이하"];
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
  // 급지 흐름을 켜면 대화창을 닫음(대화 내용은 남음)
  useEffect(() => {
    const f = (e: Event) => { if ((e as CustomEvent<boolean>).detail) setOpen(false); };
    addEventListener("yn:flow", f);
    return () => removeEventListener("yn:flow", f);
  }, []);
  const [msgs, setMsgs] = useState<Msg[]>([{ k: "hi" }]);
  const [cur, setCur] = useState<{ chips: Chip[]; pri: Pri }>({ chips: [], pri: PRI0 });
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const inp = useRef<HTMLTextAreaElement>(null);
  /** 뒤로 가기로 다시 열 때 맞출 대화 스크롤 */
  const reSy = useRef<number | null>(null);
  // 지도 코드(app.ts)가 여닫음: 대화에서 단지·추천으로 넘어갈 때 닫고(chatLeave), 그 기록 칸으로 뒤로 오면 그때 스크롤로 다시 엶(navGo)
  useEffect(() => {
    const f = (e: Event) => {
      const o = (e as CustomEvent<{ sy?: number } | null>).detail;
      if (!o) { setOpen(false); return; }
      if (body.current) body.current.scrollTop = o.sy ?? body.current.scrollTop; else reSy.current = o.sy ?? null;
      setOpen(true);
    };
    addEventListener("yn:chat", f);
    return () => removeEventListener("yn:chat", f);
  }, []);
  /** 사용자가 닫음(✕·Esc): 뒤로 가기로 와도 다시 열지 않게 기록 칸 표시를 지움 */
  const close = () => { setOpen(false); call("ovClear", "chat"); };
  /** 입력칸 높이를 글 줄 수에 맞춤(최대 5줄쯤) */
  const grow = (el: HTMLTextAreaElement | null) => { if (!el) return; el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 120) + "px"; el.style.overflowY = el.scrollHeight > 120 ? "auto" : "hidden"; };
  useEffect(() => { if (!q) grow(inp.current); }, [q]);
  const toTop = useRef(false);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    addEventListener("keydown", k);
    if (!mob()) inp.current?.focus();
    return () => removeEventListener("keydown", k);
  }, [open]);
  // 새 봇 결과는 그 메시지 첫 줄이 보이게, 나머지는 맨 아래로
  useEffect(() => {
    const b = body.current;
    if (!b) return;
    if (reSy.current != null) { b.scrollTop = reSy.current; reSy.current = null; return; }
    const bs = b.querySelectorAll<HTMLElement>(".am-bot:not(.typing)"), last = bs[bs.length - 1];
    if (toTop.current && last) { b.scrollTop = last.offsetTop - 8; toTop.current = false; } else b.scrollTop = b.scrollHeight;
  }, [msgs.length, busy, open]);

  const add = (...m: Msg[]) => setMsgs((o) => [...o, ...m]);
  const bot = (m: Msg) => { toTop.current = true; add(m); };
  /** 머리줄 '초기화': 대화·조건·입력칸·지도 표시를 처음으로(답을 기다리는 중에는 못 누름) */
  const reset = () => {
    if (busy) return;
    setMsgs([{ k: "hi" }]); setCur({ chips: [], pri: PRI0 }); setQ("");
    call("findClear");
    if (!mob()) inp.current?.focus();
  };
  const top10 = (R: Ranked | null) => call("rankMark", R ? R.hits.map((h) => h.r.i) : [], false);

  /** 조건으로 찾기(지도 코드로 단지 값 → rank.ts). 결과 메시지로 */
  const find = async (all: Chip[], pri: Pri, m: Omit<Extract<Msg, { k: "res" }>, "k" | "all" | "pri" | "R" | "area" | "err"> & { pri?: Pri | null }) => {
    setCur({ chips: all, pri });
    const r = await runScope(all, S);
    if (!r || "err" in r || !S) { bot({ k: "res", ...m, pri: m.pri ?? null, all, R: null, area: "", err: r && "err" in r ? r.err : "자료를 불러오지 못했어요" }); return; }
    let R = rankWith(r.rows, all, pri, S, 10), info = m.info;
    // 면적을 말하지 않았고 지금 면적(예 84㎡형)으로 0곳이면 모든 면적으로 한 번 더(알림 붙임)
    if (!R.hits.length && !all.some((c) => c.t === "size") && S.size !== "all") {
      // 59㎡형 → 모든 면적 순서(원룸형 작은 집이 먼저 잡히지 않게)
      for (const sz of (S.size === "59" ? ["all"] : ["59", "all"]) as ("59" | "all")[]) {
        const R2 = rankWith(r.rows, all, pri, { ...S, size: sz }, 10);
        if (!R2.hits.length) continue;
        R = R2; info = [...(info || []), `${S.size === "L" ? "대형" : S.size + "㎡형"}으로는 맞는 곳이 없어 ${sz === "59" ? "59㎡형" : "모든 면적"}의 대표가로 찾았어요`];
        break;
      }
    }
    top10(R);
    bot({ k: "res", ...m, info, pri: m.pri ?? null, all, R, area: r.area });
  };

  const send = async (raw: string) => {
    const t = raw.trim().slice(0, QMAX);
    if (!t || busy) return;
    setQ("");
    add({ k: "me", t });
    if (RESET.test(t)) { setCur({ chips: [], pri: PRI0 }); call("findClear"); bot({ k: "txt", t: "처음부터 다시 할게요. 원하는 집 조건을 말해 주세요" }); return; }
    // 연봉·모은 돈은 앱이 직접 읽어 '내 예산'에 넣고 '예산 안' 조건으로 씀(AI에는 보내지 않음: 1.5억을 최대 가격으로 잘못 읽지 않게)
    const mo = parseMoney(t), qa = stripRec(mo.rest);
    if (ASKBAN.test(qa)) { bot({ k: "txt", t: `이 앱은 집값을 예측하거나 살 곳을 골라 드리지 않아요. ${ASK_HOME}` }); return; }
    // 장소 목록(구·시·역·사업장)은 지도 자료를 다 받은 뒤에 차므로 보낼 때마다 새로 받음
    const P = yn ? (call("rankPlaces") as Places) : null;
    if (!P || !P.lv.length || !P.st.length || !S) { bot({ k: "txt", t: "지도 자료를 불러오는 중이에요. 잠시 뒤 다시 보내 주세요" }); return; }
    setBusy(true);
    try {
      const info: string[] = [];
      const budC: Chip[] = [];
      if (mo.inc != null || mo.cash != null) {
        if (mo.inc != null) S.inc = mo.inc;
        if (mo.cash != null) S.cash = mo.cash;
        S.bon = true;
        call("budChanged");
        budC.push({ t: "bud" });
        const bv = budView();
        info.push(`내 예산에 ${[mo.inc != null ? `연봉 ${mo.inc.toLocaleString()}만 원` : "", mo.cash != null ? `모은 돈 ${mo.cash}억` : ""].filter(Boolean).join(" · ")}을 넣고 '예산 안' 조건으로 찾았어요(최대 집값 약 ${bv.max0}, 규제지역 약 ${bv.max1}). 대출 조건은 '내 예산' 탭에서 바꿀 수 있어요`);
      }
      const words = qa.replace(/[^가-힣a-zA-Z0-9]/g, "").length;
      // 연봉·모은 돈만 말했으면 AI를 부르지 않고 예산 조건으로만 찾음
      if (budC.length && words < 4) { await find(mergeChips(cur.chips, budC), cur.pri, { got: budC, dropped: 0, info }); return; }
      if (!words) { bot({ k: "txt", t: ASK_HOME }); return; }
      const r0 = await ai({ t: "ai", k: "chips", q: qa });
      // 앱이 직접 읽은 조건(AI가 놓친 종류만 더함). AI가 안 되거나 빈 답이어도 이것으로 찾음
      const wn0 = parseWork(qa), loc = localChips(qa, P, wn0 ? [wn0] : []);
      const r = !r0.ok && loc.length ? { ok: true, out: { chips: [] }, why: r0.why } : r0;
      if (!r.ok) {
        const why = r.why === "limit" ? "오늘 AI 사용량이 다 찼어요" : r.why === "busy" ? "지금 AI 요청이 많아요. 잠시 뒤 다시 보내 주세요" : r.why === "off" ? "지금은 AI를 쓸 수 없어요" : "AI 답을 받지 못했어요";
        if (budC.length) { await find(mergeChips(cur.chips, budC), cur.pri, { got: budC, dropped: 0, info: [...info, `${why}. 나머지 조건은 '조건 직접 고르기'에서 더해 주세요`] }); return; }
        bot({ k: "txt", pick: true, t: r.why === "err" || !r.why ? "AI 답을 받지 못했어요. 다시 보내거나 조건을 직접 골라 주세요" : `${why}. 조건을 직접 골라 찾을 수 있어요` });
        return;
      }
      const p = parseChips(r.out, P);
      let got = [...(p ? p.chips : []), ...budC];
      // 앱이 직접 읽은 값(국평=84 등 정해진 말)이 AI 값보다 우선. 지역은 더하기, 출퇴근은 장소를 살리고 시간만
      for (const c of loc) {
        if (c.t === "region") { if (!got.some((x) => x.t === "region" && (x.v === c.v || x.li.some((i) => c.li.includes(i))))) got.push(c); continue; }
        const k = got.findIndex((x) => x.t === c.t);
        if (k < 0) { got.push(c); continue; }
        const o = got[k];
        got[k] = c.t === "cm" && o.t === "cm" && o.n ? { ...o, v: c.v } : c;
      }
      // 직장을 말했는데 AI가 지역·역세권으로 읽은 경우: 앱이 직장 이름을 직접 읽어 출퇴근 조건으로 바꿈(시간을 안 말했으면 60분)
      const wn = parseWork(qa), wp = wn ? findPlace(wn, P) ?? findPlace(wn + "역", P) : null;
      if (wn && wp && !got.some((c) => c.t === "cm" && "n" in c && c.n)) {
        const same = (v: string) => { const x = v.replace(/\s/g, ""); return [wn, wn + "역", wp.n].includes(x) || x.replace(/(구|시|군)$/, "") === wn; };
        const cmAi = got.find((c) => c.t === "cm");
        got = got.filter((c) => !(c.t === "region" && same(c.v)) && !(c.t === "miss" && same(c.v)) && !(c.t === "place" && same(c.n)) && c.t !== "cm");
        got.push({ t: "cm", v: cmAi ? cmAi.v : 60, ...wp });
        if (!cmAi) info.push(`직장(${wp.n})까지 출퇴근 시간을 말하지 않아 지하철 기준 추정 60분 안으로 찾았어요. '40분 안'처럼 말하면 바꿀게요`);
      }
      if (!STN_ASK.test(qa)) got = got.filter((c) => c.t !== "stn");
      // AI가 글에 없는 가격을 만든 경우(예: '자금 1.5억'을 '15억 이하'로) 버림: 글 속 숫자와 같거나 정수부가 같을 때만
      const nums = (qa.match(/\d+(?:\.\d+)?/g) || []).map(Number);
      got = got.filter((c) => c.t !== "pmax" || nums.some((n) => n === c.v || n === Math.floor(c.v)));
      const real = got.filter((c) => c.t !== "miss");
      if (!real.length && !p?.pri) {
        const miss = got.filter((c) => c.t === "miss");
        bot(miss.length ? { k: "txt", got: miss, t: `앱 자료로는 찾을 수 없는 조건이에요. ${ASK_HOME}` } : { k: "txt", t: ASK_HOME });
        return;
      }
      const keys = priGiven(r.out);
      const pri = mergePri(cur.pri, p?.pri ?? null, keys);
      await find(mergeChips(cur.chips, got), pri, { got, dropped: p?.dropped ?? 0, pri: keys.length && p?.pri ? pri : null, info });
    } finally { setBusy(false); }
  };

  const relax = async (c: Chip) => {
    if (busy) return;
    setBusy(true);
    try { await find(cur.chips.filter((x) => x !== c), cur.pri, { got: [], dropped: 0, note: `'${chipTxt(c)}' 조건을 뺐어요` }); } finally { setBusy(false); }
  };
  /** 대화를 닫고 넘어가며 지금 기록 칸에 '대화가 열려 있었음'(스크롤)을 적음 → 단지·추천에서 뒤로 가면 대화가 다시 열림 */
  const leave = () => call("chatLeave", body.current?.scrollTop ?? 0);
  const detail = (useCur = true) => { leave(); call("rankSheet", "chat", useCur && cur.chips.length ? { chips: cur.chips, pri: cur.pri } : undefined); };
  /** 휴대폰: 대화 창을 내리고 단지로. PC: 창은 두고, 단지가 창 왼쪽 지도에 보이게 한 번 더 옮김(단지 화면이 먼저 옮긴 뒤) */
  const toMap = (r: RRow) => {
    if (mob()) { leave(); goMap(r); return; }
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
        {m.info?.map((x, k) => <p key={"i" + k} className="as">{x}</p>)}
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
                        <a className="qb" href={`https://search.naver.com/search.naver?query=${h.r.q}`} target="_blank" rel="noopener noreferrer" aria-label={`${h.r.name} 매물 보기`}>매물</a>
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
            <button className="aic-r" onClick={reset} disabled={busy || (msgs.length <= 1 && !cur.chips.length && cur.pri === PRI0)}>초기화</button>
            <button className="aic-x" onClick={close} aria-label="닫기">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div className="aic-body" ref={body}>
            {msgs.map(render)}
            {busy && <div className="am-bot typing" aria-label="찾는 중"><i /><i /><i /></div>}
          </div>
          <form className="aic-in" onSubmit={(e) => { e.preventDefault(); send(q); }}>
            {/* Enter 보내기 · Shift/Alt+Enter 줄바꿈(한글 입력 중 Enter는 글자 확정만) · 5줄까지 늘어남 */}
            <textarea ref={inp} value={q} maxLength={QMAX} rows={1} placeholder={FBON ? "예: 광명 7억 이하 역 가까운 곳" : "지금은 AI를 쓸 수 없어요"} disabled={!FBON}
              onChange={(e) => { setQ(e.target.value); grow(e.target); }} aria-label="조건 말하기"
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                if (e.shiftKey) return; // 기본 동작이 줄바꿈
                e.preventDefault();
                if (e.altKey) {
                  const el = e.currentTarget, a = el.selectionStart, b = el.selectionEnd, v = (q.slice(0, a) + "\n" + q.slice(b)).slice(0, QMAX);
                  setQ(v);
                  requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = Math.min(a + 1, v.length); grow(el); });
                  return;
                }
                send(q);
              }} />
            <small className="acnt">{q.length}/{QMAX}</small>
            <button type="submit" className="asend" disabled={busy || !q.trim() || !FBON} aria-label="보내기">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
            </button>
          </form>
        </div>
      )}
    </>,
    host,
  );
}
