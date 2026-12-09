// Версію змінюйте щоразу, коли міняєте файли гри, інакше телефон покаже стару
const CACHE_NAME = "block_blast_v13"

// Власні файли гри. Якщо хоч один не завантажиться, встановлення скасовується
const FILES = [
	"./",
	"./index.html",
	"./style.css",
	"./firebase-config.js",
	"./pieces.js",
	"./board.js",
	"./solver.js",
	"./dnd.js",
	"./avatar.js",
	"./screens.js",
	"./online.js",
	"./menu.js",
	"./account.js",
	"./leaderboard.js",
	"./game.js",
	"./app.js",
	"./manifest.json",
	"./icons/icon-192.png",
	"./icons/icon-512.png",
	"./icons/bagr.webp",
]

// Скрипти Firebase з інтернету. Кладуться в кеш за можливості, без них гра теж працює
const FIREBASE_VERSION = "10.14.1"
const FIREBASE_FILES = ["firebase-app-compat.js", "firebase-auth-compat.js", "firebase-firestore-compat.js"].map(
	(name) => `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/${name}`
)

// Встановлення: кладемо файли в кеш
self.addEventListener("install", (event) => {
	event.waitUntil(
		caches.open(CACHE_NAME).then(async (cache) => {
			await cache.addAll(FILES)
			await Promise.allSettled(FIREBASE_FILES.map((url) => cache.add(new Request(url, { mode: "cors" }))))
		})
	)
	self.skipWaiting()
})

// Активація: видаляємо старі кеші
self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
			)
			.then(() => self.clients.claim())
	)
})

// Запити: спершу кеш (працює офлайн миттєво), у фоні оновлюємо з мережі.
// Запити до Firestore та Auth (googleapis.com) сюди не потрапляють, вони йдуть напряму.
self.addEventListener("fetch", (event) => {
	const request = event.request
	if (request.method !== "GET") return

	const url = new URL(request.url)
	const isOwnFile = url.origin === self.location.origin
	const isFirebaseScript = url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/")
	if (!isOwnFile && !isFirebaseScript) return

	event.respondWith(
		caches.match(request).then((cached) => {
			const network = fetch(request)
				.then((response) => {
					if (response.ok) {
						const copy = response.clone()
						caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
					}
					return response
				})
				.catch(() => cached)

			return cached || network
		})
	)
})
