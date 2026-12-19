"""국토교통부 아파트 매매 실거래가 상세(공공데이터포털 공식 API) → input/molit/<시군구>_<YYYYMM>.csv

- 기간: 지난달까지 12개월. 최근 3개월은 매번 다시 받음(늦은 신고·해제 반영), 그 전 달은 있으면 건너뜀.
- 24개월보다 오래된 파일은 지움.
- 키: 환경변수 DATA_GO_KR_KEY. 순차 호출, 1.1초 간격. 오류·한도 응답이면 즉시 멈춤(이미 받은 파일은 그대로).
사용: python pipeline/fetch_trades.py [끝달 YYYYMM]
"""
import csv, os, re, sys, time, urllib.parse, urllib.request
from datetime import date
from pathlib import Path

API = "https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev"
IN = Path(__file__).resolve().parent.parent / "input"
OUT = IN / "molit"
KEY = os.environ.get("DATA_GO_KR_KEY") or sys.exit("DATA_GO_KR_KEY 환경변수 없음")
FIELDS = ["sggCd", "umdNm", "aptNm", "aptSeq", "excluUseAr", "dealAmount", "dealYear", "dealMonth",
          "dealDay", "floor", "buildYear", "cdealType", "cdealDay", "dealingGbn", "rgstDate"]


def leaf_codes():
    rows = [l.rstrip("\n").split("\t") for l in open(IN / "sgg_codes_sudogwon.tsv", encoding="utf-8")]
    codes = {c: n.strip() for c, n in rows}
    return {c: n for c, n in codes.items()
            if not any(o != c and o[:4] == c[:4] and c.endswith("0") and n in codes[o] for o in codes)}


def add(ym, k):
    y, m = int(ym[:4]), int(ym[4:]) + k
    while m <= 0:
        y, m = y - 1, m + 12
    while m > 12:
        y, m = y + 1, m - 12
    return f"{y}{m:02d}"


def call(code, ym, page):
    q = {"serviceKey": KEY, "LAWD_CD": code, "DEAL_YMD": ym, "pageNo": page, "numOfRows": 1000}
    t = urllib.request.urlopen(f"{API}?{urllib.parse.urlencode(q)}", timeout=60).read().decode("utf-8")
    time.sleep(1.1)
    rc = re.search(r"<resultCode>(\d+)</resultCode>", t)
    if not rc or rc.group(1) != "000":
        sys.exit(f"API 오류 {code} {ym}: {t[:300].replace(KEY, '***')} — 멈춤")
    total = int(re.search(r"<totalCount>(\d+)", t).group(1))
    items = [{f: (re.search(f"<{f}>([^<]*)</{f}>", it) or [None, ""])[1].strip() for f in FIELDS}
             for it in re.findall(r"<item>(.*?)</item>", t, re.S)]
    return total, items


def main():
    today = date.today()
    end = sys.argv[1] if len(sys.argv) > 1 else add(f"{today.year}{today.month:02d}", -1)
    months = [add(end, -k) for k in range(11, -1, -1)]
    fresh = set(months[-3:])
    OUT.mkdir(parents=True, exist_ok=True)
    codes = leaf_codes()
    calls = 0
    for code, name in codes.items():
        for ym in months:
            f = OUT / f"{code}_{ym}.csv"
            if f.exists() and ym not in fresh:
                continue
            total, items, page = None, [], 1
            while total is None or len(items) < total:
                total, got = call(code, ym, page)
                calls += 1
                items += got
                page += 1
                if not got:
                    break
            tmp = f.with_suffix(".tmp")
            with open(tmp, "w", encoding="utf-8-sig", newline="") as fp:
                w = csv.DictWriter(fp, fieldnames=FIELDS)
                w.writeheader()
                w.writerows(items)
            tmp.replace(f)
        print(f"{code} {name} 완료", flush=True)
    old = add(end, -23)
    for f in OUT.glob("*_*.csv"):
        if f.stem.split("_")[1] < old:
            f.unlink()
    print(f"실거래 {months[0]}~{end} 갱신 끝 (호출 {calls}회)")


if __name__ == "__main__":
    main()
