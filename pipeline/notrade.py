"""거래 신고가 없어 지도에 안 나오던 단지 목록 → docs/data/nt/<구코드>.json

- 공동주택관리정보(K-apt)에 있는데 최근 3년 실거래에 없는 단지(새 아파트·임대 아파트 등)만 모은다.
- 위치 좌표는 넣지 않는다: 브이월드 약관(19조 6항)이 받은 자료의 저장을 막으므로, 화면에서 지번(PNU)으로 그때그때 찾는다.
  여기 넣는 동 중심은 오픈스트리트맵 동 경계로 셈한 값이고, 어느 동을 볼 때 찾을지 정하는 데만 쓴다.
행: [이름, 읍면동, PNU(19자리), 동 중심 위도, 경도, 사용승인일, 세대수, 동수, 최고층, 주차, 분양/임대/혼합, 난방]
"""
import re
from collections import Counter, defaultdict

_LOT = re.compile(r"^(산)?(\d+)(?:-(\d+))?$")


def _nz(s):
    return re.sub(r"아파트|마을|단지|\(.*?\)|[\s·,\-]", "", s).lower()


def _clean(n):
    n = re.sub(r"\s+", " ", n).strip()
    return re.sub(r"\s*아파트$", "", n) or n


def build(kinfo, klist, jibun, names, leaf, dong_pos):
    """jibun: {(구코드, 읍면동, 지번)} 거래가 있는 지번 · names: {(구코드, 읍면동 끝 마디): [앱 단지 이름]} · leaf: {구코드: 번호}"""
    bjd = {k: b for v in klist.values() for k, _, b in v}
    lots = {(c, u.split()[-1], j) for c, u, j in jibun}
    nn = {k: [_nz(x) for x in v] for k, v in names.items()}
    out, st = defaultdict(list), Counter()
    for k, v in kinfo.items():
        b = bjd.get(k, "")
        c = b[:5]
        if c not in leaf or v.get("sale") not in ("분양", "임대", "혼합"):
            st["대상 아님"] += 1
            continue
        t = (v.get("adr") or "").split()
        i = next((i for i in range(len(t) - 1) if re.search(r"[동리가로]$", t[i]) and _LOT.match(t[i + 1])), None)
        if i is None:
            st["지번 없음"] += 1
            continue
        umd, lot = t[i], t[i + 1]
        if (c, umd, lot) in lots:
            st["같은 지번에 거래 있음"] += 1
            continue
        a = _nz(v["n"])
        if any(x == a or (len(a) > 3 and len(x) > 3 and (a in x or x in a)) for x in nn.get((c, umd), ())):
            st["같은 동에 비슷한 이름"] += 1
            continue
        full = (t[i - 1] + " " + umd) if umd.endswith("리") and i and re.search(r"[읍면]$", t[i - 1]) else umd
        d = dong_pos(leaf[c], full) or dong_pos(leaf[c], umd) or (0, 0)   # 동 경계가 없으면 0: 화면에서 같은 동 단지들의 가운데를 씀
        st["동 위치 없음(화면에서 셈)"] += not d[0]
        m = _LOT.match(lot)
        pnu = f"{b}{2 if m[1] else 1}{int(m[2]):04d}{int(m[3] or 0):04d}"
        out[c].append([_clean(v["n"]), full, pnu, round(d[0], 4), round(d[1], 4), v.get("use") or "", v.get("hh") or 0,
                       v.get("dong") or 0, v.get("top") or 0, v.get("park") or 0, v["sale"], v.get("heat") or ""])
        st["넣음"] += 1
    for r in out.values():
        r.sort(key=lambda x: (x[1], x[0], x[2]))
    return out, st
