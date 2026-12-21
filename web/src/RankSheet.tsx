// 내 조건으로 찾기(참고용): 조건 칩으로 거르고, 우선순위(일자리·교통·학군·녹지·생활시설)로 점수를 매겨 10곳을 보여 준다
// - 값은 지도 코드(rankRun)가 앱 자료로 만들고, 거르기·점수는 map/rank.ts, 말로 쓴 조건 검사는 map/ai.ts
// - 말로 쓰기(AI)는 운영자 앱스 스크립트를 거쳐 조건 칩 JSON만 받는다. 안 되면 칩을 직접 고르면 됨(AI 없이도 다 동작)
// - 조건·우선순위는 이 기기 localStorage "ynRank"에만 저장. 말로 쓴 글은 저장하지 않음
import { useEffect, useMemo, useRef, useState } from "react";
import { call, useYN } from "./bridge";
import { Head } from "./ui";
import { Dot, More } from "./viz";
import { FBON, fbPost } from "./feedback";
import { budMax, lim } from "./map/budget";
import { need } from "./map/costs";
import { eok, eokM, dist } from "./map/util";
import { CHIPS, PRI0, PRI_KEYS, PRI_NAME, RULES, REGION_NA, chipTxt, facts, plainSum, rank, type Chip, type ChipT, type Pri, type PriKey, type RRow, type Size } from "./map/rank";
import { QMAX, checkSum, findPlace, parseChips, type Places } from "./map/ai";

interface RunRes { rows: RRow[]; inView: boolean; area: string; cm: string }
type Res = RunRes | { err: string } | null;
type AiNote = { k: "ok" | "warn" | "bad"; t: string } | null;

const LS = "ynRank";
/** 칩 → 저장·AI와 같은 모양(다시 읽을 때 parseChips로 검사·장소 다시 맞추기) */
function ser(chips: Chip[], P: Places | null) {
  return {
    chips: chips.filter((c) => c.t !== "miss").map((c) => {
      if (c.t === "bud") return { type: "bud" };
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
const vTxt = (t: ChipT, v: number) => (t === "pmax" ? `${v}억` : t === "cm" ? `${v}분` : t === "age" ? `${v}년` : t === "hh" ? `${v.toLocaleString()}+` : t === "jr" ? `${v}%` : dist(v));
const SIZE_OPT: [Size, string][] = [["59", "59㎡형"], ["84", "84㎡형"], ["L", "대형"]];
const ADD_ORDER: Exclude<ChipT, "miss">[] = ["bud", "pmax", "region", "cm", "place", "stn", "sch", "aca", "age", "size", "hh", "jr"];
const PC: Record<PriKey, string> = { job: "kj", tr: "kt", edu: "ke", green: "kg", life: "kl" };

/** 우선순위 막대(1~5칸). 누르거나 끌어서 정하고, 지금 값과 같은 칸을 다시 누르면 '안 봄'(0) */
function PriBar({ k, v, on }: { k: PriKey; v: number; on: (n: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ v0: number; moved: boolean } | null>(null);
  const at = (x: number) => { const r = ref.current!.getBoundingClientRect(); return Math.max(1, Math.min(5, Math.ceil(((x - r.left) / r.width) * 5))); };
  return (
    <div className="pri">
      <span className="pn"><i className={PC[k]} />{PRI_NAME[k]}</span>
      <div className="pcells" ref={ref} role="slider" tabIndex={0} aria-label={`${PRI_NAME[k]} 중요도`} aria-valuemin={0} aria-valuemax={5} aria-valuenow={v}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowUp") on(Math.min(5, v + 1)); if (e.key === "ArrowLeft" || e.key === "ArrowDown") on(Math.max(0, v - 1)); }}
        onPointerDown={(e) => { ref.current!.setPointerCapture(e.pointerId); const n = at(e.clientX); drag.current = { v0: v, moved: n !== v }; if (n !== v) on(n); }}
        onPointerMove={(e) => { if (!drag.current) return; const n = at(e.clientX); if (n !== v) { drag.current.moved = true; on(n); } }}
        onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d && !d.moved && at(e.clientX) === d.v0) on(0); }}
        onPointerCancel={() => { drag.current = null; }}>
        {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= v ? `on ${PC[k]}` : ""} />)}
      </div>
      <b className="pv">{v ? v : "안 봄"}</b>
    </div>
  );
}

function Seg({ items, cur, on }: { items: [string, string][]; cur: string; on: (v: string) => void }) {
  return <div className="seg">{items.map(([v, t]) => <button key={v} className={v === cur ? "on" : ""} onClick={() => on(v)}>{t}</button>)}</div>;
}

export function RankSheet({ d }: { d: { from?: string } }) {
  const yn = useYN();
  const S = yn?.S;
  const P = useMemo<Places | null>(() => (yn ? (call("rankPlaces") as Places) : null), [yn]);
  const [st, setSt] = useState(() => {
    const s = load(P);
    if (d.from === "bud" && window.YN?.S.bon && !s.chips.some((c) => c.t === "bud")) s.chips = [{ t: "bud" }, ...s.chips];
    return s;
  });
  const { chips, pri } = st;
  const [edit, setEdit] = useState<number | null>(null);
  const [adding, setAdding] = useState<"menu" | "region" | "place" | null>(null);
  const [res, setRes] = useState<Res>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<AiNote>(FBON ? null : { k: "warn", t: "지금은 말로 쓰기를 쓸 수 없어요. 아래에서 조건을 골라 주세요" });
  /** want: 이 번호 이상의 찾기 결과가 나오면 요약을 한 번 요청(null = 요청 안 함) */
  const [aiSum, setAiSum] = useState<{ want: number | null; t: string | null }>({ want: null, t: null });
  const [seq, setSeq] = useState(0);
  const [plIn, setPlIn] = useState("");
  const [plErr, setPlErr] = useState("");
  const set = (c: Chip[], p: Pri = pri) => { setSt({ chips: c, pri: p }); save(c, p, P); setAiSum((o) => ({ ...o, t: null })); };
  const setPri = (k: PriKey, n: number) => set(chips, { ...pri, [k]: n });

  // 범위(지역 칩·출퇴근 장소·내 직장)가 바뀌면 단지 값을 다시 만듦. 나머지 칩·우선순위는 아래 rank()로 바로 다시 계산
  const scopeOf = (cs: Chip[]) => {
    const lis = cs.flatMap((c) => (c.t === "region" ? c.li : []));
    const cmc = cs.find((c) => c.t === "cm") as Extract<Chip, { t: "cm" }> | undefined;
    const cmw = cmc?.n && cmc.lat != null ? { n: cmc.n, lat: cmc.lat, lng: cmc.lng! } : null;
    return { lis, cmw, key: JSON.stringify([lis, cmw && [cmw.lat, cmw.lng], S?.work && [S.work.lat, S.work.lng], S?.size]) };
  };
  const { lis, cmw, key: scope } = scopeOf(chips);
  const rid = useRef(0);
  const run = () => {
    const id = ++rid.current; // 늦게 끝난 예전 찾기 결과는 버림
    setBusy(true);
    Promise.resolve(call("rankRun", { lis, cmw }) as Promise<Res>).then((r) => { if (id !== rid.current) return; setRes(r); setBusy(false); setSeq((n) => n + 1); })
      .catch(() => { if (id !== rid.current) return; setRes({ err: "자료를 불러오지 못했어요" }); setBusy(false); });
  };
  useEffect(() => { if (yn) run(); }, [scope, !!yn]); // eslint-disable-line react-hooks/exhaustive-deps

  const ok = res && "rows" in res ? res : null;
  const cmOn = !!cmw || !!S?.work;
  const R = useMemo(() => (ok && S ? rank(ok.rows, { chips, pri, size: (S.size as Size) || "84", bm: S.bon ? (r, j) => budMax(r, j) : null, cmOn }) : null),
    [ok, chips, pri, S?.bon, S?.size, cmOn, S?.cash, S?.inc, S?.mpay]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = R ? R.hits.map((h) => h.r.i).join(",") : "";
  useEffect(() => { if (R) call("rankMark", R.hits.map((h) => h.r.i), false); }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps

  // AI 요약: 말로 쓴 조건으로 찾은 뒤 한 번만. 숫자는 보낸 사실 안의 것만 허용(map/ai.ts checkSum), 아니면 정해진 요약
  const F = R && R.hits.length ? facts(R, chips) : null;
  useEffect(() => {
    if (aiSum.want == null || seq < aiSum.want || !F || busy) return;
    setAiSum({ want: null, t: null });
    ai({ t: "ai", k: "sum", f: F }).then((r) => { const s = r.ok ? checkSum(r.out, F) : null; if (s) setAiSum({ want: null, t: s }); });
  }, [aiSum.want, seq, ids, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const ask = () => {
    const t = q.trim().slice(0, QMAX);
    if (!t || !P) return;
    setAiBusy(true); setAiNote(null);
    ai({ t: "ai", k: "chips", q: t }).then((r) => {
      setAiBusy(false);
      if (!r.ok) { setAiNote({ k: "warn", t: r.why === "limit" ? "오늘 말로 쓰기 사용량이 다 찼어요. 아래에서 조건을 골라 주세요" : "지금은 말로 쓰기를 쓸 수 없어요. 아래에서 조건을 골라 주세요" }); return; }
      const p = parseChips(r.out, P);
      if (!p || (!p.chips.length && !p.pri)) { setAiNote({ k: "warn", t: "조건으로 바꾸지 못했어요. 아래에서 직접 골라 주세요" }); return; }
      // 내 예산 칩은 사용자가 켜 둔 설정이라 AI 결과에 없어도 남김
      const nc = chips.some((c) => c.t === "bud") && !p.chips.some((c) => c.t === "bud") ? [{ t: "bud" } as Chip, ...p.chips] : p.chips;
      set(nc, p.pri || pri);
      setEdit(null); setAdding(null);
      const miss = p.chips.filter((c) => c.t === "miss").length;
      setAiNote({ k: "ok", t: `조건 ${p.chips.length - miss}개로 바꿨어요${miss ? ` · 못 찾은 말 ${miss}개` : ""}${p.dropped ? ` · 쓸 수 없는 값 ${p.dropped}개 뺌` : ""}. 확인하고 고쳐 쓰세요` });
      // 범위(지역·출퇴근 장소)가 바뀌면 새로 찾은 결과로, 아니면 지금 결과로 요약
      setAiSum({ want: scopeOf(nc).key !== scope || busy ? seq + 1 : seq, t: null });
    });
  };

  const addChip = (t: Exclude<ChipT, "miss">) => {
    if (t === "region" || t === "place") { setAdding(t); setPlErr(""); setPlIn(""); return; }
    const def = CHIPS[t];
    const c: Chip = t === "bud" ? { t } : t === "size" ? { t, v: ((S?.size as Size) && S!.size !== "all" ? S!.size : "84") as Size } : ({ t, v: def.opts![1] } as Chip);
    set([...chips, c]); setEdit(chips.length); setAdding(null);
  };
  const del = (k: number) => { set(chips.filter((_, j) => j !== k)); setEdit(null); };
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
  const sw = PRI_KEYS.reduce((s, k) => s + pri[k], 0);
  return (
    <>
      <Head t="내 조건으로 찾기" m="참고용 · 앱 자료로 거르고 우선순위로 점수를 매겨요" extra={<button onClick={() => call("budSheet")} aria-label="내 예산">←</button>} />
      <div className="sec rk" style={{ borderTop: 0 }}>
        <div className="aiq">
          <input value={q} maxLength={QMAX} placeholder="말로 조건 쓰기 (예: 판교 출퇴근 40분, 5억 이하)" disabled={!FBON || aiBusy}
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ask(); }} aria-label="말로 조건 쓰기" />
          <button className="btn g" disabled={!FBON || aiBusy || !q.trim()} onClick={ask}>{aiBusy ? "바꾸는 중" : "조건 만들기"}</button>
        </div>
        {aiNote ? <div className={`ain ${aiNote.k}`}><Dot s={aiNote.k === "ok" ? "ok" : "warn"} t="" />{aiNote.t}</div>
          : FBON && <div className="cap">AI가 조건 칩만 만들어요(참고용). 쓴 글은 저장하지 않아요</div>}

        <h5>조건</h5>
        <div className="rchips">
          {chips.map((c, k) => (
            <span key={k} className={`rch${c.t === "miss" ? " miss" : ""}${edit === k ? " ed" : ""}`}>
              <button className="rcl" onClick={() => setEdit(edit === k || c.t === "miss" ? null : k)}>{c.t === "miss" ? `찾지 못한 조건: ${c.v}` : chipTxt(c)}</button>
              <button className="rcx" onClick={() => del(k)} aria-label={`${chipTxt(c)} 빼기`}>×</button>
            </span>
          ))}
          <button className="rch add" onClick={() => { setAdding(adding ? null : "menu"); setEdit(null); }}>+ 조건</button>
        </div>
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
              <button className="btn o" onClick={() => {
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
            {ec.t === "bud" ? <div className="cap">{S?.bon ? "내 예산 판정이 '예산 안'인 단지만 남겨요" : "내 예산을 켜야 적용돼요"}</div>
              : ec.t === "region" ? <div className="cap">지역은 3곳까지 더할 수 있어요(어느 한 곳이면 맞음)</div>
              : ec.t === "size" ? <Seg items={SIZE_OPT} cur={ec.v} on={(v) => upd(edit!, { t: "size", v: v as Size })} />
              : (
                <>
                  <Seg items={[...new Set([...CHIPS[ec.t].opts!, ec.v])].sort((a, b) => a - b).map((v) => [String(v), vTxt(ec.t, v)] as [string, string])}
                    cur={String(ec.v)} on={(v) => upd(edit!, { ...ec, v: +v } as Chip)} />
                  {ec.t === "cm" && <div className="cap">{ec.n ? `${ec.n}까지` : S?.work ? `내 직장(${S.work.n.slice(0, 12)})까지` : "내 예산에서 직장을 정하면 쓸 수 있어요"} · 지하철 추정</div>}
                  {ec.t === "hh" && <div className="cap">세대수 자료가 있는 단지만 남아요(자료는 일부 단지만)</div>}
                  {ec.t === "jr" && <div className="cap">최근 1년 같은 면적 매매·전세가 각 3건 이상인 단지만 남아요</div>}
                  {ec.t === "aca" && <div className="cap">학원가: 학원 30곳 이상 모인 곳</div>}
                </>
              )}
          </div>
        )}

        <h5>우선순위 <em>누르거나 끌어서 1~5</em>
          <button className="rreset" onClick={() => set(chips, PRI0)}>기본값</button></h5>
        {PRI_KEYS.map((k) => <PriBar key={k} k={k} v={pri[k]} on={(n) => setPri(k, n)} />)}
      </div>

      <div className="sec rk">
        <div className="fhead">
          {busy ? <b>찾는 중…</b> : R && ok ? <b>{R.pass.toLocaleString()}곳 맞음 <small>/ {R.total.toLocaleString()}곳 · {ok.area} · {sizeTxt}</small></b>
            : res && "err" in res ? <b className="ferr">{res.err}</b> : null}
          {ok?.inView && <button className="btn o" disabled={busy} onClick={run}>이 화면에서 다시</button>}
        </div>
        {R && R.hits.length > 0 && (
          <>
            <div className="rsum"><span className="badge">{aiSum.t ? "AI 요약 · 참고용" : "요약"}</span>{aiSum.t || plainSum(R)}</div>
            <div className="gleg rleg">{PRI_KEYS.filter((k) => pri[k] > 0).map((k) => <span key={k}><i className={PC[k]} />{PRI_NAME[k]}</span>)}</div>
            {R.hits.map((h) => {
              const n = S && S.bon ? need({ price: h.p, first: S.first, over85: R.size === "L", etc: S.etc }, lim(h.r.reg, h.r.jb), S.cash, S.rate, S.yrs) : null;
              return (
                <div className="rkc" key={h.r.i}>
                  <div className="rkh"><b className="rkr">{h.rank}</b>
                    <span className="rkt">{h.r.name}<small>{h.r.f} {h.r.umd}{h.r.ap ? " · 위치 근사" : ""}</small></span>
                    <span className="rkp">{eokM(h.p)}</span></div>
                  <div className="rkm">
                    {h.fit === "in" ? <Dot s="ok" t="예산 안" /> : h.fit === "near" ? <Dot s="warn" t="예산 근접" /> : h.fit === "out" ? <Dot s="bad" t="예산 초과" /> : <Dot s="na" t="예산 끔" />}
                    {n && <span>필요 현금 <b>{eok(Math.max(0, n.cash))}</b></span>}
                    <span className="rks">점수 <b>{h.score}</b></span>
                  </div>
                  <div className="rkbar" role="img" aria-label={`점수 ${h.score}점`}>
                    {sw > 0 && PRI_KEYS.filter((k) => pri[k] > 0).map((k) => <span key={k} className={PC[k]} style={{ width: `${(pri[k] * h.parts[k].s / sw) * 100}%` }} />)}
                  </div>
                  {(h.good.length > 0 || h.bad) && (
                    <div className="rkn2">
                      {h.good.map((g) => <span key={g} className="g">{g}</span>)}
                      {h.bad && <span className="b">{h.bad}</span>}
                    </div>
                  )}
                  <More>
                    {PRI_KEYS.map((k) => (
                      <div className="rpart" key={k}><span>{PRI_NAME[k]}{pri[k] ? ` ×${pri[k]}` : " (안 봄)"}</span><small>{h.parts[k].why}</small>
                        <span className="rpt"><span className={PC[k]} style={{ width: `${h.parts[k].s * 100}%` }} /></span><b>{Math.round(h.parts[k].s * 100)}</b></div>
                    ))}
                    {h.jr != null && <div className="cap">전세가율(최근 1년) {h.jr}% · 세대수 {h.r.hh ? h.r.hh.toLocaleString() : "-"} · {h.r.age ? `${h.r.age}년차` : "연식 -"}</div>}
                  </More>
                  <div className="mact">
                    <button className="btn o" onClick={() => call("goApt", h.r.i, h.r.li)}>지도에서 보기</button>
                    <a className="btn g" href={`https://search.naver.com/search.naver?query=${h.r.q}`} target="_blank" rel="noopener">매물 보기</a>
                  </div>
                </div>
              );
            })}
            <div className="mact">
              <button className="btn g" onClick={() => call("rankMark", R.hits.map((h) => h.r.i), true)}>지도에서 {R.hits.length}곳 보기</button>
              <button className="btn o" onClick={() => call("findClear")}>표시 지우기</button>
            </div>
          </>
        )}
        {R && !busy && R.hits.length === 0 && (
          <div className="rempty">
            <b>{R.total ? "조건에 맞는 단지가 없어요" : "이 범위에 가격 자료가 있는 단지가 없어요"}</b>
            {R.relax ? (
              <>
                <div className="cap">'{chipTxt(R.relax.c)}' 조건을 빼면 {R.relax.n.toLocaleString()}곳이 맞아요</div>
                <button className="btn o" onClick={() => set(chips.filter((c) => c !== R.relax!.c))}>이 조건 빼기</button>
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
            거리는 모두 직선(실제 길은 더 길어요). 가격: 고른 면적의 최근 매매 실거래(국토교통부). 필요 현금은 단지 화면의 '필요한 돈'과 같은 계산.
            큰 사업장: 국민연금공단 가입 사업장 내역, 출퇴근: 지하철 역간 거리로 낸 추정(버스·대기 빠짐), 학원가: 학원 30곳 이상 모인 곳, 녹지·문화시설: 통계청 KOSIS.
            이 목록은 앱 자료로 낸 참고용이며 매물·시세 전망이나 매수 권유가 아니에요. 매물 보기는 네이버 검색으로 연결돼요.
          </div>
        </More>
      </div>
    </>
  );
}

/** 앱스 스크립트 AI 길(20초 넘으면 실패로) */
function ai(body: Record<string, unknown>): Promise<{ ok: boolean; out?: unknown; why?: string }> {
  if (!FBON) return Promise.resolve({ ok: false, why: "off" });
  const t = new Promise<{ ok: boolean; why: string }>((r) => setTimeout(() => r({ ok: false, why: "err" }), 20000));
  return Promise.race([fbPost(body).then((r) => (r && r.ok ? { ok: true, out: r.out } : { ok: false, why: (r && r.why) || "err" })).catch(() => ({ ok: false, why: "err" })), t]);
}
