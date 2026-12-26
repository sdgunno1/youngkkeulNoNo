// commute.ts 자가 점검: 지하철 출퇴근 추정이 수도권·지방 광역시에서 그럴듯한지, 직장 고르기 기준(stnNear)이 계산 가능 여부와 맞는지
// 실행: (web/) npx esbuild src/map/commute.check.ts --bundle --platform=node --log-level=warning | node   (docs/data/core.json을 읽음)
import { commuteBase, commuteMin, stnNear, type Transit, type LL } from "./commute";
declare const require: (m: string) => { readFileSync(p: string, e: string): string };
const core = JSON.parse(require("fs").readFileSync("../docs/data/core.json", "utf8"));
const T: Transit = core.TRANSIT;
let bad = 0, n = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  n++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${JSON.stringify(got)} (기대 ${JSON.stringify(want)})`);
};
const within = (name: string, v: number | null, lo: number, hi: number) => eq(`${name} ${lo}~${hi}분`, v != null && v >= lo && v <= hi ? "범위 안" : v, "범위 안");
/** 역 이름으로 위치(이름이 바뀌면 여기서 실패해 알 수 있음) */
const stn = (nm: string): LL => { const s = T.stations.find((x) => x[0] === nm); if (!s) throw new Error("역 없음: " + nm); return { lat: s[1], lng: s[2] }; };
const cm = (w: LL, a: LL) => commuteMin(T, commuteBase(T, w), w, a);

// ── 그럴듯한 값(역 바로 앞 직장 → 역 바로 앞 단지, 걷기 0)
within("강남 → 잠실(수도권 2호선)", cm(stn("강남"), stn("잠실")), 10, 30);
within("서면 → 해운대(부산 2호선)", cm(stn("서면"), stn("해운대")), 15, 45);
within("반월당 → 동대구(대구 1호선)", cm(stn("반월당"), stn("동대구")), 5, 20);
within("금남로4가 → 상무(광주 1호선)", cm(stn("금남로4가"), stn("상무")), 5, 25);
within("시청(대전) → 대전역(대전 1호선)", cm(stn("시청(대전)"), stn("대전역")), 5, 25);
// 노선이 끊기거나 환승역이 빠지면 크게 늘어나는 구간(2026-12-25에 고친 것: 고치기 전 60·90·100·40·120분, 못 구함)
within("강남 → 판교(신분당선)", cm(stn("강남"), stn("판교")), 10, 25);
within("사당 → 인덕원(4호선)", cm(stn("사당"), stn("인덕원")), 10, 25);
within("강남 → 평촌(2·4호선)", cm(stn("강남"), stn("평촌")), 25, 45);
within("여의도 → 광화문(5호선)", cm(stn("여의도"), stn("광화문")), 10, 25);
within("판교 → 철산(신분당선·2·7호선)", cm(stn("판교"), stn("철산")), 40, 70);
within("수서 → 동탄(GTX-A)", cm(stn("수서"), stn("동탄")), 15, 40);
within("반월당 → 칠곡운암(대구 2·3호선)", cm(stn("반월당"), stn("칠곡운암")), 15, 40);
eq("같은 곳은 0분", cm(stn("서면"), stn("서면")), 0);
eq("서면 직장 → 강남 단지: 이어진 길 없음", cm(stn("서면"), stn("강남")), null);
eq("5분 단위", [cm(stn("강남"), stn("잠실")), cm(stn("서면"), stn("해운대"))].every((v) => v != null && v % 5 === 0), true);

// ── 직장 고르기 기준: 1.5km 안 노선 역
const P: [string, LL, boolean][] = [
  ["강남역", stn("강남"), true], ["부산 서면", stn("서면"), true], ["천안역", stn("천안"), true], ["대구 반월당", stn("반월당"), true],
  ["광주 금남로4가", stn("금남로4가"), true], ["대전시청역", stn("시청(대전)"), true],
  ["울산시청(역 3km 넘게 떨어짐)", { lat: 35.5384, lng: 129.3114 }, false], ["창원시청(도시철도 없음)", { lat: 35.228, lng: 128.6811 }, false], ["제주시청", { lat: 33.4996, lng: 126.5312 }, false],
];
for (const [nm, p, want] of P) eq(`역 1.5km 안: ${nm}`, stnNear(T, p), want);
// 기준과 계산이 맞음: 역이 있으면 출발 역 시간표가 생기고, 없으면 빈 표
eq("기준 = 계산 가능 여부", P.map(([, p]) => stnNear(T, p) === Object.keys(commuteBase(T, p)).length > 0), P.map(() => true));
// 역이 없는 직장도 1.5km 안 단지는 걷기로 계산
const cw = { lat: 35.228, lng: 128.6811 };
eq("역 없는 직장: 1km 앞 단지는 걷기(5분 단위)", cm(cw, { lat: cw.lat + 0.009, lng: cw.lng }), Math.round((1.0 * 1.3 / 4.5 * 60) / 5) * 5);
eq("역 없는 직장: 3km 앞 단지는 못 구함", cm(cw, { lat: cw.lat + 0.027, lng: cw.lng }), null);

console.log(`\n${n - bad}/${n} 통과`);
if (bad) throw new Error(`commute 점검 실패 ${bad}건`);
