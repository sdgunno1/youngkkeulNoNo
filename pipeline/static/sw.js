// 설치용 서비스워커: 저장하지 않음. 같은 사이트 파일은 매번 서버에 새 버전이 있는지 확인(no-cache)해서 옛 화면이 남지 않게 함
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const same = new URL(e.request.url).origin === self.location.origin;
  e.respondWith(same ? fetch(e.request, { cache: "no-cache" }) : fetch(e.request));
});
