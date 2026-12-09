// ============================================================
//  ОНЛАЙН: акаунти, рекорди і таблиця лідерів (Firebase)
//
//  Головне правило: гра ніколи не залежить від інтернету.
//    - очки завжди рахуються і зберігаються в localStorage;
//    - коли є інтернет і ви увійшли в акаунт, рекорд вантажиться
//      в Firestore, а старий рекорд акаунта відновлюється на пристрій;
//    - офлайн акаунт не відкрити, але якщо ви вже увійшли раніше,
//      ви лишаєтесь у акаунті, а дані профілю беруться з пам'яті пристрою.
//
//  Колекції Firestore (правила в firestore.rules):
//    users/{uid}        ПРИВАТНО: email, нік, аватарка (бачить лише власник)
//    leaderboard/{uid}  ПУБЛІЧНО: нік, аватарка, bestScore
//
//  Firebase SDK підключається з інтернету під час роботи (compat-версія),
//  а service worker кладе його в кеш, тому далі він працює і офлайн.
// ============================================================

const FIREBASE_VERSION = "10.14.1"
const FIREBASE_SCRIPTS = ["firebase-app-compat.js", "firebase-auth-compat.js", "firebase-firestore-compat.js"].map(
	(name) => `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/${name}`
)

const NICK_PATTERN = /^[\p{L}\p{N} _.\-]{2,16}$/u
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const REQUEST_TIMEOUT = 12000 // мс
const SYNC_DELAY = 20000      // мс тиші після зміни рекорду, потім відправка

// Помилка з готовим повідомленням для гравця
class OnlineError extends Error {}

const AUTH_ERRORS = {
	"auth/email-already-in-use": "Ця пошта вже зареєстрована. Спробуйте увійти.",
	"auth/invalid-email": "Невірний формат електронної пошти.",
	"auth/weak-password": "Пароль занадто простий, потрібно щонайменше 6 символів.",
	"auth/missing-password": "Введіть пароль.",
	"auth/invalid-credential": "Невірна пошта або пароль.",
	"auth/wrong-password": "Невірна пошта або пароль.",
	"auth/user-not-found": "Невірна пошта або пароль.",
	"auth/too-many-requests": "Забагато спроб. Зачекайте трохи й спробуйте знову.",
	"auth/network-request-failed": "Немає з'єднання з інтернетом.",
	"auth/user-disabled": "Цей акаунт вимкнено.",
	"permission-denied": "Немає доступу. Перевірте правила Firestore (firestore.rules).",
	unavailable: "Сервер недоступний. Перевірте інтернет і спробуйте ще раз.",
}

class Online {
	storageKeys = {
		profile: "blockblast_profile",
		synced: "blockblast_synced_best",
	}

	// options: { config, getBest(), setBest(число) }
	constructor(options) {
		this.config = options.config ?? {}
		this.getBest = options.getBest
		this.setBest = options.setBest

		this.listeners = new Set()
		this.profile = this.readProfile() // кеш для офлайн-режиму
		this.sdkState = this.isConfigured ? "loading" : "off" // off | loading | ready | failed
		this.auth = null
		this.db = null
		this.sdkPromise = null
		this.isBusy = false      // іде вхід або реєстрація
		this.isSyncing = false
		this.mergedUid = null    // для кого вже зроблено першу синхронізацію
		this.syncTimer = null

		window.addEventListener("online", () => this.handleOnline())
		window.addEventListener("offline", () => this.emit())
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) this.syncBest()
		})

		this.init()
	}

	// ---------- Стан ----------

	get isConfigured() {
		return window.ONLINE_ENABLED === true && Boolean(this.config.apiKey && this.config.projectId)
	}

	get isOnline() {
		return navigator.onLine
	}

	get isSignedIn() {
		return Boolean(this.profile)
	}

	get hasPendingSync() {
		return this.isSignedIn && this.getBest() > this.readSynced()
	}

	onChange(callback) {
		this.listeners.add(callback)
	}

	emit() {
		this.listeners.forEach((callback) => callback(this))
	}

	// ---------- Підключення Firebase ----------

	loadScript(src) {
		return new Promise((resolve, reject) => {
			const script = document.createElement("script")
			script.src = src
			script.crossOrigin = "anonymous"
			script.onload = resolve
			script.onerror = () => {
				script.remove()
				reject(new Error(`Не завантажився ${src}`))
			}
			document.head.appendChild(script)
		})
	}

	// Завантажує SDK один раз. Якщо не вийшло (офлайн), наступна спроба можлива пізніше
	ensureSdk() {
		if (typeof firebase !== "undefined" && firebase.firestore && firebase.auth) {
			return Promise.resolve(true)
		}
		if (!this.sdkPromise) {
			this.sdkPromise = (async () => {
				for (const src of FIREBASE_SCRIPTS) {
					await this.loadScript(src) // порядок важливий: app → auth → firestore
				}
				return true
			})().catch((error) => {
				console.warn("[online]", error.message)
				this.sdkPromise = null
				return false
			})
		}
		return this.sdkPromise
	}

	async init() {
		if (!this.isConfigured || this.auth) return

		const loaded = await this.ensureSdk()
		if (!loaded) {
			this.sdkState = "failed"
			this.emit()
			return
		}

		try {
			if (!firebase.apps.length) {
				firebase.initializeApp(this.config)
			}
			this.auth = firebase.auth()
			this.db = firebase.firestore()
			this.sdkState = "ready"
			this.auth.onAuthStateChanged((user) => this.handleAuthState(user))
		} catch (error) {
			console.warn("[online] init:", error)
			this.sdkState = "failed"
		}
		this.emit()
	}

	handleOnline() {
		this.emit()
		if (this.sdkState === "failed") {
			this.sdkState = "loading"
			this.init()
		} else {
			this.syncBest()
		}
	}

	async handleAuthState(user) {
		if (this.isBusy) return

		if (!user) {
			// Офлайн ми не вважаємо це виходом: кешований профіль лишається
			if (this.isOnline) {
				this.profile = null
				this.mergedUid = null
				localStorage.removeItem(this.storageKeys.profile)
			}
			this.emit()
			return
		}

		// Профіль іншого акаунта більше не діє
		if (this.profile && this.profile.uid !== user.uid) {
			this.profile = null
		}

		if (this.isOnline) {
			await this.refreshProfile() // підтягує нік і аватарку з Firestore
		}

		if (!this.profile) {
			// Немає ні кешу, ні зв'язку з сервером: тимчасовий профіль із даних входу
			const guess = (user.displayName || (user.email ?? "").split("@")[0]).slice(0, 16)
			this.profile = {
				uid: user.uid,
				email: user.email ?? "",
				nick: NICK_PATTERN.test(guess) ? guess : "Гравець",
				avatar: getRandomAvatar(),
			}
		}
		this.emit()

		if (this.isOnline) {
			await this.syncBest()
		}
	}

	// ---------- Допоміжне ----------

	withTimeout(promise, ms = REQUEST_TIMEOUT) {
		let timer
		const timeout = new Promise((_, reject) => {
			timer = setTimeout(() => reject(new OnlineError("Сервер не відповідає. Перевірте інтернет.")), ms)
		})
		return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
	}

	toFriendlyError(error) {
		if (error instanceof OnlineError) return error

		const message = AUTH_ERRORS[error?.code]
		if (message) return new OnlineError(message)

		console.warn("[online]", error)
		return new OnlineError("Щось пішло не так. Спробуйте ще раз.")
	}

	async requireReady() {
		if (!this.isConfigured) {
			throw new OnlineError("Онлайн-функції не налаштовані (firebase-config.js).")
		}
		if (!this.isOnline) {
			throw new OnlineError("Немає інтернету. Ця дія запрацює, коли він з'явиться.")
		}
		if (this.sdkState !== "ready") {
			this.sdkState = "loading"
			await this.init()
		}
		if (this.sdkState !== "ready") {
			throw new OnlineError("Не вдалося підключитись до Firebase. Спробуйте ще раз.")
		}
	}

	validateNick(nick) {
		const clean = String(nick ?? "").trim().replace(/\s+/g, " ")
		if (!NICK_PATTERN.test(clean)) {
			throw new OnlineError("Нік: 2-16 символів (літери, цифри, пробіл, _ . -).")
		}
		return clean
	}

	validateEmail(email) {
		const clean = String(email ?? "").trim()
		if (!EMAIL_PATTERN.test(clean)) {
			throw new OnlineError("Невірний формат електронної пошти.")
		}
		return clean
	}

	// ---------- Кеш профілю (для офлайн-режиму) ----------

	readProfile() {
		try {
			const data = JSON.parse(localStorage.getItem(this.storageKeys.profile))
			if (data && typeof data.uid === "string" && typeof data.nick === "string" && isValidAvatar(data.avatar)) {
				return { uid: data.uid, email: String(data.email ?? ""), nick: data.nick, avatar: data.avatar }
			}
		} catch {
			// немає кешу або він пошкоджений
		}
		return null
	}

	saveProfile() {
		try {
			localStorage.setItem(this.storageKeys.profile, JSON.stringify(this.profile))
		} catch {
			// сховище недоступне
		}
	}

	readSynced() {
		try {
			return Number(localStorage.getItem(this.storageKeys.synced)) || 0
		} catch {
			return 0
		}
	}

	markSynced(value) {
		try {
			localStorage.setItem(this.storageKeys.synced, String(value))
		} catch {
			// сховище недоступне
		}
	}

	get userDoc() {
		return this.db.collection("users").doc(this.auth.currentUser.uid)
	}

	get boardDoc() {
		return this.db.collection("leaderboard").doc(this.auth.currentUser.uid)
	}

	get stamp() {
		return firebase.firestore.FieldValue.serverTimestamp()
	}

	// ---------- Реєстрація, вхід, вихід ----------

	async register({ email, password, nick }) {
		const cleanEmail = this.validateEmail(email)
		const cleanNick = this.validateNick(nick)
		if (String(password ?? "").length < 6) {
			throw new OnlineError("Пароль: щонайменше 6 символів.")
		}
		await this.requireReady()

		this.isBusy = true
		try {
			const credential = await this.withTimeout(this.auth.createUserWithEmailAndPassword(cleanEmail, password))
			const avatar = getRandomAvatar()
			const best = this.getBest()

			credential.user.updateProfile({ displayName: cleanNick }).catch(() => {})

			const batch = this.db.batch()
			batch.set(this.userDoc, { email: cleanEmail, nick: cleanNick, avatar, createdAt: this.stamp })
			batch.set(this.boardDoc, { nick: cleanNick, avatar, bestScore: best, updatedAt: this.stamp })
			await this.withTimeout(batch.commit())

			this.profile = { uid: credential.user.uid, email: cleanEmail, nick: cleanNick, avatar }
			this.saveProfile()
			this.markSynced(best)
			this.mergedUid = credential.user.uid
		} catch (error) {
			throw this.toFriendlyError(error)
		} finally {
			this.isBusy = false
		}
		this.emit()
	}

	async login({ email, password }) {
		const cleanEmail = this.validateEmail(email)
		if (!password) {
			throw new OnlineError("Введіть пароль.")
		}
		await this.requireReady()

		this.isBusy = true
		try {
			await this.withTimeout(this.auth.signInWithEmailAndPassword(cleanEmail, password))
		} catch (error) {
			throw this.toFriendlyError(error)
		} finally {
			this.isBusy = false
		}

		// Підтягуємо профіль і звіряємо рекорд (це відновлює рекорд акаунта на пристрої)
		await this.handleAuthState(this.auth.currentUser)
	}

	async logout() {
		try {
			if (this.auth) await this.auth.signOut()
		} catch (error) {
			console.warn("[online] signOut:", error)
		}
		this.profile = null
		this.mergedUid = null
		clearTimeout(this.syncTimer)
		localStorage.removeItem(this.storageKeys.profile)
		this.emit()
	}

	async resetPassword(email) {
		const cleanEmail = this.validateEmail(email)
		await this.requireReady()

		try {
			await this.withTimeout(this.auth.sendPasswordResetEmail(cleanEmail))
		} catch (error) {
			throw this.toFriendlyError(error)
		}
	}

	// ---------- Профіль ----------

	// Підтягує нік і аватарку з Firestore. Якщо записів нема (зламана реєстрація), створює їх
	async refreshProfile() {
		const user = this.auth?.currentUser
		if (!user || !this.isOnline) return

		try {
			const snapshot = await this.withTimeout(this.userDoc.get())
			const data = snapshot.exists ? snapshot.data() : null

			if (data && typeof data.nick === "string") {
				this.profile = {
					uid: user.uid,
					email: user.email ?? data.email ?? "",
					nick: data.nick,
					avatar: isValidAvatar(data.avatar) ? data.avatar : getRandomAvatar(),
				}
			} else {
				const fallbackNick = (user.displayName || (user.email ?? "гравець").split("@")[0]).slice(0, 16)
				const nick = NICK_PATTERN.test(fallbackNick) ? fallbackNick : "Гравець"
				const avatar = getRandomAvatar()

				await this.withTimeout(
					this.userDoc.set({ email: user.email ?? "", nick, avatar, createdAt: this.stamp })
				)
				this.profile = { uid: user.uid, email: user.email ?? "", nick, avatar }
			}
			this.saveProfile()
		} catch (error) {
			console.warn("[online] refreshProfile:", error)
		}
		this.emit()
	}

	// Зміна ніка і/або аватарки (потрібен інтернет)
	async updateProfile({ nick, avatar }) {
		if (!this.isSignedIn) {
			throw new OnlineError("Спершу увійдіть в акаунт.")
		}
		const changes = {}
		if (nick !== undefined) changes.nick = this.validateNick(nick)
		if (avatar !== undefined) {
			if (!isValidAvatar(avatar)) throw new OnlineError("Невірна аватарка.")
			changes.avatar = avatar
		}
		await this.requireReady()
		if (!this.auth.currentUser) {
			throw new OnlineError("Сесія недоступна. Увійдіть в акаунт ще раз.")
		}

		try {
			const batch = this.db.batch()
			batch.set(this.userDoc, changes, { merge: true })
			batch.set(this.boardDoc, { ...changes, updatedAt: this.stamp }, { merge: true })
			await this.withTimeout(batch.commit())
		} catch (error) {
			throw this.toFriendlyError(error)
		}

		this.profile = { ...this.profile, ...changes }
		this.saveProfile()
		this.emit()
	}

	// ---------- Рекорди ----------

	// Відправляє рекорд на сервер, а якщо на сервері він більший, відновлює його на пристрої
	async syncBest() {
		clearTimeout(this.syncTimer)

		if (this.sdkState !== "ready" || !this.auth?.currentUser || !this.isOnline || !this.profile) return false
		if (this.isSyncing || this.isBusy) return false

		const uid = this.auth.currentUser.uid
		const local = this.getBest()

		// Після першої звірки зайві запити не потрібні, поки рекорд не виріс
		if (this.mergedUid === uid && local <= this.readSynced()) return true

		this.isSyncing = true
		try {
			let remote = this.readSynced()

			if (this.mergedUid !== uid) {
				const snapshot = await this.withTimeout(this.boardDoc.get())
				remote = snapshot.exists ? Number(snapshot.data().bestScore) || 0 : 0
			}

			if (local > remote) {
				await this.withTimeout(
					this.boardDoc.set(
						{
							nick: this.profile.nick,
							avatar: this.profile.avatar,
							bestScore: local,
							updatedAt: this.stamp,
						},
						{ merge: true }
					)
				)
				this.markSynced(local)
			} else {
				if (remote > local) this.setBest(remote) // відновлення рекорду акаунта
				this.markSynced(remote)
			}
			this.mergedUid = uid
			this.emit()
			return true
		} catch (error) {
			console.warn("[online] syncBest:", error)
			return false
		} finally {
			this.isSyncing = false
		}
	}

	// Відкладена відправка: чекаємо, поки гравець перестане бити рекорд
	scheduleSync(delay = SYNC_DELAY) {
		if (!this.isSignedIn) return
		clearTimeout(this.syncTimer)
		this.syncTimer = setTimeout(() => this.syncBest(), delay)
	}

	// Топ за балами
	async fetchLeaderboard(limit = 50) {
		await this.requireReady()

		try {
			const snapshot = await this.withTimeout(
				this.db.collection("leaderboard").where("bestScore", ">", 0).orderBy("bestScore", "desc").limit(limit).get()
			)
			return snapshot.docs.map((doc) => {
				const data = doc.data()
				return {
					uid: doc.id,
					nick: String(data.nick ?? "Гравець"),
					avatar: isValidAvatar(data.avatar) ? data.avatar : "",
					bestScore: Number(data.bestScore) || 0,
				}
			})
		} catch (error) {
			throw this.toFriendlyError(error)
		}
	}
}
