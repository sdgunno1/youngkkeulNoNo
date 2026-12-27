// 내 조건으로 찾기(참고용): 앱에 이미 있는 값으로 거른 뒤, 우선순위 가중치로 점수를 매겨 순위를 낸다(순수 함수)
// - 값 만들기(단지 자료 읽기·출퇴근·가까운 역/회사/학원가)는 지도 코드(app.ts rankRun)가 하고, 여기는 거르기·점수·설명만
// - 거르기 중 예산·출퇴근·역·배정 초등학교·세대수·연차는 조건 겹쳐 찾기(find.ts pick)를 그대로 쓴다
// - 점수 = Σ(가중치 × 항목 점수) ÷ Σ가중치 × 100. 항목 점수는 아래 RULES의 '좋음~나쁨' 사이 직선(0~1)
import { pick, type Crit, type Row } from "./find";
import { dist } from "./util";

/** 면적 묶음별 값: 최근 매매 실거래가(만 원) · 최근 1년 전세가율(%, 매매·전세 각 3건 이상일 때만) · 최근 1년 전세 보증금 중위값(만 원, 3건 이상일 때만)과 건수 */
export interface Band { p: number | null; jr: number | null; jm?: number | null; jn?: number }
export interface RRow extends Omit<Row, "p" | "fit"> {
  lat: number; lng: number;
  /** 규제지역 · 지방(수도권 밖) — 예산 판정·필요 현금 계산용 */
  reg: boolean; jb: boolean;
  /** 면적 묶음("59" "84" "L" "all")별 값 */
  b: Record<string, Band>;
  /** 가장 가까운 큰 사업장(국민연금 가입자 1,000명 이상) */
  job: { n: string; d: number } | null;
  /** 가장 가까운 학원가(학원 30곳 이상 모인 곳) */
  aca: { n: string; d: number } | null;
  /** 구·시 통계: 녹지지역 비율(%) · 인구 10만 명당 문화기반시설(곳). 통계 없는 구·시는 null */
  rg: number | null; rl: number | null;
  /** 네이버 매물 검색어(이미 encodeURIComponent 됨) */
  q: string;
}
export type Size = "59" | "84" | "L" | "all";
export type PriKey = "job" | "tr" | "edu" | "green" | "life";
export type Pri = Record<PriKey, number>;
export const PRI_KEYS: PriKey[] = ["job", "tr", "edu", "green", "life"];
export const PRI_NAME: Record<PriKey, string> = { job: "일자리", tr: "교통", edu: "학군", green: "녹지", life: "생활시설" };
/** 기본 우선순위: 일자리 > 교통 > 학군 > 녹지 > 생활시설 */
export const PRI0: Pri = { job: 5, tr: 4, edu: 3, green: 2, life: 1 };

/** 조건 칩. 값의 단위: 억(pmax·jmax) · km(stn·sch·aca·place) · 분(cm) · 년차(age) · 세대(hh) · %(jr) */
export type Chip =
  | { t: "bud"; /** 예산보다 많이 싼 곳도 모두(기본은 예산에 가까운 값만, BUD_LO) */ all?: boolean }
  | { t: "pmax"; v: number }
  /** 전세로 찾기: 전세 보증금 중위값이 이 값 이하(JALL이면 보증금은 안 봄). 있으면 매매가 대신 전세로 찾고, 매매 조건(pmax·bud)과 함께 쓰지 않음 */
  | { t: "jmax"; v: number }
  | { t: "region"; v: string; li: number[] }
  | { t: "stn"; v: number }
  | { t: "place"; v: number; n: string; lat: number; lng: number }
  /** 출퇴근(지하철 추정). 장소(n·lat·lng)가 있으면 그곳까지, 없으면 내 예산의 직장까지 */
  | { t: "cm"; v: number; n?: string; lat?: number; lng?: number }
  | { t: "sch"; v: number }
  | { t: "aca"; v: number }
  | { t: "age"; v: number }
  | { t: "size"; v: Size }
  | { t: "hh"; v: number }
  | { t: "jr"; v: number }
  /** 말로 쓴 조건 중 앱 자료에서 못 찾은 것(거르기에 쓰지 않음, 보여 주기만) */
  | { t: "miss"; v: string };
export type ChipT = Chip["t"];

/** 칩 종류별 이름·고를 수 있는 값(말로 쓴 조건도 이 범위 안 값만 받음) */
export const CHIPS: Record<Exclude<ChipT, "miss">, { n: string; opts?: number[]; min?: number; max?: number; one?: boolean }> = {
  bud: { n: "예산 안" },
  pmax: { n: "최대 가격", opts: [3, 5, 7, 10, 15], min: 0.5, max: 100 },
  jmax: { n: "전세 보증금", opts: [2, 3, 4, 5], min: 0.1, max: 100 },
  region: { n: "지역" },
  stn: { n: "역까지", opts: [0.5, 1, 1.5], min: 0.2, max: 3 },
  place: { n: "역·회사 근처", opts: [1, 3, 5, 10], min: 0.3, max: 30 },
  cm: { n: "출퇴근", opts: [30, 45, 60, 90], min: 10, max: 150 },
  sch: { n: "초등학교까지", opts: [0.3, 0.5, 1], min: 0.1, max: 3 },
  aca: { n: "학원가까지", opts: [1, 2, 3], min: 0.3, max: 10 },
  age: { n: "연식", opts: [5, 10, 20], min: 1, max: 60 },
  size: { n: "면적" },
  hh: { n: "세대수", opts: [300, 500, 1000], min: 50, max: 10000 },
  jr: { n: "전세가율", opts: [60, 70, 80], min: 20, max: 100 },
};

/** 전세로 찾되 보증금은 정하지 않음 */
export const JALL = 100;
/** 전세로 찾는 중인가 */
export const isJ = (cs: Chip[]) => cs.some((c) => c.t === "jmax");
/** 새 조건 c와 함께 쓸 수 없는 조건을 뺌: 전세 보증금 ↔ 최대 가격·예산 안 */
export const noClash = (cs: Chip[], c: Chip) => (c.t === "jmax" ? cs.filter((x) => x.t !== "pmax" && x.t !== "bud") : c.t === "pmax" || c.t === "bud" ? cs.filter((x) => x.t !== "jmax") : cs);

/** '예산 안'으로 찾을 때 최대 집값의 이 비율보다 싼 단지는 추천하지 않음(운영자 결정 2026-12-27: 감당할 수 있는 금액과 크게 차이 나는 단지는 빼기) */
export const BUD_LO = 0.8;
/** '예산 안'의 가장 낮은 값(억, 0.01 단위로 올림). m 최대 집값. 말한 최대 가격이 더 낮으면 그 값의 80%. 거르지 않으면 0 */
export function budLo(m: number, cs: Chip[]): number {
  const b = cs.find((c) => c.t === "bud") as Extract<Chip, { t: "bud" }> | undefined, pm = (cs.find((c) => c.t === "pmax") as { v: number } | undefined)?.v;
  return !b || b.all ? 0 : Math.ceil(Math.min(m, pm || m) * BUD_LO * 100 - 1e-6) / 100;
}
/** 예산보다 많이 싼 곳도 보기 */
export const budAll = (cs: Chip[], all = true): Chip[] => cs.map((c) => (c.t === "bud" ? (all ? { t: "bud", all: true } : { t: "bud" }) : c));

/** 칩 한 개를 짧은 글자로 */
export function chipTxt(c: Chip): string {
  switch (c.t) {
    case "bud": return c.all ? "예산 안 전체" : "예산 안";
    case "pmax": return `${c.v}억 이하`;
    case "jmax": return c.v >= JALL ? "전세" : `전세 ${c.v}억 이하`;
    case "region": return c.v;
    case "stn": return `역 ${dist(c.v)} 안`;
    case "place": return `${c.n} ${dist(c.v)} 안`;
    case "cm": return `${c.n ? c.n.slice(0, 8) + " " : ""}출퇴근 ${c.v}분 안`;
    case "sch": return `초등 ${dist(c.v)} 안`;
    case "aca": return `학원가 ${dist(c.v)} 안`;
    case "age": return `${c.v}년차 이하`;
    case "size": return c.v === "L" ? "대형" : c.v === "all" ? "전체 면적" : `${c.v}㎡형`;
    case "hh": return `${c.v.toLocaleString()}세대 이상`;
    case "jr": return `전세가율 ${c.v}% 이하`;
    case "miss": return c.v;
  }
}

/** 항목 점수 규칙: x가 good 이하(또는 이상)면 1, bad 이상(또는 이하)면 0, 사이는 직선 */
export const RULES = {
  /** 출퇴근(분), 직장을 정했을 때 */ cm: { good: 20, bad: 90 },
  /** 가까운 큰 사업장까지(km), 직장을 안 정했을 때 */ job: { good: 1, bad: 15 },
  /** 가까운 지하철역(km) */ stn: { good: 0.3, bad: 2 },
  /** 배정 초등학교(km) */ sch: { good: 0.2, bad: 1.5 },
  /** 학원가(km) */ aca: { good: 0.5, bad: 5 },
  /** 녹지지역 비율(%) — 구·시 통계 */ green: { good: 80, bad: 10 },
  /** 10만 명당 문화기반시설(곳) — 구·시 통계 */ life: { good: 20, bad: 2 },
} as const;
/** 구·시 통계가 없는 곳의 녹지·생활시설 점수(중간값) */
export const REGION_NA = 0.5;
export const lin = (x: number, good: number, bad: number) => {
  const s = (bad - x) / (bad - good);
  return Math.max(0, Math.min(1, s));
};

export interface Part { k: PriKey; s: number; why: string }
/** 항목별 점수(0~1)와 그 근거 글자. 단지 쪽 값이 없으면 0, 구·시 통계가 없으면 REGION_NA */
export function parts(r: RRow, useCm: boolean): Record<PriKey, Part> {
  const job: Part = useCm
    ? r.cm != null ? { k: "job", s: lin(r.cm, RULES.cm.good, RULES.cm.bad), why: `출퇴근 약 ${r.cm}분` } : { k: "job", s: 0, why: "출퇴근 추정 없음" }
    : r.job ? { k: "job", s: lin(r.job.d, RULES.job.good, RULES.job.bad), why: `${r.job.n.slice(0, 10)} ${dist(r.job.d)}` } : { k: "job", s: 0, why: "큰 사업장 자료 없음" };
  const tr: Part = r.stn ? { k: "tr", s: lin(r.stn.d, RULES.stn.good, RULES.stn.bad), why: `역 ${dist(r.stn.d)}` } : { k: "tr", s: 0, why: "역 자료 없음" };
  const s1 = r.sch ? lin(r.sch.d, RULES.sch.good, RULES.sch.bad) : 0, s2 = r.aca ? lin(r.aca.d, RULES.aca.good, RULES.aca.bad) : 0;
  const ew = [r.sch ? `초등 ${dist(r.sch.d)}` : "", r.aca ? `학원가 ${dist(r.aca.d)}` : ""].filter(Boolean).join(" · ");
  const edu: Part = { k: "edu", s: (s1 + s2) / 2, why: ew || "학교·학원가 자료 없음" };
  const green: Part = r.rg != null ? { k: "green", s: lin(r.rg, RULES.green.good, RULES.green.bad), why: `녹지 ${Math.round(r.rg)}%(구)` } : { k: "green", s: REGION_NA, why: "구 녹지 통계 없음" };
  const life: Part = r.rl != null ? { k: "life", s: lin(r.rl, RULES.life.good, RULES.life.bad), why: `문화시설 ${+r.rl.toFixed(1)}곳(구)` } : { k: "life", s: REGION_NA, why: "구 문화시설 통계 없음" };
  return { job, tr, edu, green, life };
}
/** 점수(0~100, 소수 첫째 자리). 가중치가 모두 0이면 0 */
export function score(p: Record<PriKey, Part>, w: Pri): number {
  const sw = PRI_KEYS.reduce((s, k) => s + Math.max(0, w[k] || 0), 0);
  if (sw <= 0) return 0;
  const v = PRI_KEYS.reduce((s, k) => s + Math.max(0, w[k] || 0) * p[k].s, 0) / sw;
  return Math.round(v * 1000) / 10;
}

export interface Opt {
  chips: Chip[]; pri: Pri;
  /** 칩에 면적이 없을 때 쓸 면적(지도 면적 칩) */ size: Size;
  /** 내 예산이 켜져 있으면 최대 집값(억)을 주는 함수(budget.ts budMax), 꺼져 있으면 null */
  bm: ((reg: boolean, jb: boolean) => number) | null;
  /** 출퇴근 값이 있는가(직장을 정했거나 출퇴근 칩에 장소가 있음) */ cmOn: boolean;
  /** 결과 몇 곳 */ top?: number;
}
export interface Hit {
  r: RRow; rank: number; /** 매매 대표가. 전세로 찾으면 전세 보증금 중위값 */ p: number; /** 전세로 찾을 때 전세 거래 수 */ jn?: number; jr: number | null; fit: "in" | "near" | "out" | "";
  score: number; parts: Record<PriKey, Part>;
  /** 맞는 점(최대 2개) · 아쉬운 점(최대 1개) */ good: string[]; bad: string | null;
}
export interface Ranked { hits: Hit[]; total: number; pass: number; size: Size; /** 전세로 찾음 */ js?: boolean; relax: { c: Chip; n: number; /** 빼는 대신 예산보다 많이 싼 곳도 보면 */ lo?: boolean } | null }

const fitOf = (p: number, m: number): "in" | "near" | "out" => (p / 1e4 <= m ? "in" : p / 1e4 <= m * 1.1 ? "near" : "out");

/** 거를 면적. 전세 중위값은 면적대마다 내므로 '전체 면적'이면 84㎡형으로 */
const sizeOf = (o: Opt): Size => { const s = (o.chips.find((c) => c.t === "size") as { v: Size } | undefined)?.v ?? o.size; return s === "all" && isJ(o.chips) ? "84" : s; };
/** 조건으로 거르기만(점수 없음). 값이 없는 단지는 그 조건을 켰을 때 빠진다 */
export function filter(rows: RRow[], o: Opt): { r: RRow; p: number; jn?: number; jr: number | null; fit: Hit["fit"] }[] {
  const ch = o.chips, sz = sizeOf(o), js = isJ(ch);
  const has = (t: ChipT) => ch.find((c) => c.t === t) as any;
  const reg = ch.filter((c) => c.t === "region").flatMap((c) => (c as { li: number[] }).li);
  const pl = ch.filter((c) => c.t === "place") as Extract<Chip, { t: "place" }>[];
  const crit: Crit = {
    bud: !!has("bud") && !!o.bm && !js, cm: has("cm") && o.cmOn ? has("cm").v : 0, stn: has("stn")?.v ?? 0, sch: has("sch")?.v ?? 0,
    hh: has("hh")?.v ?? 0, age: has("age")?.v ?? 0, exact: false, sort: "p",
  };
  // find.ts Row 모양으로 바꿔(고른 면적의 값) pick에 넘김
  const m = new Map<number, { r: RRow; p: number | null; jn?: number; jr: number | null; fit: Hit["fit"] }>();
  const rs: Row[] = rows.map((r) => {
    const b: Band = r.b[sz] || { p: null, jr: null }, p = js ? b.jm ?? null : b.p, fit = js || p == null || !o.bm ? "" : fitOf(p, o.bm(r.reg, r.jb));
    m.set(r.i, { r, p, ...(js ? { jn: b.jn } : {}), jr: b.jr, fit });
    return { ...r, p, fit } as Row;
  });
  const pmax = (js ? has("jmax").v : has("pmax")?.v) ?? 0, aca = has("aca")?.v ?? 0, jr = has("jr")?.v ?? 0;
  return pick(rs, crit).map((x) => m.get(x.i)!).filter((x) => {
    const r = x.r;
    if (pmax > 0 && x.p! > pmax * 1e4) return false;
    if (crit.bud && x.p! < budLo(o.bm!(r.reg, r.jb), ch) * 1e4) return false;
    if (reg.length && !reg.includes(r.li)) return false;
    if (aca > 0 && (!r.aca || r.aca.d > aca)) return false;
    if (jr > 0 && (x.jr == null || x.jr > jr)) return false;
    for (const c of pl) if (km2(r, c) > c.v) return false;
    return true;
  }) as { r: RRow; p: number; jn?: number; jr: number | null; fit: Hit["fit"] }[];
}
const km2 = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

/** 거르고 → 점수 → 순위(점수 높은 순, 같으면 가격 낮은 순, 이름 순, 번호 순). 결과가 0곳이면 하나만 빼면 가장 많이 나오는 칩을 relax로 */
export function rank(rows: RRow[], o: Opt): Ranked {
  const sz = sizeOf(o);
  const ok = filter(rows, o);
  const sc = ok.map((x) => { const p = parts(x.r, o.cmOn); return { ...x, parts: p, score: score(p, o.pri) }; });
  sc.sort((a, b) => b.score - a.score || a.p - b.p || a.r.name.localeCompare(b.r.name, "ko") || a.r.i - b.r.i);
  const hits: Hit[] = sc.slice(0, o.top ?? 10).map((x, k) => ({ ...x, rank: k + 1, ...notes(x.parts, o.pri) }));
  let relax: Ranked["relax"] = null;
  const bc = o.chips.find((c) => c.t === "bud" && !c.all), nLo = !ok.length && bc ? filter(rows, { ...o, chips: budAll(o.chips) }).length : 0;
  if (nLo) relax = { c: bc!, n: nLo, lo: true };
  else if (!ok.length && rows.length) {
    o.chips.forEach((c) => {
      if (c.t === "miss" || c.t === "size" || c.t === "jmax") return;
      const n = filter(rows, { ...o, chips: o.chips.filter((d) => d !== c) }).length;
      if (n > 0 && (!relax || n > relax.n)) relax = { c, n };
    });
  }
  return { hits, total: rows.length, pass: ok.length, size: sz, ...(isJ(o.chips) ? { js: true } : {}), relax };
}

/** 맞는 점: 가중치 × 점수가 큰 항목 중 점수 0.6 이상 최대 2개. 아쉬운 점: 가중치가 가장 큰 항목 중 점수 0.35 미만 1개 */
export function notes(p: Record<PriKey, Part>, w: Pri): { good: string[]; bad: string | null } {
  const ks = PRI_KEYS.filter((k) => (w[k] || 0) > 0);
  const good = ks.filter((k) => p[k].s >= 0.6 && !/없음/.test(p[k].why)).sort((a, b) => w[b] * p[b].s - w[a] * p[a].s || PRI_KEYS.indexOf(a) - PRI_KEYS.indexOf(b)).slice(0, 2).map((k) => p[k].why);
  const bk = ks.filter((k) => p[k].s < 0.35).sort((a, b) => w[b] - w[a] || PRI_KEYS.indexOf(a) - PRI_KEYS.indexOf(b))[0];
  return { good, bad: bk ? p[bk].why : null };
}

/** 결과를 정해진 글로 한두 문장 요약(AI 요약이 없거나 검사에 걸렸을 때 이것을 보여 줌) */
export function plainSum(R: Ranked): string {
  if (!R.hits.length) return "";
  const h = R.hits[0];
  return `조건에 맞는 ${R.pass.toLocaleString()}곳 중 우선순위 점수가 높은 ${R.hits.length}곳이에요. 1위 ${h.r.name}: ${h.good.length ? h.good.join(", ") : `점수 ${h.score}점`}.`;
}
/** AI 요약에 보낼 사실(숫자는 모두 앱 계산값). 요약 검사도 이 글자들의 숫자만 허용 */
export function facts(R: Ranked, chips: Chip[]): string[] {
  const f = [`조건: ${chips.filter((c) => c.t !== "miss").map(chipTxt).join(", ") || "없음"}`, `조건에 맞는 단지 ${R.pass}곳 중 상위 ${R.hits.length}곳`];
  R.hits.slice(0, 3).forEach((h) => f.push(`${h.rank}위 ${h.r.name}: 점수 ${h.score}점${h.good.length ? ", " + h.good.join(", ") : ""}${h.bad ? ", 아쉬운 점 " + h.bad : ""}`));
  return f;
}

/** 채팅: 새 칩을 지금 칩에 더함. 같은 종류는 바꾸고, 지역은 3곳까지 더함(넘으면 가장 먼저 넣은 지역을 뺌). 찾지 못한 조건은 더하지 않음 */
export function mergeChips(cur: Chip[], add: Chip[]): Chip[] {
  let out: Chip[] = cur.filter((c) => c.t !== "miss");
  for (const c of add) {
    if (c.t === "miss") continue;
    if (c.t === "region") {
      if (out.some((x) => x.t === "region" && x.v === c.v)) continue;
      const rs = out.filter((x) => x.t === "region");
      if (rs.length >= 3) out = out.filter((x) => x !== rs[0]);
      out.push(c);
      continue;
    }
    out = noClash(out, c);
    const k = out.findIndex((x) => x.t === c.t);
    // 출퇴근 시간만 다시 말하면(장소 없음) 앞서 말한 직장은 그대로 두고 시간만 바꿈
    const keep = k >= 0 && c.t === "cm" && !c.n ? out[k] : null;
    const nc: Chip = keep && keep.t === "cm" && keep.n && c.t === "cm" ? { ...keep, v: c.v } : c;
    out = k >= 0 ? out.map((x, j) => (j === k ? nc : x)) : [...out, nc];
  }
  return out;
}
/** 채팅: 말한 우선순위 항목만 바꿈 */
export const mergePri = (cur: Pri, add: Pri | null, keys: PriKey[]): Pri =>
  add && keys.length ? { ...cur, ...Object.fromEntries(keys.map((k) => [k, add[k]])) } : cur;
/** 네이버에서 매물을 찾는 말. 전세로 찾았으면 전세 매물 */
export const srchQ = (r: RRow, js?: boolean): string => (js ? encodeURIComponent(decodeURIComponent(r.q).replace(/매물$/, "전세 매물")) : r.q);
/** 카드 한 줄 사실(최대 2개): 맞는 점, 없으면 자료가 있는 항목 근거 */
export const keyFacts = (h: Hit): string[] =>
  h.good.length ? h.good : PRI_KEYS.map((k) => h.parts[k].why).filter((w) => !/없음|\(구\)/.test(w)).slice(0, 2);
