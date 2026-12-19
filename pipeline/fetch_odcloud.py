"""공공데이터포털 odcloud 자료(최신 회차만) → input/
- nps    : 국민연금공단 가입 사업장 내역(15083277) → input/nps/nps_sudogwon_<자료생성년월>.csv (수도권, 100명+, 등록)
- school : 한국교육시설안전원 초중등학교위치(15159184)·학교학구도연계정보(15159266) → input/school/*.csv (수도권)
이미 받은 회차면 건너뜀. 키: DATA_GO_KR_KEY. 순차 호출 1.1초 간격, 오류면 즉시 멈춤.
사용: python pipeline/fetch_odcloud.py nps school
"""
import csv, json, os, sys, time, urllib.parse, urllib.request
from pathlib import Path

IN = Path(__file__).resolve().parent.parent / "input"
KEY = os.environ.get("DATA_GO_KR_KEY") or sys.exit("DATA_GO_KR_KEY 환경변수 없음")
PER = 1000  # 10000은 빈 응답


def get(url):
    time.sleep(1.1)
    with urllib.request.urlopen(url, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def latest(ns):
    spec = get(f"https://infuser.odcloud.kr/oas/docs?namespace={ns}/v1")
    path, info = sorted(spec["paths"].items(), key=lambda kv: kv[1]["get"]["summary"])[-1]
    return path, info["get"]["summary"].rsplit("_", 1)[-1]


def pull(path, keep):
    rows, page = [], 1
    while True:
        q = urllib.parse.urlencode({"page": page, "perPage": PER, "serviceKey": KEY})
        try:
            d = get(f"https://api.odcloud.kr/api{path}?{q}")
        except Exception as e:
            sys.exit(f"{path} {page}쪽에서 멈춤: {e}")
        if "data" not in d:
            sys.exit(f"{path} {page}쪽 응답 이상: {str(d)[:200]}")
        rows += [x for x in d["data"] if keep(x)]
        if page * PER >= d.get("totalCount", 0) or not d["data"]:
            return rows
        page += 1


def save(f, rows):
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8-sig", newline="") as fp:
        w = csv.DictWriter(fp, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    tmp.replace(f)
    print(f"→ {f.relative_to(IN.parent)} ({len(rows):,}행)")


def nps():
    path, dt = latest("15083277")
    mark = IN / "nps" / "LAST_RELEASE.txt"
    if mark.exists() and mark.read_text().strip() == dt:
        return print(f"국민연금 {dt} 이미 있음")
    rows = pull(path, lambda x: x.get("법정동주소광역시도코드") in (11, 28, 41) and (x.get("가입자수") or 0) >= 100
                and x.get("사업장가입상태코드 1 등록 2 탈퇴") == 1)
    ym = rows[0].get("자료생성년월", dt)
    for old in (IN / "nps").glob("nps_sudogwon_*.csv"):
        old.unlink()
    save(IN / "nps" / f"nps_sudogwon_{ym}.csv", rows)
    mark.write_text(dt)


def school():
    sido = ("서울특별시교육청", "인천광역시교육청", "경기도교육청")
    for ns, name in (("15159184", "school_location"), ("15159266", "school_hakgu_link")):
        path, dt = latest(ns)
        f = IN / "school" / f"{name}_{dt}.csv"
        if f.exists():
            print(f"{name} {dt} 이미 있음")
            continue
        rows = pull(path, lambda x: x.get("시도교육청명") in sido)
        for old in (IN / "school").glob(f"{name}_*.csv"):
            old.unlink()
        save(f, rows)


for job in sys.argv[1:] or ["nps", "school"]:
    {"nps": nps, "school": school}[job]()
