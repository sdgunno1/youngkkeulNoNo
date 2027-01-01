"""영끌노노 내집 찾기 — 사이트 빌드
입력: input/ (공공데이터·OSM 가공본)  출력: docs/ (GitHub Pages)
- docs/index.html            화면(자료 없음, 필요할 때 data/에서 불러옴)
- docs/data/core.json        구·시 요약, 지표, 큰 회사, 지하철, 철도, 택지, 규제지역
- docs/data/apt/<코드>.json   구·시별 단지와 실거래(지도 확대·단지 열 때 불러옴)
- docs/data/search.json      검색용 단지 목록
- docs/data/school.json      학교 위치, docs/data/hakgu.json 초등학교 통학구역
실거래 기간: input/molit에 있는 가장 최근 달까지 12개월
"""
import math, csv, json, os, re
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
import kapt_match
import notrade
from transit_graph import attach, graph

ROOT = Path(__file__).resolve().parent.parent
IN = ROOT / "input"
OUT = ROOT / "docs"
_yms = sorted({p.stem.split("_")[1] for p in (IN / "molit").glob("*_*.csv")})
END_YM = _yms[-1]
_y, _m = int(END_YM[:4]), int(END_YM[4:]) - 11
if _m <= 0:
    _y, _m = _y - 1, _m + 12
T0 = date(_y, _m, 1)
START_YM = f"{_y}{_m:02d}"
_hy, _hm = int(END_YM[:4]), int(END_YM[4:]) - 35       # 가격 흐름 그래프용 36개월
while _hm <= 0:
    _hy, _hm = _hy - 1, _hm + 12
HIST_YM = f"{_hy}{_hm:02d}"
MONTHS = []
_yy, _mm = _hy, _hm
while f"{_yy}{_mm:02d}" <= END_YM:
    MONTHS.append(f"{_yy}{_mm:02d}"); _mm += 1
    if _mm > 12:
        _yy, _mm = _yy + 1, 1

# 구·시 중심 근사 좌표(목업용, 수 km 오차 가능) — 시제품에서 통계청 경계 중심점으로 교체
CEN = {
 "11110":(37.594,126.977),"11140":(37.560,126.996),"11170":(37.531,126.980),"11200":(37.551,127.041),
 "11215":(37.546,127.086),"11230":(37.582,127.055),"11260":(37.598,127.093),"11290":(37.606,127.018),
 "11305":(37.643,127.011),"11320":(37.669,127.032),"11350":(37.652,127.075),"11380":(37.619,126.927),
 "11410":(37.578,126.939),"11440":(37.559,126.908),"11470":(37.525,126.856),"11500":(37.561,126.823),
 "11530":(37.494,126.856),"11545":(37.461,126.901),"11560":(37.522,126.910),"11590":(37.499,126.952),
 "11620":(37.467,126.945),"11650":(37.473,127.031),"11680":(37.497,127.063),"11710":(37.505,127.115),
 "11740":(37.550,127.147),
 "28125":(37.474,126.630),"28155":(37.492,126.490),"28177":(37.450,126.663),"28185":(37.405,126.660),
 "28200":(37.440,126.731),"28237":(37.497,126.722),"28245":(37.538,126.737),"28275":(37.530,126.676),
 "28290":(37.598,126.665),"28710":(37.710,126.450),"28720":(37.230,126.150),
 "41111":(37.304,127.010),"41113":(37.258,126.972),"41115":(37.282,127.019),"41117":(37.259,127.047),
 "41131":(37.450,127.146),"41133":(37.432,127.162),"41135":(37.378,127.112),"41150":(37.738,127.034),
 "41171":(37.394,126.923),"41173":(37.393,126.957),"41192":(37.504,126.772),"41194":(37.482,126.796),
 "41196":(37.524,126.796),"41210":(37.452,126.866),"41220":(36.992,127.085),"41250":(37.903,127.061),
 "41271":(37.310,126.854),"41273":(37.317,126.795),"41281":(37.637,126.833),"41285":(37.660,126.775),
 "41287":(37.677,126.746),"41290":(37.429,126.988),"41310":(37.594,127.130),"41360":(37.636,127.216),
 "41370":(37.150,127.070),"41390":(37.380,126.803),"41410":(37.362,126.935),"41430":(37.345,126.968),
 "41450":(37.539,127.215),"41461":(37.234,127.202),"41463":(37.280,127.115),"41465":(37.322,127.098),
 "41480":(37.730,126.765),"41500":(37.272,127.435),"41550":(37.008,127.280),"41570":(37.615,126.716),
 "41591":(37.207,126.831),"41593":(37.217,126.951),"41595":(37.206,127.033),"41597":(37.200,127.090),
 "41610":(37.429,127.255),"41630":(37.785,127.046),"41650":(37.895,127.200),"41670":(37.298,127.637),
 "41800":(38.096,127.075),"41820":(37.831,127.510),"41830":(37.492,127.488),
}
# 시·도 이름·코드 표는 pipeline/sido.py 한곳(화면 web/src/map/sido.ts와 같은 표)
from sido import SIDO, SIDO_OF, SUDO, METRO_CODES
# 인천 2026 개편 구 → KOSIS 지표가 있는 옛 구
INCHEON_OLD = {"제물포구": "중구", "영종구": "중구", "서해구": "서구", "검단구": "서구"}
# 규제지역(투기과열지구·조정대상지역) — 정책브리핑 공식 발표 기준
#  2025-10-15 서울 25개 자치구 + 경기 12곳 지정 (korea.kr newsId=148952155)
#  2026-06-30 화성시 동탄구·용인시 기흥구·구리시 추가, 7월 1일 효력 (newsId=148967354)
#  2026-12-18 "수도권 내 투기과열지구와 조정대상지역도 현행대로 유지" (newsId=148978329)
REG_AS_OF = "2026-12-18"
REG_GG = {"과천시", "광명시", "성남시 분당구", "성남시 수정구", "성남시 중원구", "수원시 영통구", "수원시 장안구",
          "수원시 팔달구", "안양시 동안구", "용인시 수지구", "의왕시", "하남시",
          "화성시 동탄구", "용인시 기흥구", "구리시"}
BLOG = {("인천", "서구"): ("2022.11.05 루원, 검로푸, 검단", "https://blog.naver.com/sdgunno11/222921205899"),
        ("인천", "부평구"): ("2022.12.17 부천/부평 임장기", "https://blog.naver.com/sdgunno11/222958436589"),
        ("경기", "부천시"): ("2022.12.17 부천/부평 임장기", "https://blog.naver.com/sdgunno11/222958436589")}

src = (IN / "sudogwon_location.html").read_text(encoding="utf-8")
D = json.loads(re.search(r"const D=(\[.*?\]);\n", src, re.S).group(1))
DIDX = {(r["sido"], r["name"]): i for i, r in enumerate(D)}
for r in D:
    b = BLOG.get((r["sido"], r["name"]))
    r["blog"] = {"t": b[0], "u": b[1]} if b else None
    r.pop("price", None)
    r["detail"].pop("가격", None)
# 지역 지표 출처: 지표 파일의 '출처' 줄에서 모은 날짜와 항목별 기준 연도를 읽어 화면에 보여 줌(지표 파일은 한 번 모은 정적 자료)
IND_SRC = {"asOf": "", "yr": []}
_m = re.search(r"<b>출처</b>(.*?)</div>", src, re.S)
if _m:
    _t = re.sub(r"\s+", " ", _m.group(1))
    _d = re.search(r"(\d{4}-\d{2}-\d{2}) 수집", _t)
    IND_SRC["asOf"] = _d.group(1) if _d else ""
    for _lab, _key in (("급여·일자리 자족도", "DT_133001N"), ("고용률·통근", "INH_1ES3A"), ("학원", "DT_1YL21191"), ("학급당 학생", "DT_1YL15001"),
                       ("녹지", "DT_1YL202105E"), ("문화시설", "DT_1YL20931"), ("인구·노후주택", "DT_1YL20651E")):
        _y = re.search(re.escape(_key) + r"[^,()]*?, (\d{4})(\d{2})?\)", _t)
        if _y:   # 지역별고용조사는 반기 자료(202601 = 2026년 상반기)
            IND_SRC["yr"].append([_lab, _y.group(1) + ({"01": " 상반기", "02": " 하반기"}.get(_y.group(2), "") if _y.group(2) else "")])
print("지역 지표 출처:", IND_SRC)

# 구·시 목록(하위 구가 있는 상위 시는 제외)
rows = []
for line in (IN / "sgg_codes.tsv").read_text(encoding="utf-8").splitlines():
    code, name = line.split("\t")
    rows.append((code, name.strip().split()))
codes = {c for c, _ in rows}
LEAF = []
for code, parts in rows:
    if code.endswith("0") and any(c != code and c[:4] == code[:4] for c in codes):
        continue
    sido = SIDO[parts[0]]
    if len(parts) == 1:                       # 세종(시도 = 시)
        parent = short = full = "세종시"
    elif len(parts) == 3:                     # 시 + 일반구
        parent, short, full = parts[1], parts[2], f"{parts[1]} {parts[2]}"
    else:
        parent = short = full = parts[1]
    if sido == "인천":
        parent = INCHEON_OLD.get(short, short)
    reg = 0
    if sido == "서울" or (sido == "경기" and full in REG_GG):
        reg = 1
    lat, lng = CEN.get(code, (None, None))
    LEAF.append({"c": code, "s": sido, "n": short, "f": full, "lat": lat, "lng": lng, "_sf": parts[0], "m": 1 if sido in SUDO else 0,
                 "ri": DIDX.get((sido, parent), -1), "reg": reg})
LI = {l["c"]: i for i, l in enumerate(LEAF)}

# 단지별 거래 묶기
apts = {}
JIBUN = {}
GU = defaultdict(Counter)                    # 단지가 신고된 구: 구 코드가 잘못 신고된 거래가 드물게 있어 거래가 많은 쪽으로 정함
for p in sorted((IN / "molit").glob("*.csv")):
    code = p.name[:5]
    if code not in LI or not (HIST_YM <= p.stem.split("_")[1] <= END_YM):
        continue
    with open(p, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            key = r["aptSeq"] or f'{code}|{r["umdNm"]}|{r["aptNm"]}'
            a = apts.get(key)
            if a is None:
                by = int(r["buildYear"]) if r["buildYear"].isdigit() else 0
                a = apts[key] = [r["aptNm"].strip(), LI[code], r["umdNm"].strip(), by, []]
                JIBUN[key] = set()
            GU[key][code] += 1
            if r.get("jibun"):
                JIBUN[key].add((r["sggCd"], r["umdNm"].strip(), r["jibun"].strip()))
            d = (date(int(r["dealYear"]), int(r["dealMonth"]), int(r["dealDay"])) - T0).days
            fl = int(r["floor"]) if r["floor"].lstrip("-").isdigit() else 0
            # [계약일(기준일부터 날수, 음수=1년 전보다 이전), 전용㎡, 가격(만원), 층, 해제, 직거래]
            a[4] += [d, round(float(r["excluUseAr"]), 2), int(r["dealAmount"].replace(",", "")), fl,
                     1 if r["cdealType"].strip() else 0, 1 if r.get("dealingGbn", "").strip() == "직거래" else 0]
for k, a in apts.items():
    a[1] = LI[GU[k].most_common(1)[0][0]]

# ── OSM으로 위치 넣기(© OpenStreetMap contributors, ODbL) ──
# 1) 행정 경계(구·동)로 구 중심점을 실제 값으로 교체
# 2) 단지명이 OSM과 같고, 그 위치가 같은 구(가능하면 같은 동) 안이면 '단지 위치'
# 3) 못 맞추면 그 단지의 법정동 경계 중심 '동 위치(근사)'
def norm(s):
    s = re.sub(r"\(.*?\)|\[.*?\]", "", s)
    s = re.sub(r"(\d+)\s*(차|단지)", r"\1", s)
    s = re.sub(r"아파트|APT|apt|[\s\-·.,'&]", "", s)
    return s.lower()

def dbase(s):
    s = s.split()[0] if s.split() else s
    s = re.sub(r"(제?\d+)?(가)?(본)?(동|읍|면|리)$", "", s)
    return re.sub(r"\d+$", "", s)

def km(a, b, c, d):
    return math.hypot((a - c) * 111.0, (b - d) * 111.0 * math.cos(math.radians(a)))

def pip(lat, lng, poly):
    bb = poly["bbox"]
    if not (bb[0] <= lat <= bb[2] and bb[1] <= lng <= bb[3]):
        return False
    for ring in poly["rings"]:
        inside, j = False, len(ring) - 1
        for i in range(len(ring)):
            yi, xi = ring[i]; yj, xj = ring[j]
            if (yi > lat) != (yj > lat) and lng < (xj - xi) * (lat - yi) / (yj - yi + 1e-12) + xi:
                inside = not inside
            j = i
        if inside:
            return True
    return False

def centroid(poly):
    ring = max(poly["rings"], key=len)
    A = cx = cy = 0.0
    for (y1, x1), (y2, x2) in zip(ring, ring[1:] + ring[:1]):
        c = x1 * y2 - x2 * y1
        A += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c
    if abs(A) < 1e-12:
        return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    return cy / (3 * A), cx / (3 * A)

ADM = json.loads((IN / "osm" / "osm_admin.json").read_text(encoding="utf-8"))
SPOLY = {g["name"]: g for g in ADM if g["lv"] == 4}
if "전남광주통합특별시" not in SPOLY and "광주광역시" in SPOLY and "전라남도" in SPOLY:   # 2026 통합 전 OSM 경계 합치기
    _g, _j = SPOLY["광주광역시"], SPOLY["전라남도"]
    SPOLY["전남광주통합특별시"] = {"lv": 4, "name": "전남광주통합특별시", "rings": _g["rings"] + _j["rings"],
                                "bbox": [min(_g["bbox"][0], _j["bbox"][0]), min(_g["bbox"][1], _j["bbox"][1]), max(_g["bbox"][2], _j["bbox"][2]), max(_g["bbox"][3], _j["bbox"][3])]}
LPOLY = {}
for i, l in enumerate(LEAF):
    sp = SPOLY.get(l.pop("_sf"))
    if l["s"] == "세종" and sp:
        cs = [sp]
    else:
        cs = [g for g in ADM if g["lv"] in (6, 7) and g["name"] == l["n"]]
    if l["lat"] is not None:
        cs = [g for g in cs if km(*centroid(g), l["lat"], l["lng"]) < 30]
    elif sp:                                  # 수도권 밖: 그 시도 경계 안에 있는 같은 이름
        cs = [g for g in cs if pip(*centroid(g), sp)]
        if len(cs) > 1 and l["f"] != l["n"]:  # 같은 시도에 같은 이름 구가 여럿이면 상위 시 경계 안의 것
            par = [g for g in ADM if g["lv"] == 6 and g["name"] == l["f"].split()[0] and pip(*centroid(g), sp)]
            if par:
                cs = [g for g in cs if pip(*centroid(g), par[0])] or cs
    if l["lat"] is None and cs:
        l["lat"], l["lng"] = centroid(cs[0])
    elif l["lat"] is None and sp:
        l["lat"], l["lng"] = centroid(sp)
    if cs:
        g = min(cs, key=lambda g: km(*centroid(g), l["lat"], l["lng"]))
        LPOLY[i] = g
        la, lo = centroid(g)
        if pip(la, lo, g) or l["lat"] is None:          # 오목한 모양이면 대략값 유지
            l["lat"], l["lng"] = round(la, 5), round(lo, 5)
for i, g in LPOLY.items():                # 규제지역 표시용 구 경계(가볍게 솎음)
    LEAF[i]["poly"] = [[[round(p[0], 4), round(p[1], 4)] for p in rg[:: max(1, len(rg) // 300)]] for rg in g["rings"] if len(rg) > 20]
print("구 경계 찾음:", len(LPOLY), "/", len(LEAF), "없음:", [l["s"] + " " + l["f"] for i, l in enumerate(LEAF) if i not in LPOLY])
_nol = [i for i, l in enumerate(LEAF) if l["lat"] is None]
if _nol:
    print("  위치 못 찾은 구·시:", [LEAF[i]["s"] + " " + LEAF[i]["f"] for i in _nol])
DONG = defaultdict(list)            # (leaf, 동 기본이름) → 동 경계들
for g in ADM:
    if g["lv"] != 8:
        continue
    la, lo = centroid(g)
    for i, lp in LPOLY.items():
        if pip(la, lo, lp):
            DONG[(i, dbase(g["name"]))].append(g)
            break

def leaf_of(la, lo, hint):
    if hint in LPOLY and pip(la, lo, LPOLY[hint]):
        return hint
    return None

OSM = defaultdict(list)
with open(IN / "osm" / "osm_apts.csv", encoding="utf-8-sig") as f:
    for r in csv.DictReader(f):
        n = norm(r["name"])
        if len(n) < 2 or re.fullmatch(r"[0-9a-z]*동?|제?\d+동|[a-z]동", n):
            continue
        OSM[n].append((float(r["lat"]), float(r["lng"])))
OSM_KEYS = sorted(k for k in OSM if len(k) >= 4)

def cluster(pts, best):
    near = [p for p in pts if km(best[0], best[1], p[0], p[1]) <= 0.6]
    return round(sum(p[0] for p in near) / len(near), 6), round(sum(p[1] for p in near) / len(near), 6)

def locate(name, li, umd):
    n = norm(name)
    if len(n) < 2 or li not in LPOLY:
        return None
    cands = OSM.get(n, [])
    fz = not cands   # 이름이 정확히 같지 않고 앞·뒤 일부로 맞춘 경우(다른 단지에 잘못 붙을 수 있어 지번 좌표로 확인)
    if not cands and len(n) >= 4:
        cands = [p for k in OSM_KEYS if k.startswith(n) or n.startswith(k) for p in OSM[k]]
    own = [p for p in cands if leaf_of(p[0], p[1], li) == li]
    if not own and len(n) >= 7:
        # OSM 이름 앞에 동네 이름이 붙은 경우(예: '봉담중흥S-클래스센트럴에듀아파트' ↔ 실거래 '중흥S-클래스센트럴에듀')
        own = [p for k in OSM_KEYS if k.endswith(n) and 1 <= len(k) - len(n) <= 4 for p in OSM[k] if leaf_of(p[0], p[1], li) == li]
    if not own:
        return None
    dongs = DONG.get((li, dbase(umd)), [])
    same = [p for p in own if any(pip(p[0], p[1], g) for g in dongs)]
    if same:
        return cluster(same, same[0]) + (True, fz)
    spots = {(round(p[0], 2), round(p[1], 2)) for p in own}
    if len(spots) == 1 or (len(spots) <= 2 and max(km(*own[0], *p) for p in own) <= 1.2):
        return cluster(own, own[0]) + (False, fz)   # 구 안에 그 이름이 한 곳뿐
    return None

def dong_pos(li, umd):
    gs = DONG.get((li, dbase(umd)))
    if not gs:
        return None
    cs = [centroid(g) for g in gs]
    return round(sum(c[0] for c in cs) / len(cs), 6), round(sum(c[1] for c in cs) / len(cs), 6)

stat = defaultdict(int)
LOC = {k: locate(a[0], a[1], a[2]) for k, a in apts.items()}
# 같은 점을 다른 동의 단지가 함께 가져가면(동 일치 아닌 경우) 모두 동 위치로 낮춤
claim = defaultdict(set)
for k, r in LOC.items():
    if r:
        claim[(apts[k][1], r[0], r[1])].add(apts[k][2])
for k, r in LOC.items():
    if r and not r[2] and len(claim[(apts[k][1], r[0], r[1])]) > 1:
        LOC[k] = None
# 이름으로 못 맞춘 단지는 실거래 지번 → 브이월드 좌표(pipeline/geocode_apts.py가 저장)
_jf = IN / "geo" / "apt_jibun.json"
JGEO_APT = json.loads(_jf.read_text("utf-8")) if _jf.exists() else {}
# 실거래 지번이 임시 번호('가-')뿐인 새 단지: K-apt 도로명 주소의 좌표 {"구코드|동|단지명": [위도, 경도]}
_rf = IN / "geo" / "apt_road.json"
RGEO_APT = json.loads(_rf.read_text("utf-8")) if _rf.exists() else {}
OWN = {}     # 단지 → 그 단지 지번(또는 도로명 주소)의 좌표
FUZZY = []   # 이름 일부로 맞췄는데 지번 좌표가 아직 없는 단지 → geocode_apts.py가 찾음
GOF = {}     # 단지 → 지번 좌표([위도, 경도] 정확 · [위도, 경도, 2] 본번 대표점 · None)
for k, a in apts.items():
    code = LEAF[a[1]]["c"]
    g = GOF[k] = next((JGEO_APT[f"{sg}|{umd}|{jb}"] for sg, umd, jb in sorted(JIBUN.get(k, ())) if sg == code and JGEO_APT.get(f"{sg}|{umd}|{jb}")), None) or RGEO_APT.get(f"{code}|{a[2]}|{a[0]}")
    if g and len(g) == 2:
        OWN[k] = (g[0], g[1])
LOTN = Counter(OWN.values())   # 지번 좌표 하나를 같이 쓰는 단지 수
for k, a in apts.items():
    r, g, code = LOC[k], GOF[k], LEAF[a[1]]["c"]
    # 이름으로 맞춘 점이 실거래 지번 좌표(정확 필지)와 크게 어긋나면 지번을 씀:
    # 같은 시·구에 이름이 같은 다른 단지가 흔함(2027-01-01 전국 대조) → 이름이 정확히 같아도 300m 넘게 다르면 지번. 예: '고덕국제신도시파라곤'이 '…파라곤에듀포레'에 붙던 문제
    if r and g and len(g) == 2:
        # 단, 여러 단지가 지번 하나를 같이 쓰면(예: 대구 캐슬골드파크 3·4단지) 지번은 대표점일 뿐이라 정확한 이름을 1km까지 믿음
        if km(r[0], r[1], g[0], g[1]) > (1.0 if not r[3] and LOTN[(g[0], g[1])] > 1 else 0.3):
            stat["이름↔지번 어긋남→지번(" + ("일부" if r[3] else "정확") + ")"] += 1
            r = None
    elif r and r[3] and not g:
        FUZZY.append([code, a[2], a[0]])
    if r:
        a.append([r[0], r[1], 1]); stat["단지"] += 1
    elif g:
        q = g[2] if len(g) > 2 else 1  # 2 = 본번만으로 찾은 대표점(근사)
        a.append([g[0], g[1], q]); stat["지번" if q == 1 else "지번 본번(근사)"] += 1
    else:
        d = dong_pos(a[1], a[2])
        a.append([d[0], d[1], 2] if d else None); stat["동" if d else "없음"] += 1
(IN / "geo" / "fuzzy.json").write_text(json.dumps(FUZZY, ensure_ascii=False), "utf-8")
# 지번 하나에 여러 단지(예: 일산 후곡마을 23개 단지가 같은 큰 지번)면 한 점에 겹치므로 '근사(2)'로 바꿔 화면에서 그 점 둘레로 퍼뜨림
# (OSM 이름 맞추기도 '후곡마을' 하나에 '후곡마을(○○)' 26곳이 붙는 일이 있어 출처와 상관없이 적용)
_jp = Counter((a[-1][0], a[-1][1]) for a in apts.values() if a[-1] and a[-1][2] == 1)
# 한 점에 겹친 단지 중 제 지번 좌표가 따로 있으면 그 좌표로 옮기고(예: 1차·2차가 이름 때문에 1차 자리에 같이 붙음), 그래도 겹치는 것만 근사로
for k, a in apts.items():
    if a[-1] and a[-1][2] == 1 and _jp[(a[-1][0], a[-1][1])] > 1 and k in OWN and OWN[k] != (a[-1][0], a[-1][1]):
        if LOC[k]:
            stat["단지"] -= 1; stat["지번"] += 1; LOC[k] = None
        a[-1] = [*OWN[k], 1]; stat["한 점 공유→제 지번"] += 1
_jp = Counter((a[-1][0], a[-1][1]) for a in apts.values() if a[-1] and a[-1][2] == 1)
for k, a in apts.items():
    if a[-1] and a[-1][2] == 1 and _jp[(a[-1][0], a[-1][1])] > 1:
        a[-1][2] = 2; stat["단지" if LOC[k] else "지번"] -= 1; stat["한 점 공유→근사"] += 1

# ── 전세(국토부 아파트 전월세 실거래, 최근 12개월, 월세 0원 = 전세) ──
JEON = defaultdict(list)
for p in sorted((IN / "rent").glob("*.csv")) if (IN / "rent").exists() else []:
    if not (START_YM <= p.stem.split("_")[1] <= END_YM):
        continue
    for r in csv.DictReader(open(p, encoding="utf-8-sig")):
        if (r["monthlyRent"] or "0").replace(",", "").strip() not in ("0", "") or not r["deposit"]:
            continue
        key = r["aptSeq"] or f'{p.name[:5]}|{r["umdNm"]}|{r["aptNm"]}'
        d = (date(int(r["dealYear"]), int(r["dealMonth"]), int(r["dealDay"])) - T0).days
        JEON[key] += [d, round(float(r["excluUseAr"]), 2), int(r["deposit"].replace(",", ""))]
# ── 단지 정보(공동주택관리정보: 세대수·동수·사용승인·주차) — 시군구+법정동+지번으로 맞춤 ──
KAPT, kstat, EXTRA = defaultdict(list), defaultdict(int), {}
_kf = IN / "kapt" / "info.json"
if _kf.exists():
    kinfo = json.loads(_kf.read_text("utf-8"))
    kbjd = {k: b for v in json.loads((IN / "kapt" / "list.json").read_text("utf-8")).values() for k, _, b in v}
    for k, v in kinfo.items():
        toks = (v.get("adr") or "").split()
        for i, t in enumerate(toks[:-1]):
            if re.search(r"[동리가로]$", t) and re.match(r"^(산)?\d+(-\d+)?$", toks[i + 1]):
                KAPT[(kbjd.get(k, "")[:5], t, toks[i + 1])].append(v)   # 한 지번에 단지가 여럿일 수 있음
                break
for key, a in apts.items():
    js = sorted(JIBUN.get(key, ()))                  # 같은 지번 먼저, 하나도 없으면 본번. 고르는 규칙은 kapt_match.py
    near = [(KAPT[j], True) for j in js if j in KAPT] or [(KAPT[b], False) for b in ((sg, umd, jb.split("-")[0]) for sg, umd, jb in js) if b in KAPT]
    hit = next(filter(None, (kapt_match.pick(a[0], a[3], c, same) for c, same in near)), None)
    a_k = [hit["hh"], hit["dong"], hit["use"][:6], hit["park"], hit["top"], hit["sale"] or ""] if hit and hit.get("hh") else None
    kstat["맞춤" if a_k else "없음"] += 1
    EXTRA[key] = (JEON.get(key, []), a_k)
print("전세 단지", sum(1 for k in apts if JEON.get(k)), "· 단지 정보", dict(kstat))
APT_KEYS = {id(a): k for k, a in apts.items()}
APT = sorted(apts.values(), key=lambda a: (a[1], a[2], a[0]))

# ── 학군: 한국교육시설안전원 초등학교 통학구역(SHP) + 학교학구도연계정보·초중등학교위치(API) ──
SDIR = IN / "school"
HAKGU, SCHOOLS, SCH_DT = [], [], ""
if (SDIR / "hakgu.json").exists():
    hk = json.loads((SDIR / "hakgu.json").read_text(encoding="utf-8"))
    link = defaultdict(list)
    lf = sorted(SDIR.glob("school_hakgu_link_*.csv"))[-1]
    SCH_DT = lf.stem.rsplit("_", 1)[-1]
    for r in csv.DictReader(open(lf, encoding="utf-8-sig")):
        if r["학교급구분"] == "초등학교" and r["학교명"] not in link[r["학구ID"]]:
            link[r["학구ID"]].append(r["학교명"])
    for g in hk:
        ys = [p[0] for rg in g["rings"] for p in rg]; xs = [p[1] for rg in g["rings"] for p in rg]
        g["bbox"] = [min(ys), min(xs), max(ys), max(xs)]
        g["sch"] = [s.replace("초등학교", "초") for s in link.get(g["id"], [])]
    sd = defaultdict(int)
    for a in APT:
        names = []
        if a[5] and a[5][2] == 1:
            for g in hk:
                if pip(a[5][0], a[5][1], g):
                    for s in g["sch"] or [g["n"].replace("통학구역", "")]:
                        if s not in names:
                            names.append(s)
        a.append(names); sd["배정 찾음" if names else "없음"] += 1
    HAKGU = [[g["sch"] or [g["n"].replace("통학구역", "")], int(g["gb"]), g["rings"]] for g in hk]
    LV = {"초등학교": "e", "중학교": "m", "고등학교": "h"}
    _hf = IN / "neis" / "hs_type.json"         # 나이스 학교기본정보: 고교 유형(특목고 계열·자율고 등)
    HST = json.loads(_hf.read_text("utf-8"))["hs"] if _hf.exists() else {}
    def hs_label(v):
        if not v:
            return ""
        k, ser, fd = v[0], v[1], v[2]
        if k == "특목고":
            for a, b in (("과학", "과학고"), ("외국어", "외고"), ("국제", "국제고"), ("예술", "예고"), ("체육", "체고"), ("마이스터", "마이스터고"), ("산업수요", "마이스터고")):
                if a in ser:
                    return b
            return "특목고"
        if k == "자율고":
            return "자사고" if fd == "사립" else "자공고"
        return "특성화고" if k == "특성화고" else ""
    for r in csv.DictReader(open(sorted(SDIR.glob("school_location_*.csv"))[-1], encoding="utf-8-sig")):
        if r["운영상태"] == "운영" and r["학교급구분"] in LV and r["위도"]:
            SCHOOLS.append([r["학교명"], LV[r["학교급구분"]], round(float(r["위도"]), 5), round(float(r["경도"]), 5), r["설립형태"][:1],
                            hs_label(HST.get(f'{r["시도교육청명"]}|{r["학교명"]}')) if r["학교급구분"] == "고등학교" else ""])
    # 졸업생 진로(교육부 학교알리미 공시) — 학교명 + 주소로 짝지어 7번째 칸에 붙임
    _cf = sorted((IN / "schoolinfo").glob("career_*.jsonl")) if (IN / "schoolinfo").exists() else []
    if _cf:
        CYR = _cf[-1].stem.split("_")[-1]
        byn = defaultdict(list)
        for l in open(_cf[-1], encoding="utf-8"):
            c = json.loads(l)
            if c.get("v") and c.get("grad"):
                byn[c["nm"]].append(c)
        addr = {}
        for r in csv.DictReader(open(sorted(SDIR.glob("school_location_*.csv"))[-1], encoding="utf-8-sig")):
            addr[(r["학교명"], round(float(r["위도"] or 0), 5))] = r["소재지도로명주소"]
        hit = 0
        for x in SCHOOLS:
            x.append(None)
            if x[1] not in ("m", "h") or x[0] not in byn:
                continue
            cs = byn[x[0]]
            if len(cs) > 1:
                ad = addr.get((x[0], x[2]), "")
                cs = [c for c in cs if c["sgg"] and c["sgg"].split()[0] in ad] or [c for c in cs if c["addr"][:12] == ad[:12]]
            if len(cs) != 1:
                continue
            c = cs[0]; v = c["v"]
            if x[1] == "m":
                x[6] = [c["grad"], v.get("특수목적고과학고", 0), v.get("특수목적고외고국제고", 0), v.get("자율고자율형사립고", 0), v.get("일반고", 0),
                        v.get("특성화고", 0), v.get("특수목적고예고체고", 0), v.get("특수목적고마이스터고", 0), v.get("자율고자율형공립고", 0)]
            else:
                x[6] = [c["grad"], v.get("대학", 0), v.get("전문대학", 0), v.get("국외진학", 0), v.get("취업자", 0)]
            hit += 1
        META_CAREER = CYR
        print(f"  진로 공시({CYR}): 중·고 {sum(1 for x in SCHOOLS if x[1] in 'mh')}곳 중 {hit}곳 연결")
    print(f"학군: 통학구역 {len(HAKGU)}개, 학교 {len(SCHOOLS)}곳, 단지 배정 {dict(sd)} (기준 {SCH_DT})")
else:
    for a in APT:
        a.append([])
big = [a for a in APT if len(a[4]) >= 50]
print("위치:", dict(stat), f"→ 단지 위치 {100*stat['단지']/len(APT):.0f}%",
      f"(거래 10건 이상 단지 중 {100*sum(1 for a in big if a[5] and a[5][2]==1)/max(1,len(big)):.0f}%)")
nt = sum(1 for a in APT for k in range(0, len(a[4]), 6) if a[4][k] >= 0)

# 택지지구 실제 경계(택지정보 공간자료 '지구경계', EPSG:5186) → 위경도
ZPOLY = {}
zp = IN / "town" / "the_geom"
if zp.with_suffix(".shp").exists():
    import shapefile
    from pyproj import Transformer
    tr = Transformer.from_crs(5186, 4326, always_xy=True)
    sr = shapefile.Reader(str(zp), encoding="cp949")
    for sh, rec in zip(sr.shapes(), sr.records()):
        code = rec["zoneCode"]
        parts = list(sh.parts) + [len(sh.points)]
        rings = []
        for a, b in zip(parts, parts[1:]):
            pts = [tr.transform(x, y) for x, y in sh.points[a:b]]
            keep = [pts[0]]
            for p in pts[1:]:
                if abs(p[0] - keep[-1][0]) + abs(p[1] - keep[-1][1]) > 0.0003:
                    keep.append(p)
            if len(keep) >= 3:
                rings.append([[round(y, 5), round(x, 5)] for x, y in keep])
        if rings:
            ZPOLY.setdefault(code, []).extend(rings)
print("지구경계:", len(ZPOLY))
# 화면에 적을 택지 자료 기준일: 지구정보에 실린 가장 최근 고시 달, 지구경계 파일(DBF 머리말)의 작성일
TOWN_SRC = {"gosi": "", "geom": ""}
if zp.with_suffix(".dbf").exists():
    _h = zp.with_suffix(".dbf").read_bytes()[:4]
    if 1 <= _h[2] <= 12 and 1 <= _h[3] <= 31:
        TOWN_SRC["geom"] = f"{(1900 + _h[1]) if _h[1] > 99 else (2000 + _h[1])}-{_h[2]:02d}-{_h[3]:02d}"
# ── 택지지구(국토교통부·LX 택지정보 지구정보) ──
TOWN = []
tp = IN / "town" / "BLS5_DSTRC_INFO.csv"
def fmt(d):
    return f"{d[:4]}.{d[4:6]}.{d[6:8]}" if d and len(d) == 8 else ""
if tp.exists():
    with open(tp, encoding="cp949", errors="replace") as f:
        rows = list(csv.DictReader(f))
    _gd = [(x.get(k) or "").strip() for x in rows for k in ("지구지정일자", "지구지정변경일자", "개발계획승인일자", "개발계획변경일자", "실시계획승인일자", "실시계획변경일자")
           if re.fullmatch(r"\d{8}", (x.get(k) or "").strip())]
    TOWN_SRC["gosi"] = f"{max(_gd)[:4]}-{max(_gd)[4:6]}" if _gd else ""
    for x in rows:
        code = x["위치코드"]
        if x["준공일자"].strip():
            continue
        # 위치: 위치명에 나온 동 이름들의 OSM 동 경계 중심 평균(근사)
        toks = re.findall(r"([가-힣]+?\d*(?:동|리|읍|면))(?=[,\s]|$)", x["위치명"])
        cs = []
        for tk in toks:
            base = dbase(tk)
            for (li, bs), gs in DONG.items():
                # 같은 시·군(앞 4자리) 동만. 광역시(구 개편으로 코드가 바뀐 곳)만 같은 시·도 안 다른 구도 허용
                # (예전엔 도 안 아무 시의 같은 이름 동도 받아 '이천 갈산지구'가 안양 갈산동에 찍혔음)
                if bs == base and LEAF[li]["c"][:2] == code[:2] and (LEAF[li]["c"][:4] == code[:4] or (not cs and code[:2] in METRO_CODES)):
                    cs += [centroid(g) for g in gs]
        if not cs:
            lf = [l for l in LEAF if l["c"] == code[:5]] or [l for l in LEAF if l["c"][:4] == code[:4]]
            if not lf and x["지구지정번호"].strip() not in ZPOLY:
                continue
            cs = [(lf[0]["lat"], lf[0]["lng"])] if lf else [(0, 0)]
        lat = sum(c[0] for c in cs) / len(cs); lng = sum(c[1] for c in cs) / len(cs)
        poly = ZPOLY.get(x["지구지정번호"].strip())
        if poly:
            big = max(poly, key=len)
            lat = sum(p[0] for p in big) / len(big); lng = sum(p[1] for p in big) / len(big)
        area = float(x["면적"] or 0)
        steps = [("지구지정", x["지구지정일자"]), ("개발계획승인", x["개발계획승인일자"]),
                 ("실시계획승인", x["실시계획승인일자"])]
        done = [s for s, d in steps if d.strip()]
        TOWN.append({"n": x["지구명"].strip(), "t": x["택지구분코드명"], "loc": x["위치명"].strip(),
                     "lat": round(lat, 5), "lng": round(lng, 5), "r": round(math.sqrt(area / math.pi)) if area else 300,
                     "area": area, "pop": int(float(x["계획인구수"] or 0)), "hh": int(float(x["건설호수"] or 0)),
                     "stage": done[-1] if done else "정보 없음",
                     "dates": [[s, fmt(d.strip())] for s, d in steps] + [["준공예정", fmt(x["준공예정일자"].strip())]],
                     "chg": max((fmt(x[k].strip()) for k in ("지구지정변경일자", "개발계획변경일자", "실시계획변경일자") if x[k].strip()), default=""),
                     "upd": x["수정일시"][:10], "poly": poly})
print("택지지구(미준공):", len(TOWN), "경계 있음:", sum(1 for x in TOWN if x["poly"]))
# ── 큰 사업장(국민연금 가입 사업장 내역, 법인·가입자 1,000명 이상) ──
JOBS = []
nps = sorted((IN / "nps").glob("nps_*.csv")) if (IN / "nps").exists() else []
JOB_YM = ""
if nps:
    JOB_YM = nps[-1].stem.split("_")[-1]
    _gf = IN / "nps" / "geo.json"          # 브이월드 장소 검색으로 찾은 실제 위치(geocode_jobs.py)
    JGEO = json.loads(_gf.read_text("utf-8")) if _gf.exists() else {}
    LBYF = {(l["s"], l["f"]): i for i, l in enumerate(LEAF)}
    with open(nps[-1], encoding="utf-8-sig") as f:
        for x in csv.DictReader(f):
            emp = int(x["가입자수"] or 0)
            if emp < 1000 or x["사업장형태구분코드 1 법인 2 개인"] != "1":
                continue
            tk = x["사업장지번상세주소"].split()
            sd = SIDO_OF.get(tk[0] if tk else "")
            li = None
            if sd == "세종":
                li = LBYF.get(("세종", "세종시"))
            elif sd and len(tk) >= 3:
                li = LBYF.get((sd, f"{tk[1]} {tk[2]}")) if len(tk) >= 4 else None
                li = li if li is not None else LBYF.get((sd, tk[1]))
                if li is None and sd == "인천":
                    li = next((i for i, l in enumerate(LEAF) if l["s"] == "인천" and l["n"] == tk[1]), None)
            if li is None:
                continue
            umd = tk[-1]
            g = JGEO.get(f'{x["사업장명"].strip()}|{x["사업장지번상세주소"].strip()}')
            p = (g[0], g[1]) if g else dong_pos(li, umd)
            q = 1 if g else 2 if p else 3
            if not p:
                p = (LEAF[li]["lat"], LEAF[li]["lng"])
            JOBS.append([x["사업장명"].strip(), emp, x["사업장업종코드명"].strip(), li, umd, round(p[0], 5), round(p[1], 5), q])
    JOBS.sort(key=lambda j: -j[1])
print("큰 사업장(1,000명+):", len(JOBS), JOB_YM, [j[0] + f"({j[1]})" for j in JOBS[:12]])
# ── 운행 중 지하철·전철(OSM) ──
TRANSIT = {"lines": [], "stations": []}
STOPS = []   # 노선(TRANSIT["lines"] 순서)마다 정차역 번호 순서(지하철 그래프용)
METRO = {"부산": (35.15, 129.06), "대구": (35.87, 128.60), "광주": (35.15, 126.85), "대전": (36.35, 127.38), "울산": (35.54, 129.31)}
tp2 = IN / "osm" / "osm_transit.json"
if tp2.exists():
    tj = json.loads(tp2.read_text(encoding="utf-8"))
    LABEL = {"경의·중앙": "경의중앙선", "경춘": "경춘선", "수인·분당": "수인분당선", "공항철도": "공항철도", "경강": "경강선",
             "서해": "서해선", "U": "의정부경전철", "인천1": "인천1호선", "I2": "인천2호선", "GTX-A": "GTX-A", "신분당": "신분당선",
             "W": "우이신설선", "용인": "용인경전철", "김포 골드라인": "김포골드라인", "Silim": "신림선",
             "BGL": "부산김해경전철", "동해": "동해선"}
    # OSM은 번호가 같은 노선을 도시와 상관없이 한 묶음으로 준다(예: '1' = 서울·부산·대구·광주·대전 1호선).
    # 묶음 안 선로를 위치로 도시권에 나눠, 도시권마다 따로 이름·색을 붙인다.
    # 색: 운영기관 공식 노선색(위키백과 'Adjacent stations' 모듈 값, 2026-12 확인). 표에 없으면 OSM 색
    LCOL = {("수도권", "1"): "#0052A4", ("수도권", "2"): "#00A84D", ("수도권", "3"): "#EF7C1C", ("수도권", "4"): "#00A4E3",
            ("부산", "1"): "#F06A00", ("부산", "2"): "#81BF48", ("부산", "3"): "#BB8C00", ("부산", "4"): "#217DCB",
            ("대구", "1"): "#D93F5C", ("대구", "2"): "#00AA80", ("대구", "3"): "#FFB100",
            ("광주", "1"): "#009088", ("대전", "1"): "#007448"}
    # 운행 노선에서 뺄 것. 광주 2호선: 아직 개통 전(운행 노선 아님)인데 OSM에 선로만 먼저 올라와 있음(선로 5토막, 1차 수정 때 확인).
    #  공식 근거(2026-12-24 확인): 광주광역시 도시철도건설본부 '사업계획' 향후 추진계획 "1단계 구간 개통: 2028년 12월"
    #  (https://www.gwangju.go.kr/build/contentsView.do?pageId=build124), 광주교통공사 '도시철도 2호선 노선도' 1단계 개통시기 2028년
    #  (https://www.grtc.co.kr/subway/contents/station2Map). 1단계(시청~광주역 17.005km) 개통하면 이 줄에서 빼고 build.py를 다시 돌린다
    LSKIP = {("광주", "2")}
    def metro_of(w):          # 선로 한 토막의 도시권: 가운데 점이 광역시 중심 45km 안이면 그 도시, 아니면 수도권
        m = w[len(w) // 2]
        c = min(METRO, key=lambda c: km(m[0], m[1], *METRO[c]))
        return c if km(m[0], m[1], *METRO[c]) <= 45 or m[0] < 36.5 else "수도권"
    for l in tj["lines"]:
        if re.search(r"셔틀|차량기지|월미|^AM$", l["n"]):
            continue
        groups, seqs = defaultdict(list), defaultdict(list)
        for w in l["ways"]:
            if w:
                groups[metro_of(w) if l["n"].isdigit() else ""].append(w)
        for q in l["stops"]:
            seqs[metro_of([p[1:] for p in q]) if l["n"].isdigit() else ""].append(q)
        for city in sorted(groups, key=lambda c: (c != "수도권", list(METRO).index(c) if c in METRO else -1)):
            if (city, l["n"]) in LSKIP:
                continue
            if l["n"].isdigit():
                nm = f'{l["n"]}호선' if city == "수도권" else f'{city} {l["n"]}호선'
                col = LCOL.get((city, l["n"])) or l["color"] or "#888"
            else:
                nm = LABEL.get(l["n"], l["n"]); col = l["color"] or "#888"
            ways = []
            for w in groups[city]:
                keep = [w[0]]
                for p in w[1:]:
                    if abs(p[0] - keep[-1][0]) + abs(p[1] - keep[-1][1]) > 0.0005:
                        keep.append(p)
                if keep[-1] != w[-1]:
                    keep.append(w[-1])
                ways.append(keep)
            TRANSIT["lines"].append({"n": nm, "c": col, "w": ways}); STOPS.append(seqs[city])
    TRANSIT["stations"] = [[s["n"], s["lat"], s["lng"]] for s in tj["stations"]]
    STOPS = attach(TRANSIT["stations"], STOPS, [l["n"] for l in TRANSIT["lines"]])   # 목록에 없는 역은 여기서 보태짐
    # 같은 이름 역(예: 신분당선 판교·장항선 판교): 수도권 역은 이름 그대로, 나머지는 '이름(시·도)'. 수도권에 둘 이상이면 모두 '(시·도)'
    _cnt = Counter(x[0] for x in TRANSIT["stations"])
    def _sido(la, lo):
        return min(LEAF, key=lambda l: (l["lat"] - la) ** 2 + (l["lng"] - lo) ** 2)["s"]
    for nm in [k for k, v in _cnt.items() if v > 1]:
        grp = [x for x in TRANSIT["stations"] if x[0] == nm]
        sd = [_sido(x[1], x[2]) for x in grp]
        nsudo = sum(1 for v in sd if v in SUDO)
        for x, v in zip(grp, sd):
            if not (v in SUDO and nsudo == 1):
                x[0] = f"{nm}({v})"
    # 시·도까지 같은데 멀리 떨어진 역(부산 1호선 좌천·동해선 좌천, 26km): 노선 이름으로 가름. 이름이 같으면 갈아타는 역으로 보기 때문
    _at = {}
    for i, x in enumerate(TRANSIT["stations"]):
        _at.setdefault(x[0], []).append(i)
    for nm, v in _at.items():
        if len(v) > 1 and any(km(*TRANSIT["stations"][v[0]][1:3], *TRANSIT["stations"][i][1:3]) > 1 for i in v):
            for i in v:
                TRANSIT["stations"][i][0] = re.sub(r"\(.*", "", nm) + "(%s)" % next((TRANSIT["lines"][li]["n"] for li, rs in enumerate(STOPS) if any(i in r for r in rs)), "철도")
    print("같은 이름 역 구분:", sum(1 for v in _cnt.values() if v > 1), "개 이름")
print("운행 노선:", len(TRANSIT["lines"]), "역:", len(TRANSIT["stations"]))
# ── 철도 개발호재 노선(OSM) ──
SHORT = {"수도권광역급행철도에이선": "GTX-A", "수도권광역급행철도비선": "GTX-B", "수도권광역급행철도씨선": "GTX-C",
         "서울 경전철 동북선": "동북선", "서울 지하철 7호선 도봉산옥정선": "도봉산옥정선"}
RAIL = []
rp = IN / "osm" / "osm_rail_dev.json"
if rp.exists():
    for name, v in json.loads(rp.read_text(encoding="utf-8")).items():
        if re.search(r"기지선|연결선|역$|춘천속초|평택~오송", name):
            continue
        lines = []
        for l in v["lines"]:
            keep = [l[0]]
            for p in l[1:]:
                if abs(p[0] - keep[-1][0]) + abs(p[1] - keep[-1][1]) > 0.0006:
                    keep.append(p)
            if keep[-1] != l[-1]:
                keep.append(l[-1])
            lines.append(keep)
        nm = SHORT.get(name, name)
        ex = next((r for r in RAIL if r["n"] == nm), None)
        if ex:
            ex["lines"] += lines
            ex["st"] = "·".join(sorted(set(ex["st"].split("·")) | set(v["st"].split("·"))))
        else:
            RAIL.append({"n": nm, "short": nm.replace("서울 지하철 ", ""), "st": v["st"], "lines": lines})
    RAIL.sort(key=lambda r: (not r["n"].startswith("GTX"), r["n"]))
print("철도 노선:", len(RAIL), [r["n"] for r in RAIL])
# 예정역(OSM 공사·계획 역 중 개발 노선 200m 안, 운행역 250m 밖) + 개통 목표(공식 출처, input/rail/rail_open.json)
RSTN, PLAN5 = [], []
_ro = IN / "rail" / "rail_open.json"
ROPEN = json.loads(_ro.read_text("utf-8")) if _ro.exists() else {}
for r in RAIL:
    o = ROPEN.get(r["n"])
    if o:
        r["open"], r["src"] = o["open"], o["src"]
_sp = IN / "osm" / "osm_rail_stn.json"
if _sp.exists() and RAIL:
    def _segd(p, a, b):
        ax, ay, bx, by, px, py = a[1]*88000, a[0]*111000, b[1]*88000, b[0]*111000, p[1]*88000, p[0]*111000
        dx, dy = bx-ax, by-ay; L2 = dx*dx+dy*dy
        t = 0 if L2 == 0 else max(0, min(1, ((px-ax)*dx+(py-ay)*dy)/L2))
        return math.hypot(px-ax-t*dx, py-ay-t*dy)
    ops = TRANSIT["stations"]; seen = set()
    for x in json.loads(_sp.read_text("utf-8"))["elements"]:
        t = x["tags"]; nm = (t.get("name") or "").strip()
        if not nm or re.fullmatch(r"[\dA-Z\-]+", nm) or t.get("railway") in ("yard", "service_station"):
            continue
        la = x.get("lat") or x["center"]["lat"]; lo = x.get("lon") or x["center"]["lon"]
        best = None
        for r in RAIL:
            if r["st"] == "운행":
                continue
            for l in r["lines"]:
                for a2, b2 in zip(l, l[1:]):
                    d = _segd((la, lo), a2, b2)
                    if d < 200 and (best is None or d < best[0]):
                        best = (d, r["n"])
        if not best or any(math.hypot((la-s2[1])*111000, (lo-s2[2])*88000) < 250 for s2 in ops):
            continue
        nm = re.sub(r"역$", "", nm)
        if (nm, best[1]) in seen:
            continue
        seen.add((nm, best[1])); RSTN.append([nm, round(la, 5), round(lo, 5), best[1]])
_p5 = IN / "rail" / "plan5.json"
if _p5.exists():
    PLAN5 = json.loads(_p5.read_text("utf-8"))
print("예정역:", len(RSTN), "· 5차 철도망 노선:", len(PLAN5), "· 개통 목표 붙은 노선:", sum(1 for r in RAIL if r.get("open")))

# ── 출력(docs/) ──
import shutil, statistics
from datetime import datetime, timezone, timedelta
J = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
def band(x):
    return "59" if 55 <= x < 65 else "84" if 80 <= x < 90 else "L" if x >= 100 else "etc"
if (OUT / "data").exists():
    shutil.rmtree(OUT / "data")
for _f in (Path(__file__).resolve().parent / "static").iterdir():   # 앱 설치(manifest·아이콘·서비스워커)
    shutil.copy2(_f, OUT / _f.name)
(OUT / "data" / "apt").mkdir(parents=True)
# 급지 흐름(지도 1km 칸 급지): research/grade_flow에서 따로(수동으로) 다시 만들어 input/flow에 넣은 파일을 그대로 복사
if (IN / "flow").is_dir():
    shutil.copytree(IN / "flow", OUT / "data" / "flow")
else:
    print("경고: input/flow 없음 — 급지 흐름 자료를 건너뜀(지도에서는 '자료를 불러오지 못했어요' 안내가 뜸)")
# 단지 비교 그래프의 과거 분기값(2006년~): research/grade_flow/cmp_hist.py로 따로 만들어 input/cmph에 넣은 파일을 그대로 복사(최근 3년은 앱이 단지 자료로 덮음)
if (IN / "cmph").is_dir():
    shutil.copytree(IN / "cmph", OUT / "data" / "cmph")
else:
    print("경고: input/cmph 없음 — 단지 비교는 최근 3년만 보임")
byleaf = defaultdict(list)
SEARCH = []
from datetime import timedelta
MI = {m: i for i, m in enumerate(MONTHS)}
VOL = defaultdict(lambda: [0] * len(MONTHS)); M84 = defaultdict(lambda: [[] for _ in MONTHS])
for gi, a in enumerate(APT):
    f = a[4]
    T = [(f[k], f[k + 1], f[k + 2], f[k + 4]) for k in range(0, len(f), 6)]
    for t in T:
        if not t[3]:
            dd = T0 + timedelta(days=t[0]); mi = MI.get(f"{dd.year}{dd.month:02d}")
            if mi is not None:
                VOL[a[1]][mi] += 1
                if band(t[1]) == "84":
                    M84[a[1]][mi].append(t[2])
    ok = [t for t in T if not t[3] and t[0] >= 0]          # 최근 12개월
    last = max(ok, key=lambda t: t[0])[2] if ok else None
    byleaf[a[1]].append((gi, a, ok, last))
    SEARCH.append([gi, a[0], a[1], a[2], len(ok)])
# 구·시 순이동(KOSIS) — 일반구는 시 단위 값, 인천 새 구는 옛 구 값
MIG = json.loads((IN / "kosis" / "migration.json").read_text("utf-8")) if (IN / "kosis" / "migration.json").exists() else {}
MIG_SD = MIG.pop("_sido", {})
MIG_YM = sorted({ym for v in MIG.values() for ym in v["m"]})
def mig_by_name(l):                       # 코드 체계가 다른 시도(강원·전북 등): 시도 + 이름으로
    for nm in (l["n"], l["f"].split()[0]):
        hit = [k for k, v in MIG.items() if v["n"].replace(" ", "") == nm and SIDO_OF.get(MIG_SD.get(k[:2], "")) == l["s"]]
        if len(hit) == 1:
            return hit[0]
    return None
# 입주물량(청약홈 분양정보: 모집공고 기준 공급세대수, 입주예정 연도별)
SUP = json.loads((IN / "applyhome" / "supply.json").read_text("utf-8")) if (IN / "applyhome" / "supply.json").exists() else {"rows": []}
SBY = defaultdict(lambda: defaultdict(list))   # 시도별 거래(전국 축소 화면용)
for li, l in enumerate(LEAF):
    rows = byleaf.get(li, [])
    by = defaultdict(list)
    for gi, a, ok, last in rows:
        for t in ok:
            by[band(t[1])].append(t[2]); by["all"].append(t[2])
    for k, v in by.items():
        SBY[l["s"]][k] += v
    l["nn"] = {k: len(by[k]) for k in ("59", "84", "L", "all")}
    l["med"] = {k: (statistics.median(by[k]) if len(by[k]) >= 10 else None) for k in ("59", "84", "L", "all")}
    l["napt"] = len(rows)
    l["vol"] = VOL[li]
    l["m84"] = [round(statistics.median(x)) if len(x) >= 3 else None for x in M84[li]]
    jb = [j[k + 2] for gi, a, ok, last in rows for j in [EXTRA.get(APT_KEYS[id(a)], ([], None))[0]] for k in range(0, len(j), 3) if band(j[k + 1]) == "84"]
    l["jmed"] = statistics.median(jb) if len(jb) >= 10 else None
    mc = l["c"] if l["c"] in MIG else l["c"][:4] + "0" if l["c"][:4] + "0" in MIG else None
    if not mc and l["s"] == "인천":
        old = INCHEON_OLD.get(l["n"], l["n"])
        mc = next((k for k, v in MIG.items() if k.startswith("28") and v["n"] == old), None)
    if not mc:
        mc = mig_by_name(l)
    if mc:
        l["mig"] = {"lv": "구" if mc == l["c"] else "시", "n": MIG[mc]["n"], "m": [MIG[mc]["m"].get(ym) for ym in MIG_YM]}
    sup = defaultdict(int)
    for r in SUP["rows"]:
        adr = r[1]
        tk = adr.split()
        if tk and SIDO_OF.get(tk[0]) == l["s"] and (l["s"] == "세종" or (" " + l["f"] + " ") in (" " + " ".join(tk[1:3]) + " ")):
            sup[r[2][:4]] += r[3]
    l["sup"] = dict(sorted(sup.items()))
    l["top"] = [[gi, a[0], a[2], last] for gi, a, ok, last in sorted(rows, key=lambda r: -len(r[2]))[:8]]
    pts = [(a[5][0], a[5][1]) for gi, a, ok, last in rows if a[5]] + [p for rg in l.get("poly", []) for p in rg]
    if pts:
        l["bb"] = [round(min(p[0] for p in pts) - .003, 4), round(min(p[1] for p in pts) - .003, 4),
                   round(max(p[0] for p in pts) + .003, 4), round(max(p[1] for p in pts) + .003, 4)]
    (OUT / "data" / "apt" / f'{l["c"]}.json').write_text(J([[gi, a[0], a[2], a[3], a[4], a[5], a[6], *EXTRA.get(APT_KEYS[id(a)], ([], None))] for gi, a, ok, last in rows]), encoding="utf-8")
SIDOS = []
_full = {v: k for k, v in SIDO.items()}
for sd in dict.fromkeys(l["s"] for l in LEAF):
    sp = SPOLY.get(_full[sd])
    la, lo = centroid(sp) if sp and pip(*centroid(sp), sp) else (statistics.mean(l["lat"] for l in LEAF if l["s"] == sd), statistics.mean(l["lng"] for l in LEAF if l["s"] == sd))
    if sd == "경기":                       # 서울을 둘러싼 모양이라 중심이 서울에 겹침 → 남쪽으로
        la, lo = 37.25, 127.25
    if sd == "전남광주":                   # 섬이 많아 중심이 바다쪽 → 광주·나주 사이로
        la, lo = 35.05, 126.82
    if sd == "인천":                       # 옹진군 섬까지 넣으면 중심이 서해 바다 위 → 인천시청(구월동) 쪽으로
        la, lo = 37.456, 126.705
    b = SBY[sd]
    SIDOS.append({"s": sd, "lat": round(la, 4), "lng": round(lo, 4), "nn": {k: len(b[k]) for k in ("59", "84", "L", "all")},
                  "med": {k: (statistics.median(b[k]) if len(b[k]) >= 10 else None) for k in ("59", "84", "L", "all")}})
# 학원가: 나이스 학원교습소정보 동별 집계 → 법정동 중심(OSM 경계)
ACAD, ACAD_AS = [], ""
_af = IN / "neis" / "academy.json"
if _af.exists():
    _a = json.loads(_af.read_text("utf-8")); ACAD_AS = _a["asOf"]; miss = 0
    _u = defaultdict(list)           # OSM 동 경계가 없는 곳: 그 법정동 단지 위치(단지 위치로 맞춘 것만) 평균
    for a in APT:
        if a[5] and a[5][2] == 1:
            _u[(a[1], a[2])].append(a[5])
    UMDPOS = {k: (sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v)) for k, v in _u.items()}
    OLD2NEW = defaultdict(list)
    for nw, od in INCHEON_OLD.items():
        OLD2NEW[od].append(nw)
    for k, (tot, ex) in _a["dong"].items():
        sido, sgg, dong = k.split("|")
        cands = [i for i, l in enumerate(LEAF) if l["s"] == SIDO_OF.get(sido, sido) and (l["f"] == sgg or l["n"] == sgg or (sido == "인천" and l["n"] in OLD2NEW.get(sgg, [])))]
        pos = None
        for i in cands:
            d = dong_pos(i, dong) or UMDPOS.get((i, dong))
            if d:
                pos = (d, i); break
        if not pos:
            miss += tot; continue
        ACAD.append([round(pos[0][0], 5), round(pos[0][1], 5), tot, ex, dong, pos[1]])
    print(f"학원가: 동 {len(ACAD)}곳 위치, 위치 못 찾은 학원 {miss}곳")
# 지하철 그래프(출퇴근 시간 추정용): 노선별 정차역 순서 → 역마다 서는 노선(sl)·이웃 역 연결(g). 시간식은 transit_graph.py
TRANSIT["sl"], TRANSIT["g"] = graph(TRANSIT["stations"], STOPS, [l["n"] for l in TRANSIT["lines"]])
META = {"t0": T0.isoformat(), "start": START_YM, "end": END_YM, "hist": HIST_YM, "months": MONTHS, "migYm": MIG_YM, "supAsOf": SUP.get("asOf", ""), "acadAsOf": ACAD_AS, "jobYm": JOB_YM, "schDt": SCH_DT, "regAsOf": REG_AS_OF,
        "built": datetime.now(timezone(timedelta(hours=9))).strftime("%Y-%m-%d"), "nApt": len(APT), "nTrade": nt, "careerYr": globals().get("META_CAREER", ""),
        "ind": IND_SRC, "town": TOWN_SRC}
(OUT / "data" / "core.json").write_text(J({"meta": META, "LEAF": LEAF, "D": D, "JOBS": JOBS, "TRANSIT": TRANSIT, "RAIL": RAIL, "RSTN": RSTN, "PLAN5": PLAN5, "TOWN": TOWN, "ACAD": ACAD, "SIDOS": SIDOS}), encoding="utf-8")
(OUT / "data" / "search.json").write_text(J(SEARCH), encoding="utf-8")
(OUT / "data" / "school.json").write_text(J(SCHOOLS), encoding="utf-8")
# 거래 신고가 없어 지도에 안 나오던 단지(새 아파트·임대): 구·시마다 파일 하나(없으면 빈 목록)
if _kf.exists():
    _nm = defaultdict(list)
    for a in apts.values():
        _nm[(LEAF[a[1]]["c"], a[2].split()[-1])].append(a[0])
    _nt, _st = notrade.build(kinfo, json.loads((IN / "kapt" / "list.json").read_text("utf-8")), {x for v in JIBUN.values() for x in v}, _nm, {l["c"]: i for i, l in enumerate(LEAF)}, dong_pos)
    (OUT / "data" / "nt").mkdir(parents=True, exist_ok=True)
    for l in LEAF:
        (OUT / "data" / "nt" / f"{l['c']}.json").write_text(J(_nt.get(l["c"], [])), encoding="utf-8")
    print("거래 없는 단지:", dict(_st))
HKT = defaultdict(list)                  # 통학구역을 0.5° 칸으로 나눠 필요한 칸만 받게
for h in HAKGU:
    y, x = h[2][0][0]
    HKT[f"{math.floor(y * 2)}_{math.floor(x * 2)}"].append(h)
(OUT / "data" / "hakgu").mkdir(parents=True, exist_ok=True)
for k, v in HKT.items():
    (OUT / "data" / "hakgu" / f"{k}.json").write_text(J(v), encoding="utf-8")
_ap = IN / "applyhome" / "apply.json"   # 청약홈 분양정보(fetch_applyhome.py)
if _ap.exists():
    (OUT / "data" / "apply.json").write_text(J(json.loads(_ap.read_text("utf-8"))), encoding="utf-8")
# 화면: web/(React·TypeScript·Vite)을 빌드해 docs/index.html·docs/assets 를 만든다. 기준일은 build_vars.json 으로 넘김
(ROOT / "pipeline" / "build_vars.json").write_text(json.dumps({"REGASOF": REG_AS_OF, "SCHDT": SCH_DT}), encoding="utf-8")
import subprocess
_web = ROOT / "web"
if (_web / "node_modules").exists():
    subprocess.run("npm run build", cwd=_web, shell=True, check=True)
else:
    print("web/node_modules 없음 → 화면은 'npm ci --prefix web' 후 'npm run build --prefix web' 로 만드세요")
(OUT / ".nojekyll").write_text("", encoding="utf-8")
print("규제지역:", sum(1 for l in LEAF if l["reg"] == 1), "곳")
for p in sorted((OUT / "data").glob("*.json")):
    print(f"  {p.name}: {p.stat().st_size/1e6:.2f}MB")
ap = list((OUT / "data" / "apt").glob("*.json"))
print(f"  apt/: {len(ap)}개, 최대 {max(p.stat().st_size for p in ap)/1e6:.2f}MB, 합계 {sum(p.stat().st_size for p in ap)/1e6:.1f}MB")
print(f"실거래 {START_YM}~{END_YM}, 구·시 {len(LEAF)}개, 단지 {len(APT)}개, 거래 {nt}건 → {OUT}")

# 학원가 영역(상가정보 학원 좌표) — docs/data/acad.json
if (IN / "store" / "academy.csv").exists():
    import runpy
    runpy.run_path(str(Path(__file__).resolve().parent / "build_academy.py"))

# 생활시설(상가정보 편의점·마트·카페·약국·병원) — docs/data/poi/
if (IN / "store" / "poi.csv").exists():
    import runpy
    runpy.run_path(str(Path(__file__).resolve().parent / "build_poi.py"))
