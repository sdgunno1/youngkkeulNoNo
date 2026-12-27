// 말로 쓴 조건(AI) 받기·검사(순수 함수). AI는 조건 칩 JSON과 요약 한두 문장만 돌려주고,
// 여기서 칩 종류·값 범위를 엄격히 검사해 틀린 것은 버린다. 장소 이름은 앱 자체 목록(구·시, 역, 큰 사업장)과
// 정확히(띄어쓰기·끝말 정리 후) 같을 때만 받고, 못 찾거나 여러 곳이면 '찾지 못한 조건'으로 둔다(추측하지 않음)
// 앱이 직접 읽는 말은 say.ts, 글 속 돈과 외부로 나가는 글은 money.ts
import { CHIPS, PRI_KEYS, type Chip, type Pri, type Size } from "./rank";
import { SIDO_OF } from "./sido";
import { band } from "./util";

/** 앱 자료의 장소 목록. lv: [번호, 시·도, 이름, 표시 이름] · st: [역 이름, 위도, 경도] · jb: [사업장 이름, 위도, 경도] */
export interface Places { /** 구·시 번호별 [규제지역, 지방, 단지 수, 급지(0 = 거래 적음), 84㎡형 중위가(만 원)] */ rj?: [boolean, boolean, number, number?, (number | null)?][]; lv: [number, string, string, string][]; st: [string, number, number][]; jb: [string, number, number][] }

/** AI에 보내는 글 최대 길이 */
export const QMAX = 200;
/** 요약에 쓰면 안 되는 말(전망·권유·보장) */
export const BAN = ["오를", "오른다", "오르", "상승", "투자가치", "투자 가치", "추천합니다", "추천해", "추천드", "사세요", "사야", "확실", "보장", "유망", "전망", "매수", "매도"];

const norm = (s: string) => s.replace(/\s+/g, "").replace(/\(주\)|주식회사|㈜/g, "").toLowerCase();
const cut = (x: string) => x.replace(/(시|구|군)$/, "");
/** 정리한 이름 표(장소 목록마다 한 번 만듦): 한 문장을 읽는 동안 같은 목록에서 수십 번 찾음 */
interface Idx { lv: { l: Places["lv"][number]; c: string[]; k: string[] }[]; st: Map<string, Places["st"]>; jb: Map<string, Places["jb"]> }
const IDX = new WeakMap<Places, Idx>();
function idxOf(P: Places): Idx {
  const was = IDX.get(P);
  if (was) return was;
  const by = <T extends [string, number, number]>(xs: T[]) => { const m = new Map<string, T[]>(); for (const x of xs) { const k = norm(x[0]), a = m.get(k); if (a) a.push(x); else m.set(k, [x]); } return m; };
  const o: Idx = { st: by(P.st), jb: by(P.jb), lv: P.lv.map((l) => { const [, , n, f] = l, c = [n, f, f.includes(" ") ? f.split(" ")[0] : ""].filter(Boolean).map(norm); return { l, c, k: c.filter((x) => cut(x) !== x).map(cut) }; }) };
  IDX.set(P, o);
  return o;
}
// 시·도 이름(정식·옛·짧은·'○○시' → 지금 짧은 이름)은 sido.ts의 SIDO_OF(자료 빌드 pipeline/sido.py와 같은 표)
/** 그냥 '광주'는 옛 광주광역시(지금 전남광주통합특별시의 동·서·남·북·광산구). 경기 광주시는 '경기 광주'·'광주시'로 써야 함 */
const GWANGJU = new Set(["광주", "광주광역시"]);

/** 구·시 이름 → 지도 구역 번호들. 시·도가 다른 같은 이름(예 서울·부산 강서구)이면 null(되묻기 대신 못 찾음) */
export function findRegion(name: string, P: Places, amb?: string[]): { v: string; li: number[] } | null {
  let s = name.trim(), sd = "";
  const sp = s.split(/\s+/);
  if (sp.length > 1 && SIDO_OF[sp[0]]) { sd = SIDO_OF[sp[0]]; s = sp.slice(1).join(" "); }
  const q = norm(s);
  if (!q) return null;
  if ((!sd || sd === "전남광주") && GWANGJU.has(q)) {
    const g = P.lv.filter(([, ls, n]) => ls === "전남광주" && /구$/.test(n));
    if (g.length) return { v: "광주(5개 구)", li: g.map((x) => x[0]) };
  }
  const m = idxOf(P).lv.filter(({ l, c, k }) => (!sd || l[1] === sd) && (c.includes(q) || (q.length >= 2 && k.includes(q)))).map((x) => x.l);
  if (amb) amb.push(...new Set(m.map((x) => x[1])));
  if (!m.length || new Set(m.map((x) => x[1])).size > 1) return null;
  const city = new Set(m.map((x) => x[3].split(" ")[0]));
  const v = m.length === 1 ? m[0][3] : city.size === 1 ? [...city][0] : s;
  return { v, li: m.map((x) => x[0]) };
}
/** 역·큰 사업장 이름 → 위치. 역은 끝의 '역'을 빼고 같은 이름, 사업장은 (주) 등을 빼고 같은 이름이 한 곳일 때만 */
export function findPlace(name: string, P: Places): { n: string; lat: number; lng: number } | null {
  const q = norm(name);
  if (!q) return null;
  const qs = q.replace(/역$/, "");
  const ix = idxOf(P), st = ix.st.get(qs) ?? [];
  if (st.length === 1) return { n: st[0][0] + "역", lat: st[0][1], lng: st[0][2] };
  if (st.length > 1) return null;
  const jb = ix.jb.get(q) ?? [];
  const loc = new Set(jb.map((x) => x[1].toFixed(3) + "," + x[2].toFixed(3)));
  if (jb.length && loc.size === 1) return { n: jb[0][0].replace(/\(주\)|주식회사|㈜/g, "").trim(), lat: jb[0][1], lng: jb[0][2] };
  return null;
}

const isNum = (v: unknown): v is number => typeof v === "number" && isFinite(v);
const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.trim().length <= max ? v.trim() : null);
const hasBan = (s: string) => BAN.some((b) => s.includes(b));

export interface Parsed { chips: Chip[]; pri: Pri | null; dropped: number }
/** AI가 준 JSON(글자 또는 객체) → 검사한 칩. 모양: {"chips":[{"type","value","place"?}], "priority":{job,tr,edu,green,life}, "unknown":[글자]} */
export function parseChips(raw: unknown, P: Places): Parsed | null {
  let o: any = raw;
  if (typeof raw === "string") {
    const s = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try { o = JSON.parse(s); } catch { return null; }
  }
  if (!o || typeof o !== "object" || Array.isArray(o) || !Array.isArray(o.chips)) return null;
  const out: Chip[] = [], seen = new Set<string>();
  let dropped = 0;
  const miss = (v: string) => { if (out.filter((c) => c.t === "miss").length < 4 && !hasBan(v)) out.push({ t: "miss", v: v.slice(0, 30) }); };
  for (const c of o.chips.slice(0, 14)) {
    const t = c && typeof c === "object" ? c.type : null;
    if (typeof t !== "string" || !(t in CHIPS)) { dropped++; continue; }
    const def = CHIPS[t as keyof typeof CHIPS];
    if (t !== "region" && seen.has(t)) { dropped++; continue; }
    const v = c.value;
    const inR = (x: unknown): x is number => isNum(x) && x >= def.min! && x <= def.max!;
    if (t === "bud") { out.push(v === "all" ? { t: "bud", all: true } : { t: "bud" }); seen.add(t); continue; }
    if (t === "size") {
      const b0 = band(parseFloat(String(v))), sv = String(v) === "L" || b0 === "etc" ? String(v) : b0; // "85"·"84.9㎡"처럼 와도 드는 면적대로
      if (["59", "84", "L"].includes(sv)) { out.push({ t: "size", v: sv as Size }); seen.add(t); } else dropped++;
      continue;
    }
    if (t === "region") {
      const n = txt(v, 20);
      if (!n || out.filter((x) => x.t === "region").length >= 3) { dropped++; continue; }
      const amb: string[] = [], r = findRegion(n, P, amb);
      if (r) out.push({ t: "region", v: r.v, li: r.li }); else miss(amb.length > 1 ? `${n}(${amb.join("·")} 중 고르기)` : n);
      continue;
    }
    if (!inR(v)) { dropped++; continue; }
    const num = Math.round(v * 100) / 100;
    if (t === "place") {
      const n = txt(c.place, 20);
      if (!n) { dropped++; continue; }
      const p = findPlace(n, P);
      if (p) { out.push({ t: "place", v: num, ...p }); seen.add(t); } else miss(n);
      continue;
    }
    if (t === "cm") {
      if (c.place != null) {
        const n = txt(c.place, 20);
        if (!n) { dropped++; continue; }
        const p = findPlace(n, P);
        if (p) { out.push({ t: "cm", v: Math.round(num), ...p }); seen.add(t); } else miss(n);
      } else { out.push({ t: "cm", v: Math.round(num) }); seen.add(t); }
      continue;
    }
    out.push({ t, v: t === "hh" || t === "age" || t === "jr" ? Math.round(num) : num } as Chip);
    seen.add(t);
  }
  if (Array.isArray(o.unknown)) o.unknown.slice(0, 3).forEach((u: unknown) => { const n = txt(u, 30); if (n) miss(n); });
  let pri: Pri | null = null;
  const w = o.priority;
  if (w && typeof w === "object" && !Array.isArray(w)) {
    // 말한 항목만 올 수 있음: 온 값은 모두 0~5 정수여야 하고(하나라도 틀리면 전부 무시), 빠진 항목은 1(낮음)
    const ok = PRI_KEYS.every((k) => w[k] == null || (Number.isInteger(w[k]) && w[k] >= 0 && w[k] <= 5));
    if (ok && PRI_KEYS.some((k) => w[k] > 0)) pri = Object.fromEntries(PRI_KEYS.map((k) => [k, w[k] ?? 1])) as Pri;
  }
  return { chips: out, pri, dropped };
}

/** 글자 속 숫자들(쉼표 뺀 모양) */
export const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) || []).map((x) => x.replace(/,/g, ""));
/** AI 요약 검사: JSON {"summary": "..."} 또는 글자. 금지어·링크·꺾쇠가 있거나, 보낸 사실에 없는 숫자가 하나라도 있으면 null */
export function checkSum(raw: unknown, facts: string[]): string | null {
  let s: unknown = raw;
  if (typeof raw === "string") {
    const t = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    if (t.startsWith("{")) { try { s = JSON.parse(t).summary; } catch { return null; } }
  } else if (raw && typeof raw === "object") s = (raw as any).summary;
  if (typeof s !== "string") return null;
  const out = s.trim().replace(/\s+/g, " ");
  if (out.length < 8 || out.length > 220) return null;
  if (hasBan(out) || /https?:|www\.|[<>]/i.test(out)) return null;
  const ok = new Set(facts.flatMap(nums));
  if (nums(out).some((n) => !ok.has(n))) return null;
  return out;
}

/** AI 답에서 우선순위로 '말한' 항목만(채팅에서 이 항목만 바꿈). parseChips가 우선순위를 받은 경우에만 쓴다 */
export function priGiven(raw: unknown): (typeof PRI_KEYS)[number][] {
  let o: any = raw;
  if (typeof raw === "string") { try { o = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")); } catch { return []; } }
  const w = o && typeof o === "object" ? o.priority : null;
  return w && typeof w === "object" && !Array.isArray(w) ? PRI_KEYS.filter((k) => w[k] != null) : [];
}
