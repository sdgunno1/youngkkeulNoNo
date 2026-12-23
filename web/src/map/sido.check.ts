// sido.ts 자가 점검: 화면 표 = 자료 빌드 표(pipeline/sido.py), 지도 자료·규칙 값의 시·도 이름이 모두 표에 있는지
// 실행: (web/) npx esbuild src/map/sido.check.ts --bundle --platform=node --log-level=warning | node
import { SIDO, SIDO_OLD, SIDO_CITY, SIDO_OF, CAPITAL, SIDOS, SIDO_LABEL, sidoOf } from "./sido";
import { P } from "./policy";
declare const require: (m: string) => { readFileSync(p: string, e: string): string };
const fs = require("fs");
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`);
};
const sorted = (o: Record<string, string>) => Object.keys(o).sort().map((k) => [k, o[k]]);

// ── 자료 빌드 표(pipeline/sido.py NOW·OLD·CITY)와 같은지: 사전 글자를 그대로 읽음
const py = fs.readFileSync("../pipeline/sido.py", "utf8");
const pyDict = (name: string): Record<string, string> => {
  const m = new RegExp(`^${name} = \\{([\\s\\S]*?)\\}`, "m").exec(py);
  if (!m) return {};
  return Object.fromEntries([...m[1].matchAll(/"([^"]+)":\s*"([^"]+)"/g)].map((x) => [x[1], x[2]]));
};
const NOW = Object.fromEntries(SIDO.map(([s, f]) => [f, s]));
eq("지금 시·도 = sido.py NOW", sorted(NOW), sorted(pyDict("NOW")));
eq("옛 이름 = sido.py OLD", sorted(SIDO_OLD), sorted(pyDict("OLD")));
eq("'○○시' 줄임말 = sido.py CITY", sorted(SIDO_CITY), sorted(pyDict("CITY")));
eq("시·도 16곳·짧은 이름 겹침 없음", [SIDO.length, new Set(SIDO.map((x) => x[0])).size], [16, 16]);
eq("SIDO_OF 열쇠 47개(정식 16·짧은 16·옛 7·'○○시' 8)", Object.keys(SIDO_OF).length, 47);
eq("SIDO_OF 값은 모두 지금 짧은 이름", Object.values(SIDO_OF).every((v) => SIDO.some((x) => x[0] === v)), true);
eq("수도권", [...CAPITAL].sort(), ["경기", "서울", "인천"]);

// ── sidoOf
eq("정식 이름", ["서울특별시 강남구", "경상남도 진주시", "세종특별자치시 산울동", "전북특별자치도 전주시", "강원특별자치도 춘천시", "제주특별자치도 제주시"].map(sidoOf), ["서울", "경남", "세종", "전북", "강원", "제주"]);
eq("옛 이름", ["광주광역시 광산구", "전라남도 순천시", "광주", "전남", "강원도", "전라북도", "제주도"].map(sidoOf), ["전남광주", "전남광주", "전남광주", "전남광주", "강원", "전북", "제주"]);
eq("'○○시'는 그대로(예전 동작)", ["서울시", "광주시"].map(sidoOf), ["서울시", "광주시"]);
eq("짧은 이름은 그대로", SIDO.map((x) => sidoOf(x[0])), SIDO.map((x) => x[0]));
eq("사는 곳 목록 17개(옛 광주·전남 따로)·모두 공고 시·도로 맞춰짐", [SIDOS.length, SIDOS.map(sidoOf).every((s) => SIDO.some((x) => x[0] === s))], [17, true]);
eq("사는 곳 목록 이름표는 옛 광주·전남만", Object.keys(SIDO_LABEL).sort(), ["광주", "전남"]);

// ── 지도 자료(core.json)의 시·도 이름이 모두 표에 있음
const core = JSON.parse(fs.readFileSync("../docs/data/core.json", "utf8"));
const okName = (s: string) => SIDO.some((x) => x[0] === s);
const leafS = [...new Set((core.LEAF as { s: string }[]).map((l) => l.s))];
eq("LEAF 시·도 이름이 모두 지금 짧은 이름", leafS.filter((s) => !okName(s)), []);
eq("SIDOS(시·도 가격표) 이름이 모두 지금 짧은 이름", ((core.SIDOS || []) as { s: string }[]).map((o) => o.s).filter((s) => !okName(s)), []);

// ── 규칙 값(policy.ts)의 시·도 이름(옛 '광주'·'전남' 허용)
const okOld = (s: string) => okName(s) || s === "광주" || s === "전남";
const dep = P.deposit[P.deposit.length - 1].value, reg = P.region[P.region.length - 1].value, areas = P.reg[P.reg.length - 1].value.areas;
eq("예치금·광역권·규제지역 이름", [...dep.cityA, ...dep.cityB, ...dep.unsure, ...reg.groups.flat(), ...reg.excSgg.map((x) => x[1]), ...areas.map((x) => x[0])].filter((s) => !okOld(s)), []);

console.log(`\n${n - bad}/${n} 통과`);
if (bad) throw new Error(`sido 점검 실패 ${bad}건`);
