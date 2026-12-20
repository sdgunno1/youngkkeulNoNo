"""input/store/academy.csv → docs/data/acad.json (학원가 영역)

학원 좌표를 밀도 기준(반경 EPS m 안에 이웃 MINPTS곳 이상)으로 묶고, 묶음마다
볼록 껍질 영역 · 학원 수 · 대표 동 · 시군구 안 순위 · 시도 안 순위를 만든다.
"""
import csv, json, math
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EPS, MINPTS, MINC = 70.0, 4, 8
rows = list(csv.DictReader(open(ROOT / "input" / "store" / "academy.csv", encoding="utf-8-sig")))
P = [(float(r["위도"]), float(r["경도"])) for r in rows]
KY = 111320.0


def cell(la, lo):
    return (int(la * KY // EPS), int(lo * KY * math.cos(math.radians(37)) // EPS))


G = defaultdict(list)
for i, (la, lo) in enumerate(P):
    G[cell(la, lo)].append(i)


def nb(i):
    la, lo = P[i]
    a, b = cell(la, lo)
    out = []
    for da in (-1, 0, 1):
        for db in (-1, 0, 1):
            for j in G.get((a + da, b + db), ()):
                dy = (P[j][0] - la) * KY
                dx = (P[j][1] - lo) * KY * math.cos(math.radians(la))
                if dx * dx + dy * dy <= EPS * EPS:
                    out.append(j)
    return out


lab = [-1] * len(P)
cid = 0
for i in range(len(P)):
    if lab[i] != -1:
        continue
    n = nb(i)
    if len(n) < MINPTS:
        continue
    lab[i] = cid
    q = list(n)
    while q:
        j = q.pop()
        if lab[j] == -1:
            lab[j] = cid
            m = nb(j)
            if len(m) >= MINPTS:
                q.extend(k for k in m if lab[k] == -1)
    cid += 1


def hull(pts):
    pts = sorted(set(pts))
    if len(pts) < 3:
        return pts

    def cr(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


C = defaultdict(list)
for i, c in enumerate(lab):
    if c >= 0:
        C[c].append(i)
out = []
for c, ix in C.items():
    if len(ix) < MINC:
        continue
    la = sum(P[i][0] for i in ix) / len(ix)
    lo = sum(P[i][1] for i in ix) / len(ix)
    h = hull([P[i] for i in ix])
    pad = 30 / KY   # 영역을 바깥으로 약 30m 넓힘
    hh = []
    for y, x in h:
        d = math.hypot(y - la, (x - lo) * math.cos(math.radians(la))) or 1e-9
        hh.append([round(y + (y - la) / d * pad, 5), round(x + (x - lo) / d * pad / math.cos(math.radians(la)), 5)])
    dong = Counter(rows[i]["법정동"] for i in ix).most_common(1)[0][0]
    sgg = Counter(rows[i]["시군구"] for i in ix).most_common(1)[0][0]
    sd = Counter(rows[i]["시도"] for i in ix).most_common(1)[0][0]
    out.append({"la": round(la, 5), "lo": round(lo, 5), "n": len(ix), "d": dong, "g": sgg, "s": sd, "h": hh})
for key, f in (("rg", "g"), ("rs", "s")):
    grp = defaultdict(list)
    for o in out:
        grp[o["s"] + "|" + o[f] if f == "g" else o[f]].append(o)
    for v in grp.values():
        for r, o in enumerate(sorted(v, key=lambda o: -o["n"]), 1):
            o[key] = r
SD = {"서울특별시": "서울", "경기도": "경기", "인천광역시": "인천", "부산광역시": "부산", "대구광역시": "대구", "대전광역시": "대전", "울산광역시": "울산",
      "세종특별자치시": "세종", "강원특별자치도": "강원", "충청북도": "충북", "충청남도": "충남", "전북특별자치도": "전북", "경상북도": "경북", "경상남도": "경남",
      "제주특별자치도": "제주", "전남광주통합특별시": "전남광주"}
res = [[o["la"], o["lo"], o["n"], o["d"], o["g"], o["rg"], SD.get(o["s"], o["s"][:2]), o["rs"], o["h"]] for o in sorted(out, key=lambda o: -o["n"])]
(ROOT / "docs" / "data" / "acad.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), "utf-8")
print(f"학원 {len(P)}곳 → 학원가 {len(res)}곳 (상위: {[(r[3], r[2]) for r in res[:8]]})")
