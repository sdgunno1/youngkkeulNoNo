// 설치용 최소 서비스워커: 캐시하지 않고 항상 네트워크에서 받음(자료가 매달 바뀌므로)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
