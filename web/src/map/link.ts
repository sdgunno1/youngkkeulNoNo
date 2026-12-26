// 주소 끝의 바로 열기 링크를 읽고(readLink) 단지 공유 주소를 만든다(aptLink). 여는 일은 app.ts linkGo, 점검은 link.check.ts
// - #go=gajeom|budget|ai|cost|jeonse  그 칸을 엶(cost·jeonse는 단지를 고른 뒤 그 단지 화면에서)
// - #apt=<단지 열쇠>                  그 단지(&go=cost|jeonse를 붙이면 그 칸이 보이게)
// - from=blog|share                   들어온 길. 방문 수에만 씀(visit.ts)
// 정해 둔 값이 아니면 없는 것으로 봄. 주소의 글자는 비교에만 쓰고 화면에 넣지 않음

const GO = ["gajeom", "budget", "ai", "cost", "jeonse"] as const;
const FROM = ["blog", "share"] as const;
export type Go = (typeof GO)[number];
export type From = (typeof FROM)[number];
export interface Link { go: Go | null; apt: string | null; from: From | null }

/** 이보다 긴 주소 끝은 읽지 않음(가장 긴 단지 열쇠 45자도 %로 적으면 400자쯤) */
const HASH_MAX = 1000;
/** 단지 열쇠: 구·시 코드|동|이름(자료 글자 그대로, app.ts loadLeaf의 key) */
const KEY = /^\d{5}\|[^|<>"]{1,40}\|[^|<>"]{1,80}$/;
const one = <T extends string>(xs: readonly T[], v: string | null): T | null => xs.find((x) => x === v) ?? null;

/** 바로 열기 링크가 아니면(빈 주소·#위도,경도,확대·#admin) null. 링크인데 모르는 값이면 그 값만 null(→ 지도) */
export function readLink(hash: string): Link | null {
  if (!/^#(go|apt|from)=/.test(hash)) return null;
  const q = new URLSearchParams(hash.length > HASH_MAX ? "" : hash.slice(1)), k = q.get("apt") ?? "";
  return { go: one(GO, q.get("go")), apt: KEY.test(k) ? k : null, from: one(FROM, q.get("from")) };
}

/** 공개 주소(공유 링크·미리보기 태그와 같은 주소) */
export const SITE = "https://sdgunno1.github.io/youngkkeulNoNo/";
/** 단지 공유 주소. 단지 열쇠와 들어온 길 표시만 들어감(내 예산 등 화면에 적은 값은 넣지 않음).
 *  괄호·작은따옴표도 %로 바꿔 대화 앱이 주소를 중간에서 끊지 않게 함 */
export const aptLink = (key: string): string =>
  `${SITE}#apt=${encodeURIComponent(key).replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())}&from=share`;
