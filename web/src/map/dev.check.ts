// AI 대화의 GTX·개발계획 문답 자가 점검. 정답은 docs/data/core.json에서 여기서 따로 계산(devDlg.ts의 함수를 쓰지 않음). 자료가 바뀌면 정답도 따라 바뀜
// 실행: (web/) npx esbuild src/map/dev.check.ts --bundle --platform=node --log-level=warning | node
import { aptDevView, nearDevOf, type DevData } from "./devDlg";
import type { Dlg, Env, Out } from "./dlg";
declare const require: (m: string) => { readFileSync: (f: string, e: string) => string };
declare const process: { exitCode?: number };
(globalThis as { localStorage?: unknown }).localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
/* eslint-disable @typescript-eslint/no-explicit-any */
const rd = (f: string): any => JSON.parse(require("fs").readFileSync("../docs/data/" + f, "utf-8"));
const C = rd("core.json"), TR = C.TRANSIT;
let bad = 0, n = 0;
const ok = (name: string, c: boolean, got = "") => { n++; if (!c) { bad++; console.log(`FAIL ${name}${got ? `\n     ${got.slice(0, 300)}` : ""}`); } };

// ── 따로 계산한 정답 ──
const rail = (x: string) => C.RAIL.find((r: any) => r.n === x), town = (x: string) => C.TOWN.find((t: any) => t.n === x), leaf = (s: string, f: string) => C.LEAF.findIndex((l: any) => l.s === s && l.f === f);
/** 구면 코사인 거리(앱은 하버사인) */
const dist = (a: number, b: number, c: number, d: number) => { const r = Math.PI / 180, v = Math.sin(a * r) * Math.sin(c * r) + Math.cos(a * r) * Math.cos(c * r) * Math.cos((d - b) * r); return 6371 * Math.acos(Math.min(1, v)); };
const near = (la: number, lo: number, lim = 5) => ({
  rail: C.RAIL.filter((r: any) => r.lines.some((l: any) => l.some((p: any) => dist(la, lo, p[0], p[1]) <= lim))).map((r: any) => r.n) as string[],
  town: C.TOWN.filter((t: any) => dist(la, lo, t.lat, t.lng) <= lim).map((t: any) => t.n) as string[],
});
/** 감은 수로 안팎 판정(앱은 홀짝) */
const inside = (la: number, lo: number, l: any) => l.poly.some((r: any) => { let a = 0; for (let i = 0; i < r.length; i++) { const [y0, x0] = r[i], [y1, x1] = r[(i + 1) % r.length]; let d = Math.atan2(y1 - la, x1 - lo) - Math.atan2(y0 - la, x0 - lo); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; a += d; } return Math.abs(a) > Math.PI; });
/** 노선 점이 분명히 안에 든 구·시(경계는 빼고 셋 이상) */
const passes = (r: any, li: number) => r.lines.flat().filter((p: any) => inside(p[0], p[1], C.LEAF[li])).length;

const P: any = { lv: C.LEAF.map((l: any, i: number) => [i, l.s, l.n, l.f]), rj: C.LEAF.map((l: any) => [l.reg > 0, !(l.m ?? 1), l.napt || 0]), st: TR.stations.map((s: any) => [s[0], s[1], s[2]]), jb: C.JOBS.map((j: any) => [j[0], j[5], j[6]]) };
const dev: DevData = { rail: C.RAIL, rstn: C.RSTN, plan5: C.PLAN5, town: C.TOWN, leaf: C.LEAF, run: TR.lines.map((l: any, i: number) => ({ n: l.n, st: TR.stations.filter((_: any, k: number) => (TR.sl[k] ?? []).includes(i)) })), built: C.meta.built, gosi: C.meta.town?.gosi ?? "" };

Promise.all([import("./dlg"), import("./aptName"), import("./state")]).then(([D, N, { BUD0 }]) => {
  const ix = N.makeIx(rd("search.json"), P.lv);
  const E: Env = { P, saved: false, bud: { ...BUD0 } as any, work: null, ix, dev, ask: { d: "2026-12-26", A: rd("apply.json"), me: null, hm: null, dual: null, apl: null } };
  const flat = (o: Out): string => (o.k === "ask" ? [o.v.t, ...(o.v.info ?? []), ...(o.v.rows ?? []).map((r) => `${r.t}: ${r.c.map((c) => `${c.v} ${c.s ?? ""}`).join(" ")}`), ...(o.v.p ?? []), o.v.note ?? "", "«" + o.v.btns.map((x) => x.t).join("/") + "»"].join("\n") : o.k === "dev" ? `[근처] ${o.a.n} ${o.w}` : o.k === "find" ? "[찾기] " + (o.info ?? []).join(";") : o.k === "txt" ? "[글] " + o.t : `[${o.k}]`);
  const say = (ts: string[], e: Env = E) => { let s: { d: Dlg; out: Out } = { d: D.DLG0, out: { k: "reset" } }; for (const t of ts) s = D.step(s.d, t, e); return { ...s, x: flat(s.out) }; };
  const has = (ts: string | string[], want: (string | RegExp)[], no: (string | RegExp)[] = []) => { const q = Array.isArray(ts) ? ts : [ts], x = say(q).x, m = want.filter((w) => (typeof w === "string" ? !x.includes(w) : !w.test(x))), y = no.filter((w) => (typeof w === "string" ? x.includes(w) : w.test(x))); ok(`${q.join(" → ")}${m.length ? ` 없음 ${m.join(" , ")}` : ""}${y.length ? ` 있으면 안 됨 ${y.join(" , ")}` : ""}`, !m.length && !y.length, x); };
  const isDev = (x: Out) => x.k === "dev" || (x.k === "ask" && /개발계획|철도|노선|5차|지구|신도시|개통|구간|지나|역이에요|단계|준공|계획/.test(flat(x)));

  // 1) 노선마다: 개통 목표·상태·역이 자료와 같음
  const NM: Record<string, string> = { "서울 지하철 7호선": "7호선 연장", "9호선": "9호선 연장", "우이신설 연장선": "우이신설선 연장", 서해선: "서해선 연장", 동해선: "동해선 연장", 신분당선: "신분당선 연장", 경강선: "월판선", 중앙본선: "중앙본선 공사", 장항선: "장항선 공사", 평택선: "평택선 공사", 호남고속선: "호남고속선 공사" };
  for (const r of C.RAIL) {
    const q = NM[r.n] ?? r.n, x = say([`${q} 언제 개통해?`]).x, st = C.RSTN.filter((s: any) => s[3] === r.n).map((s: any) => s[0]);
    ok(`${q} 개통 목표`, x.includes(r.open ?? "앱 자료에 없어요") && x.includes(r.short), x); ok(`${q} 상태`, x.includes(r.st), x);
    if (!r.open) ok(`${q}: 없는 연도를 만들지 않음`, !/20[2-9]\d\s*(년|목표|예정|말)/.test(x.split("\n").filter((l) => l.startsWith(r.short) || !/목표|사업기간/.test(l)).slice(0, 1).join()), x);
    const y = say([`${q} 연장 구간 역 어디야?`]).x; if (st.length) ok(`${q} 역`, st.every((s: string) => y.includes(s)), y);
  }
  // 2) GTX와 이어 말하기
  has("GTX 어디 지나가?", ["GTX-A", "GTX-B", "GTX-C", rail("GTX-B").open, rail("GTX-C").open, "노선별 역 보기", "지도에서 보기"]);
  has(["GTX-B 언제 개통해?", "그럼 C는?"], ["GTX-C", "공식 공지", rail("GTX-C").open], [rail("GTX-B").open]);
  has(["GTX-B 언제 개통해?", "그럼 C는?", "역 어디 있어?"], [/GTX-C 역이에요/, ...C.RSTN.filter((s: any) => s[3] === "GTX-C").map((s: any) => s[0])]);
  has("GTX 뚫리면 오를까?", ["전망은 답하지 않아요", rail("GTX-B").open], [/오를 (수|것)|상승/]);
  has("신안산선 때문에 광명 집값 오를까?", ["전망은 답하지 않아요", rail("신안산선").open]);
  has("GTX-D 언제 개통해?", ["GTX-D", "자료에 없어요"], [/20\d\d(?!\.12\.26)/]);
  has("강북횡단선 언제 개통해?", ["강북횡단선", "자료에 없어요"]);
  has("서부권 광역급행철도 확정됐어?", ["서부권 광역급행철도", "자료에 없어요"], ["GTX-A"]);
  has("8호선 별내선 개통했어?", ["지금 별내역까지 다녀요"]);
  has(["구리 개발계획", "광명에 새로 생기는 노선 있어?"], ["철도 계획이에요", "신안산선"], ["공공주택지구"]);
  has(["구리 개발계획", "광명 신도시 있어?"], ["택지 계획이에요"], ["신안산선"]);
  // 3) 택지마다: 이름을 그대로 말하면 세대수·준공예정이 자료와 같음
  const cnt = new Map<string, number>(); C.TOWN.forEach((t: any) => cnt.set(t.n, (cnt.get(t.n) ?? 0) + 1));
  let tOk = 0, tAll = 0; const tBad: string[] = [];
  for (const t of C.TOWN.filter((y: any) => /공공주택지구$/.test(y.n) && cnt.get(y.n) === 1)) {
    const x = say([`${t.n} 몇 세대야?`]).x, end = t.dates.find((d: any) => d[0] === "준공예정")[1]; tAll++;
    if (x.includes(t.n.replace(/ ?공공주택지구$/, "")) && x.includes(t.hh ? `${t.hh.toLocaleString()}호` : "세대수는 앱 자료에 없어요") && (!end || x.includes(end) || /어느 지구/.test(x))) tOk++; else tBad.push(`${t.n}: ${x.split("\n")[0]}`);
  }
  ok(`택지 이름 ${tOk}/${tAll}`, tOk === tAll, tBad.slice(0, 6).join(" | "));
  const gs = town("광명시흥 공공주택지구"), gsE = gs.dates.find((d: any) => d[0] === "준공예정")[1];
  has("광명시흥 신도시 몇 세대야?", [`${gs.hh.toLocaleString()}호`, gsE, gs.stage]);
  has(["광명시흥 신도시 몇 세대야?", "언제 입주해?"], ["입주 날짜는 앱 자료에 없어요", gsE]);
  has("왕숙2 몇 세대야?", [`${town("남양주왕숙2 공공주택지구").hh.toLocaleString()}호`]);
  { const top = C.TOWN.filter((t: any) => /공공주택지구$/.test(t.n) && /^(서울|경기|인천)/.test(t.loc.trim())).sort((a: any, z: any) => z.hh - a.hh).slice(0, 8); has("3기 신도시 언제 입주해?", ["'3기 신도시' 구분이 없어요", "입주 날짜는 앱 자료에 없어요", ...top.map((t: any) => `${t.hh.toLocaleString()}호`)]); }
  // 4) 5차 철도망(안)
  has("5차 철도망에 뭐 들어가?", ["확정 고시 전", ...C.PLAN5.map((p: any) => p.n)]);
  has(["5차 철도망에 뭐 들어가?", "김포는?"], [C.PLAN5.find((p: any) => /김포/.test(p.n)).n], [C.PLAN5.find((p: any) => /위례/.test(p.n)).n]);
  has("5차 철도망에 GTX-D 들어가?", ["GTX-D", "목록에 없어요"]);
  // 5) 구·시: 중심 5km 안의 노선·택지가 빠지지 않고, 없는 것을 말하지 않음
  for (const [s, f, q] of [["경기", "광명시", "광명"], ["경기", "하남시", "하남"], ["경기", "김포시", "김포"], ["경기", "의왕시", "의왕"], ["경기", "과천시", "과천"], ["서울", "노원구", "노원구"], ["인천", "부평구", "부평"], ["경기", "의정부시", "의정부"]]) {
    const l = C.LEAF[leaf(s, f)], w = near(l.lat, l.lng), x = say([`${q}에 새로 생기는 노선 있어?`]), rows = x.out.k === "ask" ? (x.out.v.rows ?? []).map((r) => r.t) : [];
    ok(`${q} 노선`, w.rail.slice(0, 6).every((r) => rows.includes(r) || rows.length === 6), `${w.rail} / ${rows}`);
    ok(`${q} 없는 노선을 말하지 않음`, rows.every((r) => w.rail.includes(r) || passes(rail(r), leaf(s, f)) > 0), `${rows}`);
    const y = nearDevOf(l, C.TOWN, C.RAIL); ok(`${q} 화면의 주변 개발호재`, y.filter((k) => k.k === "rail").map((k) => k.n).join() === w.rail.join() && y.filter((k) => k.k === "town").map((k) => k.n).join() === w.town.join());
  }
  for (const [q, r, s, f] of [["신안산선 광명 지나가?", "신안산선", "경기", "광명시"], ["신안산선 하남 지나가?", "신안산선", "경기", "하남시"], ["GTX-C 과천 지나?", "GTX-C", "경기", "과천시"], ["GTX-B 부평 지나가?", "GTX-B", "인천", "부평구"], ["동북선 노원구 지나?", "동북선", "서울", "노원구"], ["GTX-C 광명 지나가?", "GTX-C", "경기", "광명시"]]) has(q, [passes(rail(r), leaf(s, f)) > 2 ? /지나요/ : /구간에는 .*없어요/]);
  // 6) 단지·이어서 집 찾기
  has("철산한신 근처 개발계획", ["[근처] 철산한신 all"]); has("철산한신 근처에 새로 생기는 지하철 있어?", ["[근처] 철산한신 rail"]);
  has("은마아파트 주변 개발호재 있어?", [/은마는 \d곳/]); ok("은마 → 대치동", say(["은마아파트 주변 개발호재 있어?", "대치동"]).x === "[근처] 은마 all");
  { const s = say(["광명시흥 신도시 몇 세대야?", "거기 근처 7억 이하 아파트"]); ok("거기 근처 → 집 찾기", s.out.k === "find" && s.d.chips.some((c) => c.t === "region" && c.li.includes(leaf("경기", "광명시"))) && s.d.chips.some((c) => c.t === "pmax" && c.v === 7) && !s.d.dv, s.x); }
  { const s = say(["신안산선 역 어디야?", "거기 근처 7억 이하 아파트"]); ok("노선 근처 → 구·시를 물음", s.out.k === "ask" && /어느 구·시/.test(s.out.v.t) && s.out.v.btns.length === 5, s.x); }
  ok("앞 답을 잊음", !say(["GTX-B 언제 개통해?", "광명 7억 이하"]).d.dv);
  has("GTX 호재 부천 어떤가요?", ["부천시", "GTX-B", rail("GTX-B").open]);
  { const p = { lat: C.LEAF[leaf("경기", "광명시")].lat, lng: C.LEAF[leaf("경기", "광명시")].lng }, w = near(p.lat, p.lng), a = { n: "철산한신", u: "철산동", li: 0, i: 0 } as any, v = (k: "all" | "rail" | "town") => aptDevView(dev, a, nearDevOf(p, C.TOWN, C.RAIL), k, true), rows = (k: "all" | "rail" | "town") => (v(k).rows ?? []).map((x) => x.t);
    ok("단지 근처 철도 표", rows("rail").sort().join() === w.rail.slice(0, 6).sort().join() && /5km 안/.test(v("rail").t) && /근사/.test(v("rail").note ?? "")); ok("단지 근처 택지 표", rows("town").length === Math.min(6, w.town.length) && rows("town").every((x) => w.town.includes(x)));
    ok("단지 근처 둘 다", v("all").btns.some((b) => b.t === "철도만") && v("all").btns.length <= 4); }
  // 7) 다른 기능의 말은 그대로: 자료가 없을 때(dev 없음)와 답이 같음
  for (const q of ["광명 7억 이하 역 가까운 곳", "GTX 근처 신축", "신안산선 라인 어떤가요?", "의정부법조타운 발표 언제야", "미니 신도시 아파트 어때요?", "광명시흥 신도시 청약 언제야?", "왕숙 분양 언제 해?", "3기 신도시 청약 뭐 있어?", "7호선 라인 6억 이하", "9호선 역세권 신축", "신분당선 타고 강남 40분", "철산한신 어때?", "철산한신 전세 위험해?", "이번 달 청약 뭐 있어?", "내 돈으로 얼마까지 살 수 있어?", "광명 규제지역이야?", "호재 있는 단지 추천", "언제 입주하는 게 좋아?", "우리 아이 학교 역 근처였으면", "강남역 근처 5억 이하", "입주자 모집공고 언제 떠?", "준공 10년 이내 광명"]) ok(`그대로: ${q}`, say([q]).x === say([q], { ...E, dev: null }).x, `${say([q]).x} ≠ ${say([q], { ...E, dev: null }).x}`);
  // 이름에 '신도시·호재' 글자가 든 단지, '지구'와 같은 앞 글자를 쓰는 단지는 단지 답 그대로
  for (const q of ["검단신도시디에트르더힐 몇 세대야?", "고덕국제신도시파라곤 언제 지었어?", "이호재영샤르빌13차 어때?", "원주혁신도시제일풍경채센텀포레 입주 언제 했어?", "창원가포안단테 몇 세대야?", "운정신도시 센트럴 푸르지오 어때?", "아기가 곧 생겨요", "전세 계약 연장 언제 말해?", "마트 새로 생기는 동네"]) ok(`그대로: ${q}`, say([q]).x === say([q], { ...E, dev: null }).x, say([q]).x);
  has("검단신도시디에트르더힐 근처 개발계획", ["[근처] 검단신도시디에트르더힐 all"]);
  has("평촌신도시 몇 세대야?", ["평촌 신도시는 앱의 택지 자료에 없어요"]); has("남양주 신도시 뭐 있어?", ["남양주시", "왕숙"], ["옥정"]);
  has(["광명 개발계획", "철도만"], ["광명시", "신안산선"], ["공공주택지구"]); has(["GTX-B 언제 개통해?", "신안산선은?"], [rail("신안산선").open]);
  // 이름 자료가 없을 때: 단지 이름이 섞인 말은 자료를 먼저 받음
  for (const [q, w] of [["철산한신 근처에 GTX 들어와?", true], ["철산한신 근처 개발계획", true], ["GTX 어디 지나가?", false], ["광명시흥 신도시 몇 세대야?", false]] as const) ok(`이름 자료 ${q}`, D.needsIx(D.DLG0, q, { ...E, ix: null }) === w);
  // 8) 전망·권유·판정 말과 외부 전송이 없음
  for (const q of ["GTX 들어오면 오를까?", "신안산선 개통하면 떨어질까?", "왕숙 신도시 전망 어때?", "GTX-B 호재야?", "3기 신도시 어디가 오를까?", "하남교산 언제 입주해?", "김포 개발계획 알려줘", "수원 개발계획", "삼성역 언제 개통해?", "우리 동네에 뭐 생겨?", "경기도 신도시 뭐 있어?", "서울에 새로 생기는 지하철", "면목선 언제 뚫려?"]) { const s = say([q]); ok(`밖으로 안 보냄: ${q}`, s.out.k !== "ai" && isDev(s.out), s.x); ok(`권유·판정 없음: ${q}`, !/유망|사세요|추천해|좋아요|안전해|오를 거|오릅|상승할/.test(s.x), s.x); }
  console.log(bad ? `점검 ${n}개 가운데 ${bad}개 실패` : `dev 점검 ${n}개 통과`); if (bad) process.exitCode = 1;
});
