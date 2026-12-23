// 말로 쓴 조건(AI) 받기·검사(순수 함수). AI는 조건 칩 JSON과 요약 한두 문장만 돌려주고,
// 여기서 칩 종류·값 범위를 엄격히 검사해 틀린 것은 버린다. 장소 이름은 앱 자체 목록(구·시, 역, 큰 사업장)과
// 정확히(띄어쓰기·끝말 정리 후) 같을 때만 받고, 못 찾거나 여러 곳이면 '찾지 못한 조건'으로 둔다(추측하지 않음)
import { CHIPS, PRI_KEYS, type Chip, type Pri, type Size } from "./rank";
import { SIDO_OF } from "./sido";

/** 앱 자료의 장소 목록. lv: [번호, 시·도, 이름, 표시 이름] · st: [역 이름, 위도, 경도] · jb: [사업장 이름, 위도, 경도] */
export interface Places { lv: [number, string, string, string][]; st: [string, number, number][]; jb: [string, number, number][] }

/** AI에 보내는 글 최대 길이 */
export const QMAX = 200;
/** 요약에 쓰면 안 되는 말(전망·권유·보장) */
export const BAN = ["오를", "오른다", "오르", "상승", "투자가치", "투자 가치", "추천합니다", "추천해", "추천드", "사세요", "사야", "확실", "보장", "유망", "전망", "매수", "매도"];

const norm = (s: string) => s.replace(/\s+/g, "").replace(/\(주\)|주식회사|㈜/g, "").toLowerCase();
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
  const cut = (x: string) => x.replace(/(시|구|군)$/, "");
  const hit = (lv: Places["lv"][number]) => {
    const [, ls, n, f] = lv, city = f.includes(" ") ? f.split(" ")[0] : "";
    if (sd && ls !== sd) return false;
    const c = [n, f, city].filter(Boolean).map(norm);
    return c.includes(q) || (q.length >= 2 && c.some((x) => cut(x) === q && x !== q));
  };
  const m = P.lv.filter(hit);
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
  const st = P.st.filter((x) => norm(x[0]) === qs);
  if (st.length === 1) return { n: st[0][0] + "역", lat: st[0][1], lng: st[0][2] };
  if (st.length > 1) return null;
  const jb = P.jb.filter((x) => norm(x[0]) === q);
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
    if (t === "bud") { out.push({ t: "bud" }); seen.add(t); continue; }
    if (t === "size") {
      const sv = String(v);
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
/** 채팅 글 중 집값 예측·매수 추천을 묻는 말(AI를 부르지 않고 앱이 하지 않는 일이라고 답함) */
// '추천해줘'는 여기서 막지 않는다: 조건과 함께 쓰면 그 조건으로 찾고 '추천이 아니라 조건에 맞는 단지'라고 알림(아래 REC)
export const ASKBAN = /오를|오르는|오른다|상승|떡상|하락|떨어질|투자|유망|전망|사야|살까|매수|매도|팔까/;
/** 추천·매물을 달라는 말(AI에 보내기 전에 지움: AI가 추천 요청이면 빈 칩을 내도록 되어 있음) */
export const REC = /추천|매물/;
export const stripRec = (t: string) => t.replace(/(을|를)?\s*추천\s*(좀|해\s*(줘|주세요|줄래|주라)?|부탁\S*|바랍니다|받고\s*싶\S*)?/g, " ").replace(/매물/g, "아파트").replace(/\s+/g, " ").trim();

/** 글 속 연봉·모은 돈(앱이 직접 읽음, AI에 보내지 않음). inc 만 원, cash 억 원. 읽은 부분은 rest에서 뺌 */
export interface Money { inc: number | null; cash: number | null; rest: string }
const NUM = String.raw`(\d+(?:[.,]\d+)?)\s*(억|천만|천|백만|만)?(?:\s*(\d+)\s*(천만|천|백만|만))?\s*(?:원)?`;
/** 1억2천 → 12000(만 원) */
const manOf = (m: RegExpMatchArray) => toMan(+m[2].replace(",", ""), m[3]) + (m[4] ? toMan(+m[4], m[5]) : 0);
const toMan = (v: number, u: string | undefined) => u === "억" ? v * 1e4 : u === "천만" || u === "천" ? v * 1e3 : u === "백만" ? v * 100 : v;
export function parseMoney(t: string): Money {
  let rest = t, inc: number | null = null, cash: number | null = null;
  const mi = rest.match(new RegExp(String.raw`(연봉|연소득|소득|연\s*수입)[^\d]{0,8}?` + NUM));
  if (mi) {
    const m = manOf(mi);
    if (m >= 500 && m <= 1e5) { inc = Math.round(m); rest = rest.replace(mi[0], " "); }
  }
  const mc = rest.match(new RegExp(String.raw`(모은\s*돈|모아\s*(?:둔|논|놓은|놨던)\s*(?:돈|자금|자산)|가진\s*돈|보유\s*(?:자금|현금|자산)|현금|자산|자금|목돈|저축|종잣돈|자기\s*자본|자기자금)[^\d]{0,8}?` + NUM));
  if (mc) {
    const v = +mc[2].replace(",", ""), e = mc[3] ? manOf(mc) / 1e4 : v >= 100 ? v / 1e4 : v;
    if (e > 0 && e <= 200) { cash = Math.round(e * 100) / 100; rest = rest.replace(mc[0], " "); }
  }
  return { inc, cash, rest: rest.replace(/\s+/g, " ").trim() };
}

/** '직장은 강남역으로', '회사가 판교' 같은 말에서 직장 이름만(앱이 직접 읽음). 못 읽으면 null */
export function parseWork(t: string): string | null {
  const m = t.match(/(직장|회사|근무지|일터|출근지)\s*(?:은|는|이|가|이랑|위치는)?\s*([가-힣A-Za-z0-9]{2,15}?)(?:역)?\s*(?:으로|로|이고|이야|이에요|예요|입니다|이라|라서|근처|쪽|에|,|\.|\s|$)/);
  return m ? m[2] : null;
}
/** 글에 역까지 거리 조건을 직접 말했는지(직장 이름 속 '역'만 있으면 AI가 붙인 역세권 조건을 뺌) */
export const STN_ASK = /역세권|역\s*(까지|가까|근처|에서|도보|앞|\d)|지하철/;

/** AI 없이 앱이 직접 읽는 흔한 표현(AI가 빈 답을 주거나 일부를 놓쳐도 조건이 잡히게). skip: 지역으로 읽지 않을 말(직장 이름 등) */
export function localChips(t: string, P: Places, skip: string[] = []): Chip[] {
  const out: Chip[] = [];
  const s = t.replace(/\s+/g, " ");
  // 출퇴근 시간: 1시간, 1시간 반, 한 시간, 40분 (출퇴근·통근·출근·회사·직장 말이 있을 때)
  if (/출퇴근|통근|출근|회사|직장|거리/.test(s)) {
    let m: RegExpMatchArray | null, v = 0;
    if ((m = s.match(/(\d+(?:\.\d+)?|한|두)\s*시간\s*(반)?/))) v = ({ 한: 1, 두: 2 } as Record<string, number>)[m[1]] ?? +m[1], v = v * 60 + (m[2] ? 30 : 0);
    else if ((m = s.match(/(\d{2,3})\s*분/))) v = +m[1];
    if (v >= 10 && v <= 150) out.push({ t: "cm", v });
  }
  let m = s.match(/(\d+(?:\.\d+)?)\s*억\s*(?:(\d)\s*천)?\s*(?:원)?\s*(이하|이내|아래|미만|까지|안|밑|정도|내외|선)/);
  if (m) { const v = +m[1] + (m[2] ? +m[2] / 10 : 0); if (v >= 0.5 && v <= 100) out.push({ t: "pmax", v }); }
  if (/역세권|역\s*(가까|근처|앞|도보)|지하철\s*(가까|근처)/.test(s)) out.push({ t: "stn", v: 0.5 });
  if ((m = s.match(/(\d{1,2})\s*년\s*(이내|안|미만|이하|안쪽)/))) out.push({ t: "age", v: +m[1] });
  else if (/준신축/.test(s)) out.push({ t: "age", v: 10 });
  else if (/신축|새\s*아파트/.test(s)) out.push({ t: "age", v: 5 });
  if (/국평|국민평형|34평|84\s*(㎡|m2|제곱)/.test(s)) out.push({ t: "size", v: "84" });
  else if (/25평|59\s*(㎡|m2|제곱)|소형/.test(s)) out.push({ t: "size", v: "59" });
  if (/초품아|(초등)?학교\s*(가까|근처|앞|도보|옆)/.test(s)) out.push({ t: "sch", v: 0.3 });
  if (/학원가/.test(s)) out.push({ t: "aca", v: 1 });
  if (/대단지/.test(s)) out.push({ t: "hh", v: 1000 });
  // 지역: 낱말마다 끝말(은·는·이·가·에·에서·쪽·근처 등)을 떼고 구·시 이름과 정확히 같을 때만(최대 3곳)
  const sk = new Set(skip.map((x) => x.replace(/역$/, "")));
  const seen = new Set<string>();
  const ws = s.split(/[\s,.·/!?~]+/).map((w0) => w0.replace(/(에서|으로|이나|이고|이랑|은|는|이|가|에|로|쪽|근처|인근|부근|이야|야|도)$/, ""));
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (w.length < 2 || w.length > 8 || sk.has(w) || seen.has(w) || /역$/.test(w)) continue;
    // 시·도 + 다음 낱말(예 '경기 광주', '부산 강서구')은 함께 찾음. '경기도'처럼 끝말 정리에 '도'가 떨어진 것도 원래 낱말로 확인
    const w1 = ws[i + 1];
    if ((SIDO_OF[w] || SIDO_OF[w + "도"]) && w1 && w1.length >= 2 && !/역$/.test(w1)) {
      const r2 = findRegion((SIDO_OF[w] ? w : w + "도") + " " + w1, P);
      if (r2) { seen.add(w); seen.add(w1); i++; if (out.filter((c) => c.t === "region").length < 3) out.push({ t: "region", v: r2.v, li: r2.li }); continue; }
    }
    seen.add(w);
    const r = findRegion(w, P);
    if (r && out.filter((c) => c.t === "region").length < 3) out.push({ t: "region", v: r.v, li: r.li });
  }
  return out;
}
