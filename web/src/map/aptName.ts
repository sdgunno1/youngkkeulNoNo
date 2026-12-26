// 단지 이름 읽기(순수 함수): 검색 자료(search.json)에서 '철산한신'·'철산 한신'·'마래푸' 같은 말을 단지로 맞춘다
// - 정확히 같은 이름 → 앞부분이 같은 이름 → 들어 있는 이름 순. 여러 곳이면 고르지 않고 후보를 돌려준다(대화가 되물음)
// - 앞에 붙은 구·동('광명 철산한신', '대치동 은마')은 그 단지의 주소와 맞을 때만 떼고 봄
import type { Places } from "./ai";
import { unEnt } from "./util";

/** search.json 한 줄: [전역 번호, 이름, 구·시 번호, 동, 최근 1년 거래 수] */
export type SRow = [number, string, number, string, number];
/** 대화에서 가리키는 단지 하나. s 시·도, f 구·시, u 동 */
export interface AptRef { i: number; li: number; n: string; s: string; f: string; u: string }
interface Ent { r: AptRef; k: string; c: number; lo: string[]; ks: string }
export interface Ix { es: Ent[]; /** 구·시·동 이름(이것만 말하면 단지가 아님) */ loc: Set<string>; by: Map<string, Ent[]>; byI: Map<number, Ent>; /** 이름(견주기용 글자)을 줄바꿈으로 이은 글 · 각 이름의 시작 자리 */ js: string; at: number[]; /** 구·동이 같은 단지끼리 */ gr: Ent[][]; /** 이름에 나누는 글자(쉼표·&·점)가 든 단지의 견주기용 글자 */ sy: Set<string> }
/** 말을 낱말로 나눌 때 쓰는 기호. 단지 이름에도 있음('등촌1,2단지주공'·'철산역롯데캐슬&SKVIEW클래스티지') */
export const SYM = /[,/&+.~'"’]/;

/** 이름 견주기용 글자: 띄어쓰기·괄호·기호·'아파트'를 빼고, 단지·차 번호와 흔한 표기 차이를 맞춤 */
export const keyOf = (t: string): string => t.normalize("NFKC").toLowerCase().replace(/&amp;/g, "").replace(/[^가-힣a-z0-9]/g, "")
  .replace(/이편한세상|이편한(?=$|[^세])/g, "e편한세상").replace(/e편한(?!세상)/g, "e편한세상").replace(/에스케이/g, "sk").replace(/엘지/g, "lg").replace(/뷰/g, "view").replace(/the샵|더샾/g, "더샵").replace(/제(?=\d)/g, "").replace(/(\d)(단지|차)/g, "$1").replace(/아파트|apt/g, "");
const stem = (x: string) => x.replace(/\d+가$/, "").replace(/(특별자치시|시|구|군|읍|면|동|리)$/, "");

export function makeIx(rows: SRow[], lv: Places["lv"]): Ix {
  const L = new Map(lv.map((l) => [l[0], l])), loc = new Set<string>(), by = new Map<string, Ent[]>(), byI = new Map<number, Ent>(), es: Ent[] = [], sy = new Set<string>();
  const memo = new Map<string, string[]>();
  const los = (li: number, u: string) => {
    const mk = li + "|" + u, h = memo.get(mk);
    if (h) return h;
    const l = L.get(li), o = new Set<string>();
    [l?.[1] ?? "", ...(l?.[3] ?? "").split(" "), ...u.split(" ")].forEach((x) => { const k = keyOf(x); if (k.length > 1) o.add(k); const y = keyOf(stem(x)); if (y.length > 1) o.add(y); if (/\d가$/.test(k)) o.add(k.replace(/\d+가$/, "")); });
    const v = [...o].sort((a, b) => b.length - a.length);
    v.forEach((x) => loc.add(x)); memo.set(mk, v);
    return v;
  };
  for (const [i, n0, li, u, c] of rows) {
    const l = L.get(li), n = unEnt(n0), k = keyOf(n);
    if (!l || !k) continue;
    const lo = los(li, u), cut = lo.find((x) => k.startsWith(x) && k.length > x.length + 1), e: Ent = { r: { i, li, n, s: l[1], f: l[3], u }, k, c, lo, ks: cut ? k.slice(cut.length) : k };
    es.push(e); byI.set(i, e); if (SYM.test(n)) sy.add(k);
    const b = by.get(k); b ? b.push(e) : by.set(k, [e]);
  }
  const at: number[] = [], gr = new Map<string[], Ent[]>();
  let p = 1;
  for (const e of es) { at.push(p); p += e.k.length + 1; const b = gr.get(e.lo); b ? b.push(e) : gr.set(e.lo, [e]); }
  return { es, loc, by, byI, js: "\n" + es.map((e) => e.k).join("\n") + "\n", at, gr: [...gr.values()], sy };
}
/** 이름에 x가 든 단지의 번호(es 순서). 3만여 곳을 하나씩 보지 않고 이은 글에서 찾음(휴대폰 속도). x가 줄바꿈으로 시작하면 그 말로 시작하는 이름 */
function inc(x: string, ix: Ix): number[] {
  const o: number[] = [], n = ix.at.length, d = x[0] === "\n" ? 1 : 0;
  for (let k = 0, p = ix.js.indexOf(x); p >= 0 && k < n; p = ix.js.indexOf(x, ix.at[k] - 1)) { while (k + 1 < n && ix.at[k + 1] <= p + d) k++; o.push(k++); if (k >= n) break; }
  return o;
}

/** 맞은 정도: 4 같은 이름 · 3 앞부분이 같음 · 2 들어 있음 · 0 없음 */
export interface Hit { c: 0 | 2 | 3 | 4; hs: AptRef[]; /** 구·동만 말함 */ loc?: boolean; /** 같은 이름일 때 구·동을 뗀 이름 */ x?: string; /** 같은 이름은 한 곳뿐이지만 더 알려진 '이름+번호·뒷말' 단지가 있어 고르게 함 */ mix?: boolean; /** 줄임말로 맞음 */ ab?: boolean }
const NONE: Hit = { c: 0, hs: [] };
/** 앞에 붙은 구·동을 떼고 남는 말들(처음 것은 그대로) */
function rests(q: string, lo: string[]): string[] {
  const o = [q];
  for (let i = 0; i < o.length && o.length < 12; i++) for (const x of lo) if (o[i].startsWith(x) && o[i].length > x.length && !o.includes(o[i].slice(x.length))) o.push(o[i].slice(x.length));
  return o;
}
/** 번호가 이어지면 다른 이름('주공1' ≠ '주공12') */
const cutOk = (q: string, k: string, at: number) => !(/\d$/.test(q) && /\d/.test(k[at + q.length] ?? "")) && !(at > 0 && /^\d/.test(q) && /\d/.test(k[at - 1]));

/** 상표만 말하면 어느 단지인지 모름(이름이 딱 상표뿐인 단지가 있어도) */
export const BRAND = new Set("래미안 자이 힐스테이트 푸르지오 더샵 롯데캐슬 아이파크 e편한세상 센트레빌 위브 sk view skview 꿈에그린 하늘채 데시앙 호반베르디움 우미린 센트럴자이".split(" "));
const cache = new WeakMap<Ix, Map<string, Hit>>();
export function findName(t: string, ix: Ix): Hit {
  const q = keyOf(t);
  if (q.length < 2 || /^\d+$/.test(q)) return NONE;
  let m = cache.get(ix);
  if (!m) cache.set(ix, (m = new Map()));
  const was = m.get(q);
  if (was) return was;
  const v = look(q, ix, /아파트|단지/.test(t));
  if (m.size > 400) m.clear();
  m.set(q, v);
  return v;
}
function look(q: string, ix: Ix, apt: boolean): Hit {
  if (ix.loc.has(q) && !apt) return { ...NONE, loc: true };
  const br = BRAND.has(q), no = q.match(/^([가-힣]{2,})(\d+)$/), g: Record<2 | 3 | 4, Ent[]> = { 2: [], 3: [], 4: [] };
  let nm = q, nl = 0; // 맞은 이름(여러 곳이면 가장 길게 맞은 것: '관악푸르지오'가 '푸르지오'보다 먼저)
  // 앞에 구·동이 붙은 말일 때만 그 구·동의 단지에서 주소를 떼어 봄
  const lp = new Set<string>(), one = [q], did = new Set<Ent>();
  for (let j = 2; j < q.length; j++) if (ix.loc.has(q.slice(0, j))) lp.add(q.slice(0, j));
  const see = (e: Ent, xs: string[]) => {
    if (did.has(e)) return;
    did.add(e);
    if (e.k === q) { g[4].push(e); nm = q; nl = q.length; return; }
    let c = 0;
    for (const x of xs) {
      const cut = x !== q;
      if (cut && ix.loc.has(x) && x !== e.k) continue;              // '광명 철산' = 지역만
      if (x === e.k || (cut && x === e.ks)) { c = 4; if (x.length > nl) { nl = x.length; nm = x; } break; }
      if (x.length < 2) continue;
      if ((x.length >= 3 || cut) && ((e.k.startsWith(x) && cutOk(x, e.k, 0)) || (cut && e.ks.startsWith(x) && cutOk(x, e.ks, 0)))) c = Math.max(c, 3);
      else { const at = e.k.indexOf(x); if (at >= 0 && cutOk(x, e.k, at)) c = Math.max(c, 2); }
    }
    if (!c && no && e.k.startsWith(no[1]) && e.k.endsWith(no[2]) && !/\d/.test(e.k[e.k.length - no[2].length - 1])) c = 2; // '목동 7단지' → 목동신시가지7
    if (c) g[c as 2 | 3 | 4].push(e);
  };
  if (br) g[2] = inc(q, ix).map((k) => ix.es[k]);
  else {
    if (lp.size) for (const es of ix.gr) if (es[0].lo.some((y) => lp.has(y))) { const xs = rests(q, es[0].lo); for (const e of es) see(e, xs); }
    for (const k of inc(q, ix)) see(ix.es[k], one);
    if (no) for (const k of inc("\n" + no[1], ix)) see(ix.es[k], one);
  }
  const most = (a: Ent, b: Ent) => b.c - a.c || a.r.i - b.r.i;
  if (g[4].length === 1) {
    const more = known(g[4][0], nm, q, ix);
    if (more.length) { const v = [...more, g[4][0]].sort(most), k = v.indexOf(g[4][0]); if (k > 3) v.splice(3, 0, v.splice(k, 1)[0]); return { c: 4, x: nm, mix: true, hs: v.map((e) => e.r) }; }
  }
  for (const c of [4, 3, 2] as const) if (g[c].length) return { c, hs: g[c].sort(most).map((e) => e.r), ...(c === 4 ? { x: nm } : {}) };
  return ix.loc.has(q) ? { ...NONE, loc: true } : NONE;
}

/** 정확한 이름이 한 곳(E)뿐인데 그것이 더 알려진 단지를 가리는 경우의 그 단지들. 예: 양정동 '타워팰리스' ↔ 도곡동 타워팰리스1·2·3
 *  (가) 이름 뒤에 번호만 더 붙은 단지들의 1년 거래 합이 더 많음 (나) 이름으로 시작하는 단지 하나가 20건 이상·5배 이상이고 E는 20건 미만 */
function known(E: Ent, x: string, q: string, ix: Ix): Ent[] {
  const near = inc(x, ix).map((k) => ix.es[k]).filter((e) => e !== E && e.k.length > x.length && (e.k.startsWith(x) || (q !== x && e.ks.startsWith(x))) && (q === x || rests(q, e.lo).includes(x)));
  const num = near.filter((e) => /^\d+$/.test(e.k.slice(e.k.indexOf(x) + x.length))), a = num.reduce((s, e) => s + e.c, 0) > E.c ? num : [];
  return [...new Set([...a, ...(E.c < 20 ? near.filter((e) => e.c >= 20 && e.c >= 5 * E.c) : [])])];
}
/** 같은 이름의 단지가 있을 수 있는 말인가(빠른 확인: 집 찾기 말은 이것만 봄) */
export function mayName(t: string, ix: Ix): boolean {
  const q = keyOf(t);
  if (q.length < 2) return false;
  if (ix.by.has(q)) return true;
  const at = (k: number): boolean => { for (let j = k + 2; j < q.length - 1; j++) if (ix.loc.has(q.slice(k, j)) && (ix.by.has(q.slice(j)) || at(j))) return true; return false; };
  return at(0);
}

/** 이름을 이루는 흔한 토막(줄임말의 글자가 토막의 첫 글자인지 볼 때) */
const SEG = "래미안 자이 힐스테이트 푸르지오 더샵 롯데 캐슬 아이파크 e편한세상 센트레빌 위브 sk view 꿈에그린 하늘채 데시앙 호반 베르디움 우미린 팰리스 파크 시티 타운 센트럴 리버 포레 그라시움 아르테온 퍼스트 프레스티지 써밋 클래스 에듀 스카이 레이크 힐 숲 메트로 어울림 한신 현대 삼성 대우 두산 우성 주공 벽산 한양 쌍용 대림 금호 코오롱 동아 극동 한라 비발디 디에이치 아너 원베일리 뉴타운 역".split(" ");
/** 줄임말('마래푸' = 마포+래미안+푸르지오)에 맞는 단지, 거래 많은 순. 글자마다 이름 토막의 첫 글자와 차례로 맞아야 함. loose: 토막 앞부분을 이어 쓴 것도('고그라') */
export function shortName(t: string, ix: Ix, loose = false): AptRef[] {
  const q = keyOf(t).replace(/팍/g, "파"), o: Ent[] = [];
  if (!/^[가-힣]{3,5}\d?$/.test(q) || ix.loc.has(q)) return [];
  for (const n of inc("\n" + q[0], ix)) {
    const e = ix.es[n], k = e.k;
    if (k.length < q.length + (loose ? 2 : 3)) continue;
    let j = 1;
    for (let i = 1; i < k.length && j < q.length; i++) if (k[i] === q[j]) j++;
    if (j < q.length) continue;
    const at = new Set([0]);
    for (const x of e.lo) if (k.startsWith(x)) at.add(x.length);
    for (const x of SEG) for (let p = k.indexOf(x); p >= 0; p = k.indexOf(x, p + 1)) at.add(p).add(p + x.length);
    const s = [...at].filter((p) => p < k.length).sort((a, b) => a - b);
    /** q의 i번째 글자부터를 a번째 토막부터 맞춤. u 쓴 토막 수 */
    const go = (i: number, a: number, u: number): boolean => {
      if (i === q.length) return u > 1;
      for (; a < s.length; a++) {
        if (!u && a) return false;
        let m = 0; const end = loose ? s[a + 1] ?? k.length : s[a] + 1;
        while (i + m < q.length && s[a] + m < end && k[s[a] + m] === q[i + m]) m++;
        for (; m > 0; m--) if (go(i + m, a + 1, u + 1)) return true;
      }
      return false;
    };
    if (go(0, 0, 0)) o.push(e);
  }
  return o.sort((a, b) => b.c - a.c || a.r.i - b.r.i).map((e) => e.r);
}
const bi = (s: string) => { const o = new Set<string>(); for (let i = 0; i + 1 < s.length; i++) o.add(s.slice(i, i + 2)); return o; };
/** 두 글자씩 잘라 하나라도 겹치는 단지의 번호와 겹친 수 */
function bits(Q: string[], ix: Ix): Map<number, number> {
  const o = new Map<number, number>();
  for (const x of Q) for (const k of inc(x, ix)) o.set(k, (o.get(k) ?? 0) + 1);
  return o;
}
/** 한두 글자 틀린 이름인가('철산한싱'). 네 글자부터, 두 글자씩 잘라 2/3쯤 겹침 */
export function typoName(t: string, ix: Ix): boolean {
  const q = keyOf(t), Q = [...bi(q)];
  if (q.length < 4) return false;
  for (const [n, h] of bits(Q, ix)) if (2 * h >= Q.length) {
    const e = ix.es[n];
    for (const k of e.ks === e.k ? [e.k] : [e.k, e.ks]) if (k.length > 2 && 2 * Q.filter((x) => k.includes(x)).length >= 0.66 * (Q.length + bi(k).size)) return true;
  }
  return false;
}

/** 비슷한 이름(오타·줄임말). 많아야 n곳, 비슷한 순 */
export function likeName(t: string, ix: Ix, n = 4): AptRef[] {
  const q = keyOf(t);
  if (q.length < 3 || /^\d/.test(q)) return [];
  const Q = [...bi(q)], ab = q.length <= 6 && /^[가-힣]+\d?$/.test(q) ? q.replace(/팍/g, "파") : "";
  const o: { e: Ent; v: number }[] = [], cnt = bits(Q, ix);
  if (ab) for (const k of inc("\n" + ab[0], ix)) if (!cnt.has(k)) cnt.set(k, 0);
  for (const [n, h] of [...cnt].sort((a, b) => a[0] - b[0])) {
    if (!ab && 3 * h < Q.length) continue; // 겹치는 글자가 모자라 어차피 빠짐
    const e = ix.es[n];
    let v = 0;
    for (const k of e.ks === e.k ? [e.k] : [e.k, e.ks]) {
      let hit = 0; for (const x of Q) if (k.includes(x)) hit++;
      if (hit) v = Math.max(v, (2 * hit) / (Q.length + bi(k).size));
    }
    if (ab && e.k[0] === ab[0] && e.k.length >= ab.length + 2) { let j = 0; for (const ch of e.k) if (ch === ab[j]) j++; if (j === ab.length) v = Math.max(v, 0.55 + Math.min(e.c, 200) / 2000); }
    if (v >= 0.5) o.push({ e, v });
  }
  return o.sort((a, b) => b.v - a.v || b.e.c - a.e.c).slice(0, n).map((x) => x.e.r);
}
/** 동 이름만 말했을 때 그 동에서 거래가 많은 단지 */
export function inDong(t: string, ix: Ix, n = 4): AptRef[] {
  const q = keyOf(t);
  if (!/(동|읍|면|리|가)$/.test(q)) return [];
  const m = ix.gr.filter(([e]) => e.lo.includes(q) || rests(q, e.lo).slice(1).some((x) => e.lo.includes(x) && x === keyOf(e.r.u.split(" ").pop()!))).flat().sort((a, b) => a.r.i - b.r.i);
  return m.sort((a, b) => b.c - a.c).slice(0, n).map((e) => e.r);
}

/** 버튼 글: 같은 이름(adr)이면 주소만, 아니면 이름 + 주소. 주소까지 같으면 거래 수를 붙임 */
export function optLabels(hs: AptRef[], ix: Ix, adr: boolean): string[] {
  const same = adr && new Set(hs.map((h) => h.n)).size === 1, w = (h: AptRef) => `${h.s} ${h.f === h.s ? "" : h.f + " "}${h.u}`;
  const t = hs.map((h) => (same ? w(h) : `${h.n} · ${w(h)}`));
  return t.map((x, k) => (t.filter((y) => y === x).length > 1 ? `${x} (1년 거래 ${ix.byI.get(hs[k].i)?.c ?? 0}건)` : x));
}

/** 함께 보일 이름: 이름이 같은 단지가 있으면 동을 앞에('작동 헬리오시티'), 동도 같으면 몇 번째인지 */
export function sideNames(as: { n: string; f: string; u: string }[]): string[] {
  return as.map((a, k) => { const m = as.filter((b, j) => j !== k && b.n === a.n); return !m.length ? a.n : !m.some((b) => b.u === a.u) ? `${a.u} ${a.n}` : !m.some((b) => b.u === a.u && b.f === a.f) ? `${a.f} ${a.u} ${a.n}` : `${a.n}(${k + 1}번)`; });
}

/** 받침에 맞는 조사. '이/가'·'은/는'·'과/와' */
export function josa(w: string, a: string, b: string): string {
  const c = w.replace(/[^가-힣a-zA-Z0-9]/g, "").slice(-1), n = c.charCodeAt(0);
  if (n >= 0xac00 && n <= 0xd7a3) return (n - 0xac00) % 28 ? a : b;
  return /[013678lmnrLMNR]/.test(c) ? a : b;
}
