"""지하철 노선 나눔 자가 점검: docs/data/core.json의 TRANSIT.lines를 읽어
- 번호 노선(1~9호선)이 도시권별로 나뉘었는지(한 노선의 선로가 모두 같은 도시권인지)
- 이름이 겹치지 않는지, 공사 중인 광주 2호선이 빠졌는지
- 색이 운영기관 공식 노선색 표(build.py LCOL과 같은 값)와 맞는지
- 노선 수가 화면 한도(64개, app.ts 노선 비트 묶음) 안인지
실행: py -X utf8 pipeline/check_transit.py   (build.py로 docs/data를 만든 뒤)
"""
import json, math, re, sys
from pathlib import Path

core = json.loads((Path(__file__).resolve().parent.parent / "docs" / "data" / "core.json").read_text("utf-8"))
L = core["TRANSIT"]["lines"]
METRO = {"부산": (35.15, 129.06), "대구": (35.87, 128.60), "광주": (35.15, 126.85), "대전": (36.35, 127.38), "울산": (35.54, 129.31)}
COL = {("수도권", "1"): "#0052A4", ("수도권", "2"): "#00A84D", ("수도권", "3"): "#EF7C1C", ("수도권", "4"): "#00A4E3",
       ("부산", "1"): "#F06A00", ("부산", "2"): "#81BF48", ("부산", "3"): "#BB8C00", ("부산", "4"): "#217DCB",
       ("대구", "1"): "#D93F5C", ("대구", "2"): "#00AA80", ("대구", "3"): "#FFB100",
       ("광주", "1"): "#009088", ("대전", "1"): "#007448"}


def km(a, b, c, d):   # build.py km과 같은 식
    return math.hypot((a - c) * 111.0, (b - d) * 111.0 * math.cos(math.radians(a)))


def metro(w):
    m = w[len(w) // 2]
    c = min(METRO, key=lambda c: km(m[0], m[1], *METRO[c]))
    return c if km(m[0], m[1], *METRO[c]) <= 45 or m[0] < 36.5 else "수도권"


bad = 0
def eq(name, got, want):
    global bad
    ok = got == want
    bad += not ok
    print(("OK  " if ok else "FAIL") + f" {name}: {got}" + ("" if ok else f" (기대 {want})"))


names = [l["n"] for l in L]
eq("노선 이름 겹침 없음", sorted({n for n in names if names.count(n) > 1}), [])
eq("공사 중 광주 2호선 없음", [n for n in names if re.fullmatch(r"광주 2호선", n)], [])
eq("노선 수 64개 미만", len(L) < 64, True)
for l in L:
    m = re.fullmatch(r"(?:(부산|대구|광주|대전|울산) )?(\d+)호선", l["n"])
    if not m:
        continue
    city = m.group(1) or "수도권"
    cities = sorted({metro(w) for w in l["w"] if w})
    eq(f'{l["n"]} 선로 도시권', cities, [city])
    if (city, m.group(2)) in COL:
        eq(f'{l["n"]} 색', l["c"].upper(), COL[(city, m.group(2))].upper())
print(f"노선 {len(L)}개:", ", ".join(names))
print(f"실패 {bad}건" if bad else "모두 통과")
sys.exit(1 if bad else 0)
