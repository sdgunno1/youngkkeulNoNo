"""단지 정보(세대수·주차) 매일 이어 받기의 확인. .github/workflows/kapt.yml이 부름

- left  : 아직 안 받은 단지 수(기본정보 + 주차)를 n=숫자로 출력
- built : 새로 만든 docs/data를 마지막 커밋과 견줌. 단지·거래 수가 달라졌거나 세대수·주차 있는 단지가 눈에 띄게(2% 넘게) 줄면 실패
          (단지 정보가 더 들어오면 이름으로 다시 고르느라(kapt_match.py) 몇 곳은 바뀌거나 비게 됨)
"""
import io, json, subprocess, sys, tarfile
from pathlib import Path

R = Path(__file__).resolve().parent.parent


def left():
    d = R / "input" / "kapt"
    lst, info = (json.loads((d / f).read_text("utf-8")) for f in ("list.json", "info.json"))
    ids = {x[0] for v in lst.values() for x in v}
    return len(ids - set(info)) + len(ids - set(info)) + sum(v.get("park") is None for v in info.values())


def count(read, names):
    """(단지 수, 거래 수, 세대수 있는 단지, 주차 있는 단지)"""
    m = json.loads(read("docs/data/core.json"))["meta"]
    n = hh = pk = 0
    for f in names:
        for a in json.loads(read(f)):
            k = a[8] if len(a) > 8 else None
            n += 1
            hh += bool(k and k[0])
            pk += bool(k and k[3])
    assert n == m["nApt"], f"단지 수가 안 맞음: 파일 {n}, 요약 {m['nApt']}"
    return n, m["nTrade"], hh, pk


def built():
    raw = subprocess.run(["git", "archive", "HEAD", "docs/data/core.json", "docs/data/apt"], cwd=R, check=True, capture_output=True).stdout
    tf = tarfile.open(fileobj=io.BytesIO(raw))
    old = count(lambda f: tf.extractfile(f).read().decode("utf-8"), [n for n in tf.getnames() if n.startswith("docs/data/apt/") and n.endswith(".json")])
    new = count(lambda f: (R / f).read_text("utf-8"), sorted(p.relative_to(R).as_posix() for p in (R / "docs/data/apt").glob("*.json")))
    print("단지·거래·세대수·주차  전", old, "→ 뒤", new)
    if new[:2] != old[:2] or new[2] < old[2] * .98 or new[3] < old[3] * .98 - 3:
        sys.exit("자료가 줄거나 달라짐: 올리지 않음")


if __name__ == "__main__":
    print(f"n={left()}") if sys.argv[1] == "left" else built()
