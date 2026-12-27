// 내 조건으로 찾기(참고용): 조건 칩으로 거르고, 우선순위(일자리·교통·학군·녹지·생활시설)로 점수를 매겨 10곳을 보여 준다
// - 값은 지도 코드(rankRun)가 앱 자료로 만들고, 거르기·점수는 map/rank.ts, 말로 쓴 조건 검사는 map/ai.ts
// - 말로 쓰기(AI)는 운영자 앱스 스크립트를 거쳐 조건 칩 JSON만 받는다. 안 되면 칩을 직접 고르면 됨(AI 없이도 다 동작)
// - 조건·우선순위는 이 기기 localStorage "ynRank"에만 저장. 말로 쓴 글은 저장하지 않음
// - 화면은 단순하게: 강조색 하나(보라)와 회색, 우선순위는 접어 두고 한 줄 요약, 카드는 이름·가격·사실 한 줄
// - AI 부르기·범위·거르기·점수는 rankCore.ts(채팅 AiChat.tsx와 같이 씀)
import { useEffect, useMemo, useRef, useState } from "react";
import { call, useYN } from "./bridge";
import { Head, ResetBtn } from "./ui";
import { More } from "./viz";
import { FBON } from "./feedback";
import { budMax, budSaved, lim, type Bud } from "./map/budget";
import { addAi, addPri, leftTxt, readSay } from "./map/say";
import { keepIn } from "./map/money";
import { eokT } from "./map/dlg";
import { need } from "./map/costs";
import { eok, eokM, dist } from "./map/util";
import { CHIPS, JALL, PRI0, PRI_KEYS, PRI_NAME, RULES, REGION_NA, budAll, budLo, chipTxt, isJ, keyFacts, noClash, srchQ, type Chip, type ChipT, type Hit, type Pri, type PriKey, type Size } from "./map/rank";
import { QMAX, findPlace, parseChips, type Places } from "./map/ai";
import { askAi, budTxt, goMap, rankWith, runScope, scopeOf, type RankPre, type Res } from "./rankCore";
import { useNavState } from "./navMem";

type AiNote = { k: "ok" | "warn" | "bad"; t: string } | null;

const LS = "ynRank";
/** 칩 → 저장·AI와 같은 모양(다시 읽을 때 parseChips로 검사·장소 다시 맞추기) */
function ser(chips: Chip[], P: Places | null) {
  return {
    chips: chips.filter((c) => c.t !== "miss").map((c) => {
      if (c.t === "bud") return c.all ? { type: "bud", value: "all" } : { type: "bud" };
      if (c.t === "region") { const sd = P?.lv.find((x) => x[0] === c.li[0])?.[1]; return { type: "region", value: sd ? `${sd} ${c.v}` : c.v }; }
      if (c.t === "place") return { type: "place", value: c.v, place: c.n };
      if (c.t === "cm") return c.n ? { type: "cm", value: c.v, place: c.n } : { type: "cm", value: c.v };
      return { type: c.t, value: c.v };
    }),
  };
}
function load(P: Places | null): { chips: Chip[]; pri: Pri } {
  let o: any = {};
  try { o = JSON.parse(localStorage.getItem(LS) || "{}") || {}; } catch { o = {}; }
  const p = P ? parseChips({ chips: Array.isArray(o.chips) ? o.chips : [], priority: o.pri }, P) : null;
  return { chips: (p?.chips || []).filter((c) => c.t !== "miss"), pri: p?.pri || PRI0 };
}
const save = (chips: Chip[], pri: Pri, P: Places | null) => { try { localStorage.setItem(LS, JSON.stringify({ ...ser(chips, P), pri })); } catch { /* 저장 못 해도 동작 */ } };

/** 값 글자(칩 종류별 단위) */
const vTxt = (t: ChipT, v: number) => (t === "jmax" && v >= JALL ? "상관없음" : t === "pmax" || t === "jmax" ? `${v}억` : t === "cm" ? `${v}분` : t === "age" ? `${v}년` : t === "hh" ? `${v.toLocaleString()}+` : t === "jr" ? `${v}%` : dist(v));
const SIZE_OPT: [Size, string][] = [["59", "59㎡형"], ["84", "84㎡형"], ["L", "대형"]];
const ADD_ORDER: Exclude<ChipT, "miss">[] = ["bud", "pmax", "jmax", "region", "cm", "place", "stn", "sch", "aca", "age", "size", "hh", "jr"];
const HINT = "ynAiHint";
/** 우선순위 한 줄: 높은 순 3개(같으면 기본 순서) */
export const priLine = (pri: Pri) => PRI_KEYS.filter((k) => pri[k] > 0).sort((a, b) => pri[b] - pri[a] || PRI_KEYS.indexOf(a) - PRI_KEYS.indexOf(b)).slice(0, 3).map((k) => PRI_NAME[k]).join(" > ") || "모두 안 봄";
/** 전세로 찾은 카드의 큰 값: 전세 보증금 중위값과 건수, 그 옆에 전세가율(최근 1년) */
export const JP = ({ h }: { h: Hit }) => <>{eokT(h.p)} <small>{h.jn}건{h.jr != null && ` · 전세가율 ${h.jr}%`}</small></>;
/** 예산 판정 글자(내 예산이 켜져 있을 때만) */
export const fitTxt = (f: Hit["fit"]) => (f === "in" ? "예산 안" : f === "near" ? "예산 근접" : f === "out" ? "예산 초과" : "");
/** '예산 안' 칩을 사용자가 뺐는지(이 기기 "ynRankNb"). 뺐으면 내 예산이 있어도 다음에 저절로 넣지 않음 */
const NB = "ynRankNb";
const nbGet = () => { try { return localStorage.getItem(NB) === "1"; } catch { return false; } };
const nbSet = (on: boolean) => { try { if (on) localStorage.setItem(NB, "1"); else localStorage.removeItem(NB); } catch { /* 없어도 동작 */ } };
/** 칩 글자: '예산 안'은 최대 집값(수도권 비규제)을 붙여 보여 줌 */

/** 우선순위 막대(1~5칸). 누르거나 끌어서 정하고, 지금 값과 같은 칸을 다시 누르면 '안 봄'(0) */
function PriBar({ k, v, on }: { k: PriKey; v: number; on: (n: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ v0: number; moved: boolean } | null>(null);
  const at = (x: number) => { const r = ref.current!.getBoundingClientRect(); return Math.max(1, Math.min(5, Math.ceil(((x - r.left) / r.width) * 5))); };
  return (
    <div className="pri">
      <span className="pn">{PRI_NAME[k]}</span>
      <div className="pcells" ref={ref} role="slider" tabIndex={0} aria-label={`${PRI_NAME[k]} 중요도`} aria-valuemin={0} aria-valuemax={5} aria-valuenow={v}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowUp") on(Math.min(5, v + 1)); if (e.key === "ArrowLeft" || e.key === "ArrowDown") on(Math.max(0, v - 1)); }}
        onPointerDown={(e) => { ref.current!.setPointerCapture(e.pointerId); const n = at(e.clientX); drag.current = { v0: v, moved: n !== v }; if (n !== v) on(n); }}
        onPointerMove={(e) => { if (!drag.current) return; const n = at(e.clientX); if (n !== v) { drag.current.moved = true; on(n); } }}
        onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d && !d.moved && at(e.clientX) === d.v0) on(0); }}
        onPointerCancel={() => { drag.current = null; }}>
        {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= v ? "on" : ""} />)}
      </div>
      <b className="pv">{v ? v : "안 봄"}</b>
    </div>
  );
}

function Seg({ items, cur, on }: { items: [string, string][]; cur: string; on: (v: string) => void }) {
  return <div className="seg">{items.map(([v, t]) => <button key={v} className={v === cur ? "on" : ""} onClick={() => on(v)}>{t}</button>)}</div>;
}

export function RankSheet({ d }: { d: { from?: string; pre?: RankPre } }) {
  const yn = useYN();
  const S = yn?.S;
  const P = useMemo<Places | null>(() => (yn ? (call("rankPlaces") as Places) : null), [yn]);
  // 조건·결과·고친 칸은 useNavState: 단지로 갔다가 뒤로 오면 다시 찾지 않고 그때 목록 그대로(navMem.ts)
  const [st, setSt] = useNavState("st", () => {
    // 채팅에서 넘긴 조건이 있으면 그것으로 시작(저장도 함)
    if (d.pre) { const s = { chips: d.pre.chips.filter((c) => c.t !== "miss"), pri: d.pre.pri }; save(s.chips, s.pri, P); return s; }
    const s = load(P);
    // 내 예산이 없으면 '예산 안'은 거르지 못하므로 칩도 보이지 않게 뺌
    if (!budSaved()) s.chips = s.chips.filter((c) => c.t !== "bud");
    // 내 예산을 저장했으면 '예산 안' 칩을 기본으로 넣음(지도 색칠과 상관없음). 사용자가 뺐으면 내 예산 화면에서 왔을 때만 넣음
    if (budSaved() && (d.from === "bud" || !nbGet()) && !s.chips.some((c) => c.t === "bud" || c.t === "jmax")) s.chips = [{ t: "bud" }, ...s.chips];
    return s;
  });
  const { chips, pri } = st;
  const [edit, setEdit] = useNavState<number | null>("edit", null);
  const [adding, setAdding] = useNavState<"menu" | "region" | "place" | null>("adding", null);
  const [res, setRes] = useNavState<Res>("res", null);
  /** 지금 결과를 찾을 때의 범위(scopeOf key). 되살린 결과가 지금 범위와 같으면 다시 찾지 않음 */
  const [resKey, setResKey] = useNavState("resKey", "");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useNavState("q", "");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useNavState<AiNote>("aiNote", FBON ? null : { k: "warn", t: "지금은 말로 쓰기를 쓸 수 없어요. 아래에서 조건을 골라 주세요" });
  const [hint] = useState(() => { try { return !localStorage.getItem(HINT); } catch { return true; } });
  const [plIn, setPlIn] = useNavState("plIn", "");
  const [plErr, setPlErr] = useNavState("plErr", "");
  const cTxt = (c: Chip) => (c.t === "bud" && (d.pre?.x || budSaved()) ? budTxt(chips, P, d.pre?.x) : chipTxt(c));
  const set = (c: Chip[], p: Pri = pri) => { setSt({ chips: c, pri: p }); save(c, p, P); };
  const setPri = (k: PriKey, n: number) => set(chips, { ...pri, [k]: n });

  // 범위(지역 칩·출퇴근 장소·내 직장)가 바뀌면 단지 값을 다시 만듦. 나머지 칩·우선순위는 아래 rankWith()로 바로 다시 계산
  // AI 대화에서 넘어왔으면 대화에서 말한 돈(저장 안 한 값)으로 거름
  const px = d.pre?.x, { cmOn, key: scope } = scopeOf(chips, S, px);
  const rid = useRef(0);
  const run = () => {
    const id = ++rid.current; // 늦게 끝난 예전 찾기 결과는 버림
    const k = scope;
    setBusy(true);
    runScope(chips, S, px).then((r) => { if (id !== rid.current) return; setRes(r); setResKey(k); setBusy(false); });
  };
  // 범위가 바뀌면 다시 찾음. 뒤로 가기로 돌아왔고 범위가 그때와 같으면 그때 결과를 그대로 씀
  useEffect(() => { if (yn && !(res && resKey === scope)) run(); }, [scope, !!yn]); // eslint-disable-line react-hooks/exhaustive-deps

  const ok = res && "rows" in res ? res : null;
  const bs = budSaved() || !!px, B = px ?? S;
  const R = useMemo(() => (ok && S ? rankWith(ok.rows, chips, pri, S, undefined, px) : null),
    [ok, chips, pri, S?.bon, S?.size, cmOn, S?.cash, S?.inc, S?.mpay]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = R ? `${R.size}:${R.js}:${R.hits.map((h) => h.r.i).join(",")}` : "";
  useEffect(() => { if (R) call("rankMark", R.hits.map((h) => h.r.i), false, R.size, R.js); }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const ask = () => {
    const t = q.trim().slice(0, QMAX);
    if (!t || !P) return;
    try { localStorage.setItem(HINT, "1"); } catch { /* 없어도 동작 */ }
    // 앱이 먼저 읽고 못 읽은 말만 AI로(AI 대화와 같은 길). 연봉·모은 돈은 보내지 않음
    const a = readSay(t, P, [], { j: true }), unk = a.amts.find((m) => m.k === "unk" && !m.j), own = a.amts.some((m) => !m.j && m.k !== "unk" && m.k !== "price");
    if (a.wol) { setAiNote({ k: "warn", t: "월세로 찾기는 아직 없어요. 전세나 매매 조건으로 써 주세요" }); return; }
    if (a.js && !isJ(a.chips)) a.chips.push({ t: "jmax", v: JALL }); // '광명 전세': 보증금은 칩을 눌러 고름
    if (unk) { setAiNote({ k: "warn", t: `${eok(unk.v / 1e4)}이 집값이면 '${+(unk.v / 1e4).toFixed(2)}억 이하'처럼 써 주세요. 모은 돈은 내 예산에 적어 주세요` }); return; }
    const mine = own ? " · 연봉·모은 돈은 보내지 않았어요(내 예산에 적으면 써요)" : "";
    /** 조건 바꾸기. 내 예산 칩은 사용자가 켜 둔 설정이라 말에 없어도 남김 */
    const apply = (cs: Chip[], p2: Pri, dropped = 0, tail = "") => {
      const c1 = cs.filter((c) => c.t !== "bud"), nc = bs && !isJ(c1) && (a.bud || chips.some((c) => c.t === "bud")) ? [chips.find((c) => c.t === "bud") ?? ({ t: "bud" } as Chip), ...c1] : c1;
      set(nc, p2); setEdit(null); setAdding(null);
      const miss = nc.filter((c) => c.t === "miss").length;
      setAiNote({ k: "ok", t: `조건 ${nc.length - miss}개로 바꿨어요${miss ? ` · 못 찾은 말 ${miss}개` : ""}${dropped ? ` · 쓸 수 없는 값 ${dropped}개 뺌` : ""}${tail}${mine}` });
    };
    const ap = addPri(pri, a.pri), read = a.chips.some((c) => c.t !== "miss") || Object.keys(a.pri).length > 0 || (a.bud && bs);
    // 가족·건강·청약·전세 이야기가 있으면 못 읽은 말도 보내지 않음
    if (!a.left || a.js || keepIn(t)) {
      const x = leftTxt(a.left);
      if (read) apply(a.chips, ap, 0, x && ` · 못 읽은 말: ${x}`); else setAiNote({ k: "warn", t: `조건으로 바꾸지 못했어요. 아래에서 직접 골라 주세요${mine}` });
      return;
    }
    setAiBusy(true); setAiNote(null);
    askAi(a.left).then((r) => {
      setAiBusy(false);
      if (!r.ok && read) { apply(a.chips, ap, 0, ` · 못 읽은 말: ${a.left.slice(0, 20)}`); return; }
      if (r.why === "name") { setAiNote({ k: "warn", t: "조건으로 바꾸지 못했어요. 단지 이름 말고 지역·가격·면적으로 써 주세요" }); return; }
      if (r.why === "hold") { setAiNote({ k: "warn", t: "숫자 뜻을 몰라 보내지 않았어요. '7억 이하', '40분'처럼 단위를 붙여 주세요" }); return; }
      if (!r.ok) { setAiNote({ k: "warn", t: r.why === "limit" ? "오늘 말로 쓰기 사용량이 다 찼어요. 아래에서 조건을 골라 주세요" : r.why === "busy" ? "지금 말로 쓰기 요청이 많아요. 잠시 뒤 다시 보내거나 아래에서 조건을 골라 주세요" : "지금은 말로 쓰기를 쓸 수 없어요. 아래에서 조건을 골라 주세요" }); return; }
      const p = addAi(a.chips, r.out, a.left, P);
      if (!read && (!p || (!p.chips.length && !Object.keys(p.pri).length))) { setAiNote({ k: "warn", t: `조건으로 바꾸지 못했어요. 아래에서 직접 골라 주세요${mine}` }); return; }
      apply(p ? p.chips : a.chips, p ? addPri(ap, p.pri) : ap, p?.dropped);
    });
  };

  const addChip = (t: Exclude<ChipT, "miss">) => {
    if (t === "region" || t === "place") { setAdding(t); setPlErr(""); setPlIn(""); return; }
    if (t === "bud") { nbSet(false); if (!bs) { call("goTab", "bud"); return; } }
    const def = CHIPS[t];
    const c: Chip = t === "bud" ? { t } : t === "size" ? { t, v: ((S?.size as Size) && S!.size !== "all" ? S!.size : "84") as Size } : ({ t, v: def.opts![1] } as Chip);
    const cs = noClash(chips, c); set([...cs, c]); setEdit(cs.length); setAdding(null);
  };
  const del = (k: number) => { if (chips[k]?.t === "bud") nbSet(true); set(chips.filter((_, j) => j !== k)); setEdit(null); };
  const upd = (k: number, c: Chip) => set(chips.map((x, j) => (j === k ? c : x)));
  const can = (t: ChipT) => (t === "region" ? chips.filter((c) => c.t === "region").length < 3 : !chips.some((c) => c.t === t));

  const ec = edit != null ? chips[edit] : null;
  const regions = useMemo(() => {
    if (!P) return [];
    const g: Record<string, Places["lv"]> = {};
    P.lv.forEach((x) => (g[x[1]] = g[x[1]] || []).push(x));
    return Object.entries(g);
  }, [P]);

  const sizeTxt = R ? SIZE_OPT.find((x) => x[0] === R.size)?.[1] ?? "전체 면적" : "";
  return (
    <>
      <Head t="내 조건으로 찾기" m="참고용" />
      <div className="sec rk lean2" style={{ borderTop: 0 }}>
        <div className="aiq">
          <input value={q} maxLength={QMAX} placeholder="말로 쓰기 (예: 광명 7억 이하 역 가까운 곳)" disabled={!FBON || aiBusy}
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ask(); }} aria-label="말로 조건 쓰기" />
          <button className="qb" disabled={!FBON || aiBusy || !q.trim()} onClick={ask}>{aiBusy ? "바꾸는 중" : "조건 만들기"}</button>
        </div>
        {aiNote ? <div className="cap">{aiNote.t}</div>
          : FBON && hint && <div className="cap">AI가 조건만 만들어요. 쓴 글은 저장하지 않아요</div>}

        <div className="rchips">
          {chips.map((c, k) => (
            <span key={k} className={`rch${c.t === "miss" ? " miss" : ""}${edit === k ? " ed" : ""}`}>
              <button className="rcl" onClick={() => setEdit(edit === k || c.t === "miss" ? null : k)}>{c.t === "miss" ? `찾지 못함: ${c.v}` : cTxt(c)}</button>
              <button className="rcx" onClick={() => del(k)} aria-label={`${cTxt(c)} 빼기`}>×</button>
            </span>
          ))}
          <button className="rch add" onClick={() => { setAdding(adding ? null : "menu"); setEdit(null); }}>+ 조건</button>
        </div>
        {!bs && !isJ(chips) && <div className="cap">내 예산을 정하면 예산 안 단지만 찾아요 <button className="qb hit" onClick={() => call("goTab", "bud")}>내 예산 정하기</button></div>}
        {adding === "menu" && (
          <div className="radd">{ADD_ORDER.filter(can).map((t) => <button key={t} onClick={() => addChip(t)}>{CHIPS[t].n}</button>)}</div>
        )}
        {adding === "region" && (
          <div className="red">
            <select defaultValue="" onChange={(e) => {
              const x = P!.lv.find((l) => String(l[0]) === e.target.value);
              if (x) { set([...chips, { t: "region", v: x[3], li: [x[0]] }]); setAdding(null); }
            }} aria-label="지역 고르기">
              <option value="" disabled>지역(구·시) 고르기</option>
              {regions.map(([sd, ls]) => <optgroup key={sd} label={sd}>{ls.map((l) => <option key={l[0]} value={l[0]}>{l[3]}</option>)}</optgroup>)}
            </select>
          </div>
        )}
        {adding === "place" && (
          <div className="red">
            <div className="aiq">
              <input value={plIn} maxLength={20} placeholder="역 이름 또는 큰 회사 이름" onChange={(e) => setPlIn(e.target.value)} aria-label="역·회사 이름" />
              <button className="qb" onClick={() => {
                const p = P && findPlace(plIn, P);
                if (!p) { setPlErr("앱 목록에서 찾지 못했어요. 역 이름(예: 판교)이나 큰 회사 이름을 정확히 써 주세요"); return; }
                set([...chips, { t: "place", v: 3, ...p }]); setEdit(chips.length); setAdding(null);
              }}>찾기</button>
            </div>
            {plErr && <div className="cap">{plErr}</div>}
          </div>
        )}
        {ec && ec.t !== "miss" && (
          <div className="red">
            {ec.t === "bud" ? (bs ? <>
              <Seg items={[["0", "예산에 가까운 곳만"], ["1", "많이 싼 곳도"]]} cur={ec.all ? "1" : "0"} on={(v) => set(budAll(chips, v === "1"))} />
              <div className="cap">{([["수도권 비규제", false, false], ["규제지역", true, false], ["지방", false, true]] as [string, boolean, boolean][]).map(([t, r, j]) => { const m = budMax(r, j, px), lo = budLo(m, chips); return `${t} ${lo > 0 ? eok(lo) + "~" : ""}${eok(m)}${lo > 0 ? "" : " 이하"}`; }).join(" · ")}</div>
            </> : <div className="cap">내 예산을 정해야 적용돼요</div>)
              : ec.t === "region" ? <div className="cap">지역은 3곳까지 더할 수 있어요(어느 한 곳이면 맞음)</div>
              : ec.t === "size" ? <Seg items={SIZE_OPT} cur={ec.v} on={(v) => upd(edit!, { t: "size", v: v as Size })} />
              : (
                <>
                  <Seg items={[...new Set([...CHIPS[ec.t].opts!, ec.v, ...(ec.t === "jmax" ? [JALL] : [])])].sort((a, b) => a - b).map((v) => [String(v), vTxt(ec.t, v)] as [string, string])}
                    cur={String(ec.v)} on={(v) => upd(edit!, { ...ec, v: +v } as Chip)} />
                  {ec.t === "cm" && <div className="cap">{ec.n ? `${ec.n}까지` : S?.work ? `내 직장(${S.work.n.slice(0, 12)})까지` : "내 예산에서 직장을 정하면 쓸 수 있어요"} · 지하철 추정</div>}
                  {ec.t === "hh" && <div className="cap">세대수 자료가 있는 단지만 남아요(자료는 일부 단지만)</div>}
                  {ec.t === "jmax" && <div className="cap">같은 면적 전세 보증금의 최근 1년 중위값으로 견줘요. 전세가 3건 이상인 단지만 남아요</div>}
                  {ec.t === "jr" && <div className="cap">최근 1년 같은 면적 매매·전세가 각 3건 이상인 단지만 남아요</div>}
                  {ec.t === "aca" && <div className="cap">학원가: 학원 30곳 이상 모인 곳</div>}
                </>
              )}
          </div>
        )}

        <More t={<>우선순위 <span className="pline">{priLine(pri)}</span></>}>
          {PRI_KEYS.map((k) => <PriBar key={k} k={k} v={pri[k]} on={(n) => setPri(k, n)} />)}
          <button className="rreset" onClick={() => set(chips, PRI0)}>기본값으로</button>
        </More>
        {(chips.length !== (bs ? 1 : 0) || chips.some((c) => c.t !== "bud" || c.all) || PRI_KEYS.some((k) => pri[k] !== PRI0[k])) && (
          <ResetBtn t="조건 초기화" what={`조건과 우선순위를 처음 값으로 돌려요${bs ? "('예산 안'은 남겨요)" : ""}`}
            on={() => { nbSet(false); set(bs ? [{ t: "bud" }] : [], PRI0); setEdit(null); setAdding(null); }} />
        )}
      </div>

      <div className="sec rk lean2">
        <div className="rhead">
          {busy ? <span>찾는 중…</span> : R && ok ? <span>{R.pass.toLocaleString()}곳 · {ok.area} · {sizeTxt}{R.js && " 전세 중위(최근 1년)"}</span>
            : res && "err" in res ? <span className="ferr">{res.err}</span> : <span />}
          {ok?.inView && <button className="qb" disabled={busy} onClick={run}>이 화면에서 다시</button>}
        </div>
        {ok?.pk && !busy && (
          <div className="cap">
            {ok.pk.none ? `예산 안 단지가 있는 구·시가 없어 ${ok.pk.by || "지도 가운데"}에서 가까운 ${ok.pk.n}곳에서 찾았어요`
              : `구·시 ${ok.pk.of}곳 중 ${ok.pk.by || "지도 가운데"}에서 가까운 ${ok.pk.bud ? "예산 안 단지가 있는 " : ""}${ok.pk.n}곳에서 찾았어요`}
            {" "}<button className="qb hit" onClick={() => { setAdding("region"); setEdit(null); }}>다른 지역 고르기</button>
          </div>
        )}
        {R && R.hits.length > 0 && (
          <>
            {R.hits.map((h) => {
              const n = B && bs && !R.js ? need({ price: h.p, first: B!.first, over85: R.size === "L", etc: B!.etc }, lim(h.r.reg, h.r.jb, undefined, undefined, B), B!.cash, B!.rate, B!.yrs) : null;
              const ft = fitTxt(h.fit);
              return (
                <div className="rkc" key={h.r.i}>
                  <div className="rkh"><b className="rkr">{h.rank}</b>
                    <span className="rkt">{h.r.name}<small>{h.r.f.split(" ").pop()} {h.r.umd}{h.r.ap ? " · 위치 근사" : ""}</small></span>
                    <span className="rkp">{R.js ? <JP h={h} /> : eokM(h.p)}</span></div>
                  <div className="rkf">
                    <span>{keyFacts(h).join(" · ")}{ft && <em className={h.fit}>{ft}{n ? ` · 현금 ${eok(Math.max(0, n.cash))}` : ""}</em>}</span>
                    <span className="rka">
                      <button className="qb" onClick={() => goMap(h.r, R.size)}>지도</button>
                      <a className="qb" href={`https://search.naver.com/search.naver?query=${srchQ(h.r, R.js)}`} target="_blank" rel="noopener noreferrer">매물</a>
                    </span>
                  </div>
                  <More>
                    {PRI_KEYS.map((k) => (
                      <div className="rpart" key={k}><span>{PRI_NAME[k]}{pri[k] ? ` ×${pri[k]}` : " (안 봄)"}</span><small>{h.parts[k].why}</small>
                        <span className="rpt"><span style={{ width: `${h.parts[k].s * 100}%` }} /></span><b>{Math.round(h.parts[k].s * 100)}</b></div>
                    ))}
                    <div className="cap">점수 {h.score}점{h.jr != null ? ` · 전세가율(최근 1년) ${h.jr}%` : ""} · 세대수 {h.r.hh ? h.r.hh.toLocaleString() : "-"} · {h.r.age ? `${h.r.age}년차` : "연식 -"}{h.bad ? ` · 아쉬운 점 ${h.bad}` : ""}</div>
                  </More>
                </div>
              );
            })}
            <div className="rfoot">
              <button className="qb" onClick={() => call("rankMark", R.hits.map((h) => h.r.i), true, R.size, R.js)}>지도에서 {R.hits.length}곳 보기</button>
              <button className="qb" onClick={() => call("findClear")}>표시 지우기</button>
            </div>
          </>
        )}
        {R && !busy && R.hits.length === 0 && (
          <div className="rempty">
            <b>{R.total ? "조건에 맞는 단지가 없어요" : "이 범위에 가격 자료가 있는 단지가 없어요"}</b>
            {R.relax ? (
              <>
                <div className="cap">{R.relax.lo ? "예산보다 많이 싼 곳도 보면" : `'${chipTxt(R.relax.c)}' 조건을 빼면`} {R.relax.n.toLocaleString()}곳이 맞아요</div>
                <button className="qb" onClick={() => { if (R.relax!.lo) return set(budAll(chips)); if (R.relax!.c.t === "bud") nbSet(true); set(chips.filter((c) => c !== R.relax!.c)); }}>{R.relax.lo ? "많이 싼 곳도 보기" : "이 조건 빼기"}</button>
              </>
            ) : R.total ? <div className="cap">조건을 하나씩 빼 보거나 지도를 옮겨 다시 찾아 주세요</div> : <div className="cap">지역 조건을 바꾸거나 지도를 옮겨 주세요</div>}
          </div>
        )}
        <More t="점수 계산·출처">
          <div className="src">
            점수 = (일자리×가중치 + 교통×가중치 + 학군×가중치 + 녹지×가중치 + 생활시설×가중치) ÷ 가중치 합 × 100. 항목 점수는 0~1:
            일자리 = {cmOn ? `출퇴근 ${RULES.cm.good}분 이하 1, ${RULES.cm.bad}분 이상 0` : `큰 사업장(국민연금 가입자 1,000명 이상) ${RULES.job.good}km 이하 1, ${RULES.job.bad}km 이상 0`} ·
            교통 = 가까운 지하철역 {dist(RULES.stn.good)} 이하 1, {dist(RULES.stn.bad)} 이상 0 ·
            학군 = 배정 초등학교({dist(RULES.sch.good)}~{dist(RULES.sch.bad)})와 학원가({dist(RULES.aca.good)}~{dist(RULES.aca.bad)}) 점수의 평균 ·
            녹지 = 구·시 녹지지역 비율 {RULES.green.good}% 이상 1, {RULES.green.bad}% 이하 0 · 생활시설 = 구·시 인구 10만 명당 문화기반시설 {RULES.life.good}곳 이상 1, {RULES.life.bad}곳 이하 0.
            사이는 직선. 단지 값이 없으면 0, 구·시 통계가 없으면 {REGION_NA}. 같은 점수면 가격 낮은 순.
            거리는 모두 직선(실제 길은 더 길어요). 가격: 고른 면적의 최근 매매 실거래(국토교통부). 전세로 찾으면 같은 면적대(59㎡형 55~65㎡, 84㎡형 80~90㎡, 대형 100㎡ 이상) 최근 1년 전세 보증금의 중위값(3건 이상). 필요 현금은 단지 화면의 '필요한 돈'과 같은 계산.
            큰 사업장: 국민연금공단 가입 사업장 내역, 출퇴근: 지하철 역간 거리로 낸 추정(버스·대기 빠짐), 학원가: 학원 30곳 이상 모인 곳, 녹지·문화시설: 통계청 KOSIS.
            이 목록은 앱 자료로 낸 참고용이며 매물·시세 전망이나 매수 권유가 아니에요. 매물 보기는 네이버 검색으로 연결돼요.
          </div>
        </More>
      </div>
    </>
  );
}
