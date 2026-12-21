"""아파트 단지 위치를 실거래 '지번'으로 찾는다(브이월드 주소→좌표, 지번 주소) → input/geo/apt_jibun.json

- 국토부 실거래 자료에는 좌표가 없고 지번만 있다. 이름으로 OSM 단지를 못 맞춘 단지는 지금까지
  동·읍·면 경계 중심(근사)에 두었는데, 넓은 읍·면은 중심이 산속에 떨어진다.
- 그래서 이름으로 정확히 못 맞춘 단지만 '시도 시군구 읍면동 지번'으로 좌표를 찾는다.
- 결과가 그 구·시 범위(bbox) 밖이면 버린다. 지번이 '지구BL'처럼 숫자가 아니면 부르지 않는다.
- 이미 찾은(또는 못 찾은) 지번은 다시 부르지 않는다. 1초에 1번, 오류·한도면 멈춤(키는 출력하지 않음).
- 사용: python pipeline/geocode_apts.py [최대 호출 수]
"""
import csv, json, os, re, sys, time, urllib.parse, urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IN = ROOT / "input"
KEY = os.environ.get("VWORLD_KEY") or sys.exit("VWORLD_KEY 환경변수 없음")
MAX = int(sys.argv[1]) if len(sys.argv) > 1 else 10 ** 9
geo_f = IN / "geo" / "apt_jibun.json"
geo_f.parent.mkdir(exist_ok=True)
GEO = json.loads(geo_f.read_text("utf-8")) if geo_f.exists() else {}

NAME = dict(l.split("\t") for l in (IN / "sgg_codes.tsv").read_text("utf-8").splitlines() if "\t" in l)
core = json.loads((ROOT / "docs" / "data" / "core.json").read_text("utf-8"))
BB = {l["c"]: l.get("bb") for l in core["LEAF"]}

# 지금 이름으로 정확히 맞춘 단지(위치 표시 1) — 이건 건너뛴다
EXACT = set()
for p in (ROOT / "docs" / "data" / "apt").glob("*.json"):
    for row in json.loads(p.read_text("utf-8")):
        if row[5] and row[5][2] == 1:
            EXACT.add((p.stem, row[2], row[1]))

# 단지별 지번(많이 나온 순)
JB = defaultdict(Counter)
_yms = sorted({p.stem.split("_")[1] for p in (IN / "molit").glob("*_*.csv")})
for p in sorted((IN / "molit").glob("*.csv")):
    code = p.name[:5]
    if code not in BB or p.stem.split("_")[1] < _yms[max(0, len(_yms) - 36)]:
        continue
    with open(p, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            k = (code, r["umdNm"].strip(), r["aptNm"].strip())
            jb = (r.get("jibun") or "").strip()
            if k not in EXACT and re.fullmatch(r"(산)?\d+(-\d+)?", jb):
                JB[k][jb] += 1


def getcoord(adr):
    p = {"service": "address", "request": "getcoord", "version": "2.0", "crs": "epsg:4326", "type": "parcel",
         "refine": "true", "simple": "true", "address": adr, "key": KEY, "format": "json", "errorformat": "json"}
    for i in range(3):
        try:
            d = json.loads(urllib.request.urlopen("https://api.vworld.kr/req/address?" + urllib.parse.urlencode(p), timeout=30).read())
            break
        except Exception as e:
            err = type(e).__name__
            time.sleep(5)
    else:
        save(); raise SystemExit(f"브이월드 접속 실패({err}) — 멈춤")
    time.sleep(1)
    r = d.get("response", {})
    if r.get("status") == "ERROR":
        save(); raise SystemExit(f"브이월드 오류: {r.get('error', {}).get('text', '')[:100]} — 멈춤")
    if r.get("status") != "OK":
        return None
    pt = r["result"]["point"]
    return round(float(pt["y"]), 6), round(float(pt["x"]), 6)


def save():
    tmp = geo_f.with_suffix(".tmp")
    tmp.write_text(json.dumps(GEO, ensure_ascii=False, separators=(",", ":")), "utf-8")
    tmp.replace(geo_f)


def inside(code, la, lo):
    bb = BB.get(code)
    return not bb or (bb[0] - 0.02 <= la <= bb[2] + 0.02 and bb[1] - 0.02 <= lo <= bb[3] + 0.02)


todo = []
for (code, umd, name), c in JB.items():
    for jb, _ in c.most_common(2):
        k = f"{code}|{umd}|{jb}"
        if k in GEO:
            if GEO[k]:
                break
            continue
        todo.append((code, umd, jb, k))
        break
todo = list(dict.fromkeys(todo))
print(f"정확 위치 아닌 단지 {len(JB)}곳 · 새로 찾을 지번 {len(todo)}개 · 이미 저장 {len(GEO)}개", flush=True)
n = ok = 0
for code, umd, jb, k in todo:
    if n >= MAX:
        break
    r = getcoord(f"{NAME[code]} {umd} {jb}")
    n += 1
    GEO[k] = [r[0], r[1]] if r and inside(code, *r) else 0
    ok += 1 if GEO[k] else 0
    if n % 100 == 0:
        save(); print(f"{n}/{len(todo)} 찾음 {ok}", flush=True)
save()
print(f"끝: 호출 {n} · 찾음 {ok} · 저장 {len(GEO)}", flush=True)
