// 구·시 급지 기준(2026-12-27 운영자 기준)은 이 파일 한 곳에만: 서울 강남·서초·송파·용산구 = 1급지로 고정, 나머지 = 84㎡형 실거래 중위가로 2~5급지
// 급지 흐름 지도(1km 칸)는 같은 금액을 해마다 네 구 가격의 %로 바꿔 씀(research/grade_flow → input/flow, flow.ts)
// 점검: (web/) npx esbuild src/map/grade.check.ts --bundle --platform=node --log-level=warning | node
/** 1급지로 두는 구(시군구 코드): 강남 · 서초 · 송파 · 용산 */
export const TOP4: readonly string[] = ["11680", "11650", "11710", "11170"];
/** 화면에 쓰는 이름 */
export const TOP4_N = "강남·서초·송파·용산구";
/** 2 · 3 · 4급지가 시작하는 84㎡형 중위가(만원, 이상). 마지막 값 아래는 5급지 */
export const CUTS: readonly number[] = [120000, 90000, 60000];
/** 구·시 급지 1~5. 84㎡형 값이 없으면 0(거래 적음) */
export function gradeOf(code: string, p84: number | null | undefined): number {
  if (TOP4.includes(code)) return 1;
  if (p84 == null) return 0;
  const i = CUTS.findIndex((v) => p84 >= v);
  return i < 0 ? CUTS.length + 2 : i + 2;
}
const won = CUTS.map((v) => `${v / 10000}억`);
/** 화면에 쓰는 기준 한 줄 */
export const GRADE_RULE = `1급지 강남 3구·용산 · 나머지는 84㎡ 실거래가 ${won.join("·")} 기준`;
/** AI 용어 설명에 쓰는 기준 */
export const GRADE_SAY = `강남·서초·송파·용산구가 1급지예요. 나머지는 84㎡형 실거래 중위값이 ${won[0]} 원 이상이면 2급지, ${won[1]} 원 이상 3급지, ${won[2]} 원 이상 4급지, 그 아래는 5급지예요. 이 앱의 기준이고 공식 등급은 아니에요.`;
