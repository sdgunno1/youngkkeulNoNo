// 배경지도 색 다시 칠하기: 건물·단지 바닥은 옅게, 도로·학교·녹지는 또렷하게(타일 픽셀을 색 기준점으로 보간)
// 작업자(tile.worker.ts)와 화면 쪽 예비 경로(app.ts)가 같은 계산을 쓰도록 여기 한 곳에 둔다.
const RK = [[0xd6c5bd, 0xf5f5f3], [0xd0c0b7, 0xf1f0ee], [0xccbdb3, 0xe8e6e3], [0xc4b8ac, 0xdedcd8], [0xbcb3a6, 0xdad7d2], [0xdcdbd8, 0xf5f5f3], [0xe3e3e2, 0xf5f5f3], [0xe6e6e6, 0xf5f5f3], [0xe7e7e7, 0xf5f5f3], [0xf1e9e6, 0xffffff], [0xf0ebd8, 0xfff1c0], [0xeeecd3, 0xfff6d6], [0xdbe5e5, 0xc9e0f6],
  [0xc9d6b7, 0xaedd96], [0xcdd4b5, 0xaedd96], [0xddddcc, 0xcdeab9], [0xe6d6d6, 0xf6e3e6], [0xe2d1db, 0xf3dfe8]].map(([a, b]) => [a >> 16, a >> 8 & 255, a & 255, (b >> 16) - (a >> 16), (b >> 8 & 255) - (a >> 8 & 255), (b & 255) - (a & 255)]);
const RCC = new Map<number, number>();
/** 색 하나(r,g,b) → 바꾼 색(0xRRGGBB). 같은 색은 한 번만 계산(캐시) */
export function rcol(r: number, g: number, b: number): number {
  const k = r << 16 | g << 8 | b; let v = RCC.get(k); if (v !== undefined) return v;
  if (r - b >= 28 && r - b <= 60 && r - g <= 30 && g > b && r + g + b < 470) {  // 동 번호(갈색 글씨) 아주 흐리게
    const t = .74, m = (x: number, y: number) => Math.round(x + (y - x) * t); v = m(r, 0xc4) << 16 | m(g, 0xc0) << 8 | m(b, 0xba); RCC.set(k, v); return v;
  }
  let W = 1 / (24 ** 4), dr = 0, dg = 0, db = 0;
  for (const q of RK) { const d2 = (r - q[0]) ** 2 + (g - q[1]) ** 2 + (b - q[2]) ** 2, w = 1 / (d2 * d2 + 1); W += w; dr += w * q[3]; dg += w * q[4]; db += w * q[5]; }
  const c = (x: number) => x < 0 ? 0 : x > 255 ? 255 : Math.round(x); v = c(r + dr / W) << 16 | c(g + dg / W) << 8 | c(b + db / W); if (RCC.size < 2e5) RCC.set(k, v); return v;
}
/** RGBA 픽셀(리틀 엔디언 Uint32 보기)을 제자리에서 바꿈. 같은 색이 이어지면 계산 생략(타일 대부분이 넓은 단색 면) */
export function recolor(u: Uint32Array): void {
  let lp = -1, lv = 0;
  for (let i = 0; i < u.length; i++) {
    const p = u[i];
    if (p !== lp) { lp = p; const v = rcol(p & 255, p >>> 8 & 255, p >>> 16 & 255); lv = ((p & 0xff000000) | (v & 255) << 16 | (v >>> 8 & 255) << 8 | v >>> 16) >>> 0; }
    u[i] = lv;
  }
}
