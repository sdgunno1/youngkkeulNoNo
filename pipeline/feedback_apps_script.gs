/**
 * 영끌노노 방문 수·개선 제안 저장소 (구글 앱스 스크립트 웹 앱)
 *
 * 설치(운영자, 한 번만):
 *  1) 구글 드라이브에서 새 구글 시트를 만든다(이름 예: 영끌노노 제안).
 *  2) 시트 메뉴 [확장 프로그램] → [Apps Script]를 열고, 이 파일 내용을 통째로 붙여 넣고 저장.
 *  3) [배포] → [새 배포] → 유형 '웹 앱' → 실행: 나, 액세스 권한: 모든 사용자 → [배포] → 권한 허용.
 *  4) 나온 '웹 앱 URL'(https://script.google.com/macros/s/.../exec)을 알려 주면 앱에 연결한다.
 *
 * 관리자 로그인(아이디 + 비밀번호):
 *  - [프로젝트 설정(톱니)] → [스크립트 속성] → 속성 추가
 *      ADMIN_ID = 관리자 아이디,  ADMIN_PW = 관리자 비밀번호(12자 이상 권장) → 저장.
 *  - 아이디·비밀번호는 이 스크립트 속성에만 있고 깃허브·앱 화면에는 없다. 5번 틀리면 15분 잠김.
 *  - 관리자 화면은 앱 화면에 메뉴가 없고, 주소 끝에 #admin 을 붙여 연다.
 *  - 코드를 바꾼 뒤에는 [배포] → [배포 관리] → 연필(수정) → 버전 '새 버전' → [배포] (URL 그대로 유지).
 *
 * 저장하는 것: 날짜별 방문 수, 제안 글(종류·내용·보던 화면·시각). IP·이름·연락처 등 개인정보는 받지 않는다.
 */
const MAX_TEXT = 1000;
const MAX_IDEAS_PER_DAY = 300;   // 하루 제안 상한(자동 도배 막기)

// 시트 수식 주입 막기: = + - @ 로 시작하는 글은 앞에 ' 를 붙여 글자로만 저장
function safe_(t) {
  t = String(t || "");
  return /^[=+\-@\t\r]/.test(t) ? "'" + t : t;
}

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

// 관리자 확인: 스크립트 속성 ADMIN_PW와 비교, 연속 실패 시 잠금
function admin_(id, pw) {
  const p = PropertiesService.getScriptProperties(), realId = p.getProperty("ADMIN_ID") || "", real = p.getProperty("ADMIN_PW") || "";
  const until = Number(p.getProperty("lock_until") || 0);
  if (!realId || !real) return "관리자 아이디·비밀번호가 아직 설정되지 않았어요(스크립트 속성 ADMIN_ID, ADMIN_PW)";
  if (Date.now() < until) return "여러 번 틀려서 잠시 잠겼어요. 15분 뒤 다시 해 주세요";
  if (String(id || "") !== realId || String(pw || "") !== real) {
    const f = Number(p.getProperty("fail") || 0) + 1;
    if (f >= 5) p.setProperties({ fail: "0", lock_until: String(Date.now() + 15 * 60 * 1000) });
    else p.setProperty("fail", String(f));
    Utilities.sleep(800);
    return "아이디 또는 비밀번호가 맞지 않아요";
  }
  p.setProperty("fail", "0");
  return "";
}

function adminData_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const v = ss.getSheetByName("방문"), i = ss.getSheetByName("제안");
  const visits = v && v.getLastRow() > 1 ? v.getRange(2, 1, v.getLastRow() - 1, 2).getValues().slice(-60).map(r => [Utilities.formatDate(new Date(r[0]), "Asia/Seoul", "yyyy-MM-dd"), r[1]]) : [];
  const ideas = i && i.getLastRow() > 1 ? i.getRange(2, 1, i.getLastRow() - 1, 5).getValues().map((r, k) => [k + 2, Utilities.formatDate(new Date(r[0]), "Asia/Seoul", "yyyy-MM-dd HH:mm"), r[1], r[2], r[3], r[4]]).reverse().slice(0, 200) : [];
  return { ok: true, stats: stats_(), visits: visits, ideas: ideas };
}

// {t:"admin", id, pw, a:"list"} 관리자 화면 자료 / {t:"admin", pw, a:"done", row, s} 제안 처리 표시
// {t:"visit"} 방문 1회(브라우저당 하루 1번만 보냄) / {t:"idea", k, m, v} 개선 제안
function doPost(e) {
  let d = {};
  try { d = JSON.parse(e.postData.contents || "{}"); } catch (err) { return json_({ ok: false }); }
  if (d.hp) return json_({ ok: true });   // 자동 입력 봇(숨은 칸을 채움)은 저장하지 않음
  if (d.t === "admin") {
    const err = admin_(d.id, d.pw);
    if (err) return json_({ ok: false, err: err });
    if (d.a === "done") {
      const sh = sheet_("제안", ["시각", "종류", "내용", "보던 화면", "처리"]), row = Number(d.row);
      if (row >= 2 && row <= sh.getLastRow()) sh.getRange(row, 5).setValue(safe_(String(d.s || "").slice(0, 50)));
    }
    return json_(adminData_());
  }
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
      const p = PropertiesService.getScriptProperties(), ik = "i_" + today_(), ni = Number(p.getProperty(ik) || 0);
      if (ni >= MAX_IDEAS_PER_DAY) return json_({ ok: false, err: "오늘은 제안이 많아 더 받지 못해요. 내일 다시 보내 주세요" });
      p.setProperty(ik, String(ni + 1));
      sheet_("제안", ["시각", "종류", "내용", "보던 화면", "처리"]).appendRow([new Date(), safe_(String(d.k || "").slice(0, 20)), safe_(m), safe_(String(d.v || "").slice(0, 200)), ""]);
      return json_({ ok: true });
    }
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: false });
}
