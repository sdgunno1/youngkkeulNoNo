// 내 조건으로 찾기(RankSheet)와 AI로 찾기(채팅)가 같이 쓰는 부분: 앱스 스크립트 AI 부르기, 범위(지역·출퇴근 장소) 정리,
// 지도 코드(rankRun)로 단지 값 만들고 rank.ts로 거르기·점수, 지도에서 보기
import { call } from "./bridge";
import { FBON, fbPost } from "./feedback";
import { budMax, budSaved } from "./map/budget";
import { clientId } from "./map/visit";
import { rank, type Chip, type Pri, type Ranked, type RRow, type Size } from "./map/rank";
import type { State } from "./map/state";

/** pk: 범위가 넓어 일부 구·시만 찾았을 때 — of 후보 곳 수, n 찾은 곳 수, by 가까운 순 기준(직장·장소 이름, ""면 지도 가운데), bud 예산 안 단지가 있는 곳만 골랐나, none 그런 곳이 없어 가까운 곳으로 찾음 */
export interface RunRes { rows: RRow[]; inView: boolean; area: string; cm: string; pk?: { of: number; n: number; by: string; bud: boolean; none: boolean } | null }
export type Res = RunRes | { err: string } | null;
/** 채팅에서 '자세히 조정'으로 넘기는 조건·우선순위 */
export interface RankPre { chips: Chip[]; pri: Pri }

/** 앱스 스크립트 AI 길(20초 넘으면 실패로). 모든 AI 요청에 남용 막기용 무작위 번호 c(map/visit.ts clientId)를 붙임 —
 *  스크립트는 IP를 못 봐서 이 번호로 브라우저별 하루 상한을 셈 */
export function ai(body: Record<string, unknown>): Promise<{ ok: boolean; out?: unknown; why?: string }> {
  if (!FBON) return Promise.resolve({ ok: false, why: "off" });
  const t = new Promise<{ ok: boolean; why: string }>((r) => setTimeout(() => r({ ok: false, why: "err" }), 20000));
  return Promise.race([fbPost({ ...body, c: clientId() }).then((r) => (r && r.ok ? { ok: true, out: r.out } : { ok: false, why: (r && r.why) || "err" })).catch(() => ({ ok: false, why: "err" })), t]);
}

/** 범위: 지역 칩의 구·시 번호, 출퇴근 칩의 장소. key가 바뀌면 단지 값을 다시 만듦 */
export function scopeOf(cs: Chip[], S: State | undefined) {
  const lis = cs.flatMap((c) => (c.t === "region" ? c.li : []));
  const cmc = cs.find((c) => c.t === "cm") as Extract<Chip, { t: "cm" }> | undefined;
  const cmw = cmc?.n && cmc.lat != null ? { n: cmc.n, lat: cmc.lat, lng: cmc.lng! } : null;
  // 예산 조건은 내 예산을 저장했을 때만(지도 색칠과 상관없음). 면적·최대 집값이 바뀌면 찾을 구·시가 달라질 수 있어 key에 넣음
  const cmMin = cmc?.v ?? 0, bud = cs.some((c) => c.t === "bud") && budSaved();
  const sz = (cs.find((c) => c.t === "size") as Extract<Chip, { t: "size" }> | undefined)?.v ?? S?.size;
  const bk = bud ? [budMax(false), budMax(true), budMax(false, true)].map((v) => Math.round(v * 1e4)) : 0;
  return { lis, cmw, cmMin, bud, sz, cmOn: !!cmw || !!S?.work, key: JSON.stringify([lis, cmw && [cmw.lat, cmw.lng], cmMin, bk, S?.work && [S.work.lat, S.work.lng], sz]) };
}
/** 단지 값 만들기(지도 코드) */
export const runScope = (cs: Chip[], S: State | undefined) => {
  const { lis, cmw, cmMin, bud, sz } = scopeOf(cs, S);
  return Promise.resolve(call("rankRun", { lis, cmw, cmMin, bud, sz }) as Promise<Res>).catch(() => ({ err: "자료를 불러오지 못했어요" }));
};
/** 거르기·점수(rank.ts) — 내 예산·면적은 지금 앱 설정. 예산 판정(카드 점·'예산 안' 칩)은 내 예산을 저장했으면 지도 색칠과 상관없이 씀 */
export const rankWith = (rows: RRow[], cs: Chip[], pri: Pri, S: State, top?: number): Ranked =>
  rank(rows, { chips: cs, pri, size: (S.size as Size) || "84", bm: budSaved() ? (r, j) => budMax(r, j) : null, cmOn: scopeOf(cs, S).cmOn, top });

/** 목록의 '지도에서 보기': 단지 화면을 낮게 열고 지도에서 단지가 보이게 */
export const goMap = (r: RRow) => call("goApt", r.i, r.li, { map: true });
/** 순위 단지를 지도에 번호 고리로 표시하고 모두 보이게 옮김(시트는 건드리지 않음). pad: [왼쪽 위, 오른쪽 아래] 여백 */
export function markFit(rows: RRow[], pad?: [[number, number], [number, number]]) {
  call("rankMark", rows.map((r) => r.i), false);
  const m = window.YN?.map;
  if (!m || !rows.length || !pad) return;
  m.fitBounds(rows.map((r) => [r.lat, r.lng]), { maxZoom: 15, paddingTopLeft: pad[0], paddingBottomRight: pad[1] });
}
