"""지하철 그래프(출퇴근 시간 추정용). build.py가 부른다.

입력: OSM 노선 관계의 정차역 순서(input/osm/osm_transit.json lines[].stops = [[[역, 위도, 경도], ...], ...])
- attach(): 정차역을 역 목록의 번호로 바꾼다. 목록에 없는 역(OSM에 면으로 그려진 역, 모노레일 역)은 목록에 보탠다
- graph():  역마다 서는 노선(sl)과 이웃한 역의 연결(g: 역, 역, 노선, 분)

예전에는 선로가 역 점 150m 안을 지나는지로 이었다. 그래서 환승역이 빠지고(대림에 7호선 없음), 노선이 끊기고(판교-청계산입구),
서지 않는 역에 선 것으로 나왔다(GTX-A 광화문).

시간식: 직선거리(km) × A + 역마다 C(정차·가감속). 값은 운영기관 공식 자료에 맞췄다.
- 기본값 A·C: 부산교통공사 역 간 소요시간·표정속도(공공데이터포털 3033564·15142581, 2025-03-25), 광주교통공사 역 간 소요시간(15111482)
  → 부산 1~4호선·광주 1호선 전 구간이 공식 값과 3% 안에서 맞음
- OFF에 있는 노선은 공식 전 구간 소요시간에 맞도록 A를 노선마다 구한다
- OFF에 없는 노선(2·5·6호선, 인천2호선, 대구3호선, 용인경전철)은 기본값. 공식 값과의 차이는 check_transit.py가 본다
"""
import heapq
import math
import re
from collections import defaultdict

A, C = 1.07, .95
# 노선: [(한쪽 끝, 다른 끝, 공식 소요시간 분: 일반열차, 정차 포함), ...] — 2026-12-25 확인
# 코레일 = 광역전철 시각표(korail.com 열차시각표 xlsx, 평일 각역정차 열차 중앙값), 서울교통공사 = 공공데이터포털 3052776(2026-09-04)
OFF = {
    "1호선": [("인천", "소요산", 152.5), ("광운대", "신창(순천향대)", 174)],   # 코레일 2026-09-01부터. 역 간격이 다른 두 구간이라 A·C를 함께 구함
    "3호선": [("대화", "오금", 95.5)],                       # 코레일 2022-08-01부터
    "4호선": [("진접", "오이도", 130.5)],                    # 코레일 2026-08-22부터
    "7호선": [("장암", "온수", 87)],                         # 서울교통공사
    "8호선": [("별내", "모란", 51)],                         # 서울교통공사
    "9호선": [("개화", "중앙보훈병원", 79.8)],               # 서울시 news.seoul.go.kr/traffic/archives/1551 (2025-01-31)
    "우이신설선": [("북한산우이", "신설동", 23)],            # 위와 같음
    "신림선": [("샛강", "관악산", 18.1)],                    # 위와 같음
    "신분당선": [("신사", "광교", 42)],                      # 국토교통부 korea.kr newsId=156509018 (2022-05-26)
    "경강선": [("판교", "여주", 50.5)],                      # 코레일 2026-03-23부터
    "서해선": [("일산", "원시", 68.5)],                      # 코레일 2026-09-01부터
    "경의중앙선": [("문산", "용문", 169.5)],                 # 위와 같음
    "경춘선": [("상봉", "춘천", 81.5)],                      # 위와 같음
    "수인분당선": [("왕십리", "인천", 157.5)],               # 코레일 2026-08-22부터
    "공항철도": [("서울역", "인천공항2터미널", 66)],         # 인천시 자료(2022년 값, 일반열차)
    "GTX-A": [("운정중앙", "서울역", 22), ("수서", "동탄", 21)],   # 정책브리핑 korea.kr newsId=148940368 (2025-03-11). 서울역-수서는 아직 안 이어짐
    "김포골드라인": [("양촌", "김포공항", 32)],              # 김포시 gimpo.go.kr key=1483
    "인천1호선": [("검단호수공원", "송도달빛축제공원", 65)], # 인천교통공사 공공데이터포털 15051206 (2025-04-12)
    "의정부경전철": [("발곡", "탑석", 20)],                  # 운영사 시각표 ulrt.co.kr
    "대전 1호선": [("판암", "반석", 40)],                    # 대전교통공사 djtc.kr
    "대구 1호선": [("설화명곡", "하양", 67)],                # 대구교통공사 공공데이터포털 15061836 (2025-12-31)
    "대구 2호선": [("문양", "영남대", 55)],                  # 대구교통공사 15061835 (2025-12-31)
    "부산 1호선": [("노포", "다대포해수욕장", 78)],          # 부산교통공사 표정속도 × 영업거리 15142581·3033564 (2025-03-25), 아래 셋도 같음
    "부산 2호선": [("장산", "양산", 85)],
    "부산 3호선": [("수영", "대저", 34)],
    "부산 4호선": [("미남", "안평", 25)],
    "부산김해경전철": [("사상", "가야대", 40.5)],            # 운영사 시각표 bglrt.com (2017-12-01부터)
    "동해선": [("부전", "태화강", 76)],                      # 코레일 2026-09-01부터 (2026-12-31부터 북울산까지 연장)
    "광주 1호선": [("녹동", "평동", 38.4)],                  # 광주교통공사 15111482 (2022-12-30)
}
# OSM 노선 관계에서 빠진 정차역: (노선, 앞 역, 뒤 역) 사이에 넣을 역
GAP = {("GTX-A", "수서", "구성"): "성남", ("경의중앙선", "원덕", "지평"): "용문"}
# 이름이 다른 환승역(서로 갈아탈 수 있음)
ALIAS = [("이수", "총신대입구(이수)")]
SAME, NEAR = .55, .2   # 이름이 같으면 이 거리(km) 안, 이름이 다르면(오타·빈 이름) 이 거리 안이면 같은 역


def _km(a, b):
    return math.hypot((a[0] - b[0]) * 111.0, (a[1] - b[1]) * 111.0 * math.cos(math.radians(a[0])))


def _n(s):
    return re.sub(r"\s", "", s)


def _b(s):   # 견주기용 이름: 괄호·'역' 뺌('서울역' = '서울')
    return re.sub(r"\(.*?\)", "", _n(s)).removesuffix("역") or _n(s)


def attach(st, seqs, names):
    """st: [[역, 위도, 경도], ...] (빠진 역을 뒤에 보탬), seqs: 노선마다 [정차역 순서, ...] → 노선마다 [역 번호 순서, ...]"""
    full, base = defaultdict(list), defaultdict(list)
    for i, s in enumerate(st):
        full[_n(s[0])].append(i); base[_b(s[0])].append(i)
    n0, out, new, twin = len(st), [], {}, []
    for li, qs in enumerate(seqs):
        rs = []
        for q in qs:
            r = []
            for nm, la, lo in q:
                d = lambda i: _km((la, lo), st[i][1:3])
                k = (li, _n(nm))
                c = [new[k][0]] if k in new else [i for i in full[k[1]] if d(i) <= SAME] or [i for i in base[_b(nm)] if d(i) <= SAME] or [i for i in range(n0) if d(i) <= NEAR]
                if c:
                    i = min(c, key=d)
                else:                                   # 목록에 없는 역
                    i = len(st); new[k] = (i, []); st.append([nm, la, lo])
                    twin += [(j, i) for j in base[_b(nm)] if d(j) <= 3][:1]
                    full[k[1]].append(i); base[_b(nm)].append(i)
                if k in new:                            # 상·하행 승강장의 가운데
                    ps = new[k][1]; ps.append((la, lo))
                    st[i][1:3] = [round(sum(p[x] for p in ps) / len(ps), 5) for x in (0, 1)]
                if not r or r[-1] != i:
                    r.append(i)
            rs.append(r)
        out.append(rs)
    # 가까이에 이름만 같은 두 역(2호선 신촌·경의중앙선 신촌): 노선이 많거나 번호 노선인 쪽이 이름을 갖고, 다른 쪽은 '이름(노선)'
    ln = lambda i: [names[li] for li, rs in enumerate(out) if any(i in r for r in rs)]
    for a, b in twin:
        x = min((a, b), key=lambda i: (len(ln(i)), any("호선" in n for n in ln(i))))
        st[x][0] = f"{st[x][0]}({(ln(x) or ['철도'])[0]})"
    print(f"지하철 역: 목록에 없던 정차역 {len(st) - n0}곳 보탬", [s[0] for s in st[n0:]], "· 이름만 같은 역", [(st[a][0], st[b][0]) for a, b in twin])
    return out


def _short(ed, a, b, skip=None, lim=math.inf):
    """ed {(i, j): km}에서 a → b 최단 (km, 구간 수). 없으면 None"""
    adj = defaultdict(list)
    for (u, v), w in ed.items():
        if (u, v) != skip and w < lim:
            adj[u].append((v, w)); adj[v].append((u, w))
    best, h = {a: 0}, [(0, 0, a)]
    while h:
        x, k, u = heapq.heappop(h)
        if u == b:
            return x, k
        if x > best[u]:
            continue
        for v, w in adj[u]:
            if x + w < best.get(v, math.inf):
                best[v] = x + w; heapq.heappush(h, (x + w, k + 1, v))
    return None


def graph(st, stops, names):
    """→ (sl, g). sl[역] = 서는 노선 번호들, g = [[역, 역, 노선, 분], ...]"""
    sl, g = [set() for _ in st], []
    at = defaultdict(list)
    for i, s in enumerate(st):
        at[_b(s[0])].append(i)
    def near(nm, i):
        if not at[_b(nm)]:
            raise SystemExit(f"GAP의 '{nm}' 역이 역 목록에 없음 → transit_graph.py GAP의 역 이름 확인")
        return min(at[_b(nm)], key=lambda j: _km(st[i][1:3], st[j][1:3]))
    for li, qs in enumerate(stops):
        ed = {}
        for r in qs:
            for a, b in zip(r, r[1:]):
                x, y = _b(st[a][0]), _b(st[b][0])
                mid = GAP.get((names[li], x, y)) or GAP.get((names[li], y, x))
                for u, v in ([(a, near(mid, a)), (near(mid, a), b)] if mid else [(a, b)]):
                    ed[(min(u, v), max(u, v))] = _km(st[u][1:3], st[v][1:3])
        # 일부 구간만 적힌 관계가 만든 건너뛴 연결: 더 짧은 연결들로 이어지면 뺀다
        for (a, b), d in sorted(ed.items(), key=lambda x: -x[1]):
            p = _short(ed, a, b, (a, b), d)
            if p and p[0] <= d * 1.35 + .5:
                del ed[(a, b)]
        ids = {i for e in ed for i in e}
        rate, eq = {}, defaultdict(list)                # 역 → (A, C): 공식 값이 있는 조각만(GTX-A는 두 조각이 따로)
        for f, t, m in OFF.get(names[li], []):
            u, v = (next((i for i in ids if _b(st[i][0]) == _b(x)), None) for x in (f, t))
            w = _short(ed, u, v) if u is not None and v is not None else None
            if not w:   # 역 이름이 바뀌었거나 노선이 중간에 끊김
                raise SystemExit(f"{names[li]}: 공식 소요시간의 {f}~{t}을(를) 잇지 못함" + "".join(f" · '{x}' 역 없음" for x, i in ((f, u), (t, v)) if i is None) + " → transit_graph.py OFF의 역 이름이나 osm_transit.json의 stops 확인")
            eq[frozenset(i for i in ids if _short(ed, u, i))].append((*w, m))
        for part, q in eq.items():
            if len(q) == 2:                             # 공식 값이 둘이면 A·C를 함께
                (x1, n1, m1), (x2, n2, m2) = q; D = x1 * n2 - x2 * n1
                r = ((m1 * n2 - m2 * n1) / D, (x1 * m2 - x2 * m1) / D)
            else:
                r = ((q[0][2] - C * q[0][1]) / q[0][0], C)
            assert .4 < r[0] < 1.5 and .5 < r[1] < 2.5, (names[li], r)   # 공식 값이나 역 순서가 틀리면 여기서 멈춤
            rate.update({i: r for i in part})
        for (a, b), d in ed.items():
            k, c = rate.get(a, (A, C))
            sl[a].add(li); sl[b].add(li); g.append([a, b, li, round(d * k + c, 1)])
    ix = {_n(s[0]): i for i, s in enumerate(st)}
    for x, y in ALIAS:   # 이름이 다른 환승역: 한쪽에 다른 쪽 노선이 0분 거리로 선 것으로
        i, j = ix.get(_n(x)), ix.get(_n(y))
        if i is not None and j is not None:
            for li in sorted(sl[j] - sl[i]):
                sl[i].add(li); g.append([min(i, j), max(i, j), li, 0.0])
    print("지하철 그래프: 역", sum(1 for x in sl if x), "연결", len(g))
    return [sorted(x) for x in sl], sorted(g)
