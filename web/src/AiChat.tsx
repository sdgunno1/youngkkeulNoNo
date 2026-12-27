// AI로 찾기(참고용): 오른쪽 아래 둥근 버튼 → 대화 창. 집 찾기, 돈 계산, 청약·전세 문답을 이어지는 대화로 한다. 이 파일은 화면만:
// 말 읽기·되묻기·다음 할 일은 map/dlg.ts(청약·전세·규제지역·용어는 map/askDlg.ts), 내 돈 읽기와 외부로 나가는 글 거르기는 map/money.ts, 돈 계산 표는 map/dlgMoney.ts,
// 거르기·점수·지도 표시는 '내 조건으로 찾기'와 같은 코드(rankCore.ts · map/rank.ts)
// - 대화와 기억(예산·지역·출퇴근)은 이 화면(React 상태)에만 있고 새로 고치거나 초기화하면 지워짐. 저장한 내 예산은 '내 예산에 저장' 버튼을 눌러야만 바뀜
// - 청약 정보(나이·혼인·자녀·통장 등)도 '내 청약 정보에 저장' 버튼을 눌러야만 이 기기에 저장됨
// - 외부 AI는 집 찾기에서 앱이 못 읽은 말이 있을 때만 부르고, 그 말만 보냄(연봉·모은 돈·가족 이야기·청약·전세 물음은 안 보냄)
import { createPortal } from "react-dom";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { call, useYN } from "./bridge";
import { Icon } from "./viz";
import { eokM } from "./map/util";
import { budSaved, type Bud } from "./map/budget";
import { CHIPS, JALL, PRI_KEYS, budAll, chipTxt, isJ, keyFacts, srchQ, type Chip, type Pri, type Ranked, type RRow, type Size } from "./map/rank";
import { QMAX, type Places } from "./map/ai";
import { DLG0, EX, addCmp, afterAi, afterThan, altsOf, budOf, cashOf, cmpApts, eokT, incOf, needsApl, needsIx, setChips, setMoney, step, sumApt, unsaved, type Alt, type Btn, type Dlg, type Env, type Step } from "./map/dlg";
import type { Table } from "./map/dlgMoney";
import { aptAns, cmpAns, type AptView, type CmpView, type Facts, type Row } from "./map/aptAns";
import type { AptRef, Ix } from "./map/aptName";
import { meTxt, type ABtn, type AplData, type View } from "./map/aplAns";
import { saveOf } from "./map/askDlg";
import { jeoView, type JeoF } from "./map/jeoDlg";
import { favRun, type FavRef } from "./map/favDlg";
import { aptDevView, type DevData, type NearD } from "./map/devDlg";
import { hoodNeed, type HoodData } from "./map/hoodDlg";
import { FavPick } from "./FavPick";
import { todayKST } from "./map/policy";
import { BUD0 } from "./map/state";
import { saveMe, savedMe } from "./AplMe";
import { askAi, budTxt, countWith, markFit, rankWith, runScope, type RunRes } from "./rankCore";
import { JP, fitTxt, priLine } from "./RankSheet";

type Msg =
  | { k: "me"; t: string }
  | { k: "hi" }
  | { k: "txt"; t: string; btns?: Btn[]; info?: string[] }
  | { k: "money"; a: Table; btns: Btn[]; info: string[] }
  /** 단지 요약 */ | { k: "apt"; v: AptView; a: AptRef; fa: string | null; btns: Btn[]; info: string[] }
  /** 단지 비교. o: 비교 화면에 넘길 면적·직장 */ | { k: "cmp"; v: CmpView; as: AptRef[]; o: { size?: string; work?: { n: string; lat: number; lng: number } }; btns: Btn[]; info: string[]; ban?: boolean }
  /** 청약·전세 문답 */ | { k: "ask"; v: View }
  | { k: "res"; info: string[]; R: Ranked | null; run?: RunRes; pri?: Pri; alts: Alt[]; /** 대안을 센 범위 */ altIn: string; err?: string };

/** 방금 넣은 말풍선이 그려진 뒤 이어 감(계산이 길어도 보낸 말이 먼저 보임). 화면이 가려져 그리지 않으면 0.1초 뒤 */
const painted = () => new Promise<void>((r) => { const t = setTimeout(r, 100); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });
const mob = () => matchMedia("(max-width:820px)").matches;
const sheetOpen = () => /peek|full/.test(document.getElementById("sheet")?.className || "");
const szT = (s: Size) => (s === "L" ? "대형" : s === "all" ? "모든 면적" : s + "㎡형");
/** 결과가 이보다 적으면 대안을 보여 줌 */
const FEW = 5;

/** 이해한 조건 칩: 누르면 아래에 고칠 값과 '빼기' */
function Conds({ d, e, busy, onChips, onMoney, money }: {
  d: Dlg; e: Env; busy: boolean; onChips: (cs: Chip[], t: string) => void; onMoney: (m: { inc?: number; cash?: number }, t: string) => void; /** 돈 칩만 */ money?: boolean;
}) {
  const [ed, setEd] = useState<string | null>(null);
  const inc = incOf(d, e), cash = cashOf(d, e), x = budOf(d, e), own = money || d.chips.some((c) => c.t === "bud"), cs = money ? [] : d.chips;
  const key = (c: Chip) => (c.t === "region" ? "r" + c.v : c.t);
  const items: [string, string][] = [
    ...(own && inc != null ? [["$inc", `연봉 ${eokT(inc)}`] as [string, string]] : []), ...(own && cash != null ? [["$cash", `모은 돈 ${eokT(cash * 1e4)}`] as [string, string]] : []),
    ...cs.map((c) => [key(c), c.t === "bud" && x ? budTxt(cs, e.P, x) : chipTxt(c)] as [string, string]),
  ];
  if (!items.length) return null;
  const c = cs.find((y) => key(y) === ed), set = (n: Chip) => { setEd(null); onChips(cs.map((y) => (y === c ? n : y)), chipTxt(n)); };
  const b = (t: string, on: () => void, cur = false) => <button key={t} className={`qb${cur ? " on" : ""}`} disabled={busy || cur} onClick={on}>{t}</button>;
  let row: ReactNode = null;
  if (ed === "$inc" && inc != null) row = [-1000, 1000, 2000].filter((v) => inc + v > 0).map((v) => b(eokT(inc + v), () => { setEd(null); onMoney({ inc: inc + v }, `연봉 ${eokT(inc + v)}`); }));
  else if (ed === "$cash" && cash != null) row = [-0.5, 0.5, 1].filter((v) => cash + v >= 0).map((v) => { const n = Math.round((cash + v) * 1e4) / 1e4; return b(eokT(n * 1e4), () => { setEd(null); onMoney({ cash: n }, `모은 돈 ${eokT(n * 1e4)}`); }); });
  else if (c) row = (
    <>
      {c.t === "size" ? (["59", "84", "L"] as Size[]).map((v) => b(chipTxt({ t: "size", v }), () => set({ t: "size", v }), v === c.v))
        : c.t === "bud" ? ([[false, "예산에 가까운 곳만"], [true, "많이 싼 곳도"]] as [boolean, string][]).map(([v, t]) => b(t, () => { setEd(null); onChips(budAll(cs, v), t); }, v === !!c.all))
        : c.t !== "region" && c.t !== "miss" && [...new Set([...CHIPS[c.t].opts!, c.v, ...(c.t === "jmax" ? [JALL] : [])])].sort((p, q) => p - q).map((v) => b(c.t === "jmax" && v >= JALL ? "보증금 상관없이" : chipTxt({ ...c, v } as Chip).replace(/^.* (?=출퇴근|\S+ 안$)/, ""), () => set({ ...c, v } as Chip), v === c.v))}
      {b("빼기", () => { setEd(null); onChips(cs.filter((y) => y !== c), `'${chipTxt(c)}' 빼기`); })}
    </>
  );
  return (
    <>
      <div className="acp">{items.map(([k, t]) => <button key={k} className={ed === k ? "on" : ""} aria-expanded={ed === k} disabled={busy} onClick={() => setEd(ed === k ? null : k)}>{t}</button>)}</div>
      {row && <div className="aed" role="group" aria-label="조건 고치기">{row}</div>}
    </>
  );
}

const Tbl = ({ a }: { a: Table }) => (
  <>
    <p className="at">{a.t}</p>
    <table className="atb">
      {a.cols.length > 1 || a.cols[0] ? <thead><tr><th />{a.cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead> : null}
      <tbody>{a.rows.map((r) => <tr key={r[0]}><th scope="row">{r[0]}</th>{r.slice(1).map((v, k) => <td key={k}>{v}</td>)}</tr>)}</tbody>
    </table>
    {a.note && <p className="as">{a.note}</p>}
    <p className="as">{a.asm} · 참고용</p>
  </>
);

/** '84.98㎡'를 숫자와 기호 사이에서 줄바꿈하지 않게 */
const nb = (t: string) => (t.includes("㎡") ? t.split(/([\d.,]+㎡)/).map((x, k) => (k % 2 ? <span key={k} style={{ whiteSpace: "nowrap" }}>{x}</span> : x)) : t);
/** 단지 요약·비교표. 단지가 둘 이상이면 맨 위에 이름 */
const Facts1 = ({ rows, names }: { rows: Row[]; names?: string[] }) => (
  <table className={`atb ${names ? `acm c${names.length}` : rows.some((r) => r.t.length > 9) ? "aap lg" : "aap"}`}>
    {names && <thead><tr><th />{names.map((n, k) => <th key={k} scope="col">{n}</th>)}</tr></thead>}
    <tbody>{rows.map((r) => <tr key={r.t}><th scope="row">{r.t}</th>{r.c.map((c, k) => <td key={k}><b>{c.v}</b>{c.s && " "}{c.s && <small>{nb(c.s)}</small>}</td>)}</tr>)}</tbody>
  </table>
);

/** 청약·전세·관심단지 답 한 장: 표 · 카드(공고면 그 공고 화면, 단지면 그 단지 요약) · 계약 때 확인할 것(누르면 설명과 출처) */
const Ask1 = ({ v, onApl, onApt }: { v: View; onApl: (i: number) => void; onApt: (a: AptRef) => void }) => (
  <>
    <p className={v.rows || v.cards || v.steps || v.note || v.p?.length ? "at" : undefined}>{v.t}</p>
    {v.rows && <Facts1 rows={v.rows} names={v.cols} />}
    {v.cards && <div className="acards">{v.cards.map((c) => (
      <button key={c.i} className="acd acb" onClick={() => (c.a ? onApt(c.a) : onApl(c.i))}>
        <span className="rkh">{c.r && <b className="rkr">{c.r}</b>}<b className="rkt">{c.n}</b><span className="rkp">{c.p}</span></span>
        {c.s && <small>{nb(c.s)}</small>}{c.why && <small>{nb(c.why)}</small>}
      </button>
    ))}</div>}
    {v.steps?.map((g) => (
      <div key={g.g} className="ast">
        <p className="ah">{g.g}</p>
        {g.items.map((x) => <details key={x.t}><summary>{x.t}</summary><p>{x.d} <a href={x.url} target="_blank" rel="noopener noreferrer">{x.src}</a></p></details>)}
      </div>
    ))}
    {v.p?.map((t, k) => <p key={k}>{nb(t)}</p>)}
    {v.note && <p className="as">{nb(v.note)}</p>}
    {v.src && <details className="more basis"><summary>출처·기준</summary><p className="as">{nb(v.src)}</p></details>}
  </>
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
  /** 대화 기억(조건·말한 돈). 화면에만 있음. ref는 잇따른 처리에서 최신 값을 쓰려고 둠 */
  const [dlg, setDlg] = useState<Dlg>(DLG0);
  const dr = useRef<Dlg>(DLG0);
  const put = (d: Dlg) => { dr.current = d; setDlg(d); };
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
    if (toTop.current && last) { b.scrollTop = last.offsetTop - b.offsetTop - 8; toTop.current = false; } else b.scrollTop = b.scrollHeight;
  }, [msgs.length, busy, open]);

  const add = (...m: Msg[]) => setMsgs((o) => [...o, ...m]);
  const bot = (m: Msg) => { toTop.current = true; add(m); };
  /** 머리줄 '초기화': 대화·조건·입력칸·지도 표시를 처음으로(답을 기다리는 중에는 못 누름) */
  const reset = () => {
    if (busy) return;
    setMsgs([{ k: "hi" }]); put(DLG0); setQ("");
    call("findClear");
    if (!mob()) inp.current?.focus();
  };
  const top10 = (R: Ranked | null) => call("rankMark", R ? R.hits.map((h) => h.r.i) : [], false, R?.size, R?.js);

  /** 지금 앱 값(장소 목록·저장한 내 예산·직장). 장소 목록은 지도 자료를 다 받은 뒤에 차므로 쓸 때마다 새로 받음 */
  const envOf = (): Env | null => {
    const P = yn ? (call("rankPlaces") as Places) : null;
    if (!P || !P.lv.length || !P.st.length || !S) return null;
    const saved = budSaved(), b = saved ? S : BUD0;
    return { P, saved, work: S.work?.n ?? null, ix: call("aptIx") as Ix | null, view: call("aptView") as AptRef | null, fav: call("favRefs") as FavRef[], dev: call("devData") as DevData | null, hood: call("hoodData") as HoodData | null,
      ask: { d: todayKST(), A: call("aplData") as AplData | null, me: savedMe(), hm: saved ? S.hm || null : null, dual: saved ? !!S.dual : null, apl: call("aplAt") as number | null, fam: saved ? { nw: !!S.nw, bb: !!S.bb, k2: !!S.k2 } : null }, bud: { inc: b.inc, cash: b.cash, first: b.first, mpay: b.mpay, rate: b.rate, yrs: b.yrs, etc: b.etc, ltype: b.ltype } };
  };

  const e0 = (li: number) => (call("rankPlaces") as Places).lv.find((l) => l[0] === li)?.[1] ?? "";
  /** 받은 단지 자료로 거르고 결과 메시지로. 적으면 같은 자료로 대안을 셈(새로 받지 않음). head: 맨 위 한 줄[찾았을 때, 없을 때] */
  const show = (run: RunRes, d: Dlg, x: Bud | null, info: string[], head?: [string, string]) => {
    let S1 = S!, R = rankWith(run.rows, d.chips, d.pri, S1, 10, x);
    // 면적을 말하지 않았고 지금 면적(예 84㎡형)으로 0곳이면 59㎡형 → 모든 면적으로 한 번 더(알림 붙임)
    const J = isJ(d.chips); // 전세는 면적대마다 보증금을 내므로 '모든 면적'으로는 찾지 않음
    if (!R.hits.length && !d.chips.some((c) => c.t === "size") && (J || S1.size !== "all")) {
      for (const sz of (J ? (R.size === "59" ? [] : ["59"]) : S1.size === "59" ? ["all"] : ["59", "all"]) as ("59" | "all")[]) {
        const S2 = { ...S1, size: sz }, R2 = rankWith(run.rows, d.chips, d.pri, S2, 10, x);
        if (!R2.hits.length) continue;
        info = [...info, `${szT(R.size)}으로는 맞는 곳이 없어 ${J ? "59㎡형 전세로" : `${sz === "59" ? "59㎡형" : "모든 면적"}의 대표가로`} 찾았어요`];
        S1 = S2; R = R2;
        break;
      }
    }
    if (head) info = [head[R.hits.length ? 0 : 1], ...info];
    const alts = R.pass < FEW ? altsOf(d.chips, R.pass, x?.cash ?? null, (cs, add) => countWith(run.rows, cs, S1, x && add ? { ...x, cash: x.cash + add } : x)) : [];
    const n = new Set(run.rows.map((r) => r.li)).size, part = !d.chips.some((c) => c.t === "region");
    top10(R);
    put({ ...dr.current, ap: { ...dr.current.ap, list: R.hits.map(({ r }) => ({ i: r.i, li: r.li, n: r.name, f: r.f, u: r.umd, s: e0(r.li) })) } }); // '1번 어때'가 가리킬 곳
    bot({ k: "res", info, R, run, pri: PRI_KEYS.some((k) => d.pri[k] !== DLG0.pri[k]) ? d.pri : undefined, alts, altIn: part ? `지금 찾은 구·시 ${n}곳 안에서 센 수예요` : "" });
  };

  /** 단지 값(지도 자료). 못 받으면 err */
  const factsOf = (as: AptRef[], o: unknown) => Promise.resolve(call("aptFacts", as, o)).catch(() => ({ err: "단지 자료를 불러오지 못했어요" })) as Promise<Facts | { err: string }>;
  /** 할 일 하나를 끝까지: AI를 부르거나 찾거나 답을 보여 줌 */
  const act = async (s: Step, e: Env) => {
    if (s.out.k === "ai") { put(s.d); const q = s.out.q; s = afterAi(s.d, await askAi(q), q, e); }
    const o = s.out;
    put(s.d);
    if (o.k === "fav") { await act(await favRun(o, s.d, e, S!.size, call, cmpApts), e); return; }
    if (o.k === "reset") { call("findClear"); bot({ k: "txt", t: "처음부터 다시 할게요. 원하는 집 조건이나 내 돈을 말해 주세요." }); }
    else if (o.k === "txt" || o.k === "money" || o.k === "ask") bot(o);
    else if (o.k === "dev") {
      const F = (await Promise.resolve(call("aptDev", o.a)).catch(() => ({ err: "단지 자료를 불러오지 못했어요" }))) as { near: NearD[]; ap: boolean } | { err: string };
      bot("err" in F ? { k: "txt", t: F.err } : { k: "ask", v: aptDevView(e.dev!, o.a, F.near, o.w, F.ap) });
    }
    else if (o.k === "jeo") {
      const F = (await Promise.resolve(call("aptJeo", o.as, { size: o.size })).catch(() => ({ err: "단지 자료를 불러오지 못했어요" }))) as { fs: JeoF[] } | { err: string };
      if ("err" in F) { bot({ k: "txt", t: F.err }); return; }
      const v = jeoView(F.fs, o.dep, o.size, o.info);
      bot({ k: "ask", v: { ...v, btns: [...(o.as.length === 1 && e.view?.i !== o.as[0].i ? [{ t: "단지 상세 보기", apt: o.as[0] }] : []), ...v.btns] } });
    }
    else if (o.k === "apt" || o.k === "cmp") {
      const as = o.k === "apt" ? [o.a] : o.as, x = budOf(s.d, e);
      const F = await factsOf(as, { size: o.size ?? S!.size, hard: o.hard, work: o.work, cmp: o.k === "cmp" });
      if ("err" in F) { bot({ k: "txt", t: F.err }); return; }
      const need: Btn[] = [...(x ? [] : [{ t: "내 돈 넣기", say: "내 돈 넣기" }]), ...(F.work ? [] : [{ t: "직장 넣기", say: "직장 넣기" }])];
      if (o.k === "apt") bot({ k: "apt", v: aptAns(F, x, { p: o.p, foc: o.foc }), a: o.a, fa: F.fs[0].fa, btns: [{ t: "비교에 넣기", put: o.a }, ...need], info: o.info });
      else bot({ k: "cmp", v: cmpAns(F, x, o.foc), as, o: { size: F.k ?? undefined, work: o.work ?? undefined }, btns: [...(o.foc ? [{ t: "전체 비교", say: "전체 비교" }] : []), ...need], info: o.info, ban: o.ban });
    }
    else if (o.k === "find") {
      let head: [string, string] | undefined;
      if (o.than) { // '○○보다 싼 곳': 그 단지 대표가를 받아 가격 조건으로
        const sz = (s.d.chips.find((c) => c.t === "size") as { v: string } | undefined)?.v ?? S!.size, F = await factsOf([o.than], { size: sz, hard: false, work: null, cmp: false });
        if ("err" in F) { bot({ k: "txt", t: F.err }); return; }
        s = afterThan(s.d, o.than, F.fs[0], sz, o.info); put(s.d);
        if (s.out.k !== "find") { if (s.out.k === "txt") bot(s.out); return; }
        head = s.out.head;
      }
      const x = budOf(s.d, e), r = await runScope(s.d.chips, S, x);
      if (!r || "err" in r) bot({ k: "res", info: o.info, R: null, alts: [], altIn: "", err: r ? r.err : "자료를 불러오지 못했어요" }); else show(r, s.d, x, o.info, head);
    }
  };
  /** me: 내 말풍선 글, f: 다음 할 일 */
  const turn = async (me: string, f: (d: Dlg, e: Env) => Step, say = false) => {
    if (busy) return;
    add({ k: "me", t: me });
    let e = envOf();
    setBusy(true);
    // 앱을 열자마자 물으면 지도 자료가 찰 때까지 기다렸다 답함(12초까지)
    for (let i = 0; !e && i < 60; i++) { await new Promise((r) => setTimeout(r, 200)); e = envOf(); }
    if (!e) { bot({ k: "txt", t: "지도 자료를 불러오지 못했어요. 잠시 뒤 다시 보내 주세요." }); setBusy(false); return; }
    await painted();
    try {
      // 청약 말이면 공고 자료(청약 화면과 같은 파일), 단지 이름이 있을 만한 말이면 이름 자료(지도 검색과 같은 파일)를 처음 한 번 받음
      if (say && !e.ask?.A && needsApl(dr.current, me)) {
        if (!(await call("aplLoad"))) { bot({ k: "txt", t: "청약 자료를 불러오지 못했어요. 잠시 뒤 다시 보내 주세요." }); return; }
        e = envOf() ?? e;
      }
      if (!e.ix && say && needsIx(dr.current, me, e)) {
        if (!(await call("aptIxLoad"))) { bot({ k: "txt", t: "단지 이름 자료를 불러오지 못했어요. 잠시 뒤 다시 보내 주세요." }); return; }
        e = envOf() ?? e;
      }
      // 동네의 특목·자사고 진학을 물으면 학교 자료(지도의 학교와 같은 파일)를 처음 한 번 받음
      if (say && e.hood && !e.hood.sch && hoodNeed(dr.current, me, e)) await call("schLoad");
      let s = f(dr.current, e);
      // 이름 자료 없이 못 읽은 말이 남으면 받아서 한 번 더 읽음(단지 이름일 수 있음)
      if (s.out.k === "ai" && !e.ix && (await call("aptIxLoad"))) { e = envOf() ?? e; s = f(dr.current, e); }
      await act(s, e);
    } finally { setBusy(false); }
  };
  const send = (raw: string) => { const t = raw.trim().slice(0, QMAX); if (!t || busy) return; setQ(""); turn(t, (d, e) => step(d, t, e), true); };
  /** 대안: 센 자료 그대로 다시 거름(버튼에 적은 수와 같게) */
  const alt = (a: Alt, run: RunRes) => {
    const e = envOf(); if (busy || !e) return;
    const d: Dlg = { ...dr.current, chips: a.chips, noBud: dr.current.noBud || (!isJ(a.chips) && !a.chips.some((c) => c.t === "bud")), ...(a.cash ? { cash: Math.round(((cashOf(dr.current, e) ?? 0) + a.cash) * 1e4) / 1e4 } : {}) };
    add({ k: "me", t: a.t }); put(d); show(run, d, budOf(d, e), []);
  };
  /** 말한 돈을 내 예산에 저장(이 버튼으로만) */
  const saveBud = () => {
    const e = envOf(), x = e && budOf(dr.current, e); if (!x || !S) return;
    S.inc = x.inc; S.cash = x.cash; S.first = x.first; S.mpay = x.mpay; S.bon = true;
    call("budChanged");
    bot({ k: "txt", t: `내 예산에 저장했어요(연봉 ${eokT(x.inc)} · 모은 돈 ${eokT(x.cash * 1e4)}).`, btns: [{ t: "내 예산 열기", nav: "bud" }] });
  };

  /** 대화에서 들은 청약 정보만 내 청약 정보에 더해 저장(이 버튼으로만, 다른 칸은 그대로) */
  const saveApl = () => {
    const p = saveOf(dr.current.as), ok = saveMe(p);
    bot({ k: "ask", v: ok ? { t: "내 청약 정보에 저장했어요", note: `${meTxt(p, true)} · 이 기기에만 저장`, btns: [{ t: "청약 화면 보기", nav: "apl" }] } : { t: "이 기기에 저장하지 못했어요", btns: [] } });
  };

  /** 대화를 닫고 넘어가며 지금 기록 칸에 '대화가 열려 있었음'(스크롤)을 적음 → 단지·추천에서 뒤로 가면 대화가 다시 열림 */
  const leave = () => call("chatLeave", body.current?.scrollTop ?? 0);
  const detail = () => { const d = dr.current, e = envOf(); leave(); call("rankSheet", "chat", d.chips.length ? { chips: d.chips, pri: d.pri, x: (e && budOf(d, e)) ?? undefined } : undefined); };
  const nav = (b: Extract<Btn, { nav: string }>) => {
    if (b.nav === "pick") { detail(); return; }
    if (b.nav === "srch") { close(); document.getElementById("q")?.focus(); return; }
    if (b.nav === "dev") { close(); call("setDev", true); return; }
    leave();
    if (b.nav === "apl") call("aplSheet"); else if (b.nav === "leaf") call("goLeaf", b.li); else call("goTab", b.nav);
  };
  const toApl = (i: number) => { leave(); call("aplGo", i); }, isGo = (b: ABtn) => "nav" in b || "apt" in b || "apl" in b || "ids" in b || "url" in b || "dev" in b;
  const tap = (b: ABtn) => {
    if ("say" in b) send(b.say); else if ("put" in b) turn(`${b.put.n} 비교에 넣기`, (d, e) => addCmp(d, b.put, e)); else if ("apt" in b) toApt(b.apt, null); else if ("nav" in b) nav(b);
    else if ("apl" in b) toApl(b.apl); else if ("ids" in b) { leave(); call("aplSheet", b.ids, b.h); } else if ("dev" in b) { leave(); call("devGo", b.dev.k, b.dev.is); } else if ("save" in b) saveApl();
  };
  const Btns = ({ bs }: { bs: ABtn[] }) => <>{bs.map((b) => ("url" in b ? <a key={b.t} className="qb" href={b.url} target="_blank" rel="noopener noreferrer">{b.t}</a> : <button key={b.t} className="qb" disabled={busy && !isGo(b)} onClick={() => tap(b)}>{b.t}</button>))}</>;
  /** 휴대폰: 대화 창을 내리고 단지로. PC: 창은 두고, 단지가 창 왼쪽 지도에 보이게 한 번 더 옮김(단지 화면이 먼저 옮긴 뒤) */
  const toMap = (r: Pick<RRow, "i" | "li"> & { name?: string; f: string; umd?: string }, ref?: AptRef, fa?: string | null, sz?: Size) => {
    // 방금 연 단지를 '이 단지'로 기억
    const a = ref ?? dr.current.ap.list.find((x) => x.i === r.i); if (a) put({ ...dr.current, ap: { ...dr.current.ap, cur: a, seen: a.i } });
    const go = () => call("goApt", r.i, r.li, { map: true, fa: fa ?? undefined, sz });
    if (mob()) { leave(); go(); return; }
    Promise.resolve(go()).then(() => setTimeout(() => {
      const m = window.YN?.map, box = document.querySelector(".aic")?.getBoundingClientRect(), mr = document.getElementById("map")?.getBoundingClientRect();
      if (!m || !box || !mr) return;
      const p = window.YN?.AP[r.i]; if (!p) return;
      const pt = m.latLngToContainerPoint([p.lat, p.lng]), x = (box.left - mr.left) / 2;
      if (pt.x > box.left - mr.left - 40) m.panBy([pt.x - x, 0]);
    }, 450));
  };
  /** 단지 상세를 크게. PC는 대화창이 옆에 남음 */
  const toApt = (a: AptRef, fa: string | null) => { put({ ...dr.current, ap: { ...dr.current.ap, cur: a, seen: a.i } }); leave(); call("goApt", a.i, a.li, { fa: fa ?? undefined }); };
  const showAll = (R: Ranked) => {
    const rows = R.hits.map((h) => h.r);
    if (mob()) { setOpen(false); markFit(rows, R.size, R.js, [[40, 120], [40, 150]]); } else markFit(rows, R.size, R.js, [[80, 90], [(sheetOpen() ? 440 : 0) + 420, 40]]);
  };

  const host = document.getElementById("app");
  if (!host) return null;
  const last = msgs.length - 1, env = open ? envOf() : null;
  const conds = (i: number, money = false) => i === last && env && (
    <Conds d={dlg} e={env} busy={busy} money={money} onChips={(cs, t) => turn(t, (d, e) => setChips(d, cs, e))} onMoney={(m, t) => turn(t, (d, e) => setMoney(d, m, e))} />
  );
  const Save = ({ i }: { i: number }) => (i === last && env && unsaved(dlg, env) ? <button className="qb" disabled={busy} onClick={saveBud}>내 예산에 저장</button> : null);
  const infos = (x?: string[]) => x?.map((t, k) => <p key={"i" + k} className="as">{t}</p>);
  const render = (m: Msg, i: number): ReactNode => {
    if (m.k === "me") return <div key={i} className="am-me">{m.t}</div>;
    if (m.k === "hi") return (
      <div key={i} className="am-bot">
        <p>집 찾기·비교, 돈 계산, 청약·전세 질문에 답해 드려요.</p>
        <div className="aex">{!!yn?.CHIP.news && <button className="qb" disabled={busy} onClick={() => send("관심단지 새 거래 있어?")}>관심단지 새 거래 {yn.CHIP.news}곳</button>}{EX.map((x) => <button key={x} className="qb" disabled={busy} onClick={() => send(x)}>{x}</button>)}</div>
      </div>
    );
    if (m.k === "txt") return (
      <div key={i} className="am-bot">
        {infos(m.info)}
        <p>{m.t}</p>
        {i === last && !!m.btns?.length && <div className="aact"><Btns bs={m.btns} /></div>}
      </div>
    );
    if (m.k === "ask") { // 지난 답은 앱 안 화면으로 가는 버튼만 남김
      const bs = m.v.btns.filter((b) => i === last || (isGo(b) && !("url" in b)));
      return (
        <div key={i} className="am-bot aask">
          {infos(m.v.info)}
          <Ask1 v={m.v} onApl={toApl} onApt={(a) => turn(`${a.n} 요약`, (d, e) => sumApt(d, a, e))} />
          {i === last && m.v.pick && <FavPick as={m.v.pick} busy={busy} onGo={(as) => turn(`${as.map((a) => a.n).join("·")} 비교`, (d, e) => cmpApts(d, as, e))} />}
          {m.v.mon && conds(i, true)}
          {(bs.length > 0 || (m.v.mon && i === last)) && <div className="aact"><Btns bs={bs} />{m.v.mon && <Save i={i} />}</div>}
        </div>
      );
    }
    if (m.k === "money") return (
      <div key={i} className="am-bot">
        {infos(m.info)}
        <Tbl a={m.a} />
        {i === last && dlg.goal?.k === "money" && dlg.goal.q !== "cost" && dlg.goal.q !== "loan" && conds(i, true)}
        {i === last && <div className="aact"><Btns bs={m.btns} /><Save i={i} /></div>}
      </div>
    );
    if (m.k === "apt") return (
      <div key={i} className="am-bot">
        {infos(m.info)}
        <p className="at">{m.v.t}</p><p className="as">{m.v.s}</p>
        {infos(m.v.info)}
        <Facts1 rows={m.v.rows} />
        <p className="as">{m.v.asm}</p>
        {i === last && env && budOf(dlg, env) && conds(i, true)}
        <div className="aact">
          <button className="qb" onClick={() => toApt(m.a, m.fa)}>단지 상세 보기</button>
          <button className="qb" onClick={() => toMap({ i: m.a.i, li: m.a.li, f: m.a.f }, m.a, m.fa)}>지도</button>
          {i === last && <><Btns bs={m.btns} /><Save i={i} /></>}
        </div>
      </div>
    );
    if (m.k === "cmp") return (
      <div key={i} className="am-bot">
        {infos(m.info)}
        {m.ban && <p>어디가 낫다고는 답하지 않아요. 차이는 이래요.</p>}
        <p className="at">{m.v.t}</p>
        {infos(m.v.info)}
        {m.v.rows.length > 0 && <Facts1 rows={m.v.rows} names={m.v.names} />}
        {m.v.diff.map((t, k) => <p key={k}>{t}</p>)}
        <p className="as">{m.v.asm}</p>
        {i === last && env && budOf(dlg, env) && conds(i, true)}
        <div className="aact">
          <button className="qb" onClick={() => { leave(); call("cmpSheet", m.as.map((a) => a.i), m.o); }}>비교 화면</button>
          {i === last && <><Btns bs={m.btns} /><Save i={i} /></>}
        </div>
      </div>
    );
    const R = m.R, run = m.run;
    return (
      <div key={i} className="am-bot">
        {infos(m.info)}
        {conds(i)}
        {m.pri && <p className="as">우선순위 {priLine(m.pri)}</p>}
        {m.err || !R || !run ? <p>{m.err}</p> : (
          <>
            {R.hits.length > 0 ? <p className="as">{R.pass.toLocaleString()}곳 맞음 · {run.inView && !run.pk ? "지금 지도 화면 · " : ""}{run.area}{R.js && ` · ${szT(R.size)} 전세 중위(최근 1년)`}</p>
              : <p>{R.total ? "조건에 맞는 단지가 없어요." : "이 범위에 가격 자료가 있는 단지가 없어요. 지역을 말하거나 지도를 옮겨 주세요."}</p>}
            {run.pk && <p className="as">{run.pk.none ? `예산 안 단지가 있는 구·시가 없어 ${run.pk.by || "지도 가운데"}에서 가까운 ${run.pk.n}곳에서 찾았어요` : `구·시 ${run.pk.of}곳 중 ${run.pk.by || "지도 가운데"}에서 가까운 ${run.pk.n}곳에서 찾았어요`}</p>}
            {R.hits.length > 0 && <div className="acards">
              {R.hits.slice(0, 5).map((h) => {
                const ft = fitTxt(h.fit);
                return (
                  <div key={h.r.i} className="acd">
                    <div className="rkh"><b className="rkr">{h.rank}</b><span className="rkt">{h.r.name}</span><span className="rkp">{R.js ? <JP h={h} /> : eokM(h.p)}</span></div>
                    <div className="rkf">
                      <span>{keyFacts(h).join(" · ")}{ft && <em className={h.fit}>{ft}</em>}</span>
                      <span className="rka">
                        <button className="qb" onClick={() => toMap(h.r, undefined, undefined, R.size)} aria-label={`${h.r.name} 지도에서 보기`}>지도</button>
                        <a className="qb" href={`https://search.naver.com/search.naver?query=${srchQ(h.r, R.js)}`} target="_blank" rel="noopener noreferrer" aria-label={`${h.r.name} ${R.js ? "전세 " : ""}매물 보기`}>매물</a>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>}
            {i === last && m.alts.length > 0 && (
              <div className="aalt">
                <p className="ah">이렇게 바꾸면 더 나와요</p>
                <div className="aact">{m.alts.map((a) => <button key={a.t} className="qb" disabled={busy} onClick={() => alt(a, run)}>{a.t} <b>{a.n.toLocaleString()}곳</b></button>)}</div>
                {m.altIn && <p className="as">{m.altIn}</p>}
              </div>
            )}
          </>
        )}
        <div className="aact">
          {R && R.hits.length > 0 && <button className="qb" onClick={() => showAll(R)}>지도에서 {R.hits.length}곳 보기</button>}
          {i === last && <Fragment><button className="qb" onClick={detail}>자세히 조정</button><Save i={i} /></Fragment>}
        </div>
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
        <div className="aic" role="dialog" aria-label="AI로 찾기">
          <div className="aic-h">
            <b>AI로 찾기</b><small>참고용</small>
            <button className="aic-r" onClick={reset} disabled={busy || (msgs.length <= 1 && dlg === DLG0)}>초기화</button>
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
            <textarea ref={inp} value={q} maxLength={QMAX} rows={1} placeholder="예: 연봉 7천 현금 2억, 광명"
              onChange={(e) => { setQ(e.target.value); grow(e.target); }} aria-label="말하기"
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
            <button type="submit" className="asend" disabled={busy || !q.trim()} aria-label="보내기">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
            </button>
          </form>
        </div>
      )}
    </>,
    host,
  );
}
