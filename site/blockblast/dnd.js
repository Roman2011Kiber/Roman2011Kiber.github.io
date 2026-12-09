// ============================================================
//  DRAG AND DROP через Pointer Events (миша, дотик і перо разом)
//  Клас нічого не знає про правила гри. Він лише рахує, над якою
//  клітинкою поля знаходиться фігура, і повідомляє про це через callback.
// ============================================================

class DragAndDrop {
	selectors = {
		root: "[data-js-piece]",
	}

	stateClasses = {
		isDragging: "is_dragging",
		ghost: "drag_ghost",
	}

	initialState = {
		isDragging: false,
		pointerId: null,
		sourceElement: null,
		ghostElement: null,
		piece: null,
		index: null,
		ghostWidth: 0,
		ghostHeight: 0,
		lift: 0,
		origin: null, // координати лівого верхнього кута поля
		step: 0,      // відстань між початками сусідніх клітинок
		row: null,
		col: null,
	}

	// options: { board, getPiece(index), canStart(), onHover(piece,row,col), onDrop(piece,row,col,index), onEnd() }
	constructor(options) {
		this.options = options
		this.state = { ...this.initialState }
		this.bindEvents()
	}

	resetState() {
		this.state = { ...this.initialState }
	}

	// Вимірюємо поле: розмір клітинки та крок сітки
	measureBoard() {
		const { cells, root } = this.options.board
		const first = cells[0].getBoundingClientRect()
		const second = cells[1].getBoundingClientRect()
		const gap = parseFloat(getComputedStyle(root).columnGap) || 0

		return {
			cellSize: first.width,
			gap,
			step: second.left - first.left,
			origin: { x: first.left, y: first.top },
		}
	}

	createGhost(piece, cellSize, gap) {
		const ghost = createPieceElement(piece)
		ghost.classList.add(this.stateClasses.ghost)
		ghost.style.setProperty("--cell", `${cellSize}px`)
		ghost.style.setProperty("--gap", `${gap}px`)
		document.body.appendChild(ghost)
		return ghost
	}

	onPointerDown(event) {
		if (this.state.isDragging) {
			return
		}
		if (event.pointerType === "mouse" && event.button !== 0) {
			return
		}

		const source = event.target.closest(this.selectors.root)
		if (!source || !this.options.canStart()) {
			return
		}

		const index = Number(source.dataset.index)
		const piece = this.options.getPiece(index)
		if (!piece) {
			return
		}

		event.preventDefault()

		const { cellSize, gap, step, origin } = this.measureBoard()
		const ghost = this.createGhost(piece, cellSize, gap)
		const ghostRect = ghost.getBoundingClientRect()

		source.classList.add(this.stateClasses.isDragging)
		source.setPointerCapture?.(event.pointerId)

		this.state = {
			...this.initialState,
			isDragging: true,
			pointerId: event.pointerId,
			sourceElement: source,
			ghostElement: ghost,
			piece,
			index,
			ghostWidth: ghostRect.width,
			ghostHeight: ghostRect.height,
			// На телефоні піднімаємо фігуру над пальцем, щоб її було видно
			lift: event.pointerType === "touch" ? step * 2 : step * 0.4,
			origin,
			step,
		}

		this.moveGhost(event)
	}

	moveGhost(event) {
		const { ghostElement, ghostWidth, ghostHeight, lift, origin, step, piece } = this.state

		const x = event.clientX - ghostWidth / 2
		const y = event.clientY - ghostHeight / 2 - lift

		ghostElement.style.transform = `translate3d(${x}px, ${y}px, 0)`

		const col = Math.round((x - origin.x) / step)
		const row = Math.round((y - origin.y) / step)

		this.state.row = row
		this.state.col = col
		this.options.onHover(piece, row, col)
	}

	onPointerMove(event) {
		if (!this.state.isDragging || event.pointerId !== this.state.pointerId) {
			return
		}
		this.moveGhost(event)
	}

	onPointerUp(event) {
		if (!this.state.isDragging || event.pointerId !== this.state.pointerId) {
			return
		}

		const { piece, row, col, index } = this.state
		this.options.onDrop(piece, row, col, index)
		this.finish()
	}

	onPointerCancel(event) {
		if (!this.state.isDragging || event.pointerId !== this.state.pointerId) {
			return
		}
		this.finish()
	}

	finish() {
		const { sourceElement, ghostElement, pointerId } = this.state

		ghostElement.remove()
		sourceElement.classList.remove(this.stateClasses.isDragging)
		try {
			sourceElement.releasePointerCapture?.(pointerId)
		} catch {
			// елемент уже міг зникнути з DOM, це нормально
		}

		this.options.onEnd()
		this.resetState()
	}

	bindEvents() {
		document.addEventListener("pointerdown", (event) => this.onPointerDown(event))
		document.addEventListener("pointermove", (event) => this.onPointerMove(event))
		document.addEventListener("pointerup", (event) => this.onPointerUp(event))
		document.addEventListener("pointercancel", (event) => this.onPointerCancel(event))
	}
}
