# 영끌노노 내집 찾기

수도권 아파트 실거래가를 지도에서 보고, 내 예산으로 살 수 있는 곳을 찾아보는 무료 도구입니다.
서비스: https://sdgunno1.github.io/youngkkeulNoNo/
블로그: https://blog.naver.com/sdgunno11

- 가격 전망·투자 권유는 하지 않습니다.
- 매물 정보는 공식 공개 API가 없어 싣지 않고, 네이버 검색으로 연결만 합니다.
- 예산 계산은 참고용이며 실제 대출 한도는 금융기관 심사로 정해집니다.

## 구조

```
input/      공공데이터·OSM 가공본(빌드 재료)
  molit/    국토교통부 아파트 매매 실거래가(구·시별 월 파일)
  nps/      국민연금 가입 사업장(수도권 100명+)
  school/   학교 위치·학구도 연계·초등학교 통학구역(경계)
  town/     택지정보 지구정보·지구경계
  osm/      OpenStreetMap 가공본(행정경계, 단지명 위치, 철도·지하철)
pipeline/   수집·빌드 스크립트, 화면 템플릿
docs/       공개 사이트(GitHub Pages) — 빌드 결과물
  data/core.json        구·시 요약, 지표, 큰 회사, 지하철, 철도, 택지
  data/apt/<코드>.json   구·시별 단지와 실거래(필요할 때 불러옴)
```

## 자동 갱신

`.github/workflows/update.yml`이 매달 6일에 실행됩니다.

1. `fetch_trades.py`: 지난달까지 12개월 실거래가를 받습니다. 최근 3개월은 늦은 신고와 해제를 반영하려고 다시 받습니다.
2. `fetch_odcloud.py`: 국민연금 사업장과 학교 자료 중 새 회차만 받습니다.
3. `build.py`: `docs/`를 다시 만들고 커밋합니다.

공공 API는 1초에 1번 이하로 차례대로 부르고, 오류나 한도 응답이 오면 그 자리에서 멈춥니다.

필요한 저장소 Secrets:
- `DATA_GO_KR_KEY`: 공공데이터포털 인증키
- `VWORLD_KEY`: 브이월드 인증키(배경지도, 화면에 노출됨)

연 2회(3월·9월) 초등학교 통학구역 SHP는 직접 내려받아 `pipeline/extract_hakgu.py`로 갱신합니다.

## 내 PC에서 만들기

```
pip install -r pipeline/requirements.txt
python pipeline/build.py
python -m http.server 8000 --directory docs
```

## 자료 출처

| 자료 | 제공 |
|---|---|
| 아파트 매매 실거래가(상세) | 국토교통부, 공공데이터포털 |
| 지역 지표 | 통계청 KOSIS |
| 택지지구 단계·경계 | 국토교통부·LX 택지정보 |
| 국민연금 가입 사업장 | 국민연금공단, 공공데이터포털 |
| 초등학교 통학구역·학교 위치 | 한국교육시설안전원, 공공데이터포털 |
| 규제지역 | 국토교통부 발표(정책브리핑 2025.10.15, 2026.6.30, 2026.12.18) |
| 배경지도 | 브이월드(국토교통부) |
| 단지 위치·철도 노선·역·행정경계 | © OpenStreetMap contributors |

## 라이선스

- `input/osm/`과 그것으로 만든 자료(단지 위치, 철도·지하철 노선과 역)는
  [Open Database License(ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/)을 따릅니다.
  © OpenStreetMap contributors — https://www.openstreetmap.org/copyright
- 공공데이터는 각 제공기관의 이용 조건을 따릅니다.
