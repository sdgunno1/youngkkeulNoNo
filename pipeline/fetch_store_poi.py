"""소상공인시장진흥공단 상가(상권)정보 API → input/store/poi.csv (생활시설 위치)

- 업종: 편의점·슈퍼마켓·약국·카페·병원(종합·일반병원, 내과/소아과 의원). 시도 단위로 받음.
- 키: 환경변수 DATA_GO_KR_KEY. 1초에 1번, 오류·한도면 멈춤(키는 출력하지 않음).
- 사업장 상호·좌표만 저장(개인 정보 없음).
"""
import csv, json, os, sys, time, urllib.parse, urllib.request
from pathlib import Path
from sido import CODES

KEY = os.environ.get("DATA_GO_KR_KEY") or sys.exit("DATA_GO_KR_KEY 환경변수 없음")
OUT = Path(__file__).resolve().parent.parent / "input" / "store"
OUT.mkdir(parents=True, exist_ok=True)
B = "https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInDong"
SIDO = CODES   # 시·도 코드(pipeline/sido.py): 지금 코드만
CATS = {"G20405": "cv", "G20404": "mt", "G21501": "ph", "I21201": "cf",
        "Q10101": "hp", "Q10102": "hp", "Q10201": "cl"}


def get(sd, cd, page):
    q = {"serviceKey": KEY, "pageNo": page, "numOfRows": 1000, "divId": "ctprvnCd", "key": sd, "indsSclsCd": cd, "type": "json"}
    u = B + "?" + urllib.parse.urlencode(q)
    err = ""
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
    if h.get("resultCode") == "03":
        return 0, []
    if h.get("resultCode") != "00":
        sys.exit(f"상가정보 응답 {h.get('resultCode')} {h.get('resultMsg')} - 멈춤")
    return int(d["body"]["totalCount"]), d["body"]["items"]


rows, seen = [], set()
for cd, cat in CATS.items():
    for sd in SIDO:
        page = 1
        tot, items = get(sd, cd, 1)
        while True:
            for x in items:
                if x["bizesId"] in seen or not x.get("lat"):
                    continue
                seen.add(x["bizesId"])
                rows.append([cat, x["bizesNm"], round(float(x["lat"]), 5), round(float(x["lon"]), 5)])
            if page * 1000 >= tot:
                break
            page += 1
            tot, items = get(sd, cd, page)
        print(cd, sd, tot, "누적", len(rows), flush=True)
f = OUT / "poi.csv"
with f.open("w", encoding="utf-8-sig", newline="") as fp:
    w = csv.writer(fp)
    w.writerow(["분류", "상호", "위도", "경도"])
    w.writerows(rows)
print(f"생활시설 {len(rows)}곳 → {f}")
