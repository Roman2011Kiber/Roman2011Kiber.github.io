// ============================================================
//  ПОЛЕ 8x8: сітка, перевірки, очищення ліній, підсвічування
// ============================================================

const SIZE = 8
const CLEAR_DURATION = 350 // мс, має збігатися з анімацією cell_clear у style.css

class Board {
	stateClasses = {
		isFilled: "cell_filled",
		isPreview: "cell_preview",
		isClearing: "cell_clearing",
		isPop: "cell_pop",
	}

	constructor(rootElement, size = SIZE) {
		this.root = rootElement
		this.size = size
		this.grid = this.createEmptyGrid()
		this.cells = []
		this.build()
	}

	createEmptyGrid() {
		return Array.from({ length: this.size }, () => Array(this.size).fill(0))
	}

	// Створюємо клітинки один раз. Далі лише міняємо їхні класи
	build() {
		this.root.innerHTML = ""
		this.root.style.setProperty("--size", this.size)
		this.cells = []

		for (let row = 0; row < this.size; row++) {
			for (let col = 0; col < this.size; col++) {
				const cell = document.createElement("div")
				cell.className = "cell"
				this.root.appendChild(cell)
				this.cells.push(cell)
			}
		}
	}

	reset() {
		this.grid = this.createEmptyGrid()
		this.cells.forEach((cell) => {
			cell.className = "cell"
			cell.style.removeProperty("--fill")
			cell.style.removeProperty("--preview")
		})
	}

	getCell(row, col) {
		return this.cells[row * this.size + col]
	}

	isInside(row, col) {
		return row >= 0 && row < this.size && col >= 0 && col < this.size
	}

	// Чи можна поставити фігуру верхнім лівим кутом у (row, col)
	canPlace(piece, row, col) {
		return piece.cells.every(([dRow, dCol]) => {
			const r = row + dRow
			const c = col + dCol
			return this.isInside(r, c) && this.grid[r][c] === 0
		})
	}

	// Чи є на полі хоч одне місце для фігури (для game over)
	canFitAnywhere(piece) {
		for (let row = 0; row < this.size; row++) {
			for (let col = 0; col < this.size; col++) {
				if (this.canPlace(piece, row, col)) {
					return true
				}
			}
		}
		return false
	}

	place(piece, row, col) {
		piece.cells.forEach(([dRow, dCol]) => {
			const r = row + dRow
			const c = col + dCol
			const cell = this.getCell(r, c)

			this.grid[r][c] = piece.color
			cell.classList.add(this.stateClasses.isFilled, this.stateClasses.isPop)
			cell.style.setProperty("--fill", `var(--color_${piece.color})`)
			cell.addEventListener(
				"animationend",
				() => cell.classList.remove(this.stateClasses.isPop),
				{ once: true }
			)
		})
	}

	// Повертає повні рядки та стовпці: { rows: [..], cols: [..] }
	findFullLines() {
		const rows = []
		const cols = []

		for (let i = 0; i < this.size; i++) {
			if (this.grid[i].every((value) => value !== 0)) {
				rows.push(i)
			}
			if (this.grid.every((line) => line[i] !== 0)) {
				cols.push(i)
			}
		}

		return { rows, cols }
	}

	// Очищає лінії з анімацією. Повертає Promise, який завершується після анімації
	clearLines({ rows, cols }) {
		const toClear = new Set()

		rows.forEach((row) => {
			for (let col = 0; col < this.size; col++) toClear.add(row * this.size + col)
		})
		cols.forEach((col) => {
			for (let row = 0; row < this.size; row++) toClear.add(row * this.size + col)
		})

		toClear.forEach((index) => {
			this.cells[index].classList.add(this.stateClasses.isClearing)
		})

		return new Promise((resolve) => {
			setTimeout(() => {
				toClear.forEach((index) => {
					const row = Math.floor(index / this.size)
					const col = index % this.size
					const cell = this.cells[index]

					this.grid[row][col] = 0
					cell.className = "cell"
					cell.style.removeProperty("--fill")
				})
				resolve(toClear.size)
			}, CLEAR_DURATION)
		})
	}

	// Чи порожнє все поле (для бонусу за чисте поле)
	isEmpty() {
		return this.grid.every((line) => line.every((value) => value === 0))
	}

	// Копія сітки для збереження
	snapshot() {
		return this.grid.map((line) => [...line])
	}

	// Завантажує збережену сітку
	load(grid) {
		this.reset()

		grid.forEach((line, row) => {
			line.forEach((value, col) => {
				if (!value) return

				const cell = this.getCell(row, col)
				this.grid[row][col] = value
				cell.classList.add(this.stateClasses.isFilled)
				cell.style.setProperty("--fill", `var(--color_${value})`)
			})
		})
	}

	// "Тінь" фігури: показує, куди вона ляже
	showPreview(piece, row, col) {
		this.clearPreview()

		if (!this.canPlace(piece, row, col)) {
			return false
		}

		piece.cells.forEach(([dRow, dCol]) => {
			const cell = this.getCell(row + dRow, col + dCol)
			cell.classList.add(this.stateClasses.isPreview)
			cell.style.setProperty("--preview", `var(--color_${piece.color})`)
		})
		return true
	}

	clearPreview() {
		this.cells.forEach((cell) => {
			if (cell.classList.contains(this.stateClasses.isPreview)) {
				cell.classList.remove(this.stateClasses.isPreview)
				cell.style.removeProperty("--preview")
			}
		})
	}
}
