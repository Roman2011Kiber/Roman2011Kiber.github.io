// ============================================================
//  ФІГУРИ
//  Тут ви додаєте власні фігури. Більше нічого чіпати не треба.
//
//  Як додати фігуру:
//    1. Скопіюйте будь-який рядок у списку PIECES нижче.
//    2. Змініть name (унікальна назва, лише латиницею, без пробілів).
//    3. Змініть color (число від 1 до 8, колір береться з style.css).
//    4. Намалюйте shape: "#" це клітинка, "." це порожнє місце.
//       Кожен рядок масиву це один рядок фігури.
//
//  Приклад Г-подібної фігури:
//    { name: "l_big", color: 4, shape: ["#.", "#.", "##"] }
//    це виглядає так:
//      #.
//      #.
//      ##
//
//  Пропуски всередині фігури:
//    "." може стояти де завгодно, не лише по краях. Клітинки фігури
//    не зобов'язані торкатися одна одної. Пропущена клітинка при
//    постановці нічого не займає, там на полі може бути що завгодно.
//    Приклади:
//      ["#.#"]          крапка, пропуск, крапка (в один рядок)
//      ["#.", ".#"]     дві крапки по діагоналі
//      ["#..", "...", "..#"]   крапки в протилежних кутах
//      ["#.#", ".#.", "#.#"]   п'ять крапок, як на кубику
//
//  Додаткові параметри (необов'язкові):
//    mirror: true       додає віддзеркалену копію (Г і дзеркальна Г)
//    mirrorColor: 5     інший колір для дзеркальної копії (працює лише з mirror: true)
//    rotate: true       додає повороти на 90, 180 і 270 градусів
//    mirror + rotate    разом дають усі можливі варіанти фігури
//    weight: 1...10     рідкість фігури (за замовчуванням 10):
//                         1 це 10%, 2 це 20% ... 10 це 100% (випадає найчастіше).
//                         Фігура з weight 10 випадає вдесятеро частіше за фігуру з weight 1.
//
//  Дублікати прибираються самі: у квадрата з rotate: true
//  не буде чотирьох однакових копій.
//
//  Правила:
//    - рядки в shape можуть бути різної довжини, зайві "." в кінці
//      писати не обов'язково (["##", "#"] те саме, що ["##", "#."]);
//    - максимальний розмір фігури 5 x 5 (порожні краї не рахуються);
//    - weight діє на фігуру цілком: усі її повороти й дзеркало ділять її шанс порівну,
//      тож фігура з 8 поворотами не випадає частіше за фігуру з одним.
// ============================================================

const PIECES = [
	// ↓↓↓ ВАШІ ФІГУРИ ↓↓↓
	{ name: "a", weight: 1, color: 1, shape: ["#"] },
	{ name: "s", weight: 3, color: 2, shape: ["###"], rotate: true },
	{ name: "d", weight: 3, color: 3, shape: ["#####"], rotate: true },
	{ name: "f", weight: 3, color: 4, shape: ["###", "###"], rotate: true },
	{ name: "g", weight: 3, color: 5, shape: ["##", "##"] },
	{ name: "h", weight: 3, color: 6, shape: ["##", "#.", "#."], mirror: true, mirrorColor: 7, rotate: true },
	{ name: "j", weight: 3, color: 7, shape: ["###", "###", "###"] },
	{ name: "k", weight: 3, color: 8, shape: ["#####", "#....", "#....", "#....", "#...."], mirror: true, mirrorColor: 1, rotate: true },
	{ name: "l", weight: 3, color: 1, shape: ["##", "#."], mirror: true, mirrorColor: 2, rotate: true },
	// ↑↑↑ додавайте свої фігури вище цього рядка ↑↑↑
]

// ============================================================
//  Нижче службовий код. Для додавання фігур його чіпати не треба.
// ============================================================

const MAX_COLOR = 8
const MIN_WEIGHT = 1
const MAX_WEIGHT = 10 // 10 це 100% шансу
const LOG_PIECE_CHANCES = false // true виводить у консоль шанс кожної фігури
const MAX_PIECE_SIZE = 5

// ---------- Віддзеркалення і поворот малюнка фігури ----------

function padShape(shape) {
	const width = Math.max(...shape.map((line) => line.length))
	return shape.map((line) => line.padEnd(width, "."))
}

// Віддзеркалення зліва направо
function mirrorShape(shape) {
	return padShape(shape).map((line) => Array.from(line).reverse().join(""))
}

// Поворот на 90 градусів за годинниковою стрілкою
function rotateShape(shape) {
	const padded = padShape(shape)
	const width = padded[0].length
	const result = []

	for (let col = 0; col < width; col++) {
		let line = ""
		for (let row = padded.length - 1; row >= 0; row--) {
			line += padded[row][col]
		}
		result.push(line)
	}
	return result
}

// Додає фігуру і (якщо rotate) її повороти
function addRotations(variants, suffix, shape, color, rotate) {
	variants.push({ suffix, shape, color })

	if (rotate) {
		let turned = shape
		;[90, 180, 270].forEach((degrees) => {
			turned = rotateShape(turned)
			variants.push({ suffix: `${suffix}_r${degrees}`, shape: turned, color })
		})
	}
}

// Збирає всі варіанти однієї фігури: оригінал, повороти, дзеркало, повороти дзеркала.
// Оригінал іде першим, тож якщо дзеркало збігається з поворотом (симетрична фігура),
// лишається варіант з основним кольором.
function buildVariants(rawPiece) {
	const variants = []

	addRotations(variants, "", rawPiece.shape, rawPiece.color, rawPiece.rotate)

	if (rawPiece.mirror) {
		addRotations(
			variants,
			"_mirror",
			mirrorShape(rawPiece.shape),
			rawPiece.mirrorColor ?? rawPiece.color,
			rawPiece.rotate
		)
	}

	return variants
}

// Перетворює малюнок у клітинки. Порожні краї обрізаються самі
function parseShape(shape) {
	const found = []

	shape.forEach((line, row) => {
		Array.from(line).forEach((char, col) => {
			if (char === "#") {
				found.push([row, col])
			}
		})
	})

	const minRow = Math.min(...found.map(([row]) => row))
	const minCol = Math.min(...found.map(([, col]) => col))
	const cells = found.map(([row, col]) => [row - minRow, col - minCol])

	return {
		cells,
		width: Math.max(...cells.map(([, col]) => col)) + 1,
		height: Math.max(...cells.map(([row]) => row)) + 1,
	}
}

// Рідкість у межах від 1 до 10, без значення це 10
function clampWeight(value) {
	const number = Number(value ?? MAX_WEIGHT)
	if (!Number.isFinite(number)) return MAX_WEIGHT
	return Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, number))
}

function expandPieces(list) {
	const result = []

	list.forEach((rawPiece) => {
		const seen = new Set()

		buildVariants(rawPiece).forEach((variant) => {
			const parsed = parseShape(variant.shape)
			const key = JSON.stringify([...parsed.cells].sort())

			if (seen.has(key)) {
				return // такий самий варіант уже є
			}
			seen.add(key)

			result.push({
				name: rawPiece.name + variant.suffix,
				family: rawPiece.name,
				color: variant.color,
				weight: clampWeight(rawPiece.weight),
				...parsed,
			})
		})
	})

	return result
}

// ---------- Перевірка помилок ----------

// Пише помилки в консоль (F12 у браузері)
function validatePieces(list) {
	const problems = []
	const names = new Set()

	list.forEach((piece, index) => {
		const label = `Фігура №${index + 1} (${piece.name ?? "без назви"})`

		if (!piece.name) {
			problems.push(`${label}: немає name`)
		} else if (names.has(piece.name)) {
			problems.push(`${label}: name повторюється, назви мають бути унікальні`)
		}
		names.add(piece.name)

		if (!Array.isArray(piece.shape) || piece.shape.length === 0) {
			problems.push(`${label}: немає shape`)
			return
		}
		if (!Number.isInteger(piece.color) || piece.color < 1 || piece.color > MAX_COLOR) {
			problems.push(`${label}: color має бути числом від 1 до ${MAX_COLOR}`)
		}

		if (piece.shape.some((line) => /[^#.]/.test(line))) {
			problems.push(`${label}: у shape дозволені лише "#" і "."`)
		}
		if (!piece.shape.some((line) => line.includes("#"))) {
			problems.push(`${label}: у shape немає жодної клітинки "#"`)
		} else {
			const { width, height } = parseShape(piece.shape)
			if (width > MAX_PIECE_SIZE || height > MAX_PIECE_SIZE) {
				problems.push(`${label}: розмір ${width} x ${height}, максимум ${MAX_PIECE_SIZE} x ${MAX_PIECE_SIZE}`)
			}
		}
		if (piece.weight !== undefined && !(piece.weight >= MIN_WEIGHT && piece.weight <= MAX_WEIGHT)) {
			// Не помилка: значення обмежується до діапазону 1...10
			console.warn("[pieces.js]", `${label}: weight має бути від ${MIN_WEIGHT} до ${MAX_WEIGHT}`)
		}
		if (piece.mirrorColor && !piece.mirror) {
			// Це не помилка, гра працює, але параметр нічого не робить
			console.warn("[pieces.js]", `${label}: mirrorColor працює лише разом із mirror: true`)
		}
	})

	problems.forEach((text) => console.warn("[pieces.js]", text))
	return problems.length === 0
}

// ---------- Готовий список і допоміжні функції ----------

const PIECES_VALID = validatePieces(PIECES)
const PARSED_PIECES = PIECES_VALID ? expandPieces(PIECES) : []

// Фігури, згруповані за назвою: один запис це фігура з усіма її поворотами і дзеркалами
const PIECE_FAMILIES = (() => {
	const families = new Map()

	PARSED_PIECES.forEach((piece) => {
		const key = piece.family
		if (!families.has(key)) {
			families.set(key, { name: key, weight: piece.weight, variants: [] })
		}
		families.get(key).variants.push(piece)
	})
	return [...families.values()]
})()

// Випадкова фігура з урахуванням рідкості (weight від 1 до 10):
//   1. береться випадкова фігура;
//   2. вона приймається з шансом weight × 10% (інакше береться інша);
//   3. серед її поворотів і дзеркал вибирається випадковий варіант.
function getRandomPiece() {
	for (let attempt = 0; attempt < 1000; attempt++) {
		const family = PIECE_FAMILIES[Math.floor(Math.random() * PIECE_FAMILIES.length)]

		if (Math.random() < family.weight / MAX_WEIGHT) {
			return family.variants[Math.floor(Math.random() * family.variants.length)]
		}
	}
	return PARSED_PIECES[0]
}

// Показує в консолі, як часто випадатиме кожна фігура
function logPieceChances() {
	const total = PIECE_FAMILIES.reduce((sum, family) => sum + family.weight, 0)

	console.table(
		PIECE_FAMILIES.map((family) => ({
			фігура: family.name,
			weight: family.weight,
			"шанс прийняття": `${family.weight * 10}%`,
			"частка випадінь": `${((family.weight / total) * 100).toFixed(1)}%`,
			варіантів: family.variants.length,
		}))
	)
}

if (LOG_PIECE_CHANCES) {
	logPieceChances()
}

// Пошук фігури за назвою (потрібен для відновлення збереженої гри)
function getPieceByName(name) {
	return PARSED_PIECES.find((piece) => piece.name === name)
}

// Створює HTML-елемент фігури. Розмір клітинки береться зі змінної --cell
function createPieceElement(piece) {
	const element = document.createElement("div")
	element.className = "piece"
	element.style.gridTemplateColumns = `repeat(${piece.width}, var(--cell))`
	element.style.gridTemplateRows = `repeat(${piece.height}, var(--cell))`

	piece.cells.forEach(([row, col]) => {
		const cell = document.createElement("div")
		cell.className = "piece_cell"
		cell.style.gridRow = row + 1
		cell.style.gridColumn = col + 1
		cell.style.setProperty("--fill", `var(--color_${piece.color})`)
		element.appendChild(cell)
	})

	return element
}
