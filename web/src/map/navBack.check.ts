// navBack.ts 자가 점검: 목록 → 상세 화면의 뒤로 막대(이름·칸 수)가 메뉴마다 맞는지
// 실행: (web/) npx esbuild src/map/navBack.check.ts --bundle --platform=node --log-level=warning | node
import { backTo, navLab, NAV_LIST, NAV_ROOT, type NavEntry } from "./navBack";
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`);
};
const E = (k: string | null, x: Partial<NavEntry> = {}): NavEntry => ({ k, ...x });
const MAP = E(null);
/** 기록 칸 L 다음(새 칸)에 k를 열 때 */
const next = (L: NavEntry[], k: string) => backTo(L, L.length, k);

// ── 목록 → 상세(한 칸)
eq("추천 → 단지('지도'·번호 고리)", next([MAP, E("rank")], "apt"), { t: "추천 목록", n: 1 });
eq("찾기 결과 → 단지", next([MAP, E("bud"), E("find")], "apt"), { t: "찾기 결과", n: 1 });
eq("관심단지 → 단지", next([MAP, E("fav")], "apt"), { t: "관심단지", n: 1 });
eq("청약 목록 → 공고", next([MAP, E("aplList")], "apl"), { t: "청약 목록", n: 1 });
eq("구·시 → 단지(이름은 시·도 뺌)", next([MAP, E("leaf", { d: { t: "경기 광명시" } })], "apt"), { t: "광명시", n: 1 });
eq("구·시 → 택지", next([MAP, E("leaf", { d: { t: "서울 강남구" } })], "town"), { t: "강남구", n: 1 });
eq("구·시 → 철도", next([MAP, E("leaf", { d: { t: "경기 수원시 팔달구" } })], "rail"), { t: "수원시 팔달구", n: 1 });
eq("임장기 → 단지(내 메모)", next([MAP, E("blog")], "apt"), { t: "임장기", n: 1 });
eq("안내 → 개선 제안", next([MAP, E("info")], "idea"), { t: "안내", n: 1 });
eq("단지 비교 → 단지(지도 표식)", next([MAP, E("fav"), E("cmp")], "apt"), { t: "단지 비교", n: 1 });

// ── 목록을 여는 목록(NAV_UP)
eq("내 예산 → 추천", next([MAP, E("bud")], "rank"), { t: "내 예산", n: 1 });
eq("내 예산 → 찾기", next([MAP, E("bud")], "find"), { t: "내 예산", n: 1 });
eq("관심단지 → 비교", next([MAP, E("fav")], "cmp"), { t: "관심단지", n: 1 });
eq("추천 → (청약 칩) 청약 목록: 막대 없음", next([MAP, E("rank")], "aplList"), null);
eq("관심단지 → (내 조건으로 찾기) 추천: 막대 없음", next([MAP, E("fav")], "rank"), null);
eq("지도 → 추천: 막대 없음", next([MAP], "rank"), null);

// ── 대화창·검색 목록(ov)
eq("지도+AI 대화 → 단지", next([E(null, { ov: { t: "chat" } })], "apt"), { t: "AI 대화", n: 1 });
eq("지도+AI 대화 → 자세히 조정(추천)", next([E(null, { ov: { t: "chat" } })], "rank"), { t: "AI 대화", n: 1 });
eq("지도+검색 → 단지", next([E(null, { ov: { t: "srch" } })], "apt"), { t: "검색 결과", n: 1 });
eq("지도+검색 → 구·시(목록이어도)", next([E(null, { ov: { t: "srch" } })], "leaf"), { t: "검색 결과", n: 1 });
eq("추천+검색 → 단지(검색 목록이 먼저)", next([MAP, E("rank", { ov: { t: "srch" } })], "apt"), { t: "검색 결과", n: 1 });
eq("단지+검색 → 같은 단지(새 칸)", next([MAP, E("apt", { ov: { t: "srch" } })], "apt"), { t: "검색 결과", n: 1 });

// ── 상세에서 상세로(지도 표식) → 처음 목록까지 건너뜀
eq("추천 → 단지 → 단지", next([MAP, E("rank"), E("apt")], "apt"), { t: "추천 목록", n: 2 });
eq("청약 목록 → 공고 → 단지 → 단지", next([MAP, E("aplList"), E("apl"), E("apt")], "apt"), { t: "청약 목록", n: 3 });
eq("지도 → 단지 → 단지: 막대 없음", next([MAP, E("apt")], "apt"), null);
eq("지도 → 단지: 막대 없음", next([MAP], "apt"), null);

// ── 탭 첫 화면·되살릴 때(at = 지금 칸)
for (const k of Object.keys(NAV_ROOT)) eq(`탭 첫 화면 ${k}: 막대 없음`, next([MAP, E("rank"), E("apt")], k), null);
eq("되살리기: 3칸째(단지) 기준", backTo([MAP, E("rank"), E("apt"), E("apt")], 2, "apt"), { t: "추천 목록", n: 1 });
eq("되살리기: 맨 앞 칸", backTo([MAP], 0, "apt"), null);
eq("이름표: 모든 목록에 이름", Object.keys(NAV_LIST).filter((k) => !navLab(E(k))), []);

console.log(`\n${n - bad}/${n} 통과`);
if (bad) throw new Error(`navBack 점검 실패 ${bad}건`);
