// 상권·건물 불러오기 계산 확인: npx tsx src/map/vecLive.check.ts
import { area, inZone, shopName, type Zone } from "./vecLive";
let bad = 0; const eq = (n: string, a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("FAIL", n, a, b); } };
eq("상가 이름", shopName("새샘프라자"), "새샘프라자"); eq("괄호 뺌", shopName("DF Tower(DF타워)"), "DF Tower"); eq("숫자만", shopName("337"), ""); eq("아파트", shopName("서초현대타워아파트"), ""); eq("빈 값", shopName(""), "");
const z: Zone = [[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]], [[4, 4], [4, 6], [6, 6], [6, 4], [4, 4]]];
eq("안", inZone(z, 2, 2), true); eq("구멍", inZone(z, 5, 5), false); eq("밖", inZone(z, 12, 5), false);
eq("넓이", Math.round(area([[127, 37], [127.001, 37], [127.001, 37.001], [127, 37.001], [127, 37]])[0] / 100), 99);
console.log(bad ? `실패 ${bad}` : "통과"); if (bad) throw new Error("실패");
