// ============================================================
//  ПІДБІР НАБОРУ ФІГУР
//
//  Перед видачею нових трьох фігур гра робить дві речі:
//    1. ПЕРЕВІРКА: набір можна поставити весь, у будь-якому порядку,
//       з урахуванням очищення ліній після кожної фігури.
//    2. ДОПОМОГА: серед придатних наборів вибирається той, де фігури
//       краще підходять до поточного поля, тобто допомагають очистити
//       ряд або стовпець (або майже заповнити його).
//
//  Поле тут зберігається як 8 чисел, де кожен біт це одна клітинка,
//  тому перебір дуже швидкий.
// ============================================================

// ---------- Налаштування (можна міняти) ----------

const HELP_CHANCE = 1       // від 0 до 1: як часто гра підбирає вигідні фігури.
                            // 1 завжди, 0.5 кожен другий набір, 0 вимкнено (лише перевірка)
const HELP_CANDIDATES = 15  // скільки придатних наборів порівнювати між собою
const SET_ATTEMPTS = 80     // скільки наборів гра максимум спробує згенерувати
const SET_TIME_LIMIT = 150  // мс, ліміт часу на весь підбір

const FULL_ROW = (1 << SIZE) - 1

// Скільки очок вигоди дає одна очищена лінія порівняно з майже заповненою
const CLEAR_VALUE = 10

const pieceMaskCache = new WeakMap()

// ---------- Поле у вигляді бітів ----------

// Фігура у вигляді масиву чисел: один рядок фігури це одне число
function getPieceMasks(piece) {
	if (!pieceMaskCache.has(piece)) {
		const rows = Array(piece.height).fill(0)
		piece.cells.forEach(([row, col]) => {
			rows[row] |= 1 << col
		})
		pieceMaskCache.set(piece, rows)
	}
	return pieceMaskCache.get(piece)
}

function gridToMasks(grid) {
	return grid.map((line) =>
		line.reduce((mask, value, col) => (value ? mask | (1 << col) : mask), 0)
	)
}

function countBits(number) {
	let count = 0
	while (number) {
		count += number & 1
		number >>= 1
	}
	return count
}

// Чи влізе фігура верхнім лівим кутом у (row, col)
function fitsMasks(rows, masks, row, col) {
	for (let i = 0; i < masks.length; i++) {
		if ((rows[row + i] & (masks[i] << col)) !== 0) {
			return false
		}
	}
	return true
}

// Ставить фігуру БЕЗ очищення ліній
function putMasks(rows, masks, row, col) {
	const next = rows.slice()
	masks.forEach((mask, i) => {
		next[row + i] |= mask << col
	})
	return next
}

// Очищає повні ряди та стовпці. Повертає [нове поле, кількість очищених ліній]
function clearMasks(rows) {
	let fullCols = FULL_ROW
	let cleared = 0

	rows.forEach((line) => {
		fullCols &= line
		if (line === FULL_ROW) cleared++
	})
	cleared += countBits(fullCols)

	const next = rows.map((line) => (line === FULL_ROW ? 0 : line & ~fullCols))
	return [next, cleared]
}

// ---------- Перевірка: чи можна поставити набір ----------

// Максимум фігур, які вдасться поставити підряд (від 0 до кількості фігур).
// remaining це числова маска фігур, що ще не використані.
function searchSet(rows, pieces, remaining, memo) {
	if (remaining === 0) {
		return 0
	}

	const key = `${rows.join(",")}|${remaining}`
	if (memo.has(key)) {
		return memo.get(key)
	}

	let total = 0
	for (let i = 0; i < pieces.length; i++) {
		if (remaining & (1 << i)) total++
	}

	let best = 0

	search: for (let i = 0; i < pieces.length; i++) {
		if (!(remaining & (1 << i))) continue

		const piece = pieces[i]
		const masks = getPieceMasks(piece)
		const nextRemaining = remaining & ~(1 << i)

		for (let row = 0; row <= SIZE - piece.height; row++) {
			for (let col = 0; col <= SIZE - piece.width; col++) {
				if (!fitsMasks(rows, masks, row, col)) continue

				const [next] = clearMasks(putMasks(rows, masks, row, col))
				const result = 1 + searchSet(next, pieces, nextRemaining, memo)

				if (result > best) best = result
				if (best === total) break search
			}
		}
	}

	memo.set(key, best)
	return best
}

// ---------- Допомога: наскільки фігури підходять до поля ----------

// Наскільки добре фігура підходить до поля. Дивимось на найкраще місце для неї:
//   очищена лінія дає CLEAR_VALUE очок,
//   лінія, яку фігура майже добиває, дає від 0 до 1 очка (чим повніша, тим краще).
function getPieceFit(rows, piece) {
	const masks = getPieceMasks(piece)
	let best = 0

	for (let row = 0; row <= SIZE - piece.height; row++) {
		for (let col = 0; col <= SIZE - piece.width; col++) {
			if (!fitsMasks(rows, masks, row, col)) continue

			const placed = putMasks(rows, masks, row, col)
			const [, cleared] = clearMasks(placed)

			// Найповніша з ліній, яких торкнулась фігура (але ще не повна)
			let nearly = 0
			for (let i = 0; i < piece.height; i++) {
				const fill = countBits(placed[row + i])
				if (fill < SIZE) nearly = Math.max(nearly, fill / SIZE)
			}
			for (let j = 0; j < piece.width; j++) {
				let fill = 0
				placed.forEach((line) => {
					fill += (line >> (col + j)) & 1
				})
				if (fill < SIZE) nearly = Math.max(nearly, fill / SIZE)
			}

			best = Math.max(best, cleared * CLEAR_VALUE + nearly)
		}
	}
	return best
}

// Загальна вигода набору: сума найкращих збігів усіх фігур
function getSetFit(rows, pieces) {
	return pieces.reduce((sum, piece) => sum + getPieceFit(rows, piece), 0)
}

// ---------- Підбір набору ----------

// Повертає:
//   pieces      самі фігури
//   guaranteed  true, якщо знайдено порядок, у якому ставляться всі фігури
//   placeable   скільки фігур вдасться поставити підряд у найкращому порядку
//   fit         наскільки набір підходить до поля (більше значить краще)
// Якщо повного набору знайти не вдалося, повертається найкращий з перевірених,
// а guaranteed = false, щоб не давати хибної гарантії.
function generatePieceSet(grid, count = 3) {
	const rows = gridToMasks(grid)
	const startedAt = performance.now()
	const allMask = (1 << count) - 1

	const useHelp = Math.random() < HELP_CHANCE
	const wanted = useHelp ? HELP_CANDIDATES : 1

	let bestSolvable = null
	let bestFallback = null
	let solvableFound = 0

	for (let attempt = 0; attempt < SET_ATTEMPTS; attempt++) {
		const pieces = Array.from({ length: count }, () => getRandomPiece())
		const placeable = searchSet(rows, pieces, allMask, new Map())

		if (placeable === count) {
			const fit = useHelp ? getSetFit(rows, pieces) : 0
			solvableFound++

			if (!bestSolvable || fit > bestSolvable.fit) {
				bestSolvable = { pieces, guaranteed: true, placeable, fit }
			}
			if (solvableFound >= wanted) {
				break
			}
		} else if (!bestFallback || placeable > bestFallback.placeable) {
			bestFallback = { pieces, guaranteed: false, placeable, fit: 0 }
		}

		if (performance.now() - startedAt > SET_TIME_LIMIT) {
			break
		}
	}

	return bestSolvable ?? bestFallback
}
