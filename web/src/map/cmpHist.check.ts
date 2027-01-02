// cmpHist.ts 자가 점검: 분기 계산, 옛 자료·최근 거래 잇기, 고를 수 있는 기간, 그림 자리, 자료(input/cmph)와 앱 최근 거래(docs/data/apt)가 겹치는 분기에서 같은지
// 실행: (web/) npx esbuild src/map/cmpHist.check.ts --bundle --platform=node --log-level=warning | node
import { qOf, qYear, qName, qFull, unpack, merge, spans, picks, geo, qAt, sameSize, type QP, type HistFile } from "./cmpHist";
import { band, med } from "./util";
declare const require: (m: string) => any;
const fs = require("fs");
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` (기대 ${JSON.stringify(want)})`}`);
};
eq("분기 번호", [qOf(2006, 1), qOf(2006, 3), qOf(2006, 4), qOf(2023, 12), qOf(2026, 11)], [0, 0, 1, 71, 83]);
eq("분기 이름", [qName(0), qName(71), qName(83), qYear(83)], ["2006년 1분기", "2023년 4분기", "2026년 4분기", 2026]);
eq("온전한 첫 분기: 12월 시작 → 다음 분기, 1월 시작 → 그 분기", [qFull(2023, 12), qFull(2024, 1), qFull(2024, 2)], [72, 72, 73]);
eq("파일 칸 풀기(0은 거래 없음)", [unpack([70, 1200, 0, 1300]), unpack(undefined)], [[[70, 120000], [72, 130000]], []]);
eq("잇기: 온전한 분기는 최근 거래, 일부 달만 있는 분기는 옛 자료", merge([[70, 1], [71, 2], [72, 3]], [[71, 9], [72, 8], [73, 7]], 72), [[70, 1], [71, 2], [72, 8], [73, 7]]);
eq("잇기: 옛 자료가 없으면 있는 거래로", merge([], [[71, 9], [73, 7]], 72), [[71, 9], [73, 7]]);
const L = (q: number): QP[] => [[q, 100], [83, 200]];
eq("기간: 가장 늦게 시작한 단지(2010년 1분기)부터가 전체", spans([L(0), L(16)], 83).map((x) => x / 4), [3, 4, 5, 6, 7, 8, 10, 12, 15, 16.75]);
eq("기간: 2018년 입주 단지가 끼면", spans([L(0), L(48)], 83).map((x) => x / 4), [3, 4, 5, 6, 7, 8, 8.75]);
eq("기간: 3년 안에 시작한 단지가 끼면 3년만", [spans([L(0), L(80)], 83), spans([[], []], 83)], [[12], [12]]);
eq("기간: 거래 없는 단지는 시작을 정하지 않음", spans([L(63), []], 83), [12, 16, 20]);
eq("단추", [picks(spans([L(0), L(16)], 83)), picks(spans([L(0), L(63)], 83)), picks([12])], [[[0, "3년"], [2, "5년"], [6, "10년"], [9, "전체"]], [[0, "3년"], [2, "전체"]], []]);
const g = geo([[[0, 10000], [71, 50000], [83, 90000]], [[72, 30000]]], 83, 12)!;
eq("그림: 3년이면 2023년 4분기부터, 그보다 옛 값은 뺌", [g.q0, g.q1, g.lines.map((l) => l.map((p) => p[2])), g.lo[1], g.hi[1]], [71, 83, [[71, 83], [72]], 30000, 90000]);
eq("그림: 양 끝 자리", [g.lines[0][0][0], g.lines[0][1][0], g.hi[0], g.lo[0]], [38, 332, 8, 122]);
eq("그림: 해 글자", [g.xl.map((x) => x[1]), geo([L(0)], 83, 83)!.xl.map((x) => x[1])], [["2024", "2025", "2026"], ["2006", "2010", "2014", "2018", "2022", "2026"].slice(0, geo([L(0)], 83, 83)!.xl.length)]);
eq("그림: 기간에 거래가 없으면 없음", geo([[[3, 1]]], 83, 12), null);
eq("자리 → 분기(밖이면 끝)", [qAt(g, 38), qAt(g, 332), qAt(g, 0), qAt(g, 999), qAt(g, 38 + 24.5 * 3)], [71, 83, 71, 83, 74]);

// ── 자료: 앱에 있는 구 파일마다 짝이 있고, 겹치는 분기(2024년 1분기~2026년 3분기)는 앱 최근 거래로 낸 값과 같음(백만원 반올림) ──
const A = "../docs/data/apt/", C = "../input/cmph/", codes = (fs.readdirSync(A) as string[]).map((f) => f.slice(0, 5)).sort();
eq("구 파일 짝", codes.filter((c) => !fs.existsSync(`${C}${c}.json`)), []);
const core = JSON.parse(fs.readFileSync("../docs/data/core.json", "utf8")).META ?? JSON.parse(fs.readFileSync("../docs/data/core.json", "utf8")).meta, T0 = Date.parse(core.t0 + "T00:00:00Z");
let same = 0, diff = 0, miss = 0, apts = 0, none = 0, shape = 0; const ex: string[] = [];
for (const c of codes) {
  const H = JSON.parse(fs.readFileSync(`${C}${c}.json`, "utf8")) as HistFile;
  for (const k in H) for (const b in H[k]) if (!["59", "84", "L", "etc"].includes(b) || H[k][b].length < 2 || !H[k][b].every((v) => Number.isInteger(v) && v >= 0) || H[k][b][1] === 0 || H[k][b][H[k][b].length - 1] === 0) shape++;
  for (const r of JSON.parse(fs.readFileSync(`${A}${c}.json`, "utf8"))) {
    apts++;
    const h = H[`${r[2]}|${r[1]}|${r[3]}`], by: Record<string, number[]> = {}, f = r[4];
    if (!h) { if (f.some((_: number, i: number) => i % 6 === 0 && !f[i + 4] && !f[i + 5])) none++; continue; }
    for (let i = 0; i < f.length; i += 6) { if (f[i + 4] || f[i + 5]) continue; const d = new Date(T0 + f[i] * 864e5), q = qOf(d.getUTCFullYear(), d.getUTCMonth() + 1); if (q >= 72 && q <= 82) (by[`${band(f[i + 1])}|${q}`] ??= []).push(f[i + 2]); }
    const old = new Map<string, number>(Object.keys(h).flatMap((b) => unpack(h[b]).map(([q, v]): [string, number] => [`${b}|${q}`, v])));
    for (const k in by) { const v = old.get(k); if (v == null) miss++; else if (Math.abs(v - med(by[k])!) <= 51) same++; else { diff++; if (ex.length < 3) ex.push(`${c} ${r[1]} ${k} ${v} ${med(by[k])}`); } }
  }
}
eq("옛 시세를 이어 보일 면적: 10㎡ 안이면 됨, 섞였거나 없으면 안 됨", [sameSize([84.9, 84.97]), sameSize([80, 90]), sameSize([39.9, 74.5]), sameSize([])], [true, true, false, false]);
eq(`자료 모양(단지 ${apts}곳)`, shape, 0);
eq(`겹치는 분기 ${same + diff + miss}개: 값이 다름·빠짐`, [diff, miss, ex], [0, 0, []]);
eq(`정상 거래가 있는데 옛 자료가 없는 단지 1% 미만(${none}곳)`, none / apts < 0.01, true);
console.log(bad ? `실패 ${bad}건 / ${n}건` : `모두 통과 (${n}건)`);
if (bad) (globalThis as any).process?.exit(1);
