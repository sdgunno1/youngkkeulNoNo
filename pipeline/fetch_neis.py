"""교육부 나이스 교육정보 개방 포털 '학원교습소정보'(acaInsTiInfo) → input/neis/academy.json

- 전국 17개 시도교육청, 개원 상태만.
- 동별로 학원·교습소 수를 센다: [전체, 입시·검정 및 보습]. 개별 학원 정보는 저장하지 않는다.
- 동은 상세주소 괄호 안 법정동(예: "(대치동, ○○빌딩)")에서 읽는다.
- 키: 환경변수 NEIS_API_KEY. 1초에 1번, 오류면 멈춤(키는 출력하지 않음).
"""
import json, os, re, sys, time, urllib.parse, urllib.request, datetime
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "input" / "neis"
OUT.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get("NEIS_API_KEY") or sys.exit("NEIS_API_KEY 환경변수 없음")
OFC = {"B10": "서울", "C10": "부산", "D10": "대구", "E10": "인천", "F10": "광주", "G10": "대전", "H10": "울산", "I10": "세종",
       "J10": "경기", "K10": "강원", "M10": "충북", "N10": "충남", "P10": "전북", "Q10": "전남", "R10": "경북", "S10": "경남", "T10": "제주"}


def get(q):
    u = "https://open.neis.go.kr/hub/acaInsTiInfo?" + urllib.parse.urlencode({"KEY": KEY, "Type": "json", **q})
    for i in range(3):
        try:
            d = json.loads(urllib.request.urlopen(u, timeout=60).read().decode("utf-8"))
            break
        except Exception as e:
            err = type(e).__name__
            time.sleep(5)
    else:
        sys.exit(f"나이스 접속 실패({err}) — 멈춤")
    time.sleep(1)
    if "acaInsTiInfo" not in d:
        r = d.get("RESULT", {})
        sys.exit(f"나이스 응답 {r.get('CODE')} {r.get('MESSAGE')} — 멈춤")
    return d["acaInsTiInfo"]


cnt = defaultdict(lambda: [0, 0])
stat = defaultdict(int)
for code, sido in OFC.items():
    page = 1
    while True:
        h, b = get({"ATPT_OFCDC_SC_CODE": code, "pIndex": page, "pSize": 1000})
        total = h["head"][0]["list_total_count"]
        for r in b["row"]:
            if (r.get("REG_STTUS_NM") or "").strip() != "개원":
                continue
            m = re.search(r"\(([^,()]+?(?:동|가|리|로\d*가))[,)]", r.get("FA_RDNDA") or "")
            dong = m.group(1).strip() if m else ""
            road = (r.get("FA_RDNMA") or "").split()
            sgg = " ".join(road[1:3]) if len(road) > 2 and road[2].endswith("구") and road[1].endswith("시") else (road[1] if len(road) > 1 else "")
            if sido == "세종":
                sgg = "세종시"
            if not dong or not sgg:
                stat["동 없음"] += 1
                continue
            k = f"{sido}|{sgg}|{dong}"
            cnt[k][0] += 1
            if "보습" in (r.get("REALM_SC_NM") or ""):
                cnt[k][1] += 1
            stat[sido] += 1
        print(f"{sido} {min(page * 1000, total)}/{total}", flush=True)
        if page * 1000 >= total:
            break
        page += 1
f = OUT / "academy.json"
tmp = f.with_suffix(".tmp")
tmp.write_text(json.dumps({"asOf": datetime.date.today().isoformat(), "dong": cnt}, ensure_ascii=False), "utf-8")
tmp.replace(f)
print(f"동 {len(cnt)}곳, {dict(stat)} → {f}")
