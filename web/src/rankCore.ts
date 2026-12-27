// 내 조건으로 찾기(RankSheet)와 AI로 찾기(채팅)가 같이 쓰는 부분: 앱스 스크립트 AI 부르기, 범위(지역·출퇴근 장소) 정리,
// 지도 코드(rankRun)로 단지 값 만들고 rank.ts로 거르기·점수, 지도에서 보기
import { call } from "./bridge";
import { FBON, fbPost } from "./feedback";
import { budMax, budSaved, type Bud } from "./map/budget";
import { safeOut } from "./map/money";
import { dropNames } from "./map/aptDlg";
import type { Ix } from "./map/aptName";
import type { Env } from "./map/dlg";
import { clientId } from "./map/visit";
import { PRI0, budLo, filter, rank, type Chip, type Opt, type Pri, type Ranked, type RRow, type Size } from "./map/rank";
import type { State } from "./map/state";
import type { Places } from "./map/ai";
import { eok } from "./map/util";

/** pk: 범위가 넓어 일부 구·시만 찾았을 때 — of 후보 곳 수, n 찾은 곳 수, by 가까운 순 기준(직장·장소 이름, ""면 지도 가운데), bud 예산 안 단지가 있는 곳만 골랐나, none 그런 곳이 없어 가까운 곳으로 찾음 */
export interface RunRes { rows: RRow[]; inView: boolean; area: string; cm: string; pk?: { of: number; n: number; by: string; bud: boolean; none: boolean } | null }
export type Res = RunRes | { err: string } | null;
/** 채팅에서 '자세히 조정'으로 넘기는 조건·우선순위 */
export interface RankPre { chips: Chip[]; pri: Pri; /** 대화에서 말한 돈(저장 안 한 내 예산). 없으면 저장한 내 예산 */ x?: Bud }

/** 말로 쓴 조건을 외부 AI로 보내는 하나뿐인 길(20초 넘으면 실패로). 글은 여기서 반드시 safeOut을 거치고, 집 조건 낱말만 나감. 금액이나 모르는 숫자가 남으면 보내지 않음(why: "hold").
 *  단지 이름도 여기서 뺌(dropNames): 이름 자료(지도 검색과 같은 파일)를 받은 뒤 거르고, 못 받으면 보내지 않음(why: "err"). 뺀 뒤 뜻 있는 말이 안 남아도 보내지 않음(why: "name"). 모든 AI 요청에 남용 막기용 무작위 번호 c(map/visit.ts clientId)를 붙임 —
 *  스크립트는 IP를 못 봐서 이 번호로 브라우저별 하루 상한을 셈 */
export async function askAi(text: string): Promise<{ ok: boolean; out?: unknown; why?: string }> {
  const q0 = safeOut(text), no = (why: string) => ({ ok: false, why });
  if (!q0) return no(/\d/.test(text) ? "hold" : "name"); // name: 단지 이름·내 이야기뿐이라 보낼 집 조건이 없음
  let late = false, k: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<{ ok: boolean; why: string }>((r) => { k = setTimeout(() => { late = true; r(no("err")); }, 20000); });
  const send = async () => {
    const ix = ((await call("aptIxLoad")) ? call("aptIx") : null) as Ix | null | undefined, P = call("rankPlaces") as Places | undefined;
    if (!ix || !P || late) return no("err");
    const q = safeOut(dropNames(q0, ix, { P, ix } as Env).t);
    if (!q) return no("name");
    if (!FBON) return no("off");
    const r = await fbPost({ t: "ai", k: "chips", q, c: clientId() });
    return r && r.ok ? { ok: true, out: r.out } : no((r && r.why) || "err");
  };
  try { return await Promise.race([send().catch(() => no("err")), t]); } finally { clearTimeout(k); }
}

/** 범위: 지역 칩의 구·시 번호, 출퇴근 칩의 장소. key가 바뀌면 단지 값을 다시 만듦 */
export function scopeOf(cs: Chip[], S: State | undefined, x?: Bud | null) {
  const lis = cs.flatMap((c) => (c.t === "region" ? c.li : []));
  const cmc = cs.find((c) => c.t === "cm") as Extract<Chip, { t: "cm" }> | undefined;
  const cmw = cmc?.n && cmc.lat != null ? { n: cmc.n, lat: cmc.lat, lng: cmc.lng! } : null;
  // 예산 조건은 내 예산을 저장했을 때만(지도 색칠과 상관없음). 면적·최대 집값이 바뀌면 찾을 구·시가 달라질 수 있어 key에 넣음
  const cmMin = cmc?.v ?? 0, bud = cs.some((c) => c.t === "bud") && (!!x || budSaved());
  const sz = (cs.find((c) => c.t === "size") as Extract<Chip, { t: "size" }> | undefined)?.v ?? S?.size;
  const bk = bud ? [budMax(false, false, x ?? S), budMax(true, false, x ?? S), budMax(false, true, x ?? S)].flatMap((v) => [v, budLo(v, cs)]).map((v) => Math.round(v * 1e4)) : 0;
  return { lis, cmw, cmMin, bud, sz, cmOn: !!cmw || !!S?.work, key: JSON.stringify([lis, cmw && [cmw.lat, cmw.lng], cmMin, bk, S?.work && [S.work.lat, S.work.lng], sz]) };
}
/** '예산 안' 칩 글(찾는 가격 범위): 고른 지역이 모두 같은 종류(규제·비규제·지방)면 그 최대 집값, 섞였으면 숫자 없이, 지역이 없으면 수도권 비규제 */
export const budTxt = (cs: Chip[], P: Places | null, x?: Bud): string => {
  const T = (m: number) => { const lo = budLo(m, cs); return lo > 0 ? `${eok(lo)}~${eok(m)}` : eok(m); };
  const ms = [...new Set(cs.flatMap((c) => (c.t === "region" ? c.li : [])).map((l) => { const r = P?.rj?.[l]; return T(budMax(!!r?.[0], !!r?.[1], x)); }))];
  return ms.length > 1 ? "예산 안" : `예산 안 ${ms[0] ?? T(budMax(false, false, x))}`;
};
/** 단지 값 만들기(지도 코드). x: 저장한 내 예산 대신 쓸 돈(AI 대화) */
export const runScope = (cs: Chip[], S: State | undefined, x?: Bud | null) => {
  const { lis, cmw, cmMin, bud, sz } = scopeOf(cs, S, x);
  return Promise.resolve(call("rankRun", { lis, cmw, cmMin, bud, sz, lo: (m: number) => budLo(m, cs), bm: x ? (r: boolean, j: boolean) => budMax(r, j, x) : undefined }) as Promise<Res>).catch(() => ({ err: "자료를 불러오지 못했어요" }));
};
/** 거르기·점수(rank.ts) — 내 예산·면적은 지금 앱 설정. 예산 판정(카드 점·'예산 안' 칩)은 내 예산을 저장했으면 지도 색칠과 상관없이 씀 */
export const rankWith = (rows: RRow[], cs: Chip[], pri: Pri, S: State, top?: number, x?: Bud | null): Ranked => rank(rows, optOf(cs, pri, S, top, x));
const optOf = (cs: Chip[], pri: Pri, S: State, top?: number, x?: Bud | null): Opt =>
  ({ chips: cs, pri, size: (S.size as Size) || "84", bm: x || budSaved() ? (r, j) => budMax(r, j, x ?? S) : null, cmOn: scopeOf(cs, S, x).cmOn, top });
/** 맞는 곳 수만(대안 세기) */
export const countWith = (rows: RRow[], cs: Chip[], S: State, x?: Bud | null): number => filter(rows, optOf(cs, PRI0, S, undefined, x)).length;

/** 목록의 '지도에서 보기': 단지 화면을 낮게, 찾은 면적(sz)의 칸으로 열고 지도에서 단지가 보이게 */
export const goMap = (r: RRow, sz: Size) => call("goApt", r.i, r.li, { map: true, sz });
/** 순위 단지를 지도에 번호 고리로 표시하고 모두 보이게 옮김(시트는 건드리지 않음). pad: [왼쪽 위, 오른쪽 아래] 여백 */
export function markFit(rows: RRow[], sz: Size, js?: boolean, pad?: [[number, number], [number, number]]) {
  call("rankMark", rows.map((r) => r.i), false, sz, js);
  const m = window.YN?.map;
  if (!m || !rows.length || !pad) return;
  m.fitBounds(rows.map((r) => [r.lat, r.lng]), { maxZoom: 15, paddingTopLeft: pad[0], paddingBottomRight: pad[1] });
}
