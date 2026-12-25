// 목록 → 상세 화면 맨 위 '‹ 추천 목록' 같은 뒤로 막대: 어디로(이름) 몇 칸 돌아가나를 기록 칸 목록으로 정한다
// 기록 칸(NAV.L)과 넘기기·되살리기는 지도 코드(app.ts '뒤로·앞으로'), 막대 그리기는 Sheet.tsx. 점검: navBack.check.ts

/** 기록 한 칸에서 막대 계산에 쓰는 값. k: 시트 종류(null = 지도만), d: 화면 값(구·시 이름 t), ov: 떠날 때 열려 있던 AI 대화창·검색 목록 */
export interface NavEntry { k: string | null; d?: unknown; ov?: { t: "chat" | "srch" } | null }
export interface BackTo { t: string; n: number }

/** 목록 화면(여기서 상세로 들어감) → 막대에 쓰는 이름 */
export const NAV_LIST: Record<string, string> = {
  rank: "추천 목록", find: "찾기 결과", fav: "관심단지", aplList: "청약 목록", blog: "임장기", info: "안내", bud: "내 예산", cmp: "단지 비교", leaf: "구·시",
};
/** 탭 첫 화면(아래 탭으로 여는 곳): 막대 없음 */
export const NAV_ROOT: Record<string, 1> = { bud: 1, fav: 1, blog: 1, info: 1, adm: 1 };
/** 목록을 여는 목록: 내 예산 → 추천·찾기, 관심단지 → 비교. 이 짝일 때만 목록 화면에도 막대 */
export const NAV_UP: Record<string, string> = { rank: "bud", find: "bud", cmp: "fav" };

/** 돌아갈 칸의 이름(대화창·검색 목록이 열려 있던 칸이면 그것, 구·시는 '광명시'처럼 시·도 뺀 이름) */
export function navLab(p: NavEntry): string {
  if (p.ov) return p.ov.t === "chat" ? "AI 대화" : "검색 결과";
  const t = p.k === "leaf" && p.d && typeof p.d === "object" ? (p.d as { t?: unknown }).t : null;
  if (typeof t === "string" && t) return t.split(" ").slice(1).join(" ") || t;
  return (p.k && NAV_LIST[p.k]) || "";
}

/** at 칸에 그릴 화면(종류 k)의 뒤로 막대. L: 기록 칸들, at: 이 화면이 들어갈(또는 지금 있는) 칸 번호
 *  - 상세: 바로 앞 칸이 목록이거나 대화창·검색 목록을 적어 둔 칸이면 그곳. 상세에서 지도로 다른 상세를 연달아 열었으면
 *    그 상세들을 건너 처음 목록까지(n칸). 지도 칸(k=null)을 만나면 막대 없음
 *  - 목록: 바로 앞 칸이 이 목록을 여는 곳(NAV_UP)이거나 대화창·검색 목록일 때만(다른 탭·칩으로 옮겨 온 목록은 막대 없음)
 *  - 탭 첫 화면: 없음 */
export function backTo(L: readonly NavEntry[], at: number, k: string): BackTo | null {
  if (NAV_ROOT[k]) return null;
  for (let j = Math.min(at, L.length) - 1; j >= 0; j--) {
    const p = L[j], to = { t: navLab(p), n: at - j };
    if (NAV_LIST[k]) return p.ov || (p.k != null && NAV_UP[k] === p.k) ? to : null;
    if (p.ov || (p.k != null && NAV_LIST[p.k])) return to;
    if (p.k == null) return null;
  }
  return null;
}
