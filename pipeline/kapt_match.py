"""공동주택관리정보 단지를 실거래 단지에 붙이는 규칙. build.py가 씀. 시험: python pipeline/kapt_match.py

지번 하나에 단지가 여럿(1차·2차, 분양·임대)이면 이름·번호·준공연도로 고르고, 가릴 수 없으면 비워 둔다(틀린 세대수보다 빈 칸).
"""
import re

ALIAS = [("i-park", "아이파크"), ("ipark", "아이파크"), ("e-편한세상", "이편한세상"), ("e편한세상", "이편한세상"),
         ("skview", "sk뷰"), ("에스케이", "sk"), ("the#", "더샵"), ("엘지", "lg")]


def kname(s):
    """단지 이름 → (글자만, 번호들). '아파트·단지·마을' 같은 말과 동 번호·지번은 뺀다"""
    s = re.sub(r"\s", "", s.lower())
    for a, b in ALIAS:
        s = s.replace(a, b)
    s = re.sub(r"\(\d+-\d+\)|\d+(~\d+)?동(,\d+동)*", "", s)
    return re.sub(r"아파트|apt|임대|분양|주상복합|단지|마을|제?\d+차?|[^가-힣a-z]", "", s), tuple(re.findall(r"\d+", s))


def pick(name, year, cands, exact):
    """cands: 같은 지번(exact) 또는 본번만 같은 단지들. 맞는 하나를 돌려주고, 확실하지 않으면 None"""
    n, num = kname(name)
    yr = lambda v: int(v["use"][:4]) if v["use"][:4].isdigit() else 0
    near = lambda v, d: not year or not yr(v) or abs(yr(v) - year) <= d

    def fit(v, loose=False):
        m, k = kname(v["n"])
        if not n or not m or (num and k and not (set(num) <= set(k) or set(k) <= set(num))):
            return False
        return n in m or m in n or (loose and any(n[i:i + 2] in m for i in range(len(n) - 1)))

    if "임대" not in name and any(v["sale"] != "임대" for v in cands):   # 매매가 있는 쪽은 분양 단지
        cands = [v for v in cands if v["sale"] != "임대"]
    if not exact:                       # 본번만 같으면 옆 건물일 수 있어 이름·번호·준공연도가 모두 맞아야 함
        c = [v for v in cands if near(v, 1) and fit(v) and set(num) <= set(kname(v["n"])[1])]
        return c[0] if len(c) == 1 else None
    if len(cands) == 1:                 # 이름을 바꾼 단지가 많아 준공연도만 봄. 연도가 다르면(리모델링·재건축) 이름과 번호까지 같아야 함
        v = cands[0]
        return v if near(v, 2) or (fit(v) and kname(v["n"])[1] == num) else None
    if re.search(r"[,.·]", name):       # '태산,대진.정광'처럼 여러 단지를 묶은 이름
        return None
    c = [v for v in cands if near(v, 2) and fit(v)] or [v for v in cands if near(v, 2) and fit(v, True)]
    if len(c) > 1:
        c = [v for v in c if (kname(v["n"])[1] == num if num else yr(v) == year)]
    return c[0] if c and len({v["hh"] for v in c}) == 1 else None


if __name__ == "__main__":
    V = lambda n, hh, y, sale="분양": {"n": n, "hh": hh, "use": str(y), "sale": sale}
    G = [V("광장극동1차", 448, 1985), V("극동2차아파트", 896, 1989)]
    B = [V("중동복사골건영1차", 1200, 1992), V("중동복사골건영캐스빌", 660, 1993)]
    for want, *a in [
        (448, "극동1", 1985, G, True), (896, "극동2", 1989, G, True),                                      # 번호
        (475, "상도쌍용", 2003, [V("쌍용임대아파트", 65, 2003, "임대"), V("상도쌍용", 475, 2003)], True),      # 임대는 뒤로
        (1200, "복사골아파트", 1992, B, True), (660, "복사골(건영)", 1993, B, True),                          # 준공연도
        (None, "인향", 1992, [V("태경아파트", 440, 1992), V("우주아파트", 460, 1992)], True),                 # 둘 다 아님
        (None, "주공2단지", 1998, [V("논현주공2-1단지", 1560, 1998), V("논현주공2-2단지", 610, 1998)], True),   # 못 가림
        (None, "태산,대진.정광아파트", 1991, [V("선학대진", 600, 1991), V("선학태산", 420, 1991)], True),        # 묶은 이름
        (594, "더샵둔촌포레", 1984, [V("더샵둔촌포레", 594, 2024)], True),                                   # 리모델링
        (None, "현대백조타운", 1989, [V("달서SK뷰", 1196, 2024)], True),                                    # 재건축 뒤 새 단지
        (694, "돈의문센트레빌", 2011, [V("경희궁센트레빌", 694, 2011)], True),                                # 이름 바꿈
        (None, "하이캐슬", 2004, [V("관악벽산블루밍", 2363, 2005)], False),                                  # 본번만 같은 옆 건물
        (411, "테헤란아이파크", 2014, [V("테헤란 IPARK", 411, 2014)], False),
        (159, "금강1차101동", 1994, [V("시흥금강1차", 159, 1994)], False),
        (None, "진아리채5차2단지", 2010, [V("송하동진아리채5차1단지아파트", 198, 2009)], False),
        (555, "두산5", 2000, [V("면목두산4,5단지", 555, 2000)], False),
    ]:
        got = pick(*a)
        assert (got and got["hh"]) == want, (a[0], want, got)
    print("단지 맞추기 시험 16개 통과")
