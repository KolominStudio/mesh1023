const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');
const TEMP_DB_FILE = path.join(__dirname, 'db.json.tmp');

app.use(cors());
// Увеличен лимит для Base64 файлов (аватары, ДЗ)
app.use(express.json({ limit: '10mb' }));

// --- IN-MEMORY БАЗА ДАННЫХ (Защита от Race Condition) ---
let db = null;

function saveToDisk() {
    try {
        fs.writeFileSync(TEMP_DB_FILE, JSON.stringify(db));
        fs.renameSync(TEMP_DB_FILE, DB_FILE);
    } catch (e) {
        fs.appendFileSync(path.join(__dirname, 'error.log'), new Date().toISOString() + ' Err: ' + e.message + '\n');
    }
}

function getEmptyDB() {
    const defaultUsers = [{ login: 'Tim', password: '123456', name: 'Тим', role: 'teacher', avatar: '', theme: 'light' }];
    for (let i = 1; i <= 30; i++) {
        defaultUsers.push({ login: `student${i}`, password: `pass${i}`, name: `Ученик ${i}`, role: 'student', avatar: '', theme: 'light' });
    }
    return { 
        users: defaultUsers, 
        grades: {}, 
        homeworks: {}, 
        tests: {},     
        customSchedule: {}, 
        customColumns: [], 
        classes: ["4-А", "5-Б", "7-А"], 
        subjects: ["Математика", "Русский язык", "Литература", "Окружающий мир"]
    };
}

function initDB() {
    if (fs.existsSync(DB_FILE)) {
        try {
            db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
        } catch(e) {
            console.error('Ошибка чтения db.json, создаем пустую', e);
            db = getEmptyDB();
        }
    } else {
        db = getEmptyDB();
    }
    
    // Валидация полей (на случай повреждения или старых версий)
    if (!db.users) db.users = [];
    if (!db.grades) db.grades = {};
    if (!db.homeworks) db.homeworks = {};
    if (!db.tests) db.tests = {};
    if (!db.customSchedule) db.customSchedule = {};
    if (!db.customColumns) db.customColumns = [];
    if (!db.classes) db.classes = ["4-А", "5-Б", "7-А"];
    if (!db.subjects) db.subjects = ["Математика", "Русский язык", "Литература", "Окружающий мир"];
    
    saveToDisk();
}

initDB();

// --- БЕЗОПАСНАЯ РАЗДАЧА ФАЙЛОВ ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.js', (req, res) => res.sendFile(path.join(__dirname, 'index.js')));

// Блокируем скачивание базы данных и исходников
app.use((req, res, next) => {
    if (req.url.indexOf('.json') !== -1 || req.url.indexOf('server.js') !== -1 || req.url.indexOf('package.json') !== -1) {
        return res.status(403).send('Access Denied');
    }
    next();
});

// --- ВАЛИДАЦИЯ ---
function isValidString(str, maxLen = 100) {
    return typeof str === 'string' && str.length > 0 && str.length <= maxLen;
}
function isValidLogin(str) {
    return typeof str === 'string' && /^[a-zA-Z0-9_]+$/.test(str) && str.length <= 30;
}

// --- API: АВТОРИЗАЦИЯ ---
app.post('/api/login', (req, res) => {
    if (!isValidLogin(req.body.login) || typeof req.body.password !== 'string') return res.status(400).json({ success: false });
    const user = db.users.find(u => u.login === req.body.login && u.password === req.body.password);
    if (user) res.json({ success: true, user });
    else res.status(401).json({ success: false, message: 'Неверный логин или пароль' });
});

// --- API: ПРОФИЛЬ ---
app.post('/api/profile', (req, res) => {
    if (!isValidLogin(req.body.login) || !isValidString(req.body.newName)) return res.status(400).json({ success: false, message: 'Некорректные данные' });
    const idx = db.users.findIndex(u => u.login === req.body.login);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Пользователь не найден' });
    
    const user = db.users[idx];
    
    // Проверка текущего пароля при смене
    if (req.body.newPassword && typeof req.body.newPassword === 'string' && req.body.newPassword.length > 0) {
        if (req.body.currentPassword !== user.password) return res.status(403).json({ success: false, message: 'Неверный текущий пароль' });
        user.password = req.body.newPassword;
    }
    
    user.name = req.body.newName;
    
    // Валидация аватара
    if (req.body.newAvatar !== undefined) {
        const av = req.body.newAvatar;
        if (!av || av.indexOf('data:image/jpeg') === 0 || av.indexOf('data:image/png') === 0 || av.indexOf('data:image/webp') === 0 || av.indexOf('http') === 0) {
            user.avatar = av;
        }
    }
    
    if (req.body.newTheme && ['dark', 'light'].includes(req.body.newTheme)) {
        user.theme = req.body.newTheme;
    }
    
    saveToDisk();
    res.json({ success: true, user });
});

// --- API: ПОЛЬЗОВАТЕЛИ ---
app.get('/api/users', (req, res) => res.json(db.users));

app.post('/api/users', (req, res) => {
    if (!isValidLogin(req.body.login) || !isValidString(req.body.name) || typeof req.body.password !== 'string') return res.status(400).json({ success: false });
    if (db.users.find(u => u.login === req.body.login)) return res.status(400).json({ success: false, message: 'Логин занят' });
    
    db.users.push({ 
        login: req.body.login, 
        password: req.body.password, 
        name: req.body.name, 
        role: req.body.role, 
        avatar: '', 
        theme: 'light' 
    }); 
    saveToDisk();
    res.json({ success: true });
});

app.delete('/api/users/:login', (req, res) => {
    if (!isValidLogin(req.params.login)) return res.status(400).json({ success: false });
    const login = req.params.login;
    db.users = db.users.filter(u => u.login !== login);
    if (db.grades && db.grades[login]) delete db.grades[login];
    saveToDisk();
    res.json({ success: true });
});

// --- API: КЛАССЫ ---
app.get('/api/classes', (req, res) => res.json(db.classes || []));

app.post('/api/classes', (req, res) => {
    if (!isValidString(req.body.className, 20)) return res.status(400).json({ success: false });
    if (!db.classes.includes(req.body.className)) { 
        db.classes.push(req.body.className); 
        saveToDisk(); 
    } 
    res.json({ success: true });
});

app.delete('/api/classes/:className', (req, res) => {
    const className = req.params.className;
    db.classes = db.classes.filter(c => c !== className);
    // Удаляем уроки этого класса
    for (let date in db.customSchedule) {
        db.customSchedule[date] = db.customSchedule[date].filter(l => l.classId !== className);
        if (db.customSchedule[date].length === 0) delete db.customSchedule[date];
    }
    saveToDisk(); 
    res.json({ success: true });
});

// --- API: ПРЕДМЕТЫ ---
app.get('/api/subjects', (req, res) => res.json(db.subjects || []));

app.post('/api/subjects', (req, res) => {
    if (!isValidString(req.body.subject, 50)) return res.status(400).json({ success: false });
    if (!db.subjects.includes(req.body.subject)) { 
        db.subjects.push(req.body.subject); 
        saveToDisk(); 
    } 
    res.json({ success: true });
});

// --- API: КАСТОМНЫЕ СТОЛБЦЫ ---
app.post('/api/custom-column', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false });
    if (!isValidString(req.body.date, 10)) return res.status(400).json({ success: false });
    
    if (!db.customColumns) db.customColumns = [];
    if (!db.customColumns.includes(req.body.date)) { 
        db.customColumns.push(req.body.date); 
        saveToDisk(); 
    }
    res.json({ success: true });
});

// --- API: ПОЛУЧЕНИЕ ВСЕХ ДАННЫХ ---
app.get('/api/data', (req, res) => {
    res.json({ 
        grades: db.grades || {}, 
        homeworks: db.homeworks || {}, 
        tests: db.tests || {}, 
        customSchedule: db.customSchedule || {}, 
        subjects: db.subjects || [], 
        customColumns: db.customColumns || [] 
    });
});

// --- API: ОЦЕНКИ (С ПОДДЕРЖКОЙ РЕДАКТИРОВАНИЯ) ---
app.post('/api/grade', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false, message: 'Только учитель может ставить оценки' });
    if (!isValidLogin(req.body.studentLogin) || !isValidString(req.body.date, 10)) return res.status(400).json({ success: false });
    
    const { studentLogin, date, gradeData, updateIndex } = req.body;
    if (!db.grades[studentLogin]) db.grades[studentLogin] = {};
    
    if (gradeData === null) { 
        // Удаление
        if (updateIndex !== undefined && updateIndex !== -1 && db.grades[studentLogin][date]) {
            db.grades[studentLogin][date].splice(updateIndex, 1);
            if (db.grades[studentLogin][date].length === 0) delete db.grades[studentLogin][date];
        } else {
            delete db.grades[studentLogin][date]; 
        }
    } else {
        // Добавление или обновление
        if (!Array.isArray(db.grades[studentLogin][date])) db.grades[studentLogin][date] = [];
        
        if (updateIndex !== undefined && updateIndex !== -1 && db.grades[studentLogin][date][updateIndex]) {
            db.grades[studentLogin][date][updateIndex] = gradeData;
        } else {
            db.grades[studentLogin][date].push(gradeData);
        }
    }
    saveToDisk(); 
    res.json({ success: true });
});

app.delete('/api/grade/:studentLogin/:date/:index', (req, res) => {
    const { studentLogin, date, index } = req.params;
    if (db.grades[studentLogin] && db.grades[studentLogin][date]) {
        db.grades[studentLogin][date].splice(parseInt(index), 1);
        if (db.grades[studentLogin][date].length === 0) delete db.grades[studentLogin][date];
        saveToDisk();
    }
    res.json({ success: true });
});

// --- API: ДОМАШНЕЕ ЗАДАНИЕ ---
app.post('/api/homework', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false, message: 'Только учитель может задавать ДЗ' });
    if (!isValidString(req.body.date, 10) || typeof req.body.text !== 'string' || req.body.text.length > 5000) return res.status(400).json({ success: false });
    
    if (!db.homeworks[req.body.date]) db.homeworks[req.body.date] = {};
    db.homeworks[req.body.date][req.body.subject] = { text: req.body.text, files: req.body.files || [] };
    saveToDisk(); 
    res.json({ success: true });
});

// --- API: КОНТРОЛЬНАЯ РАБОТА ---
app.post('/api/test', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false, message: 'Только учитель может назначать К/Р' });
    if (!isValidString(req.body.date, 10) || typeof req.body.text !== 'string' || req.body.text.length > 1000) return res.status(400).json({ success: false });
    
    if (!db.tests[req.body.date]) db.tests[req.body.date] = {};
    db.tests[req.body.date][req.body.subject] = req.body.text;
    saveToDisk(); 
    res.json({ success: true });
});

// --- API: РАСПИСАНИЕ ---
app.post('/api/schedule', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false, message: 'Только учитель может менять расписание' });
    const { date, lesson } = req.body;
    if (!isValidString(date, 10) || !lesson || !isValidString(lesson.time, 20) || !isValidString(lesson.subject, 100)) return res.status(400).json({ success: false });

    if (!db.customSchedule[date]) db.customSchedule[date] = [];
    db.customSchedule[date].push(lesson);
    saveToDisk(); 
    res.json({ success: true });
});

app.delete('/api/schedule/:date/:index', (req, res) => {
    if (req.query.role !== 'teacher') return res.status(403).json({ success: false, message: 'Только учитель' });
    if (db.customSchedule[req.params.date]) {
        db.customSchedule[req.params.date].splice(parseInt(req.params.index), 1);
        if (db.customSchedule[req.params.date].length === 0) delete db.customSchedule[req.params.date];
        saveToDisk();
    }
    res.json({ success: true });
});

// --- ЗАПУСК СЕРВЕРА ---
app.listen(PORT, () => {
    console.log(`Сервер МЭШ запущен на порту ${PORT}`);
    console.log(`Откройте в браузере: http://localhost:${PORT}`);
});
