// ============================================================
//  СТОРІНКА "АКАУНТ"
//  Гість: вхід і реєстрація по електронній пошті.
//  Увійшов: профіль, зміна ніка і аватарки (своє фото або готові).
//  Офлайн: форми входу недоступні, але якщо ви вже увійшли раніше,
//  профіль показується з пам'яті пристрою (редагування лише онлайн).
// ============================================================

class AccountScreen {
	selectors = {
		notice: "[data-js-acc-notice]",
		guest: "[data-js-acc-guest]",
		profile: "[data-js-acc-profile]",
		tab: "[data-js-acc-tab]",
		form: "[data-js-acc-form]",
		nickField: "[data-js-acc-nick-field]",
		nick: "[data-js-acc-nick]",
		email: "[data-js-acc-email]",
		password: "[data-js-acc-password]",
		error: "[data-js-acc-error]",
		submit: "[data-js-acc-submit]",
		reset: "[data-js-acc-reset]",
		avatar: "[data-js-acc-avatar]",
		nickText: "[data-js-acc-nick-text]",
		emailText: "[data-js-acc-email-text]",
		best: "[data-js-acc-best]",
		sync: "[data-js-acc-sync]",
		presets: "[data-js-acc-presets]",
		file: "[data-js-acc-file]",
		nickEdit: "[data-js-acc-nick-edit]",
		nickSave: "[data-js-acc-nick-save]",
		editMessage: "[data-js-acc-edit-message]",
		logout: "[data-js-acc-logout]",
		editControls: "[data-js-acc-edit]",
	}

	// options: { screens, online, game }
	constructor({ screens, online, game }) {
		this.screens = screens
		this.online = online
		this.game = game
		this.mode = "login" // login | register
		this.isWorking = false

		const find = (selector) => document.querySelector(selector)
		this.noticeElement = find(this.selectors.notice)
		this.guestElement = find(this.selectors.guest)
		this.profileElement = find(this.selectors.profile)
		this.tabs = document.querySelectorAll(this.selectors.tab)
		this.formElement = find(this.selectors.form)
		this.nickField = find(this.selectors.nickField)
		this.nickInput = find(this.selectors.nick)
		this.emailInput = find(this.selectors.email)
		this.passwordInput = find(this.selectors.password)
		this.errorElement = find(this.selectors.error)
		this.submitButton = find(this.selectors.submit)
		this.resetButton = find(this.selectors.reset)
		this.avatarElement = find(this.selectors.avatar)
		this.nickTextElement = find(this.selectors.nickText)
		this.emailTextElement = find(this.selectors.emailText)
		this.bestElement = find(this.selectors.best)
		this.syncElement = find(this.selectors.sync)
		this.presetsElement = find(this.selectors.presets)
		this.fileInput = find(this.selectors.file)
		this.nickEditInput = find(this.selectors.nickEdit)
		this.nickSaveButton = find(this.selectors.nickSave)
		this.editMessageElement = find(this.selectors.editMessage)
		this.logoutButton = find(this.selectors.logout)

		this.buildPresets()
		this.bindEvents()
		this.render()
	}

	bindEvents() {
		this.tabs.forEach((tab) => {
			tab.addEventListener("click", () => this.setMode(tab.dataset.jsAccTab))
		})
		this.formElement.addEventListener("submit", (event) => {
			event.preventDefault()
			this.submit()
		})
		this.resetButton.addEventListener("click", () => this.resetPassword())
		this.nickSaveButton.addEventListener("click", () => this.saveNick())
		this.fileInput.addEventListener("change", () => this.uploadAvatar())
		this.logoutButton.addEventListener("click", () => this.logout())

		this.online.onChange(() => this.render())
		this.screens.onChange((name) => name === "account" && this.render())
		window.addEventListener("online", () => this.render())
		window.addEventListener("offline", () => this.render())
	}

	// ---------- Показ потрібного вигляду ----------

	showNotice(text) {
		this.noticeElement.textContent = text
		this.noticeElement.hidden = !text
	}

	render() {
		const { online } = this
		this.guestElement.hidden = true
		this.profileElement.hidden = true
		this.showNotice("")

		if (!online.isConfigured) {
			this.showNotice(
				"Онлайн-акаунти не налаштовані. Щоб увімкнути їх, заповніть firebase-config.js (див. README_FIREBASE.md). Гра працює і без них."
			)
			return
		}

		if (online.isSignedIn) {
			this.mode = "login" // після виходу форма знову відкриється на вході
			this.errorElement.hidden = true
			this.renderProfile()
			return
		}

		if (!online.isOnline) {
			this.showNotice("Для входу й реєстрації потрібен інтернет. Форми запрацюють, коли з'явиться з'єднання.")
			return
		}
		if (online.sdkState === "failed") {
			this.showNotice("Не вдалося підключитись до Firebase. Перевірте інтернет і відкрийте сторінку ще раз.")
			return
		}

		this.guestElement.hidden = false
		this.applyMode()
		this.submitButton.disabled = this.isWorking
	}

	setMode(mode) {
		this.mode = mode
		this.errorElement.hidden = true
		this.applyMode()
	}

	applyMode() {
		const isRegister = this.mode === "register"

		this.tabs.forEach((tab) => {
			tab.classList.toggle("tab_active", tab.dataset.jsAccTab === this.mode)
		})
		this.nickField.hidden = !isRegister
		this.resetButton.hidden = isRegister
		this.submitButton.textContent = isRegister ? "Зареєструватись" : "Увійти"
		this.passwordInput.autocomplete = isRegister ? "new-password" : "current-password"
	}

	showError(text) {
		this.errorElement.textContent = text
		this.errorElement.hidden = !text
		this.errorElement.classList.remove("form_ok")
	}

	showOk(text) {
		this.errorElement.textContent = text
		this.errorElement.hidden = false
		this.errorElement.classList.add("form_ok")
	}

	// ---------- Вхід, реєстрація ----------

	async submit() {
		if (this.isWorking) return
		this.isWorking = true
		this.submitButton.disabled = true
		this.showError("")

		const values = {
			email: this.emailInput.value,
			password: this.passwordInput.value,
			nick: this.nickInput.value,
		}

		try {
			if (this.mode === "register") {
				await this.online.register(values)
			} else {
				await this.online.login(values)
			}
			this.passwordInput.value = ""
		} catch (error) {
			this.showError(error.message)
		} finally {
			this.isWorking = false
			this.submitButton.disabled = false
			this.render()
		}
	}

	async resetPassword() {
		this.showError("")
		try {
			await this.online.resetPassword(this.emailInput.value)
			this.showOk("Лист для скидання пароля надіслано. Перевірте пошту.")
		} catch (error) {
			this.showError(error.message)
		}
	}

	async logout() {
		if (!window.confirm("Вийти з акаунта? Ваш рекорд на цьому пристрої збережеться.")) return
		await this.online.logout()
	}

	// ---------- Профіль ----------

	renderProfile() {
		const { profile } = this.online
		const canEdit = this.online.isOnline && this.online.sdkState === "ready"

		this.profileElement.hidden = false
		renderAvatar(this.avatarElement, profile.avatar, profile.nick)
		this.nickTextElement.textContent = profile.nick
		this.emailTextElement.textContent = profile.email
		this.bestElement.textContent = this.game.best.toLocaleString("uk-UA")
		this.syncElement.textContent = this.getSyncText()

		if (document.activeElement !== this.nickEditInput) {
			this.nickEditInput.value = profile.nick
		}
		this.markPresets(profile.avatar)

		document.querySelectorAll(this.selectors.editControls).forEach((control) => {
			control.disabled = !canEdit
			control.classList.toggle("is_disabled", !canEdit)
		})

		if (!canEdit) {
			this.showNotice(
				this.online.isOnline
					? "Підключення до Firebase… Редагування профілю з'явиться за мить."
					: "Ви офлайн: дані акаунта доступні, а редагування профілю запрацює, коли з'явиться інтернет."
			)
		}
	}

	getSyncText() {
		if (!this.online.isOnline) {
			return this.online.hasPendingSync ? "Рекорд піде в таблицю, коли з'явиться інтернет" : "Рекорд синхронізовано"
		}
		return this.online.hasPendingSync ? "Синхронізація рекорду…" : "Рекорд синхронізовано"
	}

	buildPresets() {
		AVATAR_PRESETS.forEach((preset, index) => {
			const button = document.createElement("button")
			button.type = "button"
			button.className = "preset_button"
			button.dataset.value = `preset:${index}`
			button.setAttribute("data-js-acc-edit", "")
			button.setAttribute("aria-label", `Аватарка ${index + 1}`)
			renderAvatar(button, `preset:${index}`)
			button.addEventListener("click", () => this.changeProfile({ avatar: button.dataset.value }))
			this.presetsElement.appendChild(button)
		})
	}

	markPresets(current) {
		this.presetsElement.querySelectorAll(".preset_button").forEach((button) => {
			button.classList.toggle("preset_active", button.dataset.value === current)
		})
	}

	showEditMessage(text, isError = false) {
		this.editMessageElement.textContent = text
		this.editMessageElement.hidden = !text
		this.editMessageElement.classList.toggle("form_ok", !isError)
	}

	// Спільна функція збереження змін ніка чи аватарки
	async changeProfile(changes) {
		if (this.isWorking) return
		this.isWorking = true
		this.showEditMessage("Збереження…")

		try {
			await this.online.updateProfile(changes)
			this.showEditMessage("Збережено")
		} catch (error) {
			this.showEditMessage(error.message, true)
		} finally {
			this.isWorking = false
			this.render()
		}
	}

	saveNick() {
		return this.changeProfile({ nick: this.nickEditInput.value })
	}

	async uploadAvatar() {
		const file = this.fileInput.files?.[0]
		this.fileInput.value = "" // щоб можна було обрати той самий файл ще раз
		if (!file) return

		try {
			this.showEditMessage("Обробка фото…")
			const avatar = await resizeImageFile(file)
			await this.changeProfile({ avatar })
		} catch (error) {
			this.showEditMessage(error.message, true)
		}
	}
}
