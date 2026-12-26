"""공동주택 단지 정보(국토교통부 공동주택관리정보, 공공데이터포털 공식 API) → input/kapt/

- list.json : 시군구별 단지 목록(AptListService4) — 단지코드·이름·법정동
- list_asof.json : 시군구별 목록을 마지막으로 받은 날(YYYY-MM-DD)
- info.json : 단지별 기본정보(AptBasisInfoServiceV6 기본+상세) — 세대수, 동수, 사용승인일, 최고층, 주차대수, 주소
- 시군구 목록은 LIST_MAX_AGE일이 지나면 다시 받아 새 단지를 더한다(매달 실행에서 한 번씩, 오래된 순).
  다시 받기는 이번 실행 호출 상한의 1/LIST_SHARE까지만 쓰고, 예전 목록과 합친다(빈 응답·일시 오류로 단지가 빠지지 않게).
  새로 나타난 단지는 기본정보·주차를 다른 단지보다 먼저 받는다(세대수가 바로 채워지게).
- 이미 받은 단지는 다시 묻지 않는다(사용승인 1년 안 단지만, 받은 지 LIST_MAX_AGE일이 지났을 때 다시 받음). 하루 한도에 걸리면 멈추고 다음 실행 때 이어서 받는다.
- 키: 환경변수 DATA_GO_KR_KEY. 순차 호출, 1.1초 간격(1초에 1번 안).
사용: python pipeline/fetch_kapt.py [최대호출수]
"""
import datetime, json, os, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

IN = Path(__file__).resolve().parent.parent / "input"
OUT = IN / "kapt"
OUT.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get("DATA_GO_KR_KEY") or sys.exit("DATA_GO_KR_KEY 환경변수 없음")
D = "https://apis.data.go.kr/1613000"
MAXC = int(sys.argv[1]) if len(sys.argv) > 1 else 20000
LIST_MAX_AGE = 25   # 일. 매달 실행(약 30일 간격)마다 한 번씩 다시 받게 30보다 조금 짧게
LIST_SHARE = 4      # 목록 다시 받기는 이번 실행 호출 상한의 1/4까지(나머지는 세대수·주차)
calls = 0


def mask(t):
    """오류 글에서 키(원문·URL 인코딩)와 주소를 지움"""
    t = re.sub(r"https?://\S+", "(주소 생략)", str(t))
    for k in {KEY, urllib.parse.quote(KEY, safe=""), urllib.parse.quote_plus(KEY)} - {""}:
        t = t.replace(k, "***")
    return t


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
        raise Limit("응답 이상: " + mask(t)[:200])   # 가린 뒤 자름(잘린 키 조각이 남지 않게)
    h = d.get("response", {}).get("header", {})
    if h.get("resultCode") not in ("00", "000"):
        raise Limit(mask(f"API 응답 {h.get('resultCode')} {h.get('resultMsg')}")[:200])
    return d["response"]["body"]


def save(name, obj):
    f = OUT / name
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False), "utf-8")
    tmp.replace(f)


def main():
    codes = [l.split("\t")[0] for l in open(IN / "sgg_codes.tsv", encoding="utf-8") if l.strip()]
    lf, inf = OUT / "list.json", OUT / "info.json"
    af = OUT / "list_asof.json"
    lst = json.loads(lf.read_text("utf-8")) if lf.exists() else {}
    info = json.loads(inf.read_text("utf-8")) if inf.exists() else {}
    asof = json.loads(af.read_text("utf-8")) if af.exists() else {}
    today = datetime.date.today()

    def days(d):   # 받은 날부터 며칠(모르면 아주 오래됨)
        try:
            return (today - datetime.date.fromisoformat(d)).days
        except (TypeError, ValueError):
            return 10 ** 6

    def age(c):   # 목록을 받은 지 며칠
        return days(asof.get(c))
    stop, fresh, nref = None, [], 0
    try:
        # 처음 받는 시군구 먼저, 그다음 받은 지 LIST_MAX_AGE일 넘은 시군구를 오래된 순으로(이쪽은 호출 상한의 1/LIST_SHARE까지)
        need = [c for c in codes if c not in lst] + sorted((c for c in codes if c in lst and age(c) >= LIST_MAX_AGE), key=lambda c: -age(c))
        budget, used0 = max(1, MAXC // LIST_SHARE), calls
        for c in need:
            if c in lst and calls - used0 >= budget:
                break
            items, page = [], 1
            while True:
                b = get("AptListService4/getSigunguAptList4", sigunguCode=c, pageNo=page, numOfRows=1000)
                items += [[x["kaptCode"], x["kaptName"], x["bjdCode"]] for x in (b.get("items") or [])]
                if page * 1000 >= int(b.get("totalCount") or 0):
                    break
                page += 1
            old = lst.get(c) or []
            if old and not items:   # 예전엔 있었는데 빈 목록: 일시 오류로 보고 예전 목록 유지(받은 날도 그대로 → 다음에 다시)
                continue
            had = {k for k, _, _ in old}
            merged = {k: [k, nm, bj] for k, nm, bj in old}
            merged.update({k: [k, nm, bj] for k, nm, bj in items})   # 이름·법정동은 새 값으로, 목록에서 빠진 단지는 남겨 둠
            if c in lst:
                nref += 1
                fresh += [k for k in merged if k not in had]
            lst[c] = list(merged.values())
            asof[c] = today.isoformat()
        save("list.json", lst)
        save("list_asof.json", asof)
        print(f"시군구 목록 다시 받기 {nref}곳 · 새로 나타난 단지 {len(fresh)}곳", flush=True)
        num = lambda v: int(float(v)) if str(v or "").replace(".", "", 1).isdigit() else 0
        # 1차: 기본정보(세대수 등) — 모든 단지
        # 사용승인 1년 안 단지(new)는 값이 바뀔 수 있어 다시 받되, 받은 지 LIST_MAX_AGE일이 지난 것만(매일 돌아도 같은 단지를 또 받지 않게)
        again = {k for k, v in info.items() if v.get("new") and days(v.get("got")) >= LIST_MAX_AGE}
        want = {k for v in lst.values() for k, _, _ in v if k not in info} | again
        todo = [k for k in dict.fromkeys(fresh) if k in want] + sorted(want - again - set(fresh)) + sorted(again)   # 새로 나타난 단지 → 처음 받는 단지 → 다시 받을 단지
        todo = list(dict.fromkeys(todo))
        print(f"단지 {sum(len(v) for v in lst.values())}곳, 기본정보 받을 곳 {len(todo)}", flush=True)
        for n, k in enumerate(todo):
            a = get("AptBasisInfoServiceV6/getAphusBassInfoV6", kaptCode=k).get("item") or {}
            ud = a.get("kaptUsedate") or ""
            info[k] = {"n": a.get("kaptName"), "adr": a.get("kaptAddr"), "hh": num(a.get("kaptdaCnt")), "dong": num(a.get("kaptDongCnt")),
                       "use": ud, "top": num(a.get("kaptTopFloor")), "sale": a.get("codeSaleNm"), "heat": a.get("codeHeatNm"),
                       "park": info.get(k, {}).get("park"), "got": today.isoformat(), "new": bool(ud) and ud >= time.strftime("%Y%m%d", time.localtime(time.time() - 365 * 864e2))}
            if n % 300 == 299:
                save("info.json", info)
                print(f"  기본 {n + 1}/{len(todo)}", flush=True)
        # 2차: 상세정보(주차대수) — 아직 없는 단지
        nopark = {k for k, v in info.items() if v.get("park") is None}
        todo = [k for k in dict.fromkeys(fresh) if k in nopark] + sorted(nopark - set(fresh))   # 새로 나타난 단지 먼저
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
    save("list_asof.json", asof)
    save("info.json", info)
    print(f"단지 정보 {len(info)}곳 저장 (호출 {calls}회)" + (f" — 멈춤: {stop}" if stop else ""))


if __name__ == "__main__":
    main()
