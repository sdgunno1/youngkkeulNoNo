"""초등학교 통학구역 SHP(EPSG:5186) → 수도권만, 단순화, 경위도 JSON
입력: input/한국교육시설안전원_초등학교통학구역_<날짜>/초등학교통학구역.shp
출력: input/school/hakgu_sudogwon.json  [{id, n, gb, rings:[[[lat,lng],...],...]}]
HAKGUDO_GB: 0 = 일반 통학구역, 1 = 공동통학구역(겹침)
"""
import glob, json, sys
from pathlib import Path
import shapefile
from pyproj import Transformer

ROOT = Path(__file__).resolve().parent.parent / "input"  # SHP는 커서 저장소에 안 올림: 받은 폴더를 input/ 아래에 잠깐 두고 실행
src = sorted(glob.glob(str(Path(sys.argv[1]) / "초등학교통학구역.shp"))) if len(sys.argv) > 1 else sorted(glob.glob(str(ROOT / "한국교육시설안전원_초등학교통학구역_*" / "초등학교통학구역.shp")))
if not src:
    sys.exit("통학구역 SHP 없음")
TOL = 6.0  # m, 더글라스-포이커 허용오차
tf = Transformer.from_crs(5186, 4326, always_xy=True)


def dp(pts, tol):
    if len(pts) < 4:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        L = (dx * dx + dy * dy) ** 0.5 or 1e-9
        best, bi = 0.0, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            d = abs(dy * (x - x1) - dx * (y - y1)) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


r = shapefile.Reader(src[-1][:-4], encoding="cp949")
out = []
for sr in r.iterShapeRecords():
    rec = sr.record.as_dict()
    sh = sr.shape
    parts = list(sh.parts) + [len(sh.points)]
    rings = []
    for a, b in zip(parts, parts[1:]):
        pts = sh.points[a:b]
        if len(pts) < 4:
            continue
        x0, y0 = pts[0]
        m = max(range(len(pts)), key=lambda i: (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2)
        ring = dp(pts[: m + 1], TOL)[:-1] + dp(pts[m:], TOL)  # 닫힌 고리는 가장 먼 점에서 나눠 단순화
        if len(ring) < 4:
            continue
        lng, lat = tf.transform([p[0] for p in ring], [p[1] for p in ring])
        rings.append([[round(y, 5), round(x, 5)] for x, y in zip(lng, lat)])
    if rings:
        out.append({"id": rec["HAKGUDO_ID"], "n": rec["HAKGUDO_NM"], "gb": rec["HAKGUDO_GB"], "rings": rings})
dst = ROOT / "school" / "hakgu.json"
dst.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"전국 통학구역 {len(out)}개 (공동 {sum(o['gb']=='1' for o in out)}) → {dst} ({dst.stat().st_size/1e6:.1f}MB), 원본 {Path(src[-1]).parent.name}")
