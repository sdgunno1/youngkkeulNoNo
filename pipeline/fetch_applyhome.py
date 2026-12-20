"""청약홈 분양정보(한국부동산원, 공공데이터포털 odcloud) → input/applyhome/apply.json

- 최근 180일 안에 모집공고가 난 수도권(서울·경기·인천) 아파트 분양만 모은다.
- 공급위치 주소는 브이월드 지오코더로 좌표를 찾는다(번지 → 도로명 → 동 중심 순).
  찾은 좌표는 input/applyhome/geo.json에 저장해 다시 묻지 않는다.
- 호출은 1초에 1번, 오류·한도 응답이 오면 멈춘다(키는 출력하지 않음).
"""
import json, os, re, sys, time, datetime, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "input" / "applyhome"
OUT.mkdir(parents=True, exist_ok=True)
DKEY = os.environ.get("DATA_GO_KR_KEY", "")
VKEY = os.environ.get("VWORLD_KEY", "")
if not DKEY or not VKEY:
    sys.exit("DATA_GO_KR_KEY, VWORLD_KEY 환경변수가 필요합니다")
AREAS = {"서울", "경기", "인천"}
URL = "https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail"


def get(url, tries=2):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "youngkkeulnono-pipeline"}), timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # 키가 섞인 URL은 출력하지 않는다
            err = type(e).__name__
            time.sleep(2)
    sys.exit(f"호출 실패({err}) — 중단")


def fetch_list():
    since = (datetime.date.today() - datetime.timedelta(days=180)).isoformat()
    rows, page = [], 1
    while True:
        q = urllib.parse.urlencode({"page": page, "perPage": 500, "serviceKey": DKEY, "cond[RCRIT_PBLANC_DE::GTE]": since})
        d = get(f"{URL}?{q}")
        if "data" not in d:
            sys.exit(f"청약홈 응답 이상: {str(d)[:200]} — 중단")
        rows += d["data"]
        time.sleep(1)
        if page * 500 >= d.get("matchCount", 0):
            break
        page += 1
    return [r for r in rows if r.get("SUBSCRPT_AREA_CODE_NM") in AREAS]


def vw(params):
    q = urllib.parse.urlencode({**params, "key": VKEY, "format": "json", "errorformat": "json"})
    base = "https://api.vworld.kr/req/address" if params.get("service") == "address" else "https://api.vworld.kr/req/search"
    d = get(f"{base}?{q}")
    time.sleep(1)
    r = d.get("response", {})
    st = r.get("status")
    if st == "ERROR":
        sys.exit(f"브이월드 오류: {r.get('error', {}).get('text', '')[:120]} — 중단")
    return r if st == "OK" else None


def candidates(adr):
    a = re.sub(r"\(.*?\)|\[.*?\]", " ", adr)
    a = re.split(r"일원|일대|번지 외|외 \d|,|\s내\s|블록|공공주택지구|택지개발지구|지구\s", a)[0]
    a = re.sub(r"\s+", " ", a).strip()
    out = [a]
    m = re.match(r"(.*?(?:동|리|가|로|길))(\s*\d+(?:-\d+)?)?", a)
    if m and m.group(1) != a:
        out.append(m.group(0).strip())
    m = re.match(r"((?:\S+\s){1,3}\S+?(?:동|읍|면|리|가))(?:\s|\d|$)", a)
    if m:
        out.append(m.group(1))
    seen = []
    [seen.append(x) for x in out if x and x not in seen]
    return seen


def geocode(adr):
    cs = candidates(adr)
    for c in cs:
        if re.search(r"\d", c):
            for t in ("parcel", "road"):
                r = vw({"service": "address", "request": "getcoord", "version": "2.0", "crs": "epsg:4326", "type": t, "refine": "true", "simple": "true", "address": c})
                if r:
                    p = r["result"]["point"]
                    return [round(float(p["y"]), 5), round(float(p["x"]), 5), 1]
    for c in cs[::-1]:
        r = vw({"service": "search", "request": "search", "version": "2.0", "type": "district", "category": "L4", "size": 1, "crs": "epsg:4326", "query": c})
        if r and r.get("result", {}).get("items"):
            p = r["result"]["items"][0]["point"]
            return [round(float(p["y"]), 5), round(float(p["x"]), 5), 2]
    return None


def main():
    rows = fetch_list()
    gf = OUT / "geo.json"
    geo = json.loads(gf.read_text("utf-8")) if gf.exists() else {}
    out, miss = [], 0
    for r in rows:
        k = r["HOUSE_MANAGE_NO"]
        if k not in geo:
            geo[k] = geocode(r["HSSPLY_ADRES"] or "")
        g = geo[k]
        if not g:
            miss += 1
            continue
        sp = r.get("SPSPLY_RCEPT_BGNDE") or r.get("RCEPT_BGNDE")
        out.append([k, r["HOUSE_NM"], r["HSSPLY_ADRES"], g[0], g[1], g[2], r.get("RENT_SECD_NM") or "", r.get("HOUSE_DTL_SECD_NM") or "",
                    r.get("TOT_SUPLY_HSHLDCO") or 0, r.get("RCRIT_PBLANC_DE"), sp, r.get("RCEPT_ENDDE"), r.get("PRZWNER_PRESNATN_DE"),
                    r.get("MVN_PREARNGE_YM") or "", r.get("PBLANC_URL") or "", r.get("PARCPRC_ULS_AT") == "Y"])
    tmp = gf.with_suffix(".tmp"); tmp.write_text(json.dumps(geo, ensure_ascii=False), "utf-8"); tmp.replace(gf)
    f = OUT / "apply.json"; tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps({"asOf": datetime.date.today().isoformat(), "rows": out}, ensure_ascii=False), "utf-8"); tmp.replace(f)
    print(f"청약 공고 {len(rows)}건 중 좌표 {len(out)}건(동 중심 근사 {sum(1 for x in out if x[5] == 2)}건, 못 찾음 {miss}건) → {f}")


if __name__ == "__main__":
    main()
