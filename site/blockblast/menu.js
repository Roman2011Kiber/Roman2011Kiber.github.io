// ============================================================
//  СТОРІНКА "ГОЛОВНЕ МЕНЮ"
//  Кнопки переходу на інші сторінки, серія входів, швидкий вхід в акаунт
//  і підказка про стан інтернету. Правил гри тут нема.
// ============================================================

class Menu {
	selectors = {
		play: "[data-js-menu-play]",
		leaderboard: "[data-js-menu-leaderboard]",
		settings: "[data-js-menu-settings]",
		account: "[data-js-menu-account]",
		avatar: "[data-js-menu-avatar]",
		nick: "[data-js-menu-nick]",
		hint: "[data-js-menu-hint]",
		streak: "[data-js-menu-streak]",
		status: "[data-js-net-status]",
		openButton: "[data-js-menu-open]", // кнопка ☰ в заголовку гри
	}

	// options: { screens, online, game, onlineEnabled }
	constructor({ screens, online, game, onlineEnabled = true }) {
		this.screens = screens
		this.online = online
		this.game = game
		this.onlineEnabled = onlineEnabled

		const find = (selector) => document.querySelector(selector)
		this.playButton = find(this.selectors.play)
		this.leaderboardButton = find(this.selectors.leaderboard)
		this.settingsButton = find(this.selectors.settings)
		this.accountButton = find(this.selectors.account)
		this.avatarElement = find(this.selectors.avatar)
		this.nickElement = find(this.selectors.nick)
		this.hintElement = find(this.selectors.hint)
		this.streakElement = find(this.selectors.streak)
		this.statusElement = find(this.selectors.status)
		this.openButton = find(this.selectors.openButton)

		// Онлайн вимкнено: ховаємо акаунт, таблицю лідерів і підказку про мережу
		if (!this.onlineEnabled) {
			this.accountButton.hidden = true
			this.leaderboardButton.hidden = true
			this.statusElement.hidden = true
		}

		this.bindEvents()
		this.refresh()
	}

	bindEvents() {
		this.playButton.addEventListener("click", () => this.screens.show("game"))
		this.leaderboardButton.addEventListener("click", () => this.screens.show("leaderboard"))
		this.settingsButton.addEventListener("click", () => this.screens.show("settings"))
		this.accountButton.addEventListener("click", () => this.screens.show("account"))
		this.openButton.addEventListener("click", () => this.screens.show("menu"))

		this.screens.onChange((name) => name === "menu" && this.refresh())
		this.online.onChange(() => this.refresh())
	}

	// Оновлює все, що залежить від гри, акаунта та інтернету
	refresh() {
		this.playButton.textContent = this.game.hasProgress() ? "Продовжити" : "Грати"
		this.streakElement.textContent = `${this.game.streak} ${this.getDaysWord(this.game.streak)} поспіль`

		if (!this.onlineEnabled) return

		const { profile } = this.online
		if (profile) {
			renderAvatar(this.avatarElement, profile.avatar, profile.nick)
			this.nickElement.textContent = profile.nick
			this.hintElement.textContent = "Мій акаунт"
		} else {
			renderAvatar(this.avatarElement, "", "?")
			this.nickElement.textContent = "Гість"
			this.hintElement.textContent = "Увійти або зареєструватись"
		}

		this.statusElement.textContent = this.getStatusText()
	}

	getStatusText() {
		const { online } = this
		if (!online.isConfigured) return "Онлайн-функції вимкнені: не заповнений firebase-config.js"
		if (!online.isOnline) {
			return "Офлайн: гра працює, очки зберігаються на пристрої і підуть у таблицю, коли з'явиться інтернет"
		}
		if (!online.isSignedIn) return "Увійдіть в акаунт, щоб потрапити в таблицю лідерів"
		return online.hasPendingSync ? "Рекорд чекає на синхронізацію" : "Рекорд синхронізовано"
	}

	// 1 день, 2-4 дні, 5+ днів (11-14 днів)
	getDaysWord(number) {
		const lastTwo = number % 100
		const last = number % 10

		if (lastTwo >= 11 && lastTwo <= 14) return "днів"
		if (last === 1) return "день"
		if (last >= 2 && last <= 4) return "дні"
		return "днів"
	}
}
