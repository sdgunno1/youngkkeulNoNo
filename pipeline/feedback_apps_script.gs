/**
 * 영끌노노 방문 수·개선 제안 저장소 (구글 앱스 스크립트 웹 앱)
 *
 * 설치(운영자, 한 번만):
 *  1) 구글 드라이브에서 새 구글 시트를 만든다(이름 예: 영끌노노 제안).
 *  2) 시트 메뉴 [확장 프로그램] → [Apps Script]를 열고, 이 파일 내용을 통째로 붙여 넣고 저장.
 *  3) [배포] → [새 배포] → 유형 '웹 앱' → 실행: 나, 액세스 권한: 모든 사용자 → [배포] → 권한 허용.
 *  4) 나온 '웹 앱 URL'(https://script.google.com/macros/s/.../exec)을 알려 주면 앱에 연결한다.
 *
 * 저장하는 것: 날짜별 방문 수, 제안 글(종류·내용·보던 화면·시각). IP·이름·연락처 등 개인정보는 받지 않는다.
 */
const MAX_TEXT = 1000;

function sheet_(name, header) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(header);
  }
  return sh;
}

function today_() {
  return Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd");
}

function stats_() {
  const p = PropertiesService.getScriptProperties();
  return { total: Number(p.getProperty("total") || 0), today: Number(p.getProperty("d_" + today_()) || 0) };
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// 방문 수 보기
function doGet() {
  return json_(stats_());
}

// {t:"visit"} 방문 1회(브라우저당 하루 1번만 보냄) / {t:"idea", k, m, v} 개선 제안
function doPost(e) {
  let d = {};
  try { d = JSON.parse(e.postData.contents || "{}"); } catch (err) { return json_({ ok: false }); }
  if (d.hp) return json_({ ok: true });   // 자동 입력 봇(숨은 칸을 채움)은 저장하지 않음
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    if (d.t === "visit") {
      const p = PropertiesService.getScriptProperties(), day = today_();
      const n = Number(p.getProperty("d_" + day) || 0) + 1, tot = Number(p.getProperty("total") || 0) + 1;
      p.setProperties({ ["d_" + day]: String(n), total: String(tot) });
      const sh = sheet_("방문", ["날짜", "방문 수(브라우저당 하루 1회)"]);
      const last = sh.getLastRow();
      if (last > 1 && Utilities.formatDate(new Date(sh.getRange(last, 1).getValue()), "Asia/Seoul", "yyyy-MM-dd") === day) sh.getRange(last, 2).setValue(n);
      else sh.appendRow([day, n]);
      return json_({ ok: true, total: tot, today: n });
    }
    if (d.t === "idea") {
      const m = String(d.m || "").trim().slice(0, MAX_TEXT);
      if (m.length < 2) return json_({ ok: false });
      sheet_("제안", ["시각", "종류", "내용", "보던 화면", "처리"]).appendRow([new Date(), String(d.k || "").slice(0, 20), m, String(d.v || "").slice(0, 200), ""]);
      return json_({ ok: true });
    }
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: false });
}
