// 다른 사이트가 이 앱을 frame 안에 넣어 겉을 덮는 속임(클릭재킹)을 막음.
// CSP frame-ancestors는 <meta>로 쓸 수 없고 GitHub Pages는 응답 머리글을 못 바꾸므로 스크립트로 함:
// index.html의 <style id="fbust">(화면 숨김)를 맨 위 창일 때만 지우고, frame 안이면 맨 위 창을 이 주소로 바꿔 봄(막히면 숨긴 채로 둠)
if (self === top) document.getElementById("fbust")?.remove();
else {
  try { top!.location.replace(location.href); } catch { /* 다른 사이트가 막음: 화면은 계속 숨김 */ }
}
export {};
