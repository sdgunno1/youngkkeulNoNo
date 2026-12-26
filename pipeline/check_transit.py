"""지하철 노선 나눔 자가 점검: docs/data/core.json의 TRANSIT.lines를 읽어
- 번호 노선(1~9호선)이 도시권별로 나뉘었는지(한 노선의 선로가 모두 같은 도시권인지)
- 이름이 겹치지 않는지, 공사 중인 광주 2호선이 빠졌는지
- 색이 운영기관 공식 노선색 표(build.py LCOL과 같은 값)와 맞는지
- 노선 수가 화면 한도(64개, app.ts 노선 비트 묶음) 안인지
- 출퇴근 그래프(sl·g): 노선마다 역이 한 줄로 이어졌는지, 환승역에 두 노선이 다 서는지, 서지 않는 역에 서지 않는지, 전 구간 시간이 공식 값과 맞는지
실행: py -X utf8 pipeline/check_transit.py   (build.py로 docs/data를 만든 뒤)
"""
import heapq, json, math, re, sys
from pathlib import Path
from transit_graph import OFF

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
# ── 출퇴근 그래프 ──
T = core["TRANSIT"]; ST, SL, G = T["stations"], T["sl"], T["g"]
LI = {n: i for i, n in enumerate(names)}
adj = {}
for a, b, li, m in G:
    adj.setdefault((a, li), []).append((b, m)); adj.setdefault((b, li), []).append((a, m))


def reach(i, li):
    """역 i에서 노선 li만 타고 갈 수 있는 역 → 분"""
    d = {i: 0.0}; h = [(0.0, i)]
    while h:
        x, u = heapq.heappop(h)
        if x > d[u]:
            continue
        for v, m in adj.get((u, li), []):
            if x + m < d.get(v, 1e9):
                d[v] = x + m; heapq.heappush(h, (x + m, v))
    return d


part = {}
for n, li in LI.items():
    ids = [i for i, x in enumerate(SL) if li in x]; left = set(ids); k = 0
    while left:
        left -= set(reach(next(iter(left)), li)); k += 1
    if k != 1:
        part[n] = k
eq("노선마다 한 줄로 이어짐(GTX-A는 서울역-수서가 아직 안 이어져 두 조각)", part, {"GTX-A": 2})
eq("모든 연결의 두 역에 그 노선이 섬", [g for g in G if g[2] not in SL[g[0]] or g[2] not in SL[g[1]]], [])
AT = {}
for i, x in enumerate(ST):
    AT.setdefault(x[0], []).append(i)
serve = lambda s, n: any(LI[n] in SL[i] for i in AT.get(s, []))
for s, n, want in [("대림", "7호선", True), ("대림", "2호선", True), ("부천시청", "7호선", True), ("수리산", "4호선", True), ("신촌", "2호선", True), ("신촌(경의중앙선)", "경의중앙선", True),
                   ("이수", "4호선", True), ("이수", "7호선", True), ("종로3가", "5호선", True), ("동묘앞", "6호선", True), ("동작", "4호선", True), ("김포공항", "서해선", True), ("성남", "GTX-A", True),
                   ("황금", "대구 3호선", True), ("광화문", "GTX-A", False), ("시청", "GTX-A", False), ("서강대", "공항철도", False)]:
    eq(f"{s}에 {n} {'섬' if want else '안 섬'}", serve(s, n), want)
near = lambda a, b, n: any(v in AT[b] for i in AT[a] for v, _ in adj.get((i, LI[n]), []))
for a, b, n in [("판교", "청계산입구", "신분당선"), ("노량진", "용산", "1호선"), ("이촌", "동작", "4호선"), ("고속터미널", "내방", "7호선"), ("광화문", "종로3가", "5호선"), ("마포", "여의나루", "5호선")]:
    eq(f"{n} {a}-{b} 이웃", near(a, b, n), True)
# 이름이 같으면 갈아타는 역으로 보므로(commute.ts), 이름이 같은 두 역은 1km 안이어야 함
eq("이름이 같은데 1km 넘게 떨어진 역", sorted({ST[v[0]][0] for v in AT.values() for i in v if SL[i] and SL[v[0]] and km(*ST[v[0]][1:3], *ST[i][1:3]) > 1}), [])
# 전 구간 시간(분): 맞추는 데 쓴 공식 값(OFF)과 2% 안
def mins(n, a, b):
    return min((reach(i, LI[n]).get(j, 1e9) for i in AT[a] for j in AT[b]), default=1e9)


for n, vs in OFF.items():
    for a, b, m in vs:
        d = mins(n, a, b); eq(f"{n} {a}-{b} {m}분 ±2%", abs(d - m) <= max(1, m * .02) or round(d, 1), True)
# 맞추는 데 쓰지 않은 공식 값과 10% 안: 코레일 시각표(2026-08·09), 서울교통공사(2026-09-04), 인천·대구교통공사
for n, a, b, m in [("1호선", "인천", "서울역", 68.5), ("1호선", "인천", "연천", 168), ("1호선", "서울역", "청량리", 18), ("3호선", "지축", "오금", 67.5), ("4호선", "불암산", "오이도", 115), ("4호선", "진접", "남태령", 68),
                   ("수인분당선", "왕십리", "수원", 81), ("경의중앙선", "문산", "서울역", 63), ("서해선", "대곡", "원시", 57.5), ("인천1호선", "계양", "송도달빛축제공원", 56), ("대구 1호선", "설화명곡", "안심", 55)]:
    d = mins(n, a, b); eq(f"{n} {a}-{b} {m}분 ±10%", abs(d - m) <= m * .1 or round(d, 1), True)
loop = {i for i, x in enumerate(SL) if LI["2호선"] in x} - {i for s in ("용답", "신답", "용두", "신설동", "도림천", "양천구청", "신정네거리", "까치산") for i in AT[s]}
d = sum(m for a, b, li, m in G if li == LI["2호선"] and a in loop and b in loop); eq("2호선 한 바퀴 90분 ±10%", abs(d - 90) <= 9 or round(d, 1), True)
# 기본식을 쓰는 나머지 노선. 5·6호선은 모든 구간의 합(서울교통공사 값이 두 갈래 합·응암순환 포함), 인천2호선은 경인일보 2026-07-28, 대구3호선은 연합뉴스 2015-04-22(공식 원문 못 찾음), 용인은 운영사 표정속도로 계산
for n, a, b, m in [("5호선", None, None, 109.5), ("6호선", None, None, 75), ("인천2호선", "검단오류", "운연", 53.8), ("대구 3호선", "칠곡경대병원", "용지", 48), ("용인경전철", "기흥", "전대·에버랜드", 29.8)]:
    d = mins(n, a, b) if a else sum(g[3] for g in G if g[2] == LI[n]); eq(f"{n} {a or '모든 구간'}{'-' + b if b else ''} {m}분 ±10%", abs(d - m) <= m * .1 or round(d, 1), True)
print(f"노선 {len(L)}개:", ", ".join(names))
print(f"실패 {bad}건" if bad else "모두 통과")
sys.exit(1 if bad else 0)
