// 급지 흐름 지도 층(캔버스 하나): 칸 색·맨 위 단계 흰 선·나이테·연도 글자·말풍선. 자료는 화면에 걸친 권역만 받음
// - 계산(좌표·급지·경계)은 flow.ts, 화면 판은 FlowPanel.tsx, 모드 켜고 끄기는 flowMode.ts
// - 칸 꼭짓점은 권역을 받을 때 한 번만 위경도 → 줌 0 픽셀로 바꿔 둠. 그릴 때는 2^줌을 곱하고 원점만 뺌(해를 바꾸면 색만 다시 칠함)
// - 받은 자료는 이 페이지에 있는 동안 기억(모드를 껐다 켜도 다시 받지 않음). 못 받은 파일은 모드를 다시 켤 때까지 다시 받지 않음
declare const L: any;
import { getJ } from "./util";
import {
  TIER_COL, RING_COL, RING_W, LIVE_COL, okIndex, okRegion, okRings, tmOf, tmInv, tmFwd, vtx, vk, vkXY, vxy, axial, ck, groupsIn, cellTier,
  outline, ringsToDraw, smooth, tipLines, T_TOP, type FlowIndex, type FlowRegion, type FlowRings, type Group, type BBox,
} from "./flow";

const DIR = "data/flow/";
/** 판에 알릴 문제: region(일부 권역 못 받음) · rings(나이테 못 받음) */
export type FlowErr = "region" | "rings";
type Arr = Float64Array;
/** 나이테 덩어리 하나: c 칸 수, outer 바깥 고리(연도 글자 자리 찾기), draw 그릴 고리(다듬은 것) — 모두 줌 0 픽셀 */
interface Comp { c: number; outer: Arr; draw: Arr[] }
/** 받은 권역: P 칸마다 꼭짓점 6개, C 칸 가운데(줌 0 픽셀), rad 가운데~꼭짓점 최대 거리, K 칸 열쇠 */
interface Reg { g: Group; D: FlowRegion; n: number; P: Arr; C: Arr; K: Arr; rad: number; rings: Comp[][] | null }

// ── 자료(페이지에 있는 동안 기억) ──
let IDXP: Promise<FlowIndex> | null = null;
/** index.json: 처음 켤 때만 받음. 못 받으면 다음에 켤 때 다시 받음(저절로 되풀이하지 않음) */
export function loadIndex(): Promise<FlowIndex> {
  if (!IDXP) IDXP = getJ(DIR + "index.json").then((x) => { if (!okIndex(x) || !tmOf(x.grid.proj4)) throw new Error("flow index"); return x; });
  IDXP.catch(() => { IDXP = null; });
  return IDXP;
}
const REG = new Map<string, Reg>(), CELL = new Map<number, [Reg, number]>(), VP = new Map<number, [number, number]>();
const RINGP = new Map<string, Promise<void>>(), REGP = new Map<string, Promise<void>>();
let RV = 0;  // 나이테 자료가 늘 때마다 1 증가(그려 둔 나이테 그림을 새로 그리게)

export class FlowMap {
  map: any; idx: FlowIndex; k: number; rings = false;
  private inv: (x: number, y: number) => [number, number];
  private fwd: (lat: number, lng: number) => [number, number];
  private top100: number; private rd: any; private tip: HTMLDivElement; private ev: Record<string, (e: any) => void>;
  private bad = new Set<string>(); private ringBad = new Set<string>(); private dead = false;
  private topC = new Map<number, Arr[]>(); private liveC = new Map<number, Arr[]>();
  private tipAt: { key: number; x: number; y: number } | null = null; private hover: boolean;
  private rb: HTMLCanvasElement | null = null; private rbKey = ""; private lab: [number, number, number, number][] = []; private labKey = ""; private idleH = 0;
  private onErr: (e: FlowErr) => void;

  constructor(map: any, idx: FlowIndex, k: number, onErr: (e: FlowErr) => void) {
    this.map = map; this.idx = idx; this.k = k; this.onErr = onErr;
    const tm = tmOf(idx.grid.proj4)!;
    this.inv = tmInv(tm); this.fwd = tmFwd(tm); this.top100 = Math.round(idx.top * 100);
    const self = this;
    if (!map.getPane("flowPane")) map.createPane("flowPane").style.zIndex = "380";
    // 캔버스: 지도가 움직이면(moveend) Leaflet이 크기·위치를 맞추고 _draw를 부름. 해·나이테를 바꾸면 _redraw로 다시 칠함
    const FlowCanvas = L.Canvas.extend({ _draw() { const c = this._ctx; if (!c) return; c.save(); self.paint(c, this); c.restore(); } });
    this.rd = new FlowCanvas({ pane: "flowPane", padding: 0.15 });
    map.addLayer(this.rd);
    this.tip = document.createElement("div");
    this.tip.className = "flowtip"; this.tip.hidden = true; this.tip.setAttribute("role", "status");
    map.getContainer().appendChild(this.tip);
    this.hover = matchMedia("(hover: hover) and (pointer: fine)").matches;
    this.ev = {
      click: (e) => this.tipShow(e.latlng, e.containerPoint),
      mousemove: (e) => { if (this.hover) this.tipShow(e.latlng, e.containerPoint); },
      mouseout: () => this.tipHide(), movestart: () => this.tipHide(), zoomstart: () => this.tipHide(),
      moveend: () => this.ensure(),
    };
    map.on(this.ev);
    this.ensure();
    this.warm();
  }
  /** 모드 끔: 캔버스·말풍선·지도 신호 떼기(받은 자료는 남김) */
  stop() {
    this.dead = true;
    if (this.idleH) (window.cancelIdleCallback ?? window.clearTimeout)(this.idleH);
    this.map.off(this.ev);
    this.map.removeLayer(this.rd);
    this.tip.remove();
    this.rb = null;
  }
  setYear(k: number) {
    if (k === this.k) return;
    this.k = k;
    this.redraw();
    if (this.tipAt) this.tipText();
  }
  setRings(on: boolean) {
    if (on === this.rings) return;
    this.rings = on;
    if (on) this.loadRings(); else { this.rb = null; this.rbKey = ""; this.labKey = ""; }
    this.redraw();
    this.warm();
  }
  private redraw() { if (this.rd._ctx && !this.map._animatingZoom) this.rd._redraw(); }

  // ── 자료 받기: 화면(+가장자리 10%)에 걸친 권역만 ──
  private ensure() {
    if (this.dead) return;
    const b = this.map.getBounds().pad(0.1), bb: BBox = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()];
    for (const g of groupsIn(this.idx.groups, bb)) {
      if (REG.has(g.id) || this.bad.has(g.id)) continue;
      let p = REGP.get(g.id);
      if (!p) {
        p = getJ(DIR + g.file).then((D) => { if (!okRegion(D, this.idx.period.years.length)) throw new Error("flow region"); this.addRegion(g, D); });
        REGP.set(g.id, p);
        p.catch(() => {}).finally(() => REGP.delete(g.id));
      }
      p.then(() => { if (this.dead) return; this.topC.clear(); this.liveC.clear(); this.redraw(); if (this.rings) this.loadRings(); this.warm(); },
        () => { if (this.dead || this.bad.has(g.id)) return; this.bad.add(g.id); this.onErr("region"); });
    }
  }
  private loadRings() {
    for (const R of REG.values()) {
      const g = R.g;
      if (R.rings || this.ringBad.has(g.id)) continue;
      let p = RINGP.get(g.id);
      if (!p) {
        p = getJ(DIR + g.rings).then((J) => { if (!okRings(J) || J.rings.length !== this.idx.ringYears.length) throw new Error("flow rings"); this.addRings(R, J); });
        RINGP.set(g.id, p);
        p.catch(() => {}).finally(() => RINGP.delete(g.id));
      }
      p.then(() => { if (!this.dead && this.rings) this.redraw(); },
        () => { if (this.dead || this.ringBad.has(g.id)) return; this.ringBad.add(g.id); this.onErr("rings"); });
    }
  }
  /** 정수 격자 꼭짓점 → 줌 0 픽셀(이웃 칸과 같은 꼭짓점은 한 번만 계산) */
  private vpx(X: number, Y: number): [number, number] {
    const key = vk(X, Y);
    let p = VP.get(key);
    if (!p) { const [x, y] = vxy(this.idx.grid, X, Y), pt = this.map.project(this.inv(x, y), 0); p = [pt.x, pt.y]; VP.set(key, p); }
    return p;
  }
  private addRegion(g: Group, D: FlowRegion) {
    if (REG.has(g.id)) return;
    const n = D.q.length, P = new Float64Array(n * 12), C = new Float64Array(n * 2), K = new Float64Array(n);
    const R: Reg = { g, D, n, P, C, K, rad: 0, rings: null };
    for (let i = 0; i < n; i++) {
      const q = D.q[i], r = D.r[i];
      let cx = 0, cy = 0;
      for (let v = 0; v < 6; v++) { const [X, Y] = vtx(q, r, v), p = this.vpx(X, Y); P[i * 12 + v * 2] = p[0]; P[i * 12 + v * 2 + 1] = p[1]; cx += p[0] / 6; cy += p[1] / 6; }
      C[i * 2] = cx; C[i * 2 + 1] = cy;
      for (let v = 0; v < 6; v++) R.rad = Math.max(R.rad, Math.hypot(P[i * 12 + v * 2] - cx, P[i * 12 + v * 2 + 1] - cy));
      K[i] = ck(q, r);
      CELL.set(K[i], [R, i]);
    }
    REG.set(g.id, R);
  }
  private px(ring: [number, number][]): Arr {
    const a = new Float64Array(ring.length * 2);
    ring.forEach(([la, lo], j) => { const p = this.map.project([la, lo], 0); a[j * 2] = p.x; a[j * 2 + 1] = p.y; });
    return a;
  }
  private addRings(R: Reg, J: FlowRings) {
    R.rings = J.rings.map((o) => o.t1.map((c) => ({ c: c.c, outer: this.px(c.r[0]), draw: ringsToDraw(c.c, c.r, c.h).map((r) => sm(this.px(r))) })));
    RV++;
  }
  /** 그 해 경계(live: 1급지 전체 → 나이테 '지금 해' 점선, 아니면 맨 위 단계 → 흰 선). 받은 권역 전체에서 계산하고 해마다 기억 */
  private outl(k: number, live: boolean): Arr[] {
    const C = live ? this.liveC : this.topC, got = C.get(k);
    if (got) return got;
    const set = new Set<number>();
    for (const R of REG.values()) {
      const gs = R.D.g[k], ss = R.D.s[k];
      for (let i = 0; i < R.n; i++) if (gs.charCodeAt(i) === 49 && (live || ss[i] >= this.top100)) set.add(R.K[i]);
    }
    const has = (key: number) => { const o = CELL.get(key); return !!o && o[0].D.g[k].charCodeAt(o[1]) !== 48; };
    const out: Arr[] = [];
    for (const o of outline(set, has)) for (const ring of live ? ringsToDraw(o.c, o.r, o.h) : o.r) {
      const a = new Float64Array(ring.length * 2);
      ring.forEach((key, j) => { const [X, Y] = vkXY(key), p = this.vpx(X, Y); a[j * 2] = p[0]; a[j * 2 + 1] = p[1]; });
      out.push(live ? sm(a) : a);
    }
    C.set(k, out);
    return out;
  }

  // ── 그리기 ──
  paint(c: CanvasRenderingContext2D, rd: any) {
    const map = this.map, b = rd._bounds;
    if (!b || map._animatingZoom) return;
    const t0 = performance.now(), z = map.getZoom(), s = 2 ** z, o = map.getPixelOrigin(), ox = o.x, oy = o.y, k = this.k, rg = this.rings;
    const bx0 = b.min.x, by0 = b.min.y, bx1 = b.max.x, by1 = b.max.y;
    // 1) 칸: 단계마다 경로 하나로 모아 한 번에 칠함(나이테를 켜면 1급지 칸 = 옅은 검정, 나머지 = 흰 막)
    const regs = [...REG.values()], B: number[][] = [[], [], [], [], [], [], []];
    regs.forEach((R, ri) => {
      const gs = R.D.g[k], ss = R.D.s[k], C = R.C, rr = R.rad * s;
      for (let i = 0; i < R.n; i++) {
        const g = gs.charCodeAt(i) - 48;
        if (g <= 0) continue;
        const x = C[i * 2] * s - ox, y = C[i * 2 + 1] * s - oy;
        if (x < bx0 - rr || x > bx1 + rr || y < by0 - rr || y > by1 + rr) continue;
        B[rg ? (g === 1 ? 1 : 2) : cellTier(g, ss[i], this.top100)].push(ri, i);
      }
    });
    const hexes = (L2: number[]) => {
      c.beginPath();
      for (let j = 0; j < L2.length; j += 2) {
        const P = regs[L2[j]].P, a = L2[j + 1] * 12;
        c.moveTo(P[a] * s - ox, P[a + 1] * s - oy);
        for (let v = 2; v < 12; v += 2) c.lineTo(P[a + v] * s - ox, P[a + v + 1] * s - oy);
        c.closePath();
      }
    };
    c.lineJoin = "round";
    if (rg) {
      if (B[1].length) { hexes(B[1]); c.globalAlpha = 0.2; c.fillStyle = LIVE_COL; c.fill(); }
      if (B[2].length) { hexes(B[2]); c.globalAlpha = 0.55; c.fillStyle = "#fff"; c.fill(); }
    } else {
      for (const t of [5, 4, 3, 2, 1, T_TOP]) {
        if (!B[t].length) continue;
        hexes(B[t]);
        c.globalAlpha = 0.8; c.fillStyle = TIER_COL[t]; c.fill();
        c.lineWidth = z >= 12 ? 1 : 0.6; c.strokeStyle = z >= 12 ? "#fff" : TIER_COL[t]; c.stroke();
      }
    }
    const rings = (x: CanvasRenderingContext2D, A: Arr[]) => {
      x.beginPath();
      for (const a of A) {
        x.moveTo(a[0] * s - ox, a[1] * s - oy);
        for (let j = 2; j < a.length; j += 2) x.lineTo(a[j] * s - ox, a[j + 1] * s - oy);
        x.closePath();
      }
    };
    const line = (x: CanvasRenderingContext2D, w: number, col: string, a: number) => { x.lineWidth = w; x.strokeStyle = col; x.globalAlpha = a; x.stroke(); };
    if (!rg) {
      // 2) 맨 위 단계 덩어리 둘레: 남색 테두리 + 흰 선(1급지와 색이 가까워도 경계가 보이게)
      const T = this.outl(k, false);
      if (T.length) { rings(c, T); line(c, 3.6, "#0b1f3f", 0.9); line(c, 1.6, "#fff", 1); }
    } else {
      // 2) 나이테: 5개 해의 1급지 경계(오래된 해 밝음 → 최근 어두움, 흰 테두리) + 지금 해 점선 + 연도 글자
      //    5개 해 경계는 해와 상관없어서, 지도 위치가 같으면 한 번 그린 그림(rb)을 그대로 붙임(해 바꿀 때 굵은 선 다시 그리기를 아낌)
      const cv = c.canvas, key = [z, ox, oy, bx0, by0, bx1, by1, cv.width, cv.height, RV].join("|");
      if (!this.rb || key !== this.rbKey) {
        const rb = this.rb ?? (this.rb = document.createElement("canvas"));
        rb.width = cv.width; rb.height = cv.height;
        const x = rb.getContext("2d")!;
        x.setTransform(c.getTransform()); x.lineJoin = "round";
        this.idx.ringYears.forEach((_, ri) => {
          const A: Arr[] = [];
          for (const R of regs) R.rings?.[ri]?.forEach((cp) => A.push(...cp.draw));
          if (!A.length) return;
          rings(x, A); line(x, RING_W[ri] + 2.4, "#fff", 0.85); line(x, RING_W[ri], RING_COL[ri] ?? RING_COL[4], 1);
        });
        this.rbKey = key;
      }
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(this.rb, 0, 0); c.restore();
      const Lv = this.outl(k, true);
      if (Lv.length) { rings(c, Lv); line(c, 4.6, "#fff", 0.85); c.setLineDash([6, 5]); line(c, 2.2, LIVE_COL, 0.95); c.setLineDash([]); }
      this.labels(c, regs, s, ox, oy, key);
    }
    c.globalAlpha = 1;
    (window as any).__perfFlow = performance.now() - t0;  // 성능 측정용(화면에는 안 씀)
  }
  /** 연도 글자: 해마다 화면에 걸친 가장 큰 덩어리의 바깥 고리에서, 이미 놓은 글자와 가장 먼 점(24방향 끝점 후보). 자리는 지도 위치마다 한 번만 계산 */
  private labels(c: CanvasRenderingContext2D, regs: Reg[], s: number, ox: number, oy: number, key: string) {
    if (this.labKey !== key) {
      const sz = this.map.getSize(), o = this.map.containerPointToLayerPoint([0, 0]), m = 28;
      const vx0 = o.x + m, vy0 = o.y + m, vx1 = o.x + sz.x - m, vy1 = o.y + sz.y - m, placed: [number, number][] = [];
      this.lab = [];
      this.idx.ringYears.forEach((y, ri) => {
        let big: Comp | null = null, pts: [number, number][] = [];
        for (const R of regs) for (const cp of R.rings?.[ri] ?? []) {
          if (big && cp.c <= big.c) continue;
          const q: [number, number][] = [];
          for (let j = 0; j < cp.outer.length; j += 2) { const x = cp.outer[j] * s - ox, yy = cp.outer[j + 1] * s - oy; if (x >= vx0 && x <= vx1 && yy >= vy0 && yy <= vy1) q.push([x, yy]); }
          if (q.length) { big = cp; pts = q; }
        }
        if (!big) return;
        const cands: [number, number][] = [];
        for (let a = 0; a < 360; a += 15) {
          const ux = Math.cos((a * Math.PI) / 180), uy = Math.sin((a * Math.PI) / 180);
          let best: [number, number] | null = null, bs = -Infinity;
          for (const p of pts) { const v = p[0] * ux + p[1] * uy; if (v > bs) { bs = v; best = p; } }
          if (best) cands.push(best);
        }
        let pick = cands[0], bd = -1;
        for (const p of cands) { const d = placed.length ? Math.min(...placed.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))) : 0; if (d > bd) { bd = d; pick = p; } }
        placed.push(pick);
        this.lab.push([pick[0], pick[1], ri, y]);
      });
      this.labKey = key;
    }
    const font = getComputedStyle(document.body).fontFamily || "sans-serif";
    c.globalAlpha = 1; c.font = `700 11px ${font}`; c.textBaseline = "middle";
    for (const [x, yy, ri, y] of this.lab) {
      c.beginPath(); c.arc(x + 8, yy, 4, 0, Math.PI * 2); c.fillStyle = RING_COL[ri] ?? RING_COL[4]; c.fill(); c.lineWidth = 1.5; c.strokeStyle = "#fff"; c.stroke();
      c.lineWidth = 3; c.strokeStyle = "#fff"; c.strokeText(String(y), x + 15, yy); c.fillStyle = "#1f2937"; c.fillText(String(y), x + 15, yy);
    }
  }
  /** 쉬는 틈에 다른 해의 경계를 미리 계산(지금 해에서 가까운 해부터). 재생·막대로 해를 바꿀 때 계산을 기다리지 않게.
   *  남은 틈이 넉넉할 때만 한 해씩 더 함(긴 작업으로 입력을 붙잡지 않게). requestIdleCallback이 없는 브라우저(사파리 등)는 80ms마다 한 해씩 */
  private warm() {
    if (this.idleH || this.dead) return;
    const ric = window.requestIdleCallback ?? ((f: IdleRequestCallback) => window.setTimeout(() => {
      let b = 50;
      f({ didTimeout: false, timeRemaining: () => { const r = b; b = 0; return r; } } as IdleDeadline);
    }, 80));
    const step = (dl: IdleDeadline) => {
      this.idleH = 0;
      if (this.dead) return;
      const live = this.rings, C = live ? this.liveC : this.topC, n = this.idx.period.years.length;
      for (let d = 0; d < n; d++) for (const k of [this.k + d, this.k - d]) {
        if (k < 0 || k >= n || C.has(k)) continue;
        if (dl.timeRemaining() < 12) { this.idleH = ric(step); return; }
        this.outl(k, live);
      }
    };
    this.idleH = ric(step);
  }

  // ── 말풍선: 누른(마우스를 올린) 칸의 그 해 급지 ──
  private tipShow(ll: any, cp: any) {
    const [x, y] = this.fwd(ll.lat, ll.lng), [q, r] = axial(this.idx.grid, x, y), key = ck(q, r);
    if (!CELL.has(key)) { this.tipHide(); return; }
    this.tipAt = { key, x: cp.x, y: cp.y };
    this.tipText();
  }
  private tipText() {
    const at = this.tipAt, o = at && CELL.get(at.key);
    if (!at || !o) return;
    const [R, i] = o, D = R.D, k = this.k, I = this.idx, g = D.g[k].charCodeAt(i) - 48, s = D.s[k][i];
    const lines = tipLines(D.labels[D.lab[i]] ?? "", I.period.years[k], I.period.win[k], g > 0 ? cellTier(g, s, this.top100) : 0, s, D.m[k][i], D.n[k][i], I.minN);
    this.tip.replaceChildren(...lines.map((t) => { const d = document.createElement("div"); d.textContent = t; return d; }));
    this.tip.hidden = false;
    // 손가락·마우스 위쪽에 두고, 자리가 없으면 아래·왼쪽으로
    const W = this.tip.offsetWidth, H = this.tip.offsetHeight, sz = this.map.getSize();
    let left = at.x + 12, top = at.y - H - 12;
    if (left + W > sz.x - 6) left = Math.max(6, at.x - W - 12);
    if (top < 70) top = Math.min(at.y + 14, sz.y - H - 6);
    this.tip.style.left = `${Math.round(left)}px`; this.tip.style.top = `${Math.round(top)}px`;
  }
  private tipHide() { this.tipAt = null; this.tip.hidden = true; }
}

/** 표시용 선 다듬기(줌 0 픽셀 배열) */
function sm(a: Arr): Arr {
  const p: number[][] = [];
  for (let j = 0; j < a.length; j += 2) p.push([a[j], a[j + 1]]);
  const o = smooth(p), r = new Float64Array(o.length * 2);
  o.forEach(([x, y], j) => { r[j * 2] = x; r[j * 2 + 1] = y; });
  return r;
}
