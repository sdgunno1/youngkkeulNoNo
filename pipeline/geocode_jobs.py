"""큰 사업장(국민연금 가입자 1,000명+ 법인) 위치를 브이월드 장소 검색으로 찾는다 → input/nps/geo.json

- 국민연금 자료에는 주소가 '동·도로명'까지만 있어 정확한 위치가 없다.
- 회사 이름으로 그 구·시 범위(bbox) 안을 검색해, 주소에 같은 동(또는 도로명)이 들어간 결과만 고른다.
- 결과가 여럿이면(큰 공장·캠퍼스) 그 점들의 가운데를 쓴다. 못 찾으면 비워 두고 빌드가 동 중심을 쓴다.
- 이미 찾은 회사는 다시 부르지 않는다. 1초에 1번.
- 키: VWORLD_SERVER_KEY(서버용, 있으면) → 없으면 VWORLD_KEY. 키가 없거나 브이월드 오류·한도·접속 실패면
  찾은 데까지 저장하고 경고 한 줄(주소·키 없음)만 남긴 뒤 정상 종료(0)한다 → 자동 갱신의 다른 단계는 이전 자료로 계속.
"""
import csv, json, os, re, statistics, sys, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IN = ROOT / "input" / "nps"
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
    warn("브이월드 키(VWORLD_SERVER_KEY·VWORLD_KEY)가 없어 큰 사업장 위치 찾기를 건너뜀 — 이전 자료 그대로")
    sys.exit(0)
core = json.loads((ROOT / "docs" / "data" / "core.json").read_text("utf-8"))
BB = {l["c"]: l.get("bb") for l in core["LEAF"]}
geo_f = IN / "geo.json"
GEO = json.loads(geo_f.read_text("utf-8")) if geo_f.exists() else {}


def clean(n):
    return re.sub(r"\(주\)|주식회사|㈜|\(유\)|유한회사|\(사\)|사단법인|재단법인|\(재\)|\s", "", n)


def search(q, bb):
    p = {"service": "search", "request": "search", "version": "2.0", "type": "place", "size": 30, "crs": "epsg:4326",
         "query": q, "key": KEY, "format": "json", "errorformat": "json"}
    if bb:
        p["bbox"] = f"{bb[1]},{bb[0]},{bb[3]},{bb[2]}"
    for i in range(3):
        try:
            d = json.loads(urllib.request.urlopen("https://api.vworld.kr/req/search?" + urllib.parse.urlencode(p), timeout=30).read())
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
    return (r.get("result") or {}).get("items", [])


def save():
    tmp = geo_f.with_suffix(".tmp")
    tmp.write_text(json.dumps(GEO, ensure_ascii=False), "utf-8")
    tmp.replace(geo_f)


src = sorted(IN.glob("nps_*.csv"))[-1]
todo = []
with open(src, encoding="utf-8-sig") as f:
    for x in csv.DictReader(f):
        if int(x["가입자수"] or 0) < 1000 or x["사업장형태구분코드 1 법인 2 개인"] != "1":
            continue
        k = f'{x["사업장명"].strip()}|{x["사업장지번상세주소"].strip()}'
        if k not in GEO:
            todo.append((k, x))
todo.sort(key=lambda t: -int(t[1]["가입자수"]))
if len(sys.argv) > 1:
    todo = todo[: int(sys.argv[1])]
print(f"큰 사업장 위치 찾기: 새로 {len(todo)}곳 (이미 {len(GEO)}곳)", flush=True)
hit = 0
stopped = ""
try:
    for n, (k, x) in enumerate(todo):
        name = clean(x["사업장명"])
        dong = x["사업장지번상세주소"].split()[-1]
        road = x["사업장도로명상세주소"].split()[-1] if x["사업장도로명상세주소"].strip() else ""
        bb = BB.get(x["고객법정동주소코드"][:5]) or BB.get(x["고객법정동주소코드"][:4] + "0")
        pts = []
        for it in search(name[:20], bb):
            t = clean(it.get("title", ""))
            ad = (it.get("address") or {})
            par, rd = ad.get("parcel") or "", ad.get("road") or ""
            if not t.startswith(name[:4]):
                continue
            sgg = x["사업장지번상세주소"].split()[1] if len(x["사업장지번상세주소"].split()) > 2 else ""
            if sgg and sgg not in par + rd:
                continue
            if (dong and f" {dong} " in f" {par} ") or (road and f" {road} " in f" {rd} "):
                pts.append((float(it["point"]["y"]), float(it["point"]["x"])))
        if pts:
            GEO[k] = [round(statistics.median(p[0] for p in pts), 5), round(statistics.median(p[1] for p in pts), 5), len(pts)]
            hit += 1
        else:
            GEO[k] = None
        if n % 100 == 99:
            save()
            print(f"  {n + 1}/{len(todo)} (찾음 {hit})", flush=True)
except VWorldStop as e:   # 이 회사는 적지 않음(다음 실행 때 다시)
    stopped = str(e)
finally:
    save()
if stopped:
    warn(f"큰 사업장 위치 찾기를 멈춤: {stopped} — 이번에 찾은 {hit}곳까지 저장, 나머지는 다음 실행 때(자료 갱신은 계속)")
print(f"끝: 이번에 {hit}/{len(todo)}곳 찾음, 전체 {sum(1 for v in GEO.values() if v)}/{len(GEO)}곳 → {geo_f}")
