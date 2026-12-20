"""통계청 KOSIS 시군구별 순이동자수(DT_1B26002, 계·전 연령) 최근 24개월 → input/kosis/migration.json

- 키: 환경변수 KOSIS_API_KEY. 호출 1번. 오류면 멈춤(키는 출력하지 않음).
"""
import json, os, sys, urllib.parse, urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "input" / "kosis"
OUT.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get("KOSIS_API_KEY") or sys.exit("KOSIS_API_KEY 환경변수 없음")
q = {"method": "getList", "apiKey": KEY, "orgId": "101", "tblId": "DT_1B26002", "itmId": "ALL", "objL1": "ALL", "objL2": "0",
     "objL3": "000", "format": "json", "jsonVD": "Y", "prdSe": "M", "newEstPrdCnt": "24"}
try:
    d = json.loads(urllib.request.urlopen("https://kosis.kr/openapi/Param/statisticsParameterData.do?" + urllib.parse.urlencode(q), timeout=120).read().decode("utf-8"))
except Exception as e:
    sys.exit(f"KOSIS 접속 실패({type(e).__name__}) — 멈춤")
if isinstance(d, dict):
    sys.exit(f"KOSIS 오류 {d.get('err')}: {d.get('errMsg')} — 멈춤")
mig, sido = {}, {}
for x in d:
    c = x["C1"]
    if len(c) == 2:
        sido[c] = x["C1_NM"]
    if len(c) == 5 and not c.endswith("000"):
        mig.setdefault(c, {"n": x["C1_NM"], "m": {}})["m"][x["PRD_DE"]] = int(float(x["DT"]))
f = OUT / "migration.json"
tmp = f.with_suffix(".tmp")
mig["_sido"] = sido
tmp.write_text(json.dumps(mig, ensure_ascii=False), "utf-8")
tmp.replace(f)
yms = sorted({ym for k, v in mig.items() if k != "_sido" for ym in v["m"]})
print(f"순이동 {len(mig)}개 시군구, {yms[0]}~{yms[-1]} → {f}")
