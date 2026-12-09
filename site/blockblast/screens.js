// ============================================================
//  СТОРІНКИ ЗАСТОСУНКУ
//  Меню, гра, таблиця лідерів, акаунт і налаштування це окремі
//  повноекранні сторінки. Показується завжди лише одна.
//  Перемикання йде через адресу (#menu, #game, ...), тому кнопка
//  "Назад" на телефоні працює як належить.
//  Кожна сторінка в HTML це <section data-screen="назва">.
// ============================================================

class Screens {
	selectors = {
		screen: "[data-screen]",
		back: "[data-js-back]",
	}

	constructor(defaultName = "menu") {
		this.defaultName = defaultName
		this.currentName = null
		this.listeners = new Set()
		this.elements = new Map()

		document.querySelectorAll(this.selectors.screen).forEach((element) => {
			this.elements.set(element.dataset.screen, element)
		})

		document.querySelectorAll(this.selectors.back).forEach((button) => {
			button.addEventListener("click", () => this.show(this.defaultName))
		})

		window.addEventListener("hashchange", () => this.render())

		// При вході в гру завжди починаємо з головного меню
		history.replaceState(null, "", `#${defaultName}`)
		this.render()
	}

	get current() {
		return this.currentName
	}

	// Підписка на зміну сторінки: callback(назва)
	onChange(callback) {
		this.listeners.add(callback)
	}

	show(name) {
		const target = this.elements.has(name) ? name : this.defaultName

		if (location.hash === `#${target}`) {
			this.render()
			return
		}
		location.hash = target
	}

	render() {
		const requested = location.hash.slice(1)
		const target = this.elements.has(requested) ? requested : this.defaultName

		this.elements.forEach((element, name) => {
			element.hidden = name !== target
		})

		if (target !== this.currentName) {
			this.currentName = target
			this.listeners.forEach((callback) => callback(target))
		}
	}
}
