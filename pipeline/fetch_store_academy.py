"""소상공인시장진흥공단 상가(상권)정보 API → input/store/academy.csv (입시·교과학원 위치)

- 업종: 교육(P1) > 일반 교육(P105) > 입시·교과학원(P10501). 시도 단위로 받음.
- 키: 환경변수 DATA_GO_KR_KEY. 1초에 1번, 오류·한도면 멈춤(키는 출력하지 않음).
- 개인 정보 없음(사업장 상호·주소·좌표만). 이용허락범위 제한 없음(공공데이터포털).
"""
import csv, json, os, sys, time, urllib.parse, urllib.request
from pathlib import Path
from sido import CODES_ALL

KEY = os.environ.get("DATA_GO_KR_KEY") or sys.exit("DATA_GO_KR_KEY 환경변수 없음")
OUT = Path(__file__).resolve().parent.parent / "input" / "store"
OUT.mkdir(parents=True, exist_ok=True)
B = "https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInDong"
SIDO = CODES_ALL   # 시·도 코드(pipeline/sido.py): 옛 코드(29·42·45·46)까지 받는 예전 목록 그대로


def get(sd, page):
    q = {"serviceKey": KEY, "pageNo": page, "numOfRows": 1000, "divId": "ctprvnCd", "key": sd, "indsSclsCd": "P10501", "type": "json"}
    u = B + "?" + urllib.parse.urlencode(q)
    for i in range(3):
        try:
            t = urllib.request.urlopen(u, timeout=90).read().decode("utf-8")
            break
        except Exception as e:
            err = type(e).__name__
            time.sleep(8)
    else:
        sys.exit(f"상가정보 접속 실패({err}) - 멈춤")
    time.sleep(1)
    try:
        d = json.loads(t)
    except Exception:
        sys.exit("상가정보 응답 이상(한도 초과 등): " + t.replace(KEY, "***").replace(urllib.parse.quote(KEY, safe=""), "***")[:150])   # 가린 뒤 자름
    h = d.get("header", {})
    if h.get("resultCode") == "03":   # 데이터 없음
        return 0, []
    if h.get("resultCode") != "00":
        sys.exit(f"상가정보 응답 {h.get('resultCode')} {h.get('resultMsg')} - 멈춤")
    b = d["body"]
    return int(b["totalCount"]), b["items"]


rows, seen = [], set()
for sd in SIDO:
    tot, items = get(sd, 1)
    page = 1
    while True:
        for x in items:
            if x["bizesId"] in seen or not x.get("lat"):
                continue
            seen.add(x["bizesId"])
            rows.append([x["bizesNm"], x.get("ctprvnNm", ""), x.get("signguNm", ""), x.get("adongNm", ""), x.get("ldongNm", ""),
                         x.get("signguCd", ""), round(float(x["lat"]), 6), round(float(x["lon"]), 6), x.get("bldNm") or ""])
        if page * 1000 >= tot:
            break
        page += 1
        tot, items = get(sd, page)
    print(sd, tot, "누적", len(rows), flush=True)
f = OUT / "academy.csv"
with f.open("w", encoding="utf-8-sig", newline="") as fp:
    w = csv.writer(fp)
    w.writerow(["상호", "시도", "시군구", "행정동", "법정동", "시군구코드", "위도", "경도", "건물명"])
    w.writerows(rows)
print(f"입시·교과학원 {len(rows)}곳 → {f}")
