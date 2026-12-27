// AI 대화의 전세·규제지역·용어 답(순수 함수, 외부 AI 없음). 계산은 단지 화면 '전세 위험 신호'와 같은 jeonse.ts, 규칙 값은 policy.ts만 쓴다
// - 안전하다·위험하다고 말하지 않는다: 전세가율과 HUG 안내 80%, 보증 금액 조건을 나란히 보여 준다
// - 앱의 실거래 중위값은 HUG 주택가격(공시가격·KB시세)으로 쓰지 않는다
import { HUG_WARN, MIN_N, STEPS, hugCheck, hugRule, jeonseRatio, pubToPrice } from "./jeonse";
import { josa } from "./aptName";
import { SRC, regSince, stressAdd, val } from "./policy";
import { readMoney, type Amt } from "./money";
import { FILLER } from "./say";
import { eokM } from "./util";
import { man, per, ymd, type AskLeaf, type View } from "./aplAns";
import type { Row } from "./aptAns";
import { GRADE_SAY } from "./grade";
import { areaK } from "./areaAns";

const one = (t: string, v: string, s?: string): Row => ({ t, c: [{ v, ...(s ? { s } : {}) }] });
const pct = (r: number) => `${Math.round(r * 100)}%`;
/** 말 속 금액: 3억·2.5억·5천만 원 */
const won = (v: number) => (v >= 1e4 ? man(v) : `${v.toLocaleString()}만 원`);

// ── 단지 전세 위험 신호 ──
/** 단지 화면(app.ts openApt의 jeo)과 같은 값: 고른 면적의 최근 1년 매매가·전세 보증금(만 원) */
export interface JeoF { n: string; s: number[]; j: number[]; from: string; to: string; metro: boolean; area: number | null; /** 대화에서 고른 면적대에 거래가 없어 다른 면적으로 봄 */ miss?: boolean }
/** dep: 말한 보증금(만 원) */
export function jeoAns(F: JeoF, dep: number | null): View {
  const r = jeonseRatio(F.s, F.j), W = pct(HUG_WARN), a = F.area != null ? ` ${F.area}㎡` : "", ov = (x: number) => (x > HUG_WARN ? `HUG 안내 ${W} 넘음` : `HUG 안내 ${W} 이하`);
  const med = [one("매매 중위", r.sMed != null ? eokM(r.sMed) : "-", `${r.sN}건`), one("전세 중위", r.jMed != null ? eokM(r.jMed) : "-", `${r.jN}건`)], note = `${F.from}~${F.to} 실거래 · 같은 단지라도 층·상태에 따라 달라요`;
  const btns: View["btns"] = [{ t: "보증보험 금액 조건", say: dep ? `전세 ${won(dep)}인데 보증보험 돼?` : "이 단지 보증보험 돼?" }, { t: "계약 전 확인할 것", say: "전세 계약할 때 뭐 확인해야 해?" }];
  if (dep != null) {
    const x = r.sN >= MIN_N && r.sMed ? dep / r.sMed : null;
    if (x == null) return { t: `${F.n}${a}${a ? "는" : josa(F.n, "은", "는")} 매매 거래가 적어 판단 어려움`, rows: med, note, btns };
    return { t: `전세 ${won(dep)}${josa(won(dep), "은", "는")} 매매 중위의 ${pct(x)}예요`, rows: [one("기준", ov(x), `${F.n}${a}`), ...med], note, btns };
  }
  if (r.ratio == null) return { t: `${F.n}${a}`, rows: [one("전세가율", "거래가 적어 판단 어려움", `각각 ${MIN_N}건 이상일 때만 계산해요`), ...med], note, btns };
  return { t: `${F.n}${a} 전세가율 ${pct(r.ratio)}`, rows: [one("기준", ov(r.ratio)), ...med], note, btns };
}
/** 여러 단지를 나란히(면적은 단지마다 상세 화면이 고르는 면적) */
function jeoCols(Fs: JeoF[], dep: number | null): View {
  const rs = Fs.map((F) => jeonseRatio(F.s, F.j)), W = pct(HUG_WARN), d = dep != null ? won(dep) : "", ov = (x: number) => (x > HUG_WARN ? `${W} 넘음` : `${W} 이하`);
  const row = (t: string, f: (k: number) => { v: string; s?: string }): Row => ({ t, c: rs.map((_r, k) => f(k)) }), few = { v: "거래 적음" };
  return {
    t: d ? `전세 ${d}${josa(d, "을", "를")} 매매 중위와 견줬어요` : "전세가율을 나란히 보여 드려요", cols: Fs.map((F) => F.n),
    rows: [
      row("면적", (k) => ({ v: Fs[k].area != null ? `${Fs[k].area}㎡` : "-" })),
      row(d ? "매매 대비" : "전세가율", (k) => { const r = rs[k], x = dep != null ? (r.sN >= MIN_N && r.sMed ? dep / r.sMed : null) : r.ratio; return x == null ? few : { v: pct(x), s: ov(x) }; }),
      row("매매 중위", (k) => ({ v: rs[k].sMed != null ? eokM(rs[k].sMed!) : "-", s: `${rs[k].sN}건` })), row("전세 중위", (k) => ({ v: rs[k].jMed != null ? eokM(rs[k].jMed!) : "-", s: `${rs[k].jN}건` })),
    ],
    note: `HUG 안내 ${W} 이하 · ${Fs[0].from}~${Fs[0].to} 실거래`, btns: [{ t: "계약 전 확인할 것", say: "전세 계약할 때 뭐 확인해야 해?" }],
  };
}
/** 화면(AiChat)이 단지 값을 받은 뒤: 한 곳이면 표, 여러 곳이면 나란히. size 대화에서 고른 면적대, info 앞에 붙일 줄 */
export function jeoView(Fs: JeoF[], dep: number | null, size: string | null, info: string[] = []): View {
  const v = Fs.length > 1 ? jeoCols(Fs, dep) : jeoAns(Fs[0], dep);
  return { ...v, info: [...info, ...(Fs.some((F) => F.miss) ? [`${size === "L" ? "대형" : `${size}㎡형`} 거래가 없는 곳은 다른 면적으로 봤어요`] : [])] };
}
/** 내가 사는 전세·집 사는 이야기·집 찾기: 전세 위험을 묻는 말이 아님 */
const JEO_NO = /전세\s*(를\s*)?(끼|안고)|갭\s*투자|월세|대출|현금|모은|모아|연봉|월급|매매|취득세|사려|사면|살까|살\s*수|살\s*만|(살고|사는\s*중|살아(?!도)|거주|만기|빼면|빼서|빼고|돌려\s*받|묶여|남았)|\d\s*(억|천|만)?\s*(원\s*)?(이|을)?\s*있|이하|이내|미만|찾|추천|보여|동네/;
/** '전세 안전한 곳'은 집 찾기. '○○이랑 ○○ 중에 전세 위험한 곳'·'둘 중 위험한 곳'은 그 단지들 이야기 */
const SPOT = /(^|\s)(곳|데)(?!\s*(이야|이에요|이냐|인가|인지|일까|입니까|맞))(?=\s|$|[은이으을도?!.])/, AMONG = /(^|\s)(이|그|둘|셋|넷|두\s*(곳|단지)|세\s*(곳|단지))\s*중(?![가-힣]*심)|[가-힣\d](랑|하고|과|와|,)\s.*\s중(에|에서)?(?=\s|$)/;
/** 전세를 묻는 말인가. dep 말한 보증금. 값만 묻는 말('전세 얼마야')은 null(단지 요약이 답함) */
export function jeoSay(s: string, as: Amt[] = readMoney(s)): { dep: number | null } | null {
  if (!/전세|전셋|보증금|깡통/.test(s) || JEO_NO.test(s) || (SPOT.test(s) && !AMONG.test(s))) return null;
  const a = as.find((x) => !x.d && x.v >= 1000 && (x.k === "jeonse" || x.k === "unk" || x.k === "price")), ask = /위험|안전|깡통|사기|괜찮|어때|어떤가|어떤지|비싼|비싸|적당|적정|높은|높아|걱정|불안|믿을|들어가도|계약해도|문제\s*(없|있)/.test(s);
  if (a) return { dep: a.v };
  return ask && !/(전세|전셋값|전세가|보증금)\s*(는|은|가)?\s*얼마/.test(s) ? { dep: null } : null;
}
/** 단지에 대해 묻는 것: 전세 위험 신호 · 보증보험 금액 조건 · 규제지역. 계약 확인 목록·용어는 단지와 상관없음 */
export type AskTo = "jeo" | "hug" | "reg";
export function askTo(s: string, as?: Amt[]): { to: AskTo; dep: number | null } | null {
  if (isHug(s)) return { to: "hug", dep: null };
  if (areaK(s)) return { to: "reg", dep: null }; // 규제지역·허가구역·급지는 단지가 있는 구·시로 답함
  if (isSteps(s) && !/사기|깡통/.test(s)) return null;
  const j = jeoSay(s, as);
  return j ? { to: "jeo", dep: j.dep } : null;
}

// ── HUG 전세보증금반환보증 금액 조건 ──
export interface Hug { /** 보증금 */ dep: number | null; metro: boolean | null; /** 공시가격 · 시세(KB 등) */ kind: "pub" | "mk" | null; price: number | null; /** 근저당 같은 앞선 빚. -1 = 모름 */ sen: number | null; rent: number; /** 빚이 있다고 함(금액은 모름) */ has?: boolean; /** 압류·가등기 이야기를 함 */ lien?: boolean; /** 공시가격과 시세를 둘 다 말함 */ two?: [number, number] | null }
export const HUG0: Hug = { dep: null, metro: null, kind: null, price: null, sen: null, rent: 0 };
export type HugQ = "dep" | "metro" | "price" | "kind" | "sen";
export const HUG_RE = /보증\s*보험|전세\s*보증(?!금)|반환\s*보증|보증\s*(가입|한도|금액)|HUG|허그/i;
export const isHug = (s: string) => HUG_RE.test(s) && !/뭐야|뜻|이란/.test(s);
const HK: ["pub" | "mk" | "sen" | "dep" | "my", RegExp][] = [["pub", /공시\s*(가격|가|지가)?|공동\s*주택\s*가격/g], ["mk", /시세|KB|케이비|매매\s*가?|실\s*거래\s*가?|집값|주택\s*가격|부동산\s*테크/gi], ["sen", /근저당|선순위|융자|담보\s*대출|대출|채권\s*(최고액)?|빚/g], ["dep", /전세(?!\s*보증\s*보험)|보증금/g], ["my", /▒+/g]];
/** 집에 잡힌 빚을 모른다는 말('안 봤어요'·'있는지 없는지') · 없다는 말 · 있다고만 하는 말 */
const SEN = "(?:근저당|선순위|융자|대출|빚|채권|담보|등기부?)", S_UNK = /모르|모름|몰라|글쎄|있는지|없는지|(안|못)\s*(봤|봐|본|떼|뗐|열|알아|물어|확인|찾)|확인\s*(은|을)?\s*(안|못|전)|아직(?!\s*없)/, S_NO = /없(?!는\s*지|나|을까)|깨끗|안\s*잡/, S_YES = /있|잡혀|잡힌|끼고|껴/;
/** 말한 금액을 보증금·공시가격·시세·근저당·월세로 나눠 얹음. bare: 이름표 없는 금액(뜻을 물어봄). 못 읽은 것을 '없음'으로 보지 않음 */
export function hugRead(s: string, was: Hug, q: HugQ | null): { h: Hug; got: boolean; bare: number | null; idk: boolean } {
  const h: Hug = { ...was }, sp = (x: string) => " ".repeat(x.length);
  // 내가 받는 전세대출은 집에 잡힌 빚(선순위)이 아님
  let got = false, bare: number | null = null, w = s.replace(/전세\s*(자금\s*)?대출|버팀목(\s*대출)?/g, (x) => "▒".repeat(x.length)).replace(/대출(?=\s*(은|을|를)?\s*\d[\d.,\s억천만원]*\s*(정도|쯤)?\s*(을|를)?\s*(받|끼고|껴서))/g, (x) => (/집주인|임대인|등기/.test(s) ? x : "▒".repeat(x.length)));
  const rent = w.match(/월\s*세?\s*(는|은|가)?\s*(\d[\d,]*)\s*(만\s*원?)?(?!\s*(일|월|년|억|천|\d))/) ?? w.match(/(?:억|천|만|\d{3,5})\s*(에|\/)\s*(\d{2,3})\s*(만\s*원?)?(?!\s*(?:\d|억|천|년|일(?!\s*때)|월(?!세)|살|세(?!로)|평|㎡|층|분|개|명|형|타입|대(?!출)|%|프로|호|동|점|회|번))/);
  if (rent) { const at = rent.index! + rent[0].lastIndexOf(rent[2]) - (/^[에/]$/.test(rent[1] ?? "") ? 1 : 0), n = rent.index! + rent[0].length; h.rent = +rent[2].replace(/,/g, ""); got = true; const from = /^월/.test(rent[0]) ? rent.index! : at; w = w.slice(0, from) + " ".repeat(n - from) + w.slice(n); }
  const as = readMoney(w, { expect: "price" }).filter((a) => a.v >= 100), used = new Set<Amt>(), pr: Partial<Record<"pub" | "mk", number>> = {};
  let pe = 0, pk: "pub" | "mk" | null = null;
  for (const a of as) {
    // 금액 바로 앞말, 없으면 뒷말('3억 전세')
    const num = w.slice(a.s, a.e).search(/[\d일이삼사오육칠팔구십백천]/), at = a.s + Math.max(0, num), b = w.slice(pe, at), f = w.slice(at).replace(/^[\d.,일이삼사오육칠팔구십백천만억원\s]+/, "").slice(0, 10);
    let k: (typeof HK)[number][0] | null = null, e = -1;
    for (const [n, re] of HK) for (const m of b.matchAll(re)) if (m.index! > e) { e = m.index!; k = n; }
    if (!k) k = HK.find(([, re]) => new RegExp("^\\s*(짜리\\s*|은\\s*|는\\s*)?(" + re.source + ")", re.flags.replace("g", "")).test(f))?.[0] ?? null;
    if (!k && pk && /올해|지금|현재|최근|이번/.test(b)) k = pk; // '작년 공시가격 1억7천, 올해는 1억8천'
    pe = a.e;
    if (!k) continue;
    used.add(a); if (k === "my") continue;
    got = true;
    if (k === "pub" || k === "mk") { pr[k] = a.v; pk = k; h.kind = k; h.price = a.v; } else if (k === "sen") h.sen = a.v; else h.dep = a.v;
  }
  for (const a of as.filter((x) => !used.has(x))) {
    if (q === "sen") h.sen = a.v; else if (q === "dep" || (h.dep == null && q !== "price" && q !== "kind")) h.dep = a.v;
    else if (q === "price" || q === "kind" || h.price == null) { h.price = a.v; h.kind = null; bare = a.v; } else continue;
    got = true;
  }
  h.two = pr.pub != null && pr.mk != null ? [pr.pub, pr.mk] : got && (pr.pub != null || pr.mk != null || bare != null) ? null : h.two;
  // 근저당: 금액 → 모름 → 있음 → 없음
  if (h.sen !== was.sen || as.some((a) => used.has(a) && h.sen === a.v)) { h.has = false; if (/압류|가등기|경매/.test(w)) h.lien = true; } else {
    const x = w.match(new RegExp(`${SEN}[^,.]{0,14}`))?.[0] ?? null, y = q === "sen" ? w : x, set = (v: number | null, has: boolean) => { h.sen = v; h.has = has; got = true; };
    if (/압류|가등기|경매/.test(w)) { h.lien = true; got = true; }
    if (y != null && S_UNK.test(y)) set(-1, false);
    else if (y != null && (S_NO.test(y) || (q === "sen" && /^\s*(아니(요|오)?|아뇨|노|ㄴㄴ|0)[\s.!~]*$/.test(w)))) set(0, false);
    else if (y != null && S_YES.test(y) && (q === "sen" || !/있으면|있어도|있을\s*때/.test(y))) set(null, true); // '아니요 있어요'·'조금 있어요': 얼마인지 물음
    else if (q === "sen" && /^\s*(네|넵|넹|예|응|어|ㅇㅇ|맞아)(요)?(?=[\s.,!~]|$)/.test(w)) set(null, true);
  }
  // 수도권·지방. '수도권은 아니에요' = 지방
  const area = /비\s*수도권|수도권\s*(밖|외(?!곽))/.test(w) ? false : /수도권/.test(w) ? true : /지방(?!세|소득|법원)/.test(w) ? false : null, neg = w.match(/(비\s*수도권|수도권|지방)\s*(은|는|이|가|도)?\s*(아니|아녜|아님|아냐|말고)/);
  if (neg) { h.metro = neg[1] !== "수도권"; got = true; } else if (area != null) { h.metro = area; got = true; }
  else if (q === "metro") { if (/^\s*(네|넵|예|응|어|맞아|맞아요|맞습니다)(?=[\s.,!~]|$)/.test(s)) { h.metro = true; got = true; } else if (/^\s*(아니|아뇨)/.test(s)) { h.metro = false; got = true; } }
  if (h.price != null && !h.kind) { const x = s.replace(/(공시\s*(가격|가|지가)?|시세|KB\S*|매매가?|집값|실\s*거래\s*가?)\s*(은|는|이|가)?\s*(아니|말고|모르|몰라)\S*/gi, " "); if (/공시/.test(x)) { h.kind = "pub"; got = true; } else if (/시세|KB|케이비|매매|집값|실\s*거래/i.test(x)) { h.kind = "mk"; got = true; } }
  return { h, got, bare, idk: /몰라|모르|모름|글쎄/.test(s) };
}
/** 다음에 물을 것 */
export const hugNeed = (h: Hug): HugQ | null => (h.dep == null ? "dep" : h.metro == null ? "metro" : h.price == null ? "price" : !h.kind ? "kind" : h.sen == null ? "sen" : null);
const FINDP = { t: "공시가격 찾아보기", url: "https://www.realtyprice.kr" };
export function hugAsk(q: HugQ, h: Hug, idk = false): View {
  const b = (...x: string[]) => x.map((t) => ({ t, say: t }));
  if (q === "dep") return { t: "전세 보증금은 얼마예요?", btns: b("2억", "3억", "4억", "5억") };
  if (q === "metro") return { t: "집이 수도권에 있어요?", btns: b("수도권", "지방") };
  if (q === "kind") return { t: `${won(h.price!)}${josa(won(h.price!), "은", "는")} 공시가격이에요, 시세예요?`, btns: b("공시가격", "시세") };
  if (q === "price") return { t: idk ? "공시가격은 부동산공시가격 알리미에서 볼 수 있어요. 보고 나서 말해 주세요." : "공시가격이나 KB시세는 얼마예요?", btns: [FINDP, ...(idk ? [] : [{ t: "잘 몰라요", say: "잘 몰라요" }])] };
  return h.has ? { t: "근저당은 얼마예요? 등기부에 적힌 채권최고액이요.", btns: b("5천만 원", "1억", "2억", "잘 몰라요") } : { t: "등기부에 근저당 같은 빚이 있어요?", btns: b("없어요", "5천만 원", "1억", "잘 몰라요") };
}
export function hugAns(h: Hug, d: string): View {
  // 공시가격과 시세를 둘 다 말했으면 집값이 낮게 나오는 쪽으로
  const H = hugRule(d), kind = h.two ? (pubToPrice(h.two[0], d) <= h.two[1] ? "pub" : "mk") : h.kind, p0 = h.two ? h.two[kind === "pub" ? 0 : 1] : h.price!, price = kind === "pub" ? pubToPrice(p0, d) : p0, sen = h.sen != null && h.sen >= 0 ? h.sen : 0, x = hugCheck({ deposit: h.dep!, price, senior: sen, metro: h.metro!, rent: h.rent, d }), T = (ok: boolean) => (ok ? "맞음" : "안 맞음");
  // 근저당을 모르거나(-1) 압류 이야기가 있으면 '맞음'이라고 하지 않음. 안 맞는 것은 근저당이 없어도 안 맞음
  const cap = h.metro ? H.capMetro : H.capElse, unk = h.sen === -1, may = (ok: boolean) => (ok && unk ? "확인 필요" : T(ok));
  return {
    t: `${unk ? (h.has ? "근저당을 빼기 전 " : "근저당이 없으면 ") : ""}보증한도 ${man(Math.max(0, x.limit))} · 금액 조건 ${x.ok && (h.lien || (unk && h.has)) ? "확인 필요" : T(x.ok)}`,
    rows: [
      one("보증금+근저당", may(x.conds[0].ok), `${man(h.dep! + sen)}${unk ? "+근저당" : ""} · 최대 ${man(price * H.ltv)}(주택가격의 ${pct(H.ltv)})`), one("근저당", unk ? "확인 필요" : T(x.conds[1].ok), unk ? "있으면 그만큼 한도가 줄어요" : `${sen ? man(sen) : "없음"} · 최대 ${man(price * H.senior)}(주택가격의 ${pct(H.senior)})`),
      one("보증금 상한", T(x.conds[2].ok), `${h.rent ? `월세 넣어 ${man(x.conv)}` : man(h.dep!)} · ${h.metro ? "수도권" : "지방"} 최대 ${man(cap)}`),
    ],
    p: [h.lien ? "압류·가등기가 있으면 이 계산만으로는 알 수 없어요. HUG에 확인해 주세요." : "나머지 조건은 HUG 심사에서 봐요."], note: [`${[h.two ? `공시가격 ${man(h.two[0])} · 시세 ${man(h.two[1])}` : `${kind === "pub" ? "공시가격" : "시세"} ${man(p0)}`, h.rent ? `월세 ${h.rent.toLocaleString()}만 원` : ""].filter(Boolean).join(" · ")} 기준`, kind === "pub" ? `주택가격 ${man(price)}(공시가격 × ${pct(H.pubMul)})` : h.two ? `주택가격 ${man(price)}(시세)` : "", h.rent ? `월세는 연 ${x.rate}%로 환산` : ""].filter(Boolean).join(" · "),
    btns: [{ t: "계약 전 확인할 것", say: "전세 계약할 때 뭐 확인해야 해?" }, { t: "출처", url: SRC.hug.url }],
  };
}

// ── 전세 계약 확인 ──
export const isSteps = (s: string) => (/계약/.test(s) && !/갱신|재계약/.test(s) && /확인|체크|주의|조심|봐야|볼\s*(거|것|게)|할\s*일|뭐|뭘|무엇|순서|절차|준비|어떻게|방법|(하는|할)\s*법|하려면/.test(s) && !/매매\s*계약|계약금|청약|분양/.test(s))
  || (/전세|보증금/.test(s) && /(확인|피하|막|지키|예방하|안\s*당하)[가-힣]*\s*(방법|법(?![가-힣]))|(피하|막으|지키|예방하|안\s*당하)려면/.test(s)) || (/전세\s*사기|깡통\s*전세/.test(s) && !/뭐야|뜻|이란/.test(s)) || /^((전세|임대차)\s*계약(서)?\s*(은|는|때|시)?|계약)[\s?!.]*$/.test(s);
export function stepsAns(): View {
  const n = STEPS.reduce((a, g) => a + g.items.length, 0);
  // 단지 화면 글의 '위 계산기'는 대화에서는 아래 버튼
  const steps = STEPS.map((g) => ({ ...g, items: g.items.map((x) => ({ ...x, d: x.d.replace("위 계산기로 먼저 확인", "아래 버튼으로 먼저 확인") })) }));
  return { t: `전세 계약 때 확인할 ${n}가지예요`, steps, note: "누르면 설명과 출처가 나와요", btns: [{ t: "보증보험 금액 조건", say: "전세보증보험 돼?" }] };
}

/** 확인할 것 하나만 물음('등기부등본 어디서 떼?'·'전입신고 언제 해?'). 내용과 출처는 확인 목록(STEPS)과 같음 */
export function stepOne(s: string): View | null {
  if (/\d|근저당|확정\s*일자|뜻|뭐야/.test(s)) return null;
  const v = (t: string, p: string, url: string): View => ({ t, p: [p], btns: [{ t: "계약 전 확인할 것", say: "전세 계약할 때 뭐 확인해야 해?" }, { t: "출처", url }] });
  if (/등기부|등기사항|인터넷\s*등기소/.test(s)) return v("등기부등본은 대법원 인터넷등기소에서 누구나 볼 수 있어요", "갑구에서 소유자와 압류·가압류·가등기를, 을구에서 근저당 같은 빚을 확인해요.", STEPS[0].items[1].url);
  if (/전입\s*신고/.test(s)) return v("전입신고와 실제 입주를 마치면 다음 날부터 대항력이 생겨요", "대항력은 내가 사는 집에 대한 권리를 다른 사람에게 주장할 수 있는 힘이에요.", STEPS[2].items[0].url);
  return /납세\s*증명|체납/.test(s) ? v("계약할 때 집주인은 납세증명서를 보여 줘야 해요", "국세·지방세 납세증명서와 확정일자 부여일·차임·보증금 정보를 임차인에게 제시해야 해요(주택임대차보호법 제3조의7).", STEPS[0].items[2].url) : null;
}
/** 확정일자를 받는 방법을 묻는 말 */
export const isStamp = (s: string) => /확정\s*일자/.test(s) && /(받|신청|하)[가-힣]*\s*(법|방법|곳|데)|방법|어떻게|어디|언제|며칠|필요|꼭/.test(s);
export const stampAns = (): View => ({
  t: "확정일자는 계약서에 받아 두는 날짜예요", p: ["입주·전입신고까지 마치면 집이 경매로 넘어가도 후순위보다 먼저 보증금을 받아요. 계약서만 있으면 이사 전에도 받을 수 있어요.", "받는 곳은 앱에 자료가 없어요. 출처에서 확인해 주세요."],
  btns: [{ t: "계약 전 확인할 것", say: "전세 계약할 때 뭐 확인해야 해?" }, { t: "출처", url: STEPS[2].items[1].url }],
});

// ── 전세대출 ──
/** 전세대출을 묻는 말(이미 받은 대출이나 집 사는 이야기는 아님) */
export const isJLoan = (s: string) => /전세\s*(자금\s*)?대출|버팀목/.test(s) && !/(집|아파트)\s*(을\s*)?(사|살)|매매|살\s*수|갚|남았|남은|받았|받고\s*있|빼|끼|\d\s*(억|천|만)?\s*(원\s*)?(이|을)?\s*(있|받)/.test(s) && /한도|얼마|금리|이자|조건|자격|되|돼|될|받|나와|나오|가능|뭐|알려|계산|어떻게|신청|있|\?\s*$|(대출|버팀목)\s*$/.test(s);
export const jLoanAns = (): View => ({ t: "전세대출은 상품별 한도와 조건을 보여 드려요", btns: [{ t: "내 조건으로 계산", say: "전세대출 얼마까지 돼?" }, { t: "상품별 조건", say: "전세대출 종류 알려줘" }] });

// ── 규제지역 ──
export const REG_RE = /규제\s*지역|투기\s*과열|조정\s*대상|규제\s*(야|인가|임|인지|맞|에\s*(들어|포함))/;
/** 규제지역인지 묻는 말(규제지역의 대출·집값 계산을 묻는 말은 아님) */
export const isReg = (s: string) => REG_RE.test(s) && !/대출|한도|취득세|살\s*수|DSR|LTV|얼마\s*(까지|나와|필요|빌)/i.test(s);
/** 규제지역이 어디인지 묻는 말(보던 단지 이야기가 아님) */
export const regAll = (s: string) => /어디|어느|목록|전체|전부|현황|몇\s*곳|지정된/.test(s) && !/여기|거기|이\s*(단지|아파트|집|동네|지역|곳)/.test(s);
const ltvT = (d: string) => { const L = val("ltv", d); return `집값 대비 대출 한도(LTV)는 규제지역 ${pct(L.reg)}, 비규제지역 ${pct(L.base)}예요.`; };
/** 수원시 장안구·수원시 팔달구 → 수원시 장안·팔달구 */
export function guT(fs: string[]): string {
  const by = new Map<string, string[]>();
  for (const f of fs) { const [c, g] = f.split(" "), k = g ? c : ""; by.set(k, [...(by.get(k) ?? []), g ?? c]); }
  return [...by].map(([c, gs]) => (c ? `${c} ${gs.map((x, i) => (i < gs.length - 1 ? x.replace(/구$/, "") : x)).join("·")}` : gs.join(", "))).join(", ");
}
/** li: 말한 구·시(없으면 전체), rn: 말한 이름 */
export function regAns(li: number[] | null, rn: string, L: AskLeaf[], d: string): View {
  const leaf = (i: number) => L[i], on = (i: number) => leaf(i).reg === 1, since = (i: number) => regSince(leaf(i).s, leaf(i).f, d), nav = (i: number): View["btns"][number] => ({ t: `${leaf(i).f} 보기`, nav: "leaf", li: i });
  const from = (i: number) => { const x = since(i); return x ? `${ymd(x)}부터` : ""; };
  const src: View["btns"][number] = { t: "출처", url: SRC.reg.url }, p = [ltvT(d)];
  if (li && li.length === 1) {
    const i = li[0], n = leaf(i).f;
    return { t: on(i) ? `${n}${josa(n, "은", "는")} 규제지역이에요${from(i) ? `(${from(i)})` : ""}` : `${n}${josa(n, "은", "는")} 규제지역이 아니에요`, p, btns: [nav(i), src] };
  }
  const all = li ?? L.map((_x, i) => i), r = all.filter(on), city = (i: number) => (li && rn && leaf(i).f.startsWith(rn + " ") ? leaf(i).f.slice(rn.length + 1) : leaf(i).f);
  if (li && li.length <= 6) {
    const k = r.length === li.length ? "모두 규제지역이에요" : r.length ? "구마다 달라요" : "규제지역이 아니에요";
    return { t: `${rn}${josa(rn, "은", "는")} ${k}`, rows: li.map((i) => one(city(i), on(i) ? "규제지역" : "아님", on(i) ? from(i) : undefined)), p, btns: [src] };
  }
  if (!r.length) return { t: `${rn}에는 규제지역이 없어요`, p, btns: [src] };
  // 여러 시·도: 시·도와 시작일로 묶음
  const by = new Map<string, number[]>();
  for (const i of r) { const k = `${leaf(i).s}|${since(i) ?? ""}`; by.set(k, [...(by.get(k) ?? []), i]); }
  const g = [...by].sort((a, b) => r.findIndex((i) => leaf(i).s === a[0].split("|")[0]) - r.findIndex((i) => leaf(i).s === b[0].split("|")[0]) || (a[0] < b[0] ? -1 : 1)), sdN = (s: string) => L.filter((l) => l.s === s).length;
  const rows = g.map(([k, is]) => {
    const [s, x] = k.split("|"), rest = is.length > 12;
    return one(`${s} ${is.length}곳`, rest ? `${g.filter(([q]) => q.startsWith(s + "|")).length > 1 ? "그 밖의 구" : "모든 구"}` : guT(is.map((i) => leaf(i).f)), x ? `${ymd(x)}부터` : undefined);
  });
  const sds = [...new Set(r.map((i) => leaf(i).s))].map((s) => { const n = r.filter((i) => leaf(i).s === s).length; return n === sdN(s) ? `${s} 전체` : `${s} ${n}곳`; });
  return { t: li ? `${rn}${josa(rn, "은", "는")} ${r.length === li.length ? "모두 규제지역이에요" : `${r.length}곳이 규제지역이에요`}` : `규제지역은 ${sds.join("와 ").replace(/(\S)와 /, (_m, c) => `${c}${josa(c, "과", "와")} `)}이에요`, rows, p, btns: [src] };
}

// ── 용어 ──
/** [이름, 찾는 말, 뜻, 지금 값, 출처]. 뜻은 policy.ts·jeonse.ts에 있는 공식 출처로 확인한 것만 */
interface Term { n: string; re: RegExp; t: string; v?: (d: string) => string; url?: string; say?: [string, string] }
const TERMS: Term[] = [
  { n: "DSR", re: /DSR|디에스알|총부채\s*원리금/i, t: "1년 소득에서 모든 대출의 원리금을 갚는 돈이 차지하는 비율이에요.", v: (d) => `은행 대출은 ${pct(val("dsr", d))}까지예요(총대출 1억 원 초과일 때).`, url: SRC.dsr.url },
  { n: "스트레스 금리", re: /스트레스\s*(금리|DSR)?/i, t: "금리가 오를 때를 대비해 DSR을 계산할 때만 더하는 금리예요. 실제로 내는 이자는 그대로예요.", v: (d) => `지금은 변동금리 기준 수도권·규제지역 ${+stressAdd(true, "var", 30, d).toFixed(2)}%p, 지방 ${+stressAdd(false, "var", 30, d).toFixed(2)}%p를 더해요.`, url: SRC.stress.url },
  { n: "LTV", re: /LTV|엘티브이|담보\s*인정/i, t: "집값에서 대출이 차지하는 비율이에요.", v: (d) => { const L = val("ltv", d); return `지금 한도는 규제지역 ${pct(L.reg)}, 비규제지역 ${pct(L.base)}예요.`; }, url: SRC.ltv.url },
  { n: "전세가율", re: /전세가율/, t: "매매가에서 전세 보증금이 차지하는 비율이에요. 앱은 최근 1년 실거래 중위값으로 계산해요.", v: () => `HUG는 보증금이 시세의 ${pct(HUG_WARN)}를 넘는 집은 피하라고 안내해요.`, url: SRC.hugWarn.url },
  { n: "토지거래허가구역", re: /토지\s*거래\s*허가(\s*(구역|제|제도|지역))?|토허(\s*(구역|제|지역))?/, t: "집을 사기 전에 시·군·구청 허가를 먼저 받아야 하는 곳이에요.", v: () => "허가 없이 맺은 계약은 효력이 없고, 산 뒤 2년은 직접 살아야 해요.", url: SRC.per0.url, say: ["어디인지 보기", "토지거래허가구역 어디야?"] },
  { n: "급지", re: /급지/, t: "구·시를 집값 수준으로 나눈 5단계예요.", v: () => GRADE_SAY },
  { n: "근저당", re: /근저당(권)?/, t: "집주인 빚 가운데 전세 보증금보다 먼저 돌려받는 대표적인 선순위채권이에요. 등기부등본 을구에 적혀 있어요.", v: (d) => `HUG 보증은 이런 빚이 주택가격의 ${pct(hugRule(d).senior)} 이하일 때만 돼요.`, url: SRC.hug.url },
  { n: "선순위채권", re: /선순위(\s*채권)?/, t: "전세 보증금보다 먼저 돌려받는 빚이에요. 집주인의 근저당이 대표적이고 등기부등본 을구에 적혀 있어요.", v: (d) => `HUG 보증은 이 빚이 주택가격의 ${pct(hugRule(d).senior)} 이하일 때만 돼요.`, url: SRC.hug.url },
  { n: "확정일자", re: /확정\s*일자/, t: "임대차 계약서에 받아 두는 날짜예요. 입주·전입신고까지 마치면 집이 경매로 넘어가도 후순위보다 먼저 보증금을 받아요.", v: () => "계약서만 있으면 이사 전에도 받을 수 있어요.", url: STEPS[2].items[1].url },
  { n: "대항력", re: /대항력/, t: "내가 사는 집에 대한 권리를 다른 사람에게 주장할 수 있는 힘이에요.", v: () => "입주하고 전입신고를 마치면 다음 날부터 생겨요.", url: STEPS[2].items[1].url },
  { n: "1순위", re: /(1|일)\s*순위/, t: "청약에서 먼저 뽑는 자격이에요.", v: (d) => { const R = val("rank1", d); return `통장 가입이 수도권 ${per(R.cap.mo)}, 그 밖 ${per(R.loc.mo)}, 규제지역 ${per(R.hot.mo)} 이상이어야 해요.`; }, url: SRC.r27.url, say: ["1순위 조건", "1순위 조건 뭐야?"] },
  { n: "가점", re: /가점(제)?/, t: "무주택 기간, 부양가족 수, 청약통장 기간으로 매기는 청약 점수예요.", v: (d) => { const S = val("score", d); return `무주택 기간 ${S.home}점, 부양가족 ${S.dep}점, 통장 ${S.acct}점을 더해 ${S.total}점 만점이에요. 가점제는 이 점수로 뽑아요.`; }, url: SRC.byl1.url, say: ["내 가점 계산", "내 청약 가점 몇 점이야?"] },
  { n: "생애최초 특공", re: /생애\s*최초(\s*(특공|특별\s*공급))?(?!\s*(대출|디딤돌|취득세|LTV))/i, t: "세대원 모두 집을 가진 적이 없고, 소득세를 5년 이상 낸 사람이 넣는 특별공급이에요.", v: () => "소득·자산 기준도 있어요. 공고문에서 확인해 주세요.", url: SRC.r43.url, say: ["내 자격 보기", "생애최초 특공 돼?"] },
  { n: "특별공급", re: /특공|특별\s*공급/, t: "정해진 조건에 맞는 사람에게 따로 나눠 둔 물량이에요.", v: () => "앱에서는 신혼부부·생애최초·신생아·다자녀·노부모부양·청년 자격을 볼 수 있어요.", url: SRC.r35.url, say: ["내 자격 보기", "특공 뭐 돼?"] },
];
export const TERM_N = TERMS.map((x) => x.n);
const DEF = /(뭐|뭔|머)\s*(야|예요|에요|냐|니|임|죠|지|데|가요|지요|고)|무엇|뭔지|무슨\s*(뜻|말|의미|소리)|뜻|의미|(이)?란(?=\s|$|\?)|설명|(이|가)\s*뭐(?=\s*[?]?$)/;
/** 뜻을 묻는 말에서 남는 낱말(용어) */
const restOf = (s: string) => s.replace(/\(.*?\)/g, " ").split(/[\s,?!.~'"]+/).filter((w) => w && !new RegExp(`^(${DEF.source})`).test(w) && !/^(이|가|은|는|이란|란|이라는|라는|게|건|거|말|뜻|뜻이|뜻은|의미|의미가|용어|단어|대출|청약|전세|부동산|금리|채권|비율|쉽게|간단히|간단하게|자세히|도대체|정확히|정확한|에|대해|대해서|좀|알려줘|알려주세요|설명해줘|설명해주세요|설명|뭐|뭐야|뭐예요|뭔가요|뭔지|무슨|무엇|무엇인가요|야|요)$/.test(w) && !FILLER.test(w));
/** 급지는 '급지 기준'·'1급지가 어디야'도 뜻을 묻는 말로 봄(기준 = 뜻). '1급지 아파트 찾아줘'처럼 찾는 말은 아님 */
const GRADE_Q = /^\s*(이\s*앱(의|에서)?\s*)?([1-5]\s*)?급지(은|는|이|가|의)?\s*((나누는|정하는|나눈)\s*)?(기준|어디|어느\s*(구|동네|곳|지역))(은|는|이|가|을|를|야|예요|에요|인가요|인지|이야|죠|지)?\s*(뭐|뭔|무엇|어떻게|어디|알려|설명|있|[?？]|$)/;
/** 뜻을 묻는 말이면 그 답. 단지·지역 이름이 함께 있으면 null */
export function termAns(s: string, d: string): View | null {
  const x = TERMS.find((y) => y.re.test(s)), g = x?.n === "급지" && GRADE_Q.test(s);
  if (!x || !g && /조건|자격|기준|되려면|얼마|몇/.test(s) || (x.n === "가점" && /(^|\s)(내|제|나|저|우리)/.test(s))) return null;
  // 'LTV는?'처럼 용어만 말해도 뜻으로 봄(전세가율은 단지 이야기에서 값을 묻는 말이라 빼 둠)
  if (!g && !DEF.test(s) && !(x.n !== "전세가율" && s.replace(x.re, "").replace(/[?!.\s은는이가요]/g, "") === "")) return null;
  if (!g && restOf(s.replace(x.re, " ")).length) return null;
  const nm = x.n.replace(/[A-Z]+$/, (m) => ({ DSR: "알", LTV: "이" })[m] ?? m);
  return { t: `${x.n}${josa(nm, "은", "는")} ${x.t}`, p: x.v ? [x.v(d)] : [], btns: [...(x.say ? [{ t: x.say[0], say: x.say[1] }] : []), ...(x.url ? [{ t: "출처", url: x.url }] : [])] };
}
/** 앱에 뜻이 없는 청약·전세 용어만 물음 */
const NOT = /^(분양가상한제|추첨제|신혼희망타운|신혼특공|신생아특공|다자녀특공|노부모특공|청년특공|무순위|줍줍|예비당첨자?|전매|전매제한|청약|분양|공공분양|민영주택|국민주택|전세보증보험|보증보험|전세보증금반환보증|깡통전세|전월세전환율|전세사기|등기부|등기부등본|공시가격|예치금|본청약|사전청약|DTI|신?DTI|HUG|허그|LH|SH|재당첨제한|전세(자금)?대출|버팀목(대출)?|디딤돌(대출)?|보금자리론|행복주택|(국민|영구|공공|매입|민간|전세)?임대(주택)?|장기전세|청년안심주택|계약갱신(청구권|요구권)?|갱신청구권|(전월세)?(상한제|신고제)|임대차(3법|신고제?|신고|보호법)|임대차|세대주|세대원|무?주?택?세대구성원|청약통장|청약저축|묵시적갱신|임차권(등기(명령)?)?|전전세|반전세)(이|가|은|는|이란|란|을|를)?$/;
export const noTerm = (s: string) => { if (!DEF.test(s)) return false; const w = s.replace(new RegExp(DEF.source, "g"), " ").replace(/[?!.~\s]|(이|가)?\s*$/g, ""); return NOT.test(w.toUpperCase()); };
export const noTermAns = (): View => ({ t: "그 말의 뜻은 아직 준비하지 못했어요", p: [`${TERM_N.join(", ")}${josa(TERM_N[TERM_N.length - 1], "은", "는")} 풀어 드려요.`], btns: [{ t: "DSR이 뭐야?", say: "DSR이 뭐야?" }, { t: "1순위가 뭐야?", say: "1순위가 뭐야?" }] });
