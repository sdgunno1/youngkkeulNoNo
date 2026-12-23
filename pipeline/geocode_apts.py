"""아파트 단지 위치를 실거래 '지번'으로 찾는다(브이월드 주소→좌표, 지번 주소) → input/geo/apt_jibun.json

- 국토부 실거래 자료에는 좌표가 없고 지번만 있다. 이름으로 OSM 단지를 못 맞춘 단지는 지금까지
  동·읍·면 경계 중심(근사)에 두었는데, 넓은 읍·면은 중심이 산속에 떨어진다.
- 그래서 이름으로 정확히 못 맞춘 단지만 '시도 시군구 읍면동 지번'으로 좌표를 찾는다.
- 결과가 그 구·시 범위(bbox) 밖이면 버린다. 지번이 '지구BL'처럼 숫자가 아니면 부르지 않는다.
- 이미 찾은(또는 못 찾은) 지번은 다시 부르지 않는다. 1초에 1번.
- 키: VWORLD_SERVER_KEY(서버용, 있으면) → 없으면 VWORLD_KEY. 키가 없거나 브이월드 오류·한도·접속 실패면
  찾은 데까지 저장하고 경고 한 줄(주소·키 없음)만 남긴 뒤 정상 종료(0)한다 → 자동 갱신의 다른 단계는 이전 자료로 계속.
- 사용: python pipeline/geocode_apts.py [최대 호출 수] [--retry]
  --retry: 전에 못 찾은(0) 지번만 다시 찾는다. 시 아래 구를 뺀 주소(예: 화성시 효행구 → 화성시, 구 개편 전 주소),
  본번만(281-2 → 281) 순서로 한 번씩 더 불러 본다. 본번만으로 찾은 점은 같은 필지 묶음의 대표점이라 '근사(2)'로 둔다.
"""
import csv, json, os, re, sys, time, urllib.parse, urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IN = ROOT / "input"
# 서버용 키(VWORLD_SERVER_KEY)가 있으면 그것, 없거나 비었으면 화면용과 같은 VWORLD_KEY(서버용 키를 넣기 전까지는 예전과 같음)
KEY = (os.environ.get("VWORLD_SERVER_KEY") or "").strip() or (os.environ.get("VWORLD_KEY") or "").strip()


def warn(msg):
    """경고 한 줄: 주소(URL)·키는 지우고, GitHub Actions에서는 ::warning:: 표시"""
    msg = re.sub(r"https?://\S+", "(주소 생략)", str(msg))
    for k in {KEY, urllib.parse.quote(KEY, safe=""), urllib.parse.quote_plus(KEY)} - {""}:
        msg = msg.replace(k, "***")
    msg = re.sub(r"[\x00-\x1f\x7f]", " ", msg)[:300]
    print("::warning::" + msg.replace("%", "%25") if os.environ.get("GITHUB_ACTIONS") else "경고: " + msg, flush=True)


class VWorldStop(Exception):
    """브이월드 오류·한도·접속 실패: 찾은 데까지 저장하고 멈춤(단계는 실패로 끝내지 않음)"""


if not KEY:
    warn("브이월드 키(VWORLD_SERVER_KEY·VWORLD_KEY)가 없어 단지 위치 찾기를 건너뜀 — 이전 자료 그대로")
    sys.exit(0)
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
RETRY = "--retry" in sys.argv
MAX = int(ARGS[0]) if ARGS else 10 ** 9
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

# 이름 일부로만 맞춘 단지(build.py가 저장) — 다른 단지에 잘못 붙었는지 지번 좌표로 확인해야 해서 같이 찾음
_fz = IN / "geo" / "fuzzy.json"
FZ = {tuple(x) for x in json.loads(_fz.read_text("utf-8"))} if _fz.exists() else set()
# 단지별 지번(많이 나온 순). 같은 동에 같은 이름 단지가 여럿(예: 화성 양노리 스타캐슬 2곳)일 수 있어 단지 번호(aptSeq)로 나눔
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
            if (k not in EXACT or k in FZ) and re.fullmatch(r"(산)?\d+(-\d+)?", jb):
                JB[k + ((r.get("aptSeq") or "").strip(),)][jb] += 1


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
        raise VWorldStop(f"브이월드 접속 실패({err})")
    time.sleep(1)
    r = d.get("response", {})
    if r.get("status") == "ERROR":
        e = r.get("error") or {}
        raise VWorldStop(f"브이월드 오류 {str(e.get('code', ''))[:40]}: {str(e.get('text', ''))[:100]}")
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


if RETRY:
    # 못 찾은 지번 다시: 구 뺀 주소 → 본번만. 결과는 [위도, 경도] 또는 [위도, 경도, 2](본번 대표점 = 근사)
    bad = [k for k, v in GEO.items() if not v]
    print(f"다시 찾을 지번 {len(bad)}개", flush=True)
    n = ok = 0
    try:
        for k in bad:
            if n >= MAX:
                break
            code, umd, jb = k.split("|")
            nm = NAME[code]; t = nm.split()
            cands = []
            if len(t) >= 3 and t[-1].endswith("구") and t[-2].endswith("시"):
                cands.append((f"{' '.join(t[:-1])} {umd} {jb}", 1))
            if "-" in jb:
                cands.append((f"{nm} {umd} {jb.split('-')[0]}", 2))
                if len(cands) == 2:
                    cands.append((f"{' '.join(t[:-1])} {umd} {jb.split('-')[0]}", 2))
            for adr, q in cands:
                r = getcoord(adr); n += 1
                if r and inside(code, *r):
                    GEO[k] = [r[0], r[1]] if q == 1 else [r[0], r[1], 2]; ok += 1
                    break
    except VWorldStop as e:
        save()
        warn(f"단지 위치 다시 찾기를 멈춤: {e} — 찾은 {ok}개까지 저장, 나머지는 다음에")
        sys.exit(0)
    save()
    raise SystemExit(f"다시 찾기 끝: 호출 {n} · 찾음 {ok}")

todo = []
for (code, umd, name, _seq), c in JB.items():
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
try:
    for code, umd, jb, k in todo:
        if n >= MAX:
            break
        r = getcoord(f"{NAME[code]} {umd} {jb}")   # 오류면 VWorldStop(이 지번은 '못 찾음'으로 적지 않음 → 다음에 다시)
        n += 1
        GEO[k] = [r[0], r[1]] if r and inside(code, *r) else 0
        ok += 1 if GEO[k] else 0
        if n % 100 == 0:
            save(); print(f"{n}/{len(todo)} 찾음 {ok}", flush=True)
except VWorldStop as e:
    save()
    warn(f"단지 위치 찾기를 멈춤: {e} — 이번에 {n}번 불러 {ok}곳 찾은 데까지 저장, 나머지는 다음 실행 때(자료 갱신은 계속)")
    sys.exit(0)
save()
print(f"끝: 호출 {n} · 찾음 {ok} · 저장 {len(GEO)}", flush=True)
