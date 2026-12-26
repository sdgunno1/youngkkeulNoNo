// link.ts 자가 점검: 바로 열기 주소 읽기(정상·모르는 값·빈 값·긴 값·태그·좌표·#admin)와 단지 공유 주소
// 실행: (web/) npx esbuild src/map/link.check.ts --bundle --platform=node --log-level=warning | node
import { aptLink, readLink, SITE } from "./link";
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)?.slice(0, 160)}${ok ? "" : ` (기대 ${JSON.stringify(want)?.slice(0, 160)})`}`);
};
const L = (go: string | null, apt: string | null = null, from: string | null = null) => ({ go, apt, from });
const NONE = L(null), K = "41210|철산동|철산한신";

// ── 링크가 아닌 주소: 예전 그대로(손대지 않음)
for (const h of ["", "#", "#admin", "#37.5012,127.0396,15", "#37.5012,127.0396,15,dev", "#go", "#gogo=ai", "#x=1&go=ai", "go=ai"]) eq(`링크 아님 ${h || "(빈 주소)"}`, readLink(h), null);

// ── 칸 바로 열기
for (const g of ["gajeom", "budget", "ai", "cost", "jeonse"]) {
  eq(`#go=${g}`, readLink(`#go=${g}`), L(g));
  eq(`#go=${g}&from=blog`, readLink(`#go=${g}&from=blog`), L(g, null, "blog"));
}
eq("순서가 바뀌어도", readLink("#from=blog&go=ai"), L("ai", null, "blog"));
eq("지도만 + 블로그", readLink("#from=blog"), L(null, null, "blog"));

// ── 단지
eq("단지(한글 그대로)", readLink(`#apt=${K}`), L(null, K));
eq("단지(% 글자)", readLink(`#apt=${encodeURIComponent(K)}&from=share`), L(null, K, "share"));
eq("단지 + 필요한 돈", readLink(`#apt=${encodeURIComponent(K)}&go=cost&from=blog`), L("cost", K, "blog"));
eq("단지 + 전세 위험(순서 바뀜)", readLink(`#go=jeonse&apt=${encodeURIComponent(K)}`), L("jeonse", K));

// ── 모르는 값·빈 값·긴 값·태그·따옴표
for (const h of ["#go=", "#go=xyz", "#go=GAJEOM", "#go=ai%20", "#go=constructor", "#go=__proto__", "#go=<img src=x onerror=alert(1)>", "#apt=", "#from=", "#from=naver", "#from=BLOG", "#from=<script>",
  "#apt=철산한신", "#apt=4121|철산동|철산한신", "#apt=41210|철산동", "#apt=41210|철산동|철산|한신", "#apt=41210||철산한신", "#apt=<img src=x onerror=alert(1)>", "#apt=41210|철산동|<b>x</b>", "#apt=41210|철산동|\"x", "#apt=%E0%A4%A"])
  eq(`모르는 값 ${h}`, readLink(h), NONE);
eq("모르는 칸 + 블로그: 지도 + 방문만", readLink("#go=xyz&from=blog"), L(null, null, "blog"));
eq("모르는 길: 칸은 엶", readLink("#go=ai&from=naver"), L("ai"));
eq("주소 뒤에 글이 붙음: 단지는 엶", readLink(`#apt=${encodeURIComponent(K)}&from=share입니다`), L(null, K));
eq("같은 칸이 두 번: 앞의 것", readLink("#go=ai&go=budget"), L("ai"));
eq("아주 긴 주소", readLink("#go=ai&x=" + "a".repeat(5000)), NONE);
eq("아주 긴 단지 이름", readLink("#apt=41210|철산동|" + "가".repeat(81)), NONE);
eq("작은따옴표가 든 진짜 이름", readLink("#apt=31140|신정동|대공원I'PARK(1단지)"), L(null, "31140|신정동|대공원I'PARK(1단지)"));

// ── 단지 공유 주소: 단지 열쇠 + from=share만, 다시 읽으면 같은 열쇠
eq("공유 주소", aptLink(K), "https://sdgunno1.github.io/youngkkeulNoNo/#apt=41210%7C%EC%B2%A0%EC%82%B0%EB%8F%99%7C%EC%B2%A0%EC%82%B0%ED%95%9C%EC%8B%A0&from=share");
for (const k of [K, "31140|신정동|대공원I'PARK(1단지)", "41210|철산동|철산역롯데캐슬&amp;SKVIEW클래스티지", "41480|아동동|무궁화APT&lt;1동,2동&gt;", "48250|무계동|장유the#", "12760|화순읍 훈리|SUN&amp;MOON공동주택",
  "52111|평화동1가|전주평화근로복지,주공임대아파트(평화주공1단지,평화주공3단지)", "11110|가동|A+B 50% ~!*愛"]) {
  const u = aptLink(k), q = new URLSearchParams(new URL(u).hash.slice(1));
  eq(`다시 읽기 ${k}`, readLink(new URL(u).hash), L(null, k, "share"));
  eq(`  들어간 값은 둘뿐`, [u.startsWith(SITE + "#"), [...q.keys()], /^[\x21-\x7e]+$/.test(u), /['()<>"*]/.test(u)], [true, ["apt", "from"], true, false]);
}

console.log(`\n${n - bad}/${n} 통과`);
if (bad) throw new Error(`link 점검 실패 ${bad}건`);
