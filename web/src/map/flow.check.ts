// flow.ts 자가 점검: 칸 꼭짓점 위경도(pyproj 기준값과 1mm 안), 정변환·칸 찾기, 급지 구간 경계, 자료(input/flow)와 급지·칸 수·나이테 경계가 같은지, 글자
// 실행: (web/) npx esbuild src/map/flow.check.ts --bundle --platform=node --log-level=warning | node
import {
  tierName, okIndex, okRegion, okRings, tmOf, tmInv, tmFwd, vtx, vxy, cxy, axial, ck, groupsIn, tierOf, tierRanges, TIER_COL, TIER_ORDER,
  winText, periodOf, disclaimer, tipLines, isTop, outline, ringsOf, ringsToDraw, vkXY, comma,
  type FlowIndex, type FlowRegion, type FlowRings,
} from "./flow";
import { CUTS } from "./grade";
declare const require: (m: string) => any;
const fs = require("fs");
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : ` (기대 ${JSON.stringify(want)})`}`);
};
const DIR = "../input/flow/";
const rd = (f: string) => JSON.parse(fs.readFileSync(DIR + f, "utf8"));

// ── 자료 목록 ──
const idx = rd("index.json") as FlowIndex;
eq("index.json 모양", okIndex(idx), true);
eq("격자: EPSG:5179·1km·원점", [idx.grid.crs, idx.grid.d, idx.grid.ox, idx.grid.oy], ["EPSG:5179", 1000, 1000000, 2000000]);
const tm = tmOf(idx.grid.proj4)!;
eq("proj4 읽기(EPSG:5179 = 38°N·127.5°E·0.9996·1,000,000/2,000,000·GRS80)", tm && [tm.lat0, tm.lon0, tm.k0, tm.x0, tm.y0, tm.a, +(1 / tm.f).toFixed(9)], [38, 127.5, 0.9996, 1000000, 2000000, 6378137, 298.257222101]);
eq("모르는 투영은 null", [tmOf("+proj=longlat +ellps=GRS80"), tmOf("+proj=tmerc +ellps=bessel")], [null, null]);
const inv = tmInv(tm), fwd = tmFwd(tm), G = idx.grid;

// ── 칸 꼭짓점: pyproj(Transformer EPSG:5179 → EPSG:4326)로 계산한 기준값(소수 10자리), 권역 8곳 + 중앙 자오선에서 먼 칸(울릉 130.9°E, 진도 126.2°E 등) ──
const REF: [string, number, number, [number, number][]][] = [
  ["cap", 9, -96, [[37.2472359247, 127.065890914], [37.2524400385, 127.065861057], [37.2550212855, 127.0602079143], [37.2523981576, 127.0545850279], [37.2471940517, 127.0546156603], [37.2446130657, 127.0602684036]]],  // 경기 수원시 영통동
  ["cap", -73, -35, [[37.7197796547, 126.4787992064], [37.7249826722, 126.4787277658], [37.7275348895, 126.47301894], [37.7248838291, 126.4673819791], [37.71968083, 126.467454213], [37.7171288728, 126.4731626145]]],  // 인천 강화군 창리
  ["gw", 212, -96, [[37.2335095975, 129.3544106655], [37.2387111401, 129.3545381231], [37.2414000476, 129.3489674592], [37.2388871318, 129.3432696755], [37.2336855564, 129.3431429913], [37.2309969295, 129.3487133174]]],  // 강원 삼척시 임원리
  ["cc", -37, -167, [[36.6861753672, 126.1568581547], [36.6913786897, 126.156767645], [36.693917078, 126.1511267945], [36.6912518966, 126.1455768655], [36.6860485981, 126.1456681287], [36.683510457, 126.1513085675]]],  // 충남 태안군 정죽리
  ["jb", 103, -272, [[35.8734071043, 127.1399754954], [35.8786124668, 127.1399519424], [35.8811984145, 127.134400882], [35.8785787509, 127.1288737461], [35.8733733948, 127.1288980238], [35.8707876959, 127.1344487127]]],  // 전북 전주시 송천동2가
  ["hn", 109, -459, [[34.4066679544, 126.1943512418], [34.4118733263, 126.1942703476], [34.4144178152, 126.1887904375], [34.4117567051, 126.1833917896], [34.4065513558, 126.1834733573], [34.4040070939, 126.1889528994]]],  // 전남 진도군 석교리
  ["dg", 330, -58, [[37.4954045556, 130.9102813814], [37.5005993596, 130.9105179079], [37.5033598578, 130.9049892327], [37.5009252567, 130.8992243296], [37.495730392, 130.8989885826], [37.4929701891, 130.9045169591]]],  // 경북 울릉군 저동리
  ["dn", 328, -303, [[35.6160334438, 129.4543286364], [35.6212360954, 129.4544552623], [35.6239268521, 129.4490002109], [35.6214146912, 129.4434188419], [35.6162120055, 129.4432929299], [35.6135215147, 129.4487476729]]],  // 울산 북구 정자동
  ["jj", 195, -578, [[33.4800794861, 126.4936338414], [33.4852861932, 126.4935736242], [33.4878457202, 126.4881621192], [33.4851983185, 126.4828111766], [33.4799916285, 126.4828720376], [33.4774323231, 126.4882831974]]],  // 제주 제주시 연동
  ["jj", 237, -583, [[33.443748007, 126.9190177329], [33.4489552821, 126.9189830157], [33.4515335915, 126.9135859505], [33.4489044007, 126.9082239375], [33.4436971357, 126.9082592975], [33.4411190513, 126.9136560277]]],  // 제주 서귀포시 고성리
];
const mErr = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 110950, (a[1] - b[1]) * 111320 * Math.cos(a[0] * Math.PI / 180));
let worst = 0;
for (const [reg, q, r, vs] of REF) {
  const e = Math.max(...vs.map((v, k) => { const [X, Y] = vtx(q, r, k), [x, y] = vxy(G, X, Y); return mErr(inv(x, y), v); }));
  worst = Math.max(worst, e);
  eq(`꼭짓점 6개 = pyproj (${reg} ${q},${r}, 최대 차이 1mm 미만)`, e < 0.001, true);
}
eq(`꼭짓점 ${REF.length * 6}개 최대 차이 ${worst.toFixed(4)}m < 1mm`, worst < 0.001, true);
// 정변환(위경도 → 미터): pyproj 값(소수 4자리)과 1mm 안
const FWD: [number, number, number, number][] = [[37.2472359247, 127.065890914, 961500.0, 1916572.8861], [37.8488281466, 127.7500644474, 1022000.0, 1983256.8422], [36.8259792958, 127.1579896026, 969500.0, 1869807.5143],
  [35.8734071043, 127.1399754954, 967500.0, 1764152.415], [34.9289202403, 127.6970862842, 1018000.0, 1659363.3412], [35.8612350323, 128.5854280613, 1098000.0, 1763286.3896], [35.5242869593, 129.3307979454, 1166000.0, 1726913.3227], [33.4800794861, 126.4936338414, 906500.0, 1499148.6415]];
eq("정변환 8점 = pyproj(1mm 안)", FWD.every(([la, lo, x, y]) => { const [a, b] = fwd(la, lo); return Math.abs(a - x) < 0.001 && Math.abs(b - y) < 0.001; }), true);
// 칸 찾기: 칸 가운데·가운데에서 꼭짓점 쪽 45% 점은 그 칸, 변 너머(가운데에서 이웃 쪽 55%)는 이웃 칸
let hitOk = 0, hitN = 0;
for (const [, q, r] of REF) {
  const [cx, cy] = cxy(G, q, r), [la, lo] = inv(cx, cy);
  const one = (x: number, y: number, want: [number, number]) => { hitN++; const [a, b] = inv(x, y), got = axial(G, ...fwd(a, b)); if (got[0] === want[0] && got[1] === want[1]) hitOk++; };
  one(cx, cy, [q, r]);
  for (let k = 0; k < 6; k++) { const [X, Y] = vtx(q, r, k), [vx, vy] = vxy(G, X, Y); one(cx + (vx - cx) * 0.45, cy + (vy - cy) * 0.45, [q, r]); }
  for (const [dq, dr] of [[1, 0], [0, 1], [-1, 1]]) { const [nx, ny] = cxy(G, q + dq, r + dr); one(cx + (nx - cx) * 0.55, cy + (ny - cy) * 0.55, [q + dq, r + dr]); }
  eq(`가운데 위경도 → 칸 (${q},${r})`, axial(G, ...fwd(la, lo)), [q, r]);
}
eq("칸 찾기(가운데·꼭짓점 쪽·이웃 쪽)", `${hitOk}/${hitN}`, `${hitN}/${hitN}`);

// ── 급지 구간(모든 해 같음, 그 해 강남·서초·송파·용산구 ㎡당 중위가의 %): 5급지 < 25 ≤ 4급지 < 37 ≤ 3급지 < 50 ≤ 2급지, 네 구 칸은 1급지 고정 ──
eq("구간 값(index.json)", idx.bins, [0.25, 0.37, 0.5, 0.8]);
const T = (s: number) => tierOf(s, idx.bins), refL = idx.ref[idx.ref.length - 1];
eq("경계: 0·24 → 5급지", [T(0), T(24)], [5, 5]);
eq("경계: 25·36 → 4급지", [T(25), T(36)], [4, 4]);
eq("경계: 37·49 → 3급지", [T(37), T(49)], [3, 3]);
eq("경계: 50·80·400 → 2급지(네 구 밖은 아무리 비싸도)", [T(50), T(80), T(400)], [2, 2, 2]);
eq("네 구 칸은 값과 상관없이 1급지", [tierOf(20, idx.bins, true), tierOf(120, idx.bins, true)], [1, 1]);
eq("고정한 구", idx.fix, ["서울 강남구", "서울 서초구", "서울 송파구", "서울 용산구"]);
eq("네 구 칸 가리기", ["서울 강남구 일원동", "서울 강동구 천호동", "경기 과천시 별양동", "부산 강서구 명지동"].map((s) => isTop(s, idx.fix)), [true, false, false, false]);
eq("기준값·고정한 구가 없는 옛 자료는 받지 않음", [okIndex({ ...idx, ref: undefined }), okIndex({ ...idx, fix: undefined })], [false, false]);
eq("마지막 해 2·3·4급지 시작 값(84.9㎡) = 구·시 급지 기준(12·9·6억)과 5% 안", [2, 1, 0].map((i, j) => Math.abs(idx.bins[i] * refL * 84.9 / CUTS[j] - 1) < 0.05), [true, true, true]);
eq("범례 구간 글자(마지막 해)", tierRanges(idx.bins, refL), [[2, "50% 이상", "12.2억 이상"], [3, "37~50%", "9.1~12.2억"], [4, "25~37%", "6.1~9.1억"], [5, "25% 미만", "6.1억 미만"]]);
eq("단계 이름·색", [tierName(1), tierName(5), TIER_ORDER.map((t) => TIER_COL[t]).length, new Set(TIER_COL.slice(1)).size, TIER_COL.length], ["1급지", "5급지", 5, 5, 6]);

// ── 자료와 대조: 모든 권역·해·칸에서 점수 → 급지가 자료의 g와 같고, 색 = 거래 minN건 이상, 해마다 칸 수 = index.json 요약 ──
const Y = idx.period.years.length, regs: Record<string, FlowRegion> = {};
let cells = 0, colored = 0, tierBad = 0, nBad = 0;
const cnt = [1, 2, 3, 4, 5].map(() => new Array(Y).fill(0) as number[]);
for (const g of idx.groups) {
  const D = rd(g.file);
  eq(`권역 파일 모양 ${g.id}`, okRegion(D, Y), true);
  regs[g.id] = D;
  cells += D.q.length;
  for (let k = 0; k < Y; k++) for (let i = 0; i < D.q.length; i++) {
    const gv = D.g[k].charCodeAt(i) - 48, s = D.s[k][i];
    if ((gv > 0) !== (D.n[k][i] >= idx.minN)) nBad++;
    if (!gv) continue;
    colored++;
    if (tierOf(s, idx.bins, isTop(D.labels[D.lab[i]], idx.fix)) !== gv) tierBad++;
    cnt[gv - 1][k]++;
  }
}
eq(`점수 → 급지 = 자료 g (색칠한 칸·해 ${comma(colored)}개)`, tierBad, 0);
eq(`색칠 = 거래 ${idx.minN}건 이상 (칸·해 ${comma(cells * Y)}개)`, nBad, 0);
const S = (idx as any).summary.all;
eq("해마다 1~5급지 칸 수 = index.json 요약", cnt.map((c, j) => c.every((v, k) => v === S[`g${j + 1}`][k])), [true, true, true, true, true]);
eq("1급지 칸은 모두 네 구", [...new Set(Object.values(regs).flatMap((D) => D.q.flatMap((_, i) => (D.g.some((g) => g[i] === "1") ? [D.labels[D.lab[i]].split(" ").slice(0, 2).join(" ")] : []))))].sort(), [...idx.fix].sort());
eq(`1급지 칸은 해마다 90~150개 사이(기준이 한 해만 튀지 않음, 지금 ${Math.min(...cnt[0])}~${Math.max(...cnt[0])})`, cnt[0].every((v) => v >= 90 && v <= 150), true);

// ── 나이테 경계: 화면 규칙(fillEnclosed + ringsOf)으로 다시 만든 2급지 이상 경계 = 나이테 JSON(전국, 해 5개: 덩어리·꼭짓점·구멍) ──
const ALL = new Map<number, [FlowRegion, number]>();
for (const id in regs) { const D = regs[id]; for (let i = 0; i < D.q.length; i++) ALL.set(ck(D.q[i], D.r[i]), [D, i]); }
eq("칸 열쇠 겹침 없음", ALL.size, cells);
const rings = idx.groups.map((g) => rd(g.rings) as FlowRings);
eq("나이테 파일 모양", rings.every(okRings), true);
idx.ringYears.forEach((y, ri) => {
  const k = idx.period.years.indexOf(y), set = new Set<number>();
  ALL.forEach(([D, i], key) => { if (D.g[k][i] === "1" || D.g[k][i] === "2") set.add(key); });
  const js = outline(set, (key) => { const o = ALL.get(key); return !!o && o[0].g[k][o[1]] !== "0"; });
  const jj = rings.flatMap((R) => R.rings[ri].t2);
  const nv = (cs: { r: unknown[][] }[]) => cs.reduce((a, c) => a + c.r.reduce((b, r) => b + r.length, 0), 0);
  const hs = (cs: { c: number; h: number[] }[]) => JSON.stringify(cs.map((c) => [c.c, c.h.slice().sort((a, b) => a - b)]).sort());
  eq(`${y}년 2급지 이상 경계 = 나이테 JSON(덩어리 ${jj.length}개)`, [js.length, nv(js), hs(js) === hs(jj)], [jj.length, nv(jj), true]);
});
eq("그릴 고리: 2칸 이하 덩어리·구멍 숨김", [ringsToDraw(2, ["a"], []), ringsToDraw(9, ["a", "b", "c"], [2, 3])], [[], ["a", "c"]]);
const one = ringsOf([ck(0, 0)]);
eq("칸 하나의 경계 = 꼭짓점 6개, 구멍 없음", [one.c, one.r.length, one.r[0].length, one.h], [1, 1, 6, []]);
const donut = ringsOf([[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([q, r]) => ck(q, r)));
eq("고리 모양 6칸 = 바깥 + 1칸 구멍", [donut.c, donut.r.length, donut.h], [6, 2, [1]]);
eq("꼭짓점 열쇠 되돌리기", vkXY(one.r[0][0]).every(Number.isInteger), true);

// ── 권역 고르기(화면 상자 [남,서,북,동]) ──
eq("서울 화면 → 수도권만", groupsIn(idx.groups, [37.40, 126.85, 37.65, 127.15]).map((g) => g.id), ["cap"]);
eq("부산 화면 → 부산·울산·경남만", groupsIn(idx.groups, [35.05, 128.95, 35.25, 129.20]).map((g) => g.id), ["dn"]);
eq("전국 화면 → 8곳", groupsIn(idx.groups, [33, 124, 39, 132]).length, 8);
eq("바다 → 없음", groupsIn(idx.groups, [30, 120, 31, 121]).length, 0);

// ── 글자 ──
const yi = (y: number) => idx.period.years.indexOf(y);
eq("거래 묶음: 2021년 = 2020–2022, 2006 = 2006–2007, 2026 = 2025–2026", [winText(idx.period.win[yi(2021)]), winText(idx.period.win[yi(2006)]), winText(idx.period.win[yi(2026)])], ["2020–2022 거래", "2006–2007 거래", "2025–2026 거래"]);
eq("자료 기간(index.json src에서)", periodOf(idx.src, idx.period.years), "2006-01~2026-11");
eq("자료 기간: 연-월이 없으면 해 처음~끝", periodOf("국토교통부", [2006, 2026]), "2006~2026");
eq("면책 글", disclaimer(periodOf(idx.src, idx.period.years)), "과거 실거래 기록(2006-01~2026-11, 국토교통부)만으로 그린 그림이며 공식 등급이 아닙니다.");
const cap = regs.cap, k21 = yi(2021);
const il = cap.q.map((_, i) => i).filter((i) => cap.labels[cap.lab[i]] === "서울 강남구 일원동" && cap.m[k21][i] === 2142)[0];
eq("말풍선 예(서울 강남구 일원동 2021)", il == null ? null : tipLines(cap.labels[cap.lab[il]], 2021, idx.period.win[k21], cap.g[k21].charCodeAt(il) - 48, cap.s[k21][il], cap.m[k21][il], cap.n[k21][il], idx.minN).join(" · "),
  `서울 강남구 일원동 부근 · 2021년(2020–2022 거래) · 1급지 · 강남 3구·용산 중위가의 122% · ㎡당 중위 2,142만원 · 거래 31건`);
eq("말풍선: 표본 적음 / 거래 없음", [tipLines("가", 2010, [2009, 2011], 0, 0, 0, 3, 5).slice(2), tipLines("가", 2010, [2009, 2011], 0, 0, 0, 0, 5).slice(2)], [["거래 3건 · 5건 미만이라 색칠 안 함"], ["이 기간 거래 없음"]]);
eq("쉼표", [comma(0), comma(999), comma(1234567)], ["0", "999", "1,234,567"]);

// ── 예전 기준 글자가 화면 코드에 남지 않음 ──
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e: any) => e.isDirectory() ? walk(`${d}/${e.name}`) : /\.(ts|tsx|css|html)$/.test(e.name) ? [`${d}/${e.name}`] : []);
eq("'1급지 상위'·'전국 중위가'·'순 5단계' 글자가 남은 곳(점검 파일 빼고)", walk("src").concat(["index.html"]).filter((f) => !f.endsWith(".check.ts") && /1급지 상위|전국 중위가|중위가 순 5단계/.test(fs.readFileSync(f, "utf8"))), []);

console.log(bad ? `실패 ${bad}건 / ${n}건` : `모두 통과 (${n}건)`);
if (bad) (globalThis as any).process?.exit(1);
