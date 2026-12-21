// 단지 작은 점(가격표와 겹쳐 점으로 줄인 단지)을 HTML 대신 지도 캔버스에 그린다.
// - DotCanvas: 지도 기본 캔버스. 점(options.ynDot)은 언제나 맨 뒤(=맨 위)에 그려서 선·면(개발호재·토지이용 등)에 가리지 않고, 누르면 점이 먼저 잡힌다
// - DotM: 점 하나(흰 테두리 + 옅은 그림자, 예전 .amd 모양)
declare const L: any;

type Order = { layer: any; prev: Order | null; next: Order | null };
const isDot = (l: any) => !!(l && l.options && l.options.ynDot);

export const DotCanvas = L.Canvas.extend({
  _dotHead: null as Order | null,
  // 새 도형이 붙을 때: 점이면 꼬리에 그대로, 점이 아니면 첫 점 앞으로 옮김(점들은 늘 꼬리에 모여 있음)
  _initPath(layer: any) {
    L.Canvas.prototype._initPath.call(this, layer);
    const o: Order = layer._order;
    if (!o) return;
    if (isDot(layer)) { if (!this._dotHead) this._dotHead = o; return; }
    const h: Order | null = this._dotHead;
    if (!h || o === h) return;
    this._unlink(o); this._before(o, h);
  },
  _removePath(layer: any) {
    const o: Order | undefined = layer._order;
    if (o && o === this._dotHead) this._dotHead = o.next;
    L.Canvas.prototype._removePath.call(this, layer);
  },
  _bringToFront(layer: any) {
    const o: Order | undefined = layer._order, h: Order | null = this._dotHead;
    if (!o) return;
    if (isDot(layer)) { if (o === h && o.next) this._dotHead = o.next; return L.Canvas.prototype._bringToFront.call(this, layer); }
    if (!h) return L.Canvas.prototype._bringToFront.call(this, layer);
    if (o.next === h) return;
    this._unlink(o); this._before(o, h); this._requestRedraw(layer);
  },
  _bringToBack(layer: any) {
    if (isDot(layer)) return;  // 점은 맨 위에 둠
    return L.Canvas.prototype._bringToBack.call(this, layer);
  },
  _unlink(o: Order) {
    if (o.next) o.next.prev = o.prev; else this._drawLast = o.prev;
    if (o.prev) o.prev.next = o.next; else this._drawFirst = o.next;
    o.prev = o.next = null;
  },
  _before(o: Order, h: Order) {
    o.prev = h.prev; o.next = h;
    if (h.prev) h.prev.next = o; else this._drawFirst = o;
    h.prev = o;
  },
});

// 예전 .amd: 지름 9px(흰 테두리 1.5px 포함), 그림자 0 1px 3px #0005
export const DotM = L.CircleMarker.extend({
  _updatePath() {
    const r = this._renderer;
    if (r._drawing && !this._empty() && r._ctx) {
      const c = r._ctx, p = this._point;
      c.beginPath(); c.arc(p.x, p.y + 1.3, this._radius + 1.7, 0, Math.PI * 2);
      c.fillStyle = "rgba(0,0,0,.2)"; c.fill();
    }
    r._updateCircle(this);
  },
});
export const DOT_COL: Record<string, string> = { in: "#0ca678", near: "#f08c00" };
export const dotOpts = (col: string) => ({ radius: 3.75, weight: 1.5, color: "#fff", opacity: 1, fillColor: col, fillOpacity: 1, bubblingMouseEvents: false, ynDot: true });
