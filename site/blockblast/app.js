// ============================================================
//  ТОЧКА ВХОДУ: збирає всі частини застосунку разом
// ============================================================

;(() => {
	const onlineEnabled = window.ONLINE_ENABLED === true

	// Онлайн вимкнено: цих сторінок у застосунку просто нема
	if (!onlineEnabled) {
		document
			.querySelectorAll("[data-screen=account], [data-screen=leaderboard]")
			.forEach((element) => element.remove())
	}

	const screens = new Screens("menu")

	const online = new Online({
		config: window.FIREBASE_CONFIG,
		getBest: () => game.best,
		setBest: (value) => game.applyBest(value),
	})

	const game = new Game({
		isActive: () => screens.current === "game",
		onBestChange: () => online.scheduleSync(),
		onGameOver: () => online.syncBest(),
	})

	new Menu({ screens, online, game, onlineEnabled })

	if (onlineEnabled) {
		new AccountScreen({ screens, online, game })
		new LeaderboardScreen({ screens, online, game })
	}

	// Для налагодження з консолі браузера
	window.blockBlast = { screens, online, game }
})()
