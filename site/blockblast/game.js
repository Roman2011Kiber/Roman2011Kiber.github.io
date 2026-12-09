// ============================================================
//  ГРА: хід, очки, комбо, рекорд, статистика, збереження, game over
//
//  Порядок одного ходу:
//    1. Гравець ставить фігуру (dnd.js викликає handleDrop)
//    2. Перевірка: фігура в межах поля і клітинки вільні
//    3. Блоки додаються на поле
//    4. Перевірка повних рядків і стовпців
//    5. Очищення ліній
//    6. Нарахування очок: блоки + лінії (10·N²) × комбо + бонус за чисте поле
//       Комбо росте на 1 за кожну очищену лінію (ряд чи стовпець).
//       Воно не скидається, поки гравець ставить 3 фігури набору. Якщо за весь
//       набір жодна фігура не очистила лінію, після третьої комбо скидається.
//       Чисте поле: 500 × лічильник чистих полів (він росте до кінця гри).
//       Рахунок на екрані набирається поступово, див. animateScore.
//    7. Якщо всі 3 фігури використані, видається новий набір
//       (solver.js перевіряє, що його можна поставити весь)
//    8. Перевірка, чи є куди ставити хоч одну фігуру
//    9. Збереження гри або game over
// ============================================================

const SCORE = {
	cell: 1,        // очок за кожен поставлений блок
	line: 10,       // N ліній одразу дають line * N * N (1 → 10, 2 → 40, 3 → 90...)
	comboMax: Infinity, // обмеження множника комбо. Infinity без обмеження, 8 це максимум ×8
	clearAll: 500,  // бонус за чисте поле, множиться на кількість чистих полів у цій грі
}

// Анімація набору очок на екрані
const SCORE_ANIM = {
	msPerPoint: 20, // звичайна швидкість: одне очко за стільки мс
	maxMs: 3000,    // максимум часу на набір, більші суми набираються швидше
}

const TRAY_SIZE = 3

class Game {
	selectors = {
		board: "[data-js-board]",
		bar: "[data-js-bar]",
		score: "[data-js-score]",
		best: "[data-js-best]",
		streak: "[data-js-streak]",
		toast: "[data-js-toast]",
		over: "[data-js-over]",
		overScore: "[data-js-over-score]",
		statPieces: "[data-js-stat-pieces]",
		statLines: "[data-js-stat-lines]",
		statCombo: "[data-js-stat-combo]",
		statFull: "[data-js-stat-full]",
		restart: "[data-js-restart]",
	}

	storageKeys = {
		best: "blockblast_best",
		streak: "blockblast_streak",
		lastDay: "blockblast_last_day",
		state: "blockblast_state",
	}

	// options: { isActive(), onBestChange(), onGameOver() }, їх задає app.js
	constructor(options = {}) {
		this.options = options
		this.ready = false
		this.score = 0
		this.stats = { pieces: 0, lines: 0, maxCombo: 0, fullClears: 0 }

		this.boardElement = document.querySelector(this.selectors.board)
		this.barElement = document.querySelector(this.selectors.bar)
		this.scoreElement = document.querySelector(this.selectors.score)
		this.bestElement = document.querySelector(this.selectors.best)
		this.streakElement = document.querySelector(this.selectors.streak)
		this.toastElement = document.querySelector(this.selectors.toast)
		this.overElement = document.querySelector(this.selectors.over)
		this.overScoreElement = document.querySelector(this.selectors.overScore)
		this.statPiecesElement = document.querySelector(this.selectors.statPieces)
		this.statLinesElement = document.querySelector(this.selectors.statLines)
		this.statComboElement = document.querySelector(this.selectors.statCombo)
		this.statFullElement = document.querySelector(this.selectors.statFull)
		this.restartButton = document.querySelector(this.selectors.restart)

		this.best = this.readNumber(this.storageKeys.best)
		this.bestBase = this.best
		this.displayScore = 0
		this.scoreAnim = null
		this.streak = this.updateStreak()

		// Якщо у pieces.js помилка, гра не стартує і підказує, куди дивитись
		if (PARSED_PIECES.length === 0) {
			this.toastElement.textContent = "Помилка в pieces.js, відкрийте консоль (F12)"
			this.toastElement.classList.add("toast_show")
			return
		}

		this.board = new Board(this.boardElement)

		this.dnd = new DragAndDrop({
			board: this.board,
			getPiece: (index) => this.tray[index],
			canStart: () => !this.isBusy && !this.isOver && (this.options.isActive?.() ?? true),
			onHover: (piece, row, col) => this.board.showPreview(piece, row, col),
			onDrop: (piece, row, col, index) => this.handleDrop(piece, row, col, index),
			onEnd: () => this.board.clearPreview(),
		})

		this.restartButton.addEventListener("click", () => this.start())

		if (!this.restoreState()) {
			this.start()
		}

		this.ready = true
	}

	// Чи є в поточній грі хоч якийсь прогрес (для напису кнопки в меню)
	hasProgress() {
		return this.score > 0 || this.stats.pieces > 0
	}

	// ---------- Старт і стан ----------

	start() {
		this.clearState()
		this.finishScoreAnimation()
		this.board.reset()
		this.score = 0
		this.displayScore = 0
		this.bestBase = this.best
		this.combo = 0
		this.setCleared = false
		this.clearAllCombo = 0
		this.stats = { pieces: 0, lines: 0, maxCombo: 0, fullClears: 0 }
		this.isBusy = false
		this.isOver = false
		this.overElement.hidden = true

		this.spawnPieces()
		this.renderStats()
		this.saveState()
	}

	// Видає новий набір. solver.js гарантує, що всі 3 фігури можна поставити
	spawnPieces() {
		const set = generatePieceSet(this.board.grid, TRAY_SIZE)

		this.tray = set.pieces
		this.isGuaranteed = set.guaranteed

		if (!set.guaranteed) {
			// Повний набір підібрати не вдалося, гарантії немає
			console.info(`[game] Набір без гарантії: вдасться поставити ${set.placeable} з ${TRAY_SIZE}`)
		}
		this.renderBar()
	}

	renderBar() {
		this.barElement.innerHTML = ""

		this.tray.forEach((piece, index) => {
			const slot = document.createElement("div")
			slot.className = "slot"

			if (piece) {
				slot.dataset.jsPiece = ""
				slot.dataset.index = index
				slot.appendChild(createPieceElement(piece))
			}
			this.barElement.appendChild(slot)
		})
	}

	// ---------- Хід гравця ----------

	// Повертає true, якщо фігуру поставлено
	handleDrop(piece, row, col, index) {
		if (!this.board.canPlace(piece, row, col)) {
			return false
		}
		this.placePiece(piece, row, col, index)
		return true
	}

	async placePiece(piece, row, col, index) {
		this.isBusy = true

		// Якщо гравець не дочекався анімації очок, вони з'являються одразу, без анімації
		const skipAnimation = this.finishScoreAnimation()

		this.board.place(piece, row, col)
		this.tray[index] = null
		this.stats.pieces += 1
		this.renderBar()

		let gain = piece.cells.length * SCORE.cell
		const lines = this.board.findFullLines()
		const count = lines.rows.length + lines.cols.length

		if (count > 0) {
			// Спершу рахуємо всі лінії, потім очищаємо, очки нараховуються один раз
			this.combo += count // комбо росте на 1 за кожен очищений ряд чи стовпець
			this.setCleared = true
			this.stats.lines += count
			this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo)
			gain += this.calcLinesScore(count)
			this.showToast(this.getLinesMessage(count, this.combo))

			await this.board.clearLines(lines)

			if (this.board.isEmpty()) {
				// Комбо чистих полів не скидається до кінця гри і не має обмеження
				this.clearAllCombo += 1
				this.stats.fullClears += 1
				const bonus = SCORE.clearAll * this.clearAllCombo
				gain += bonus
				this.showToast([`Чисте поле ×${this.clearAllCombo} · +${bonus}`])
			}
		}

		this.addScore(gain, !skipAnimation)

		// Набір закінчився: якщо жодна з трьох фігур не очистила лінію, комбо втрачено
		if (this.tray.every((item) => item === null)) {
			if (!this.setCleared && this.combo > 0) {
				if (this.combo >= 2) this.showToast(["Комбо втрачено"])
				this.combo = 0
			}
			this.setCleared = false
			this.spawnPieces()
		}

		this.isBusy = false
		this.checkGameOver()

		if (!this.isOver) {
			this.saveState()
		}
	}

	// Бонус за лінії: 10 · N² · множник комбо (комбо вже враховує лінії цього ходу)
	calcLinesScore(count) {
		const multiplier = Math.min(this.combo, SCORE.comboMax)
		return SCORE.line * count * count * multiplier
	}

	getLinesMessage(lines, combo) {
		const parts = []
		if (lines > 1) parts.push(`${lines} лінії`)
		if (combo > 1) {
			const capped = combo > SCORE.comboMax ? ` (×${SCORE.comboMax})` : ""
			parts.push(`Комбо ${combo}${capped}`)
		}
		return parts
	}

	// ---------- Очки і рекорд ----------

	addScore(value, animate = true) {
		const from = this.score
		this.score += value

		if (this.score > this.best) {
			this.best = this.score
			this.writeNumber(this.storageKeys.best, this.best)
			this.options.onBestChange?.() // акаунт відправить рекорд, коли буде інтернет
		}

		if (animate && value > 0) {
			this.animateScore(from, this.score)
		} else {
			this.displayScore = this.score
			this.renderStats()
		}
	}

	// Рекорд, відновлений з акаунта (з Firestore), якщо він більший за локальний
	applyBest(value) {
		if (!(value > this.best)) return

		this.best = value
		this.bestBase = Math.max(this.bestBase, value)
		this.writeNumber(this.storageKeys.best, value)
		if (this.ready) this.renderStats()
	}

	renderStats() {
		this.scoreElement.textContent = this.displayScore
		// Рекорд росте разом з рахунком на екрані
		this.bestElement.textContent = Math.max(this.bestBase, this.displayScore)
	}

	// Рахунок набирається по одному очку. Якщо сума велика, швидкість зростає,
	// щоб уся анімація тривала не довше SCORE_ANIM.maxMs
	animateScore(from, to) {
		const duration = Math.min(SCORE_ANIM.maxMs, (to - from) * SCORE_ANIM.msPerPoint)
		const startedAt = performance.now()
		const anim = { from, to, startedAt, duration, frame: 0 }
		this.scoreAnim = anim

		const tick = (now) => {
			if (this.scoreAnim !== anim) return

			const progress = Math.min((now - startedAt) / duration, 1)
			this.displayScore = from + Math.floor((to - from) * progress)
			this.renderStats()

			if (progress < 1) {
				anim.frame = requestAnimationFrame(tick)
			} else {
				this.scoreAnim = null
			}
		}
		anim.frame = requestAnimationFrame(tick)
	}

	// Одразу показує справжній рахунок. Повертає true, якщо анімація ще йшла
	finishScoreAnimation() {
		const wasRunning = this.scoreAnim !== null

		if (wasRunning) {
			cancelAnimationFrame(this.scoreAnim.frame)
			this.scoreAnim = null
		}
		this.displayScore = this.score
		this.renderStats()
		return wasRunning
	}

	showToast(parts) {
		if (parts.length === 0) return

		this.toastElement.textContent = parts.join(" · ")
		this.toastElement.classList.remove("toast_show")
		void this.toastElement.offsetWidth // перезапуск CSS-анімації
		this.toastElement.classList.add("toast_show")
	}

	// ---------- Game over ----------

	// Гра закінчується, коли жодну з доступних фігур нікуди поставити
	checkGameOver() {
		const alive = this.tray.some((piece) => piece && this.board.canFitAnywhere(piece))
		if (alive) {
			return
		}

		this.isOver = true
		this.finishScoreAnimation()
		this.clearState()
		this.options.onGameOver?.()

		this.overScoreElement.textContent = this.score
		this.statPiecesElement.textContent = this.stats.pieces
		this.statLinesElement.textContent = this.stats.lines
		this.statComboElement.textContent = this.stats.maxCombo
		this.statFullElement.textContent = this.stats.fullClears
		this.overElement.hidden = false
	}

	// ---------- Збереження поточної гри ----------

	saveState() {
		const state = {
			grid: this.board.snapshot(),
			tray: this.tray.map((piece) => (piece ? piece.name : null)),
			score: this.score,
			combo: this.combo,
			setCleared: this.setCleared,
			clearAllCombo: this.clearAllCombo,
			stats: this.stats,
		}
		this.writeText(this.storageKeys.state, JSON.stringify(state))
	}

	clearState() {
		try {
			localStorage.removeItem(this.storageKeys.state)
		} catch {
			// сховище недоступне, гра працює далі
		}
	}

	// Повертає true, якщо збережену гру відновлено
	restoreState() {
		try {
			const raw = this.readText(this.storageKeys.state)
			if (!raw) return false

			const data = JSON.parse(raw)
			const gridOk =
				Array.isArray(data.grid) &&
				data.grid.length === SIZE &&
				data.grid.every(
					(line) =>
						Array.isArray(line) &&
						line.length === SIZE &&
						line.every((value) => Number.isInteger(value) && value >= 0 && value <= MAX_COLOR)
				)
			const tray = Array.isArray(data.tray) ? data.tray.map((name) => (name ? getPieceByName(name) : null)) : null
			// Якщо ви змінили назви фігур, старе збереження ігнорується
			const trayOk = tray && tray.length === TRAY_SIZE && tray.every((piece, i) => piece || data.tray[i] === null)

			if (!gridOk || !trayOk || tray.every((piece) => piece === null)) {
				return false
			}

			this.board.load(data.grid)
			this.tray = tray
			this.score = Number(data.score) || 0
			this.combo = Number(data.combo) || 0
			this.setCleared = Boolean(data.setCleared)
			this.clearAllCombo = Number(data.clearAllCombo) || 0
			this.stats = {
				pieces: Number(data.stats?.pieces) || 0,
				lines: Number(data.stats?.lines) || 0,
				maxCombo: Number(data.stats?.maxCombo) || 0,
				fullClears: Number(data.stats?.fullClears) || 0,
			}
			this.displayScore = this.score
			this.bestBase = this.best
			this.isBusy = false
			this.isOver = false
			this.overElement.hidden = true

			this.renderBar()
			this.renderStats()
			this.checkGameOver()
			return true
		} catch {
			return false
		}
	}

	// ---------- Серія входів у гру ----------

	updateStreak() {
		const today = this.getDayString(new Date())
		const lastDay = this.readText(this.storageKeys.lastDay)
		let streak = this.readNumber(this.storageKeys.streak)

		if (lastDay !== today) {
			const yesterday = new Date()
			yesterday.setDate(yesterday.getDate() - 1)

			streak = lastDay === this.getDayString(yesterday) ? streak + 1 : 1
			this.writeNumber(this.storageKeys.streak, streak)
			this.writeText(this.storageKeys.lastDay, today)
		}

		const shown = Math.max(streak, 1)
		this.streakElement.textContent = `🔥 ${shown}`
		return shown
	}

	getDayString(date) {
		const month = String(date.getMonth() + 1).padStart(2, "0")
		const day = String(date.getDate()).padStart(2, "0")
		return `${date.getFullYear()}-${month}-${day}`
	}

	// ---------- localStorage (з захистом від помилок) ----------

	readText(key) {
		try {
			return localStorage.getItem(key)
		} catch {
			return null
		}
	}

	writeText(key, value) {
		try {
			localStorage.setItem(key, String(value))
		} catch {
			// сховище недоступне (приватний режим), гра працює далі
		}
	}

	readNumber(key) {
		return Number(this.readText(key)) || 0
	}

	writeNumber(key, value) {
		this.writeText(key, value)
	}
}

