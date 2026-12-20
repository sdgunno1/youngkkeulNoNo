"""공동주택 단지 정보(국토교통부 공동주택관리정보, 공공데이터포털 공식 API) → input/kapt/

- list.json : 시군구별 단지 목록(AptListService4) — 단지코드·이름·법정동
- info.json : 단지별 기본정보(AptBasisInfoServiceV6 기본+상세) — 세대수, 동수, 사용승인일, 최고층, 주차대수, 주소
- 이미 받은 단지는 다시 묻지 않는다(사용승인 1년 안 단지·새 단지만 다시 받음). 하루 한도에 걸리면 멈추고 다음 실행 때 이어서 받는다.
- 키: 환경변수 DATA_GO_KR_KEY. 순차 호출, 1.1초 간격.
사용: python pipeline/fetch_kapt.py [최대호출수]
"""
import json, os, sys, time, urllib.parse, urllib.request
from pathlib import Path

IN = Path(__file__).resolve().parent.parent / "input"
OUT = IN / "kapt"
OUT.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get("DATA_GO_KR_KEY") or sys.exit("DATA_GO_KR_KEY 환경변수 없음")
D = "https://apis.data.go.kr/1613000"
MAXC = int(sys.argv[1]) if len(sys.argv) > 1 else 20000
calls = 0


class Limit(Exception):
    pass


def get(path, **q):
    global calls
    if calls >= MAXC:
        raise Limit("이번 실행 호출 상한")
    u = f"{D}/{path}?" + urllib.parse.urlencode({**q, "serviceKey": KEY})
    for i in range(3):
        try:
            t = urllib.request.urlopen(u, timeout=40).read().decode("utf-8")
            break
        except Exception as e:
            err = type(e).__name__
            time.sleep(3)
    else:
        raise Limit(f"접속 실패({err})")
    calls += 1
    time.sleep(1.1)
    try:
        d = json.loads(t)
    except ValueError:
        raise Limit("응답 이상: " + t[:200].replace(KEY, "***"))
    h = d.get("response", {}).get("header", {})
    if h.get("resultCode") not in ("00", "000"):
        raise Limit(f"API 응답 {h.get('resultCode')} {h.get('resultMsg')}")
    return d["response"]["body"]


def save(name, obj):
    f = OUT / name
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False), "utf-8")
    tmp.replace(f)


def main():
    codes = [l.split("\t")[0] for l in open(IN / "sgg_codes_sudogwon.tsv", encoding="utf-8") if l.strip()]
    lf, inf = OUT / "list.json", OUT / "info.json"
    lst = json.loads(lf.read_text("utf-8")) if lf.exists() else {}
    info = json.loads(inf.read_text("utf-8")) if inf.exists() else {}
    stop = None
    try:
        for c in codes:
            if c in lst:
                continue
            items, page = [], 1
            while True:
                b = get("AptListService4/getSigunguAptList4", sigunguCode=c, pageNo=page, numOfRows=1000)
                items += [[x["kaptCode"], x["kaptName"], x["bjdCode"]] for x in (b.get("items") or [])]
                if page * 1000 >= int(b.get("totalCount") or 0):
                    break
                page += 1
            lst[c] = items
        save("list.json", lst)
        num = lambda v: int(float(v)) if str(v or "").replace(".", "", 1).isdigit() else 0
        # 1차: 기본정보(세대수 등) — 모든 단지
        todo = sorted({k for v in lst.values() for k, _, _ in v if k not in info or info[k].get("new")})
        print(f"단지 {sum(len(v) for v in lst.values())}곳, 기본정보 받을 곳 {len(todo)}", flush=True)
        for n, k in enumerate(todo):
            a = get("AptBasisInfoServiceV6/getAphusBassInfoV6", kaptCode=k).get("item") or {}
            ud = a.get("kaptUsedate") or ""
            info[k] = {"n": a.get("kaptName"), "adr": a.get("kaptAddr"), "hh": num(a.get("kaptdaCnt")), "dong": num(a.get("kaptDongCnt")),
                       "use": ud, "top": num(a.get("kaptTopFloor")), "sale": a.get("codeSaleNm"), "heat": a.get("codeHeatNm"),
                       "park": info.get(k, {}).get("park"), "new": bool(ud) and ud >= time.strftime("%Y%m%d", time.localtime(time.time() - 365 * 864e2))}
            if n % 300 == 299:
                save("info.json", info)
                print(f"  기본 {n + 1}/{len(todo)}", flush=True)
        # 2차: 상세정보(주차대수) — 아직 없는 단지
        todo = sorted(k for k, v in info.items() if v.get("park") is None)
        print(f"주차 정보 받을 곳 {len(todo)}", flush=True)
        for n, k in enumerate(todo):
            d = get("AptBasisInfoServiceV6/getAphusDtlInfoV6", kaptCode=k).get("item") or {}
            info[k]["park"] = num(d.get("kaptdPcnt")) + num(d.get("kaptdPcntu"))
            if n % 300 == 299:
                save("info.json", info)
                print(f"  주차 {n + 1}/{len(todo)}", flush=True)
    except Limit as e:
        stop = str(e)
    save("list.json", lst)
    save("info.json", info)
    print(f"단지 정보 {len(info)}곳 저장 (호출 {calls}회)" + (f" — 멈춤: {stop}" if stop else ""))


if __name__ == "__main__":
    main()
