// ============================================================
//  НАЛАШТУВАННЯ FIREBASE (проєкт js25-52181)
//  Якщо очистити поля, гра працюватиме без онлайн-функцій
//  (акаунти й таблиця лідерів вимкнені, все інше працює, у тому числі офлайн).
//
//  Ці значення у веб-застосунку не є секретом: їх бачить кожен, хто відкриє
//  сайт. Дані захищають правила Firestore (firestore.rules), а не ключ.
//  Покрокова інструкція: README_FIREBASE.md
// ============================================================

// Онлайн-функції (акаунти і таблиця лідерів).
// false: вимкнено, у меню нема кнопок акаунта й лідерів, Firebase не вантажиться.
// true: увімкнено (спершу виконайте кроки з README_FIREBASE.md).
window.ONLINE_ENABLED = false

window.FIREBASE_CONFIG = {
	apiKey: "AIzaSyBAtxUHSyMNjzHJLzpC-T_3sdgDVo5T6qI",
	authDomain: "js25-52181.firebaseapp.com",
	projectId: "js25-52181",
	storageBucket: "js25-52181.appspot.com",
	messagingSenderId: "948851257740",
	appId: "1:948851257740:web:c1310e73adae048235e6a9",
	measurementId: "G-K77YQN0D58",
}
