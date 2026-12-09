// ============================================================
//  СТОРІНКА "ТАБЛИЦЯ ЛІДЕРІВ"
//  Один топ за балами: місце, аватарка, нік, бали.
//  Офлайн замість таблиці показується повідомлення.
// ============================================================

const LEADERBOARD_LIMIT = 50

class LeaderboardScreen {
	selectors = {
		message: "[data-js-lb-message]",
		list: "[data-js-lb-list]",
		footer: "[data-js-lb-footer]",
		retry: "[data-js-lb-retry]",
		login: "[data-js-lb-login]",
	}

	// options: { screens, online, game }
	constructor({ screens, online, game }) {
		this.screens = screens
		this.online = online
		this.game = game
		this.requestId = 0

		const find = (selector) => document.querySelector(selector)
		this.messageElement = find(this.selectors.message)
		this.listElement = find(this.selectors.list)
		this.footerElement = find(this.selectors.footer)
		this.retryButton = find(this.selectors.retry)
		this.loginButton = find(this.selectors.login)

		this.retryButton.addEventListener("click", () => this.load())
		this.loginButton.addEventListener("click", () => this.screens.show("account"))

		this.screens.onChange((name) => name === "leaderboard" && this.load())
		window.addEventListener("online", () => this.screens.current === "leaderboard" && this.load())
		window.addEventListener("offline", () => this.screens.current === "leaderboard" && this.load())
	}

	showMessage(text, { retry = false } = {}) {
		this.messageElement.textContent = text
		this.messageElement.hidden = false
		this.retryButton.hidden = !retry
		this.listElement.replaceChildren()
		this.footerElement.hidden = true
	}

	async load() {
		const requestId = ++this.requestId
		const { online } = this

		if (!online.isConfigured) {
			this.showMessage("Таблиця лідерів не налаштована. Див. README_FIREBASE.md")
			return
		}
		if (!online.isOnline) {
			this.showMessage(
				"Таблиця лідерів запрацює, коли з'явиться інтернет. Ваші очки зберігаються на пристрої й потраплять у таблицю автоматично."
			)
			return
		}

		this.showMessage("Завантаження…")

		try {
			// Спершу відправляємо власний рекорд, щоб він був у таблиці
			await online.syncBest()
			const rows = await online.fetchLeaderboard(LEADERBOARD_LIMIT)

			if (requestId !== this.requestId) return // вже запущено новий запит
			this.render(rows)
		} catch (error) {
			if (requestId !== this.requestId) return
			this.showMessage(error.message, { retry: true })
		}
	}

	render(rows) {
		const myUid = this.online.profile?.uid ?? null
		this.messageElement.hidden = true
		this.retryButton.hidden = true
		this.listElement.replaceChildren()

		if (rows.length === 0) {
			this.showMessage("Поки що нікого немає. Станьте першим!")
		}

		rows.forEach((row, index) => {
			const item = document.createElement("li")
			item.className = "lb_row"
			if (index < 3) item.classList.add(`lb_row_top${index + 1}`)
			if (row.uid === myUid) item.classList.add("lb_row_me")

			const rank = document.createElement("span")
			rank.className = "lb_rank"
			rank.textContent = index + 1

			const avatar = document.createElement("span")
			renderAvatar(avatar, row.avatar, row.nick)

			const nick = document.createElement("span")
			nick.className = "lb_nick"
			nick.textContent = row.nick

			const score = document.createElement("span")
			score.className = "lb_score"
			score.textContent = row.bestScore.toLocaleString("uk-UA")

			item.append(rank, avatar, nick, score)
			this.listElement.appendChild(item)
		})

		this.renderFooter(rows, myUid)
	}

	// Підпис унизу: де ви, якщо вас немає в топі, або запрошення увійти
	renderFooter(rows, myUid) {
		this.loginButton.hidden = true
		this.footerElement.hidden = false

		if (!myUid) {
			this.footerElement.firstElementChild.textContent = "Щоб потрапити в таблицю, увійдіть в акаунт."
			this.loginButton.hidden = false
			return
		}

		const inTop = rows.some((row) => row.uid === myUid)
		if (inTop) {
			this.footerElement.hidden = true
			return
		}

		const best = this.game.best
		this.footerElement.firstElementChild.textContent =
			best > 0
				? `Ваш рекорд ${best.toLocaleString("uk-UA")} поки що поза топ-${LEADERBOARD_LIMIT}.`
				: "Зіграйте, щоб потрапити в таблицю."
	}
}
