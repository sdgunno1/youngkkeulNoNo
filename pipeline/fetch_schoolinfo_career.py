"""학교알리미 공시 '13-다 졸업생의 진로 현황' (중학교·고등학교) → input/schoolinfo/career_<연도>.jsonl

- 출처: 교육부·한국교육학술정보원 학교알리미(www.schoolinfo.go.kr) 공개 화면 '항목별 공시정보'.
  공공데이터 이용정책: 누구나 이용 가능(출처 표시). robots.txt: Allow /. 로그인·캡차 없는 항목만 읽음.
- 1초에 1번 요청. 3번 연속 실패하면 멈춤. 이미 받은 학교는 건너뜀(이어받기).
- 작성자·확인자 이름 등 개인 정보는 저장하지 않음. 숫자(졸업자·진학처별 인원)만 저장.
사용: py pipeline/fetch_schoolinfo_career.py [연도=2026]
"""
import html, json, re, sys, time, urllib.parse, urllib.request
from http.cookiejar import CookieJar
from pathlib import Path

YR = sys.argv[1] if len(sys.argv) > 1 else "2026"
BASE = "https://www.schoolinfo.go.kr"
REF = BASE + "/ei/ss/pneiss_a05_s1.do"
OUT = Path(__file__).resolve().parent.parent / "input" / "schoolinfo"
OUT.mkdir(parents=True, exist_ok=True)
F = OUT / f"career_{YR}.jsonl"
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
op.addheaders = [("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), ("Referer", REF)]


def req(url, data=None, ajax=False):
    body = urllib.parse.urlencode(data, doseq=True).encode() if data else None
    for i in range(3):
        try:
            r = urllib.request.Request(url, body, {"X-Requested-With": "XMLHttpRequest"} if ajax else {})
            b = op.open(r, timeout=60).read()
            time.sleep(1)
            return b
        except Exception as e:
            err = f"{type(e).__name__} {e}"
            time.sleep(10)
    sys.exit(f"학교알리미 접속 실패({err}) - 멈춤. 다시 실행하면 이어받음")


page = req(REF).decode("cp949", "replace")
SIDO = re.findall(r'value="(\d{10})"[^>]*>([^<]+)</option>', re.search(r'id="sidoCode".*?</select>', page, re.S).group(0))
SGG = re.findall(r"var addrCdId = '(\d+)';\s*var adrcdIdLastNm = '([^']+)';", page)
assert SIDO and SGG, "화면 구조가 바뀜 - 멈춤"

done = set()
if F.exists():
    for ln in F.open(encoding="utf-8"):
        done.add(json.loads(ln)["id"])
print(f"{YR}년 공시, 시도 {len(SIDO)} · 시군구 {len(SGG)} · 이미 받은 학교 {len(done)}", flush=True)

POP = {"GS_HANGMOK_CD": "06", "GS_HANGMOK_NO": "13-다", "GS_HANGMOK_NM": "졸업생의 진로 현황", "GS_BURYU_CD": "JG040", "JG_BURYU_CD": "JG130",
       "JG_HANGMOK_CD": "52", "JG_GUBUN": "1", "JG_YEAR2": YR, "GS_TYPE": "Y", "JG_YEAR": YR, "CHOSEN_JG_YEAR": YR, "PRE_JG_YEAR": YR, "LOAD_TYPE": "single"}


def parse(raw):
    s = re.sub(r"<script.*?</script>|<style.*?</style>", "", raw, flags=re.S)
    t = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s))).replace("\xa0", " ")
    m = re.search(r"차트의 대체 텍스트로 (.*?) 의 정보를 제공한다\. ", t)
    if not m:
        return None
    labs = [x.strip() for x in m.group(1).split(",")]
    rest = t[m.end():]
    nums = re.findall(r"-?\d+(?:\.\d+)?", rest.split("(단위")[0])
    g = re.search(r"합\s*계 (\d+)", t)
    if len(nums) < len(labs) or not g:
        return None
    return {"grad": int(g.group(1)), "v": {re.sub(r"[\[\]]", "", l).replace(" ", ""): float(n) if "." in n else int(n) for l, n in zip(labs, nums)}}


n = 0
for kind in ("03", "04"):
    for sido, sdnm in SIDO:
        sgs = [("", "")] if sido.startswith("36") else [(c, nm) for c, nm in SGG if c[:2] == sido[:2]]
        for sg, sgnm in sgs:
            d = {"HG_JONGRYU_GB": kind, "SIDO_CODE": sido, "SIGUNGU_CODE": sg, "SULRIP_GB": ["1", "2", "3"], "GS_HANGMOK_CD": "06", "PNF_YR": YR, "JG_HANGMOK_CD": "52"}
            lst = json.loads(req(BASE + "/ei/ss/pneiss_a05_s0/selectSchoolListLocation.do", d, ajax=True).decode("utf-8")).get("schoolList") or []
            for r in lst:
                sid = r["SHL_IDF_CD"]
                if sid in done:
                    continue
                raw = req(BASE + "/ei/pp/Pneipp_b06_s0p.do", {**POP, "HG_NM": r["SHL_NM"], "SHL_IDF_CD": sid}).decode("cp949", "replace")
                p = parse(raw)
                rec = {"id": sid, "cd": r.get("SHL_CD"), "nm": r["SHL_NM"], "k": kind, "sido": sdnm, "sgg": sgnm, "addr": r.get("SHL_ROAD_NM_ADDR") or r.get("ADDR_CN"),
                       "adm": r.get("ADDR_CD_ID"), "fd": r.get("FNDN_SC_CD"), "yr": YR, **(p or {"none": 1})}
                with F.open("a", encoding="utf-8") as f:
                    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
                done.add(sid)
                n += 1
            print(f"{'중' if kind == '03' else '고'} {sdnm} {sgnm} {len(lst)}곳 · 누적 {len(done)}", flush=True)
print(f"끝. 새로 받은 학교 {n}, 전체 {len(done)} → {F}")
