"""나이스 교육정보 개방 포털 '학교기본정보'(schoolInfo) → input/neis/hs_type.json

- 전국 17개 시도교육청의 고등학교만. 고등학교 구분(일반고·특목고·자율고·특성화고)과 특목고 계열(과학·외국어·국제·예술·체육 등), 설립(공립·사립)
- 키: 환경변수 NEIS_API_KEY. 1초에 1번, 오류면 멈춤(키는 출력하지 않음).
"""
import datetime, json, os, sys, time, urllib.parse, urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "input" / "neis"
OUT.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get("NEIS_API_KEY") or sys.exit("NEIS_API_KEY 환경변수 없음")
OFC = ["B10", "C10", "D10", "E10", "F10", "G10", "H10", "I10", "J10", "K10", "M10", "N10", "P10", "Q10", "R10", "S10", "T10"]


def get(q):
    u = "https://open.neis.go.kr/hub/schoolInfo?" + urllib.parse.urlencode({"KEY": KEY, "Type": "json", **q})
    for i in range(3):
        try:
            d = json.loads(urllib.request.urlopen(u, timeout=60).read().decode("utf-8"))
            break
        except Exception as e:
            err = type(e).__name__
            time.sleep(5)
    else:
        sys.exit(f"나이스 접속 실패({err}) - 멈춤")
    time.sleep(1)
    if "schoolInfo" not in d:
        r = d.get("RESULT", {})
        sys.exit(f"나이스 응답 {r.get('CODE')} {r.get('MESSAGE')} - 멈춤")
    return d["schoolInfo"]


out = {}
for code in OFC:
    page = 1
    while True:
        h, b = get({"ATPT_OFCDC_SC_CODE": code, "SCHUL_KND_SC_NM": "고등학교", "pIndex": page, "pSize": 1000})
        total = h["head"][0]["list_total_count"]
        for r in b["row"]:
            out[f'{r["ATPT_OFCDC_SC_NM"]}|{r["SCHUL_NM"].strip()}'] = [(r.get("HS_SC_NM") or "").strip(), (r.get("SPCLY_PURPS_HS_ORD_NM") or "").strip(),
                                                                       (r.get("FOND_SC_NM") or "").strip(), (r.get("HMPG_ADRES") or "").strip()]
        if page * 1000 >= total:
            break
        page += 1
    print(code, len(out), flush=True)
f = OUT / "hs_type.json"
f.write_text(json.dumps({"asOf": datetime.date.today().isoformat(), "hs": out}, ensure_ascii=False), "utf-8")
from collections import Counter
print(f"고등학교 {len(out)}곳 → {f}", Counter(v[0] for v in out.values()).most_common())
