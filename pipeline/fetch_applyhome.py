"""청약홈 분양정보(한국부동산원, 공공데이터포털 odcloud) → input/applyhome/apply.json

- 최근 180일 안에 모집공고가 난 전국 아파트 분양을 모은다.
- 공급위치 주소는 브이월드 지오코더로 좌표를 찾는다(번지 → 도로명 → 동 중심 순).
  찾은 좌표는 input/applyhome/geo.json에 저장해 다시 묻지 않는다.
- 호출은 1초에 1번, 청약홈(공공데이터포털) 오류·한도 응답이 오면 멈춘다(키는 출력하지 않음).
- 브이월드 키: VWORLD_SERVER_KEY(서버용, 있으면) → 없으면 VWORLD_KEY. 키가 없거나 브이월드 오류·한도·접속 실패면
  위치 찾기만 멈추고(경고 한 줄, 주소·키 없음) 이미 찾은 좌표(geo.json)로 apply.json을 만든다. 좌표가 없는 새 공고는
  이번에는 빠지고 '못 찾음'으로 적지 않아 다음 실행 때 다시 찾는다.
"""
import json, os, re, sys, time, datetime, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "input" / "applyhome"
OUT.mkdir(parents=True, exist_ok=True)
DKEY = os.environ.get("DATA_GO_KR_KEY", "")
# 서버용 키(VWORLD_SERVER_KEY)가 있으면 그것, 없거나 비었으면 화면용과 같은 VWORLD_KEY(서버용 키를 넣기 전까지는 예전과 같음)
VKEY = (os.environ.get("VWORLD_SERVER_KEY") or "").strip() or (os.environ.get("VWORLD_KEY") or "").strip()
if not DKEY:
    sys.exit("DATA_GO_KR_KEY 환경변수가 필요합니다")
URL = "https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail"


def mask(t):
    """주소(URL)와 키(원문·URL 인코딩)를 지움 — 자르기 전에 부른다"""
    t = re.sub(r"https?://\S+", "(주소 생략)", str(t))
    for k in {DKEY, VKEY, urllib.parse.quote(DKEY, safe=""), urllib.parse.quote(VKEY, safe=""), urllib.parse.quote_plus(DKEY), urllib.parse.quote_plus(VKEY)} - {""}:
        t = t.replace(k, "***")
    return t


def warn(msg):
    """경고 한 줄: 주소(URL)·키는 지우고, GitHub Actions에서는 ::warning:: 표시"""
    msg = re.sub(r"[\x00-\x1f\x7f]", " ", mask(msg))[:300]
    print("::warning::" + msg.replace("%", "%25") if os.environ.get("GITHUB_ACTIONS") else "경고: " + msg, flush=True)


class VWorldStop(Exception):
    """브이월드 오류·한도·접속 실패: 위치 찾기만 멈춤(청약 자료 갱신은 계속)"""


def get(url, tries=2, vworld=False):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "youngkkeulnono-pipeline"}), timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # 키가 섞인 URL은 출력하지 않는다
            err = type(e).__name__
            time.sleep(2)
    if vworld:
        raise VWorldStop(f"브이월드 접속 실패({err})")
    sys.exit(f"호출 실패({err}) — 중단")


def fetch_list(days=180):
    since = (datetime.date.today() - datetime.timedelta(days=days)).isoformat()
    rows, page = [], 1
    while True:
        q = urllib.parse.urlencode({"page": page, "perPage": 500, "serviceKey": DKEY, "cond[RCRIT_PBLANC_DE::GTE]": since})
        d = get(f"{URL}?{q}")
        if "data" not in d:
            sys.exit(f"청약홈 응답 이상: {mask(d)[:200]} — 중단")
        rows += d["data"]
        time.sleep(1)
        if page * 500 >= d.get("matchCount", 0):
            break
        page += 1
    return rows


MDL = "https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancMdl"
SPF = ["SUPLY_HSHLDCO", "SPSPLY_HSHLDCO", "NWWDS_HSHLDCO", "LFE_FRST_HSHLDCO", "NWBB_HSHLDCO", "MNYCH_HSHLDCO",
       "OLD_PARNTS_SUPORT_HSHLDCO", "INSTT_RECOMEND_HSHLDCO", "YGMN_HSHLDCO", "TRANSR_INSTT_ENFSN_HSHLDCO", "ETC_HSHLDCO"]


def models(k):
    """주택형별: 일반·특공 유형별 세대수 합, 분양가(최고가 기준 만원) 최소·최대, 주택형 목록"""
    q = urllib.parse.urlencode({"page": 1, "perPage": 100, "serviceKey": DKEY, "cond[HOUSE_MANAGE_NO::EQ]": k})
    d = get(f"{MDL}?{q}")
    time.sleep(1)
    rows = d.get("data") or []
    num = lambda v: int(float(v)) if str(v or "").replace(".", "", 1).isdigit() else 0
    tot = [sum(num(r.get(f)) for r in rows) for f in SPF]
    am = [num(r.get("LTTOT_TOP_AMOUNT")) for r in rows if num(r.get("LTTOT_TOP_AMOUNT"))]
    return {"sp": tot, "amt": [min(am), max(am)] if am else [], "ty": [str(r.get("HOUSE_TY") or "").strip() for r in rows][:12]}


def vw(params):
    q = urllib.parse.urlencode({**params, "key": VKEY, "format": "json", "errorformat": "json"})
    base = "https://api.vworld.kr/req/address" if params.get("service") == "address" else "https://api.vworld.kr/req/search"
    d = get(f"{base}?{q}", vworld=True)
    time.sleep(1)
    r = d.get("response", {}) if isinstance(d, dict) else {}
    st = r.get("status")
    if st == "ERROR":
        e = r.get("error") or {}
        raise VWorldStop(f"브이월드 오류 {str(e.get('code', ''))[:40]}: {str(e.get('text', ''))[:100]}")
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
    allr = fetch_list(365 * 4)          # 입주물량용: 최근 4년 공고(입주예정 연월·공급세대수만 씀)
    since = (datetime.date.today() - datetime.timedelta(days=180)).isoformat()
    rows = [r for r in allr if (r.get("RCRIT_PBLANC_DE") or "") >= since]
    sup = [[r["HOUSE_MANAGE_NO"], r["HSSPLY_ADRES"] or "", r.get("MVN_PREARNGE_YM") or "", r.get("TOT_SUPLY_HSHLDCO") or 0, r.get("RENT_SECD_NM") or ""]
           for r in allr if r.get("MVN_PREARNGE_YM")]
    sf = OUT / "supply.json"; tmp = sf.with_suffix(".tmp")
    tmp.write_text(json.dumps({"asOf": datetime.date.today().isoformat(), "rows": sup}, ensure_ascii=False), "utf-8"); tmp.replace(sf)
    gf = OUT / "geo.json"
    geo = json.loads(gf.read_text("utf-8")) if gf.exists() else {}
    out, miss, skip = [], 0, 0
    vw_stop = "" if VKEY else "브이월드 키(VWORLD_SERVER_KEY·VWORLD_KEY) 없음"
    for r in rows:
        k = r["HOUSE_MANAGE_NO"]
        if k not in geo:
            if vw_stop:   # 위치 찾기를 멈춘 뒤: 이번에는 빼고 geo.json에 적지 않음(다음 실행 때 다시)
                skip += 1
                continue
            try:
                geo[k] = geocode(r["HSSPLY_ADRES"] or "")
            except VWorldStop as e:
                vw_stop = str(e)
                skip += 1
                continue
        g = geo[k]
        if not g:
            miss += 1
            continue
        sp = r.get("SPSPLY_RCEPT_BGNDE") or r.get("RCEPT_BGNDE")
        out.append([k, r["HOUSE_NM"], r["HSSPLY_ADRES"], g[0], g[1], g[2], r.get("RENT_SECD_NM") or "", r.get("HOUSE_DTL_SECD_NM") or "",
                    r.get("TOT_SUPLY_HSHLDCO") or 0, r.get("RCRIT_PBLANC_DE"), sp, r.get("RCEPT_ENDDE"), r.get("PRZWNER_PRESNATN_DE"),
                    r.get("MVN_PREARNGE_YM") or "", r.get("PBLANC_URL") or "", r.get("PARCPRC_ULS_AT") == "Y"])
    mf = OUT / "models.json"
    mdl = json.loads(mf.read_text("utf-8")) if mf.exists() else {}
    for r in out:
        if r[0] not in mdl:
            mdl[r[0]] = models(r[0])
        r.append(mdl[r[0]])
    tmp = mf.with_suffix(".tmp"); tmp.write_text(json.dumps(mdl, ensure_ascii=False), "utf-8"); tmp.replace(mf)
    tmp = gf.with_suffix(".tmp"); tmp.write_text(json.dumps(geo, ensure_ascii=False), "utf-8"); tmp.replace(gf)
    if vw_stop:
        warn(f"청약 공고 위치 찾기를 멈춤: {vw_stop} — 이미 찾은 좌표로 계속, 좌표 없는 새 공고 {skip}건은 이번에 빠지고 다음 실행 때 다시 찾음")
    f = OUT / "apply.json"; tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps({"asOf": datetime.date.today().isoformat(), "rows": out}, ensure_ascii=False), "utf-8"); tmp.replace(f)
    print(f"입주물량용 공고 {len(sup)}건 · 청약 공고 {len(rows)}건 중 좌표 {len(out)}건(동 중심 근사 {sum(1 for x in out if x[5] == 2)}건, 못 찾음 {miss}건"
          + (f", 위치 찾기 멈춰 이번에 뺀 새 공고 {skip}건" if skip else "") + f") → {f}")


if __name__ == "__main__":
    main()
