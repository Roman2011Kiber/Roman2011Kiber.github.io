// ============================================================
//  АВАТАРКИ
//  Сайт стоїть на GitHub Pages, а там немає сервера для файлів.
//  Тому власне фото стискається в браузері до маленького квадрата
//  (96 x 96, близько 3-6 КБ) і зберігається прямо в Firestore як
//  текст (data URL). Окремого сховища файлів не потрібно.
//
//  Значення аватарки це рядок одного з двох видів:
//    "preset:3"                        готова аватарка з AVATAR_PRESETS
//    "data:image/webp;base64,..."      власне фото
// ============================================================

const AVATAR_PRESETS = [
	{ emoji: "🐱", color: "#e25555" },
	{ emoji: "🐶", color: "#ee8a3b" },
	{ emoji: "🦊", color: "#f2c744" },
	{ emoji: "🐼", color: "#3fbf7f" },
	{ emoji: "🐸", color: "#36c2c9" },
	{ emoji: "🐵", color: "#4a90e2" },
	{ emoji: "🦁", color: "#9b6ae0" },
	{ emoji: "🐯", color: "#e86fb0" },
	{ emoji: "🐙", color: "#c0504d" },
	{ emoji: "🦄", color: "#7a6ae0" },
	{ emoji: "🚀", color: "#2f8f9d" },
	{ emoji: "👾", color: "#5b6b8c" },
]

const AVATAR_MAX_LENGTH = 30000 // має збігатися з правилом у firestore.rules
const AVATAR_SIZES = [96, 72, 56] // спроби розміру, якщо фото не влізло
const AVATAR_QUALITIES = [0.85, 0.7, 0.55]
const AVATAR_MAX_FILE = 8 * 1024 * 1024 // 8 МБ до стискання
const AVATAR_DATA_PATTERN = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/

function getRandomAvatar() {
	return `preset:${Math.floor(Math.random() * AVATAR_PRESETS.length)}`
}

function isValidAvatar(value) {
	if (typeof value !== "string") return false

	if (value.startsWith("preset:")) {
		const index = Number(value.slice(7))
		return Number.isInteger(index) && index >= 0 && index < AVATAR_PRESETS.length
	}
	return value.length <= AVATAR_MAX_LENGTH && AVATAR_DATA_PATTERN.test(value)
}

// Малює аватарку в елементі. Текст ніка додається лише через textContent
function renderAvatar(element, avatar, nick = "") {
	element.textContent = ""
	element.style.background = ""
	element.classList.add("avatar")

	if (typeof avatar === "string" && avatar.startsWith("data:") && isValidAvatar(avatar)) {
		const image = document.createElement("img")
		image.src = avatar
		image.alt = ""
		image.draggable = false
		element.appendChild(image)
		return
	}

	if (isValidAvatar(avatar) && avatar.startsWith("preset:")) {
		const preset = AVATAR_PRESETS[Number(avatar.slice(7))]
		element.style.background = preset.color
		element.textContent = preset.emoji
		return
	}

	// Запасний варіант: перша літера ніка
	element.style.background = "#5b6b8c"
	element.textContent = (Array.from(nick.trim())[0] ?? "?").toUpperCase()
}

function loadImageFile(file) {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file)
		const image = new Image()

		image.onload = () => {
			URL.revokeObjectURL(url)
			resolve(image)
		}
		image.onerror = () => {
			URL.revokeObjectURL(url)
			reject(new Error("Не вдалося прочитати це зображення"))
		}
		image.src = url
	})
}

// Обрізає фото до квадрата, зменшує і стискає, щоб воно вмістилося в ліміт
async function resizeImageFile(file) {
	if (!file || !file.type.startsWith("image/")) {
		throw new Error("Оберіть файл із зображенням")
	}
	if (file.size > AVATAR_MAX_FILE) {
		throw new Error("Файл завеликий, максимум 8 МБ")
	}

	const image = await loadImageFile(file)
	const side = Math.min(image.naturalWidth, image.naturalHeight)
	const sourceX = (image.naturalWidth - side) / 2
	const sourceY = (image.naturalHeight - side) / 2

	for (const pixels of AVATAR_SIZES) {
		const canvas = document.createElement("canvas")
		canvas.width = pixels
		canvas.height = pixels

		const context = canvas.getContext("2d")
		context.fillStyle = "#1b2540" // фон для прозорих PNG
		context.fillRect(0, 0, pixels, pixels)
		context.drawImage(image, sourceX, sourceY, side, side, 0, 0, pixels, pixels)

		for (const quality of AVATAR_QUALITIES) {
			let data = canvas.toDataURL("image/webp", quality)
			if (!data.startsWith("data:image/webp")) {
				data = canvas.toDataURL("image/jpeg", quality) // браузер без webp
			}
			if (isValidAvatar(data)) {
				return data
			}
		}
	}
	throw new Error("Не вдалося стиснути зображення, спробуйте інше")
}
