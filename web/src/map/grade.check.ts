// grade.ts 자가 점검: 네 구는 1급지로 고정, 나머지는 금액 경계대로. 지금 자료(docs/data/core.json)로 구·시마다 급지와 곳 수도 보여 줌
// 실행: (web/) npx esbuild src/map/grade.check.ts --bundle --platform=node --log-level=warning | node
import { TOP4, CUTS, GRADE_RULE, GRADE_SAY, gradeOf } from "./grade";
declare const require: (m: string) => any;
const fs = require("fs");
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` (기대 ${JSON.stringify(want)})`}`);
};
eq("네 구는 값과 상관없이 1급지", TOP4.map((c) => [gradeOf(c, 1), gradeOf(c, null)]), [[1, 1], [1, 1], [1, 1], [1, 1]]);
eq("경계: 12억 이상 2급지, 바로 아래 3급지", [gradeOf("41290", 239000), gradeOf("x", 120000), gradeOf("x", 119999)], [2, 2, 3]);
eq("경계: 9억·6억", [gradeOf("x", 90000), gradeOf("x", 89999), gradeOf("x", 60000), gradeOf("x", 59999), gradeOf("x", 0)], [3, 4, 4, 5, 5]);
eq("84㎡형 값이 없으면 0", [gradeOf("x", null), gradeOf("x", undefined)], [0, 0]);
eq("기준 글자", GRADE_RULE, "1급지 강남 3구·용산 · 나머지는 84㎡ 실거래가 12억·9억·6억 기준");
eq("AI 설명에 기준 금액이 모두 있음", ["강남·서초·송파·용산구가 1급지", "12억 원 이상이면 2급지", "9억 원 이상 3급지", "6억 원 이상 4급지", "공식 등급은 아니에요"].map((s) => GRADE_SAY.includes(s)), [true, true, true, true, true]);
// 지금 자료
const L = JSON.parse(fs.readFileSync("../docs/data/core.json", "utf8")).LEAF as { c: string; s: string; n: string; med: Record<string, number | null> }[];
const by: string[][] = [[], [], [], [], [], []];
for (const l of L) by[gradeOf(l.c, l.med["84"])].push(`${l.s} ${l.n}`);
eq("1급지 = 서울 강남·서초·송파·용산구 네 곳", by[1].slice().sort(), ["서울 강남구", "서울 서초구", "서울 송파구", "서울 용산구"]);
eq("값이 있는 곳은 모두 1~5급지", L.filter((l) => l.med["84"] != null).every((l) => gradeOf(l.c, l.med["84"]) > 0), true);
eq("2급지 가운데 가장 싼 곳도 3급지 가장 비싼 곳보다 비쌈", (() => { const v = (g: number) => L.filter((l) => gradeOf(l.c, l.med["84"]) === g).map((l) => l.med["84"] as number); return [2, 3, 4].every((g) => !v(g).length || !v(g + 1).length || Math.min(...v(g)) > Math.max(...v(g + 1))); })(), true);
console.log(`참고: 1~5급지 ${by.slice(1).map((a) => a.length).join(" · ")}곳, 값 없음 ${by[0].length}곳 / 2급지 ${by[2].join(", ")} / 3급지 ${by[3].join(", ")}`);
console.log(bad ? `실패 ${bad}건 / ${n}건` : `모두 통과 (${n}건)`);
if (bad) (globalThis as any).process?.exit(1);
