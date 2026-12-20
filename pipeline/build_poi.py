"""input/store/poi.csv → docs/data/poi/<i>_<j>.json (0.05° 격자 타일) + index.json

타일 하나 = [[분류, 위도, 경도, 상호], ...]. 분류: cv 편의점, mt 슈퍼마켓, cf 카페, ph 약국, hp 병원, cl 내과/소아과 의원.
출처: 소상공인시장진흥공단 상가(상권)정보(공공데이터포털).
"""
import csv, json, math, shutil
from collections import defaultdict
from pathlib import Path

R = Path(__file__).resolve().parent.parent
SRC = R / "input" / "store" / "poi.csv"
OUT = R / "docs" / "data" / "poi"
if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)
T = defaultdict(list)
with SRC.open(encoding="utf-8-sig") as f:
    for c, nm, la, lo in list(csv.reader(f))[1:]:
        la, lo = float(la), float(lo)
        T[f"{math.floor(la*20)}_{math.floor(lo*20)}"].append([c, la, lo, nm.strip()[:30]])
for k, v in T.items():
    (OUT / f"{k}.json").write_text(json.dumps(v, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
(OUT / "index.json").write_text(json.dumps(sorted(T), separators=(",", ":")), encoding="utf-8")
n = sum(map(len, T.values()))
sz = sum(p.stat().st_size for p in OUT.glob("*.json"))
print(f"  poi/: 타일 {len(T)}개, 생활시설 {n}곳, {sz/1e6:.1f}MB")
