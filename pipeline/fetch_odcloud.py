"""공공데이터포털 odcloud 자료(최신 회차만) → input/
- nps    : 국민연금공단 가입 사업장 내역(15083277) → input/nps/nps_<자료생성년월>.csv (전국, 100명+, 등록)
- school : 한국교육시설안전원 초중등학교위치(15159184)·학교학구도연계정보(15159266) → input/school/*.csv (전국)
이미 받은 회차면 건너뜀. 키: DATA_GO_KR_KEY. 순차 호출 1.1초 간격, 오류면 즉시 멈춤.
API가 준 값(회차 날짜·자료생성년월·자료 주소)은 모양을 확인한 뒤에만 파일 이름·주소에 쓴다(../ 같은 경로 글자 막기).
사용: python pipeline/fetch_odcloud.py nps school
"""
import csv, json, os, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

IN = Path(__file__).resolve().parent.parent / "input"
KEY = os.environ.get("DATA_GO_KR_KEY") or sys.exit("DATA_GO_KR_KEY 환경변수 없음")
PER = 1000  # 10000은 빈 응답
SAFE_DT = re.compile(r"\d{4}-?\d{2}(-?\d{2})?")   # 파일 이름에 쓰는 날짜: 20261123, 2026-10 같은 모양만


def dt_ok(v, what):
    """API에서 온 날짜 값을 파일 이름에 쓰기 전에 모양 확인. 이상하면 멈춤(input 밖에 파일을 쓰지 않게)"""
    v = str(v if v is not None else "").strip()
    if not SAFE_DT.fullmatch(v):
        sys.exit(f"{what} 값 모양이 이상해 멈춤(파일 이름에 쓰지 않음): {v[:30]!r}")
    return v


def get(url):
    time.sleep(1.1)
    with urllib.request.urlopen(url, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def latest(ns):
    spec = get(f"https://infuser.odcloud.kr/oas/docs?namespace={ns}/v1")
    path, info = sorted(spec["paths"].items(), key=lambda kv: kv[1]["get"]["summary"])[-1]
    if not re.fullmatch(rf"/{ns}/v\d+/[A-Za-z0-9:._-]+", path):   # 자료 주소도 같은 자료(namespace) 안의 모양만(예: /15083277/v1/uddi:…)
        sys.exit(f"{ns} 자료 주소 모양이 이상해 멈춤: {path[:80]!r}")
    return path, dt_ok(info["get"]["summary"].rsplit("_", 1)[-1], f"{ns} 회차 날짜")


def pull(path, keep):
    rows, page = [], 1
    while True:
        q = urllib.parse.urlencode({"page": page, "perPage": PER, "serviceKey": KEY})
        try:
            d = get(f"https://api.odcloud.kr/api{path}?{q}")
        except Exception as e:
            sys.exit(f"{path} {page}쪽에서 멈춤: {type(e).__name__}")  # 키가 섞인 주소가 기록에 남지 않게
        if "data" not in d:
            sys.exit(f"{path} {page}쪽 응답 이상: " + str(d).replace(KEY, "***").replace(urllib.parse.quote(KEY, safe=""), "***")[:200])   # 가린 뒤 자름
        rows += [x for x in d["data"] if keep(x)]
        if page * PER >= d.get("totalCount", 0) or not d["data"]:
            return rows
        page += 1


def save(f, rows):
    if not f.resolve().is_relative_to(IN.resolve()):   # 마지막 확인: input 폴더 밖에는 쓰지 않음
        sys.exit(f"input 폴더 밖 경로라 멈춤: {f.name!r}")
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
    rows = pull(path, lambda x: (x.get("가입자수") or 0) >= 100
                and x.get("사업장가입상태코드 1 등록 2 탈퇴") == 1)
    ym = dt_ok(rows[0].get("자료생성년월", dt), "자료생성년월")
    for old in (IN / "nps").glob("nps_*.csv"):
        old.unlink()
    save(IN / "nps" / f"nps_{ym}.csv", rows)
    mark.write_text(dt)


def school():
    for ns, name in (("15159184", "school_location"), ("15159266", "school_hakgu_link")):
        path, dt = latest(ns)
        f = IN / "school" / f"{name}_{dt}.csv"
        if f.exists():
            print(f"{name} {dt} 이미 있음")
            continue
        rows = pull(path, lambda x: True)
        for old in (IN / "school").glob(f"{name}_*.csv"):
            old.unlink()
        save(f, rows)


for job in sys.argv[1:] or ["nps", "school"]:
    {"nps": nps, "school": school}[job]()
