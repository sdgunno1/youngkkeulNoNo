// 방문 수·개선 제안·관리자: 운영자 구글 앱스 스크립트로 보냄(개인정보 받지 않음). 주소는 빌드 때 채움
export const FB = "__FEEDBACK_URL__";
export const FBON = FB.startsWith("https://script.google.com/");
export const fbPost = (o: Record<string, unknown>): Promise<any> =>
  fetch(FB, { method: "POST", body: JSON.stringify(o) }).then((r) => r.json());
