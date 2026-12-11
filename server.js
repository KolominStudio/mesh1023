const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');
const TEMP_DB_FILE = path.join(__dirname, 'db.json.tmp');
const BACKUP_FILE = path.join(__dirname, 'db.json.backup');
const LOG_FILE = path.join(__dirname, 'error.log');
const LOCK_FILE = path.join(__dirname, '.server.lock');

app.use(cors());
app.use(express.json({ limit: '10mb' }));

function log(msg) {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch(e) {}
}

// --- ЗАЩИТА ОТ ДВОЙНОГО ЗАПУСКА ---
function checkSingleInstance() {
    if (fs.existsSync(LOCK_FILE)) {
        try {
            const pid = parseInt(fs.readFileSync(LOCK_FILE, 'utf8'));
            try {
                process.kill(pid, 0);
                console.error(`\n!!! Сервер уже запущен (PID ${pid}) !!!`);
                console.error(`Удалите файл ${LOCK_FILE} если это ошибка.\n`);
                process.exit(1);
            } catch(e) {
                fs.unlinkSync(LOCK_FILE);
            }
        } catch(e) { try { fs.unlinkSync(LOCK_FILE); } catch(_) {} }
    }
    fs.writeFileSync(LOCK_FILE, String(process.pid));
    process.on('exit', () => { try { fs.unlinkSync(LOCK_FILE); } catch(e){} });
    process.on('SIGINT', () => { try { fs.unlinkSync(LOCK_FILE); } catch(e){} process.exit(0); });
    process.on('SIGTERM', () => { try { fs.unlinkSync(LOCK_FILE); } catch(e){} process.exit(0); });
}
checkSingleInstance();

// --- IN-MEMORY БАЗА ---
let db = null;

function saveToDisk() {
    const data = JSON.stringify(db);
    try {
        fs.writeFileSync(DB_FILE, data);
        return true;
    } catch (e) {
        try {
            fs.writeFileSync(TEMP_DB_FILE, data);
            fs.renameSync(TEMP_DB_FILE, DB_FILE);
            return true;
        } catch (e2) {
            try {
                fs.writeFileSync(BACKUP_FILE, data);
                log(`⚠ Сохранено в BACKUP. Основной файл недоступен!`);
                return true;
            } catch (e3) {
                log(`✗✗ КРИТИЧНО: не удалось сохранить БД: ${e3.message}`);
                return false;
            }
        }
    }
}

function getEmptyDB() {
    const users = [{ login: 'Tim', password: '123456', name: 'Тим', role: 'teacher', avatar: '', theme: 'light' }];
    for (let i = 1; i <= 30; i++) users.push({ login: `student${i}`, password: `pass${i}`, name: `Ученик ${i}`, role: 'student', avatar: '', theme: 'light' });
    return { users, grades: {}, homeworks: {}, tests: {}, customSchedule: {}, customColumns: [], classes: ["4-А", "5-Б", "7-А"], subjects: ["Математика", "Русский язык", "Литература", "Окружающий мир"] };
}

function initDB() {
    const candidates = [DB_FILE, BACKUP_FILE].filter(f => fs.existsSync(f));
    let loaded = false;
    candidates.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    for (const f of candidates) {
        try { db = JSON.parse(fs.readFileSync(f, 'utf8')); loaded = true; break; }
        catch(e) { log(`✗ Не удалось прочитать ${f}: ${e.message}`); }
    }
    if (!loaded) db = getEmptyDB();
    if (!Array.isArray(db.users)) db.users = [];
    if (!db.grades || typeof db.grades !== 'object') db.grades = {};
    if (!db.homeworks || typeof db.homeworks !== 'object') db.homeworks = {};
    if (!db.tests || typeof db.tests !== 'object') db.tests = {};
    if (!db.customSchedule || typeof db.customSchedule !== 'object') db.customSchedule = {};
    if (!Array.isArray(db.customColumns)) db.customColumns = [];
    if (!Array.isArray(db.classes)) db.classes = ["4-А", "5-Б", "7-А"];
    if (!Array.isArray(db.subjects)) db.subjects = ["Математика", "Русский язык", "Литература", "Окружающий мир"];
    saveToDisk();
}
initDB();

// --- ANTI-CACHE ---
app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    next();
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.js', (req, res) => res.sendFile(path.join(__dirname, 'index.js')));
app.use((req, res, next) => {
    if (req.url.indexOf('.json') !== -1 || req.url.indexOf('server.js') !== -1 || req.url.indexOf('package.json') !== -1) return res.status(403).send('Access Denied');
    next();
});

// --- HEALTH CHECK ---
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        pid: process.pid,
        usersCount: db.users.length,
        customColumnsCount: db.customColumns.length,
        customColumnsList: db.customColumns,
        testsCount: Object.keys(db.tests).length,
        testsList: Object.keys(db.tests),
        dbSize: fs.existsSync(DB_FILE) ? fs.statSync(DB_FILE).size : 0
    });
});

// --- ВАЛИДАЦИЯ ---
function isValidString(str, maxLen = 100) { return typeof str === 'string' && str.length > 0 && str.length <= maxLen; }
function isValidLogin(str) { return typeof str === 'string' && /^[a-zA-Z0-9_]+$/.test(str) && str.length <= 30; }

// --- API ---
app.post('/api/login', (req, res) => {
    if (!isValidLogin(req.body.login) || typeof req.body.password !== 'string') return res.status(400).json({ success: false });
    const user = db.users.find(u => u.login === req.body.login && u.password === req.body.password);
    if (user) res.json({ success: true, user });
    else res.status(401).json({ success: false, message: 'Неверный логин или пароль' });
});

app.post('/api/profile', (req, res) => {
    if (!isValidLogin(req.body.login) || !isValidString(req.body.newName)) return res.status(400).json({ success: false });
    const idx = db.users.findIndex(u => u.login === req.body.login);
    if (idx === -1) return res.status(404).json({ success: false });
    const user = db.users[idx];
    if (req.body.newPassword && req.body.newPassword.length > 0) {
        if (req.body.currentPassword !== user.password) return res.status(403).json({ success: false, message: 'Неверный текущий пароль' });
        user.password = req.body.newPassword;
    }
    user.name = req.body.newName;
    if (req.body.newAvatar !== undefined) {
        const av = req.body.newAvatar;
        if (!av || av.indexOf('data:image/') === 0 || av.indexOf('http') === 0) user.avatar = av;
    }
    if (req.body.newTheme && ['dark', 'light'].includes(req.body.newTheme)) user.theme = req.body.newTheme;
    saveToDisk();
    res.json({ success: true, user });
});

app.get('/api/users', (req, res) => res.json(db.users));
app.post('/api/users', (req, res) => {
    if (!isValidLogin(req.body.login) || !isValidString(req.body.name) || typeof req.body.password !== 'string') return res.status(400).json({ success: false });
    if (db.users.find(u => u.login === req.body.login)) return res.status(400).json({ success: false, message: 'Логин занят' });
    db.users.push({ login: req.body.login, password: req.body.password, name: req.body.name, role: req.body.role, avatar: '', theme: 'light' });
    if (!saveToDisk()) return res.status(500).json({ success: false, message: 'Ошибка записи на диск' });
    res.json({ success: true });
});
app.delete('/api/users/:login', (req, res) => {
    if (!isValidLogin(req.params.login)) return res.status(400).json({ success: false });
    db.users = db.users.filter(u => u.login !== req.params.login);
    if (db.grades[req.params.login]) delete db.grades[req.params.login];
    saveToDisk();
    res.json({ success: true });
});

app.get('/api/classes', (req, res) => res.json(db.classes));
app.post('/api/classes', (req, res) => {
    if (!isValidString(req.body.className, 20)) return res.status(400).json({ success: false });
    if (!db.classes.includes(req.body.className)) { db.classes.push(req.body.className); saveToDisk(); }
    res.json({ success: true });
});
app.delete('/api/classes/:className', (req, res) => {
    db.classes = db.classes.filter(c => c !== req.params.className);
    for (let d in db.customSchedule) {
        db.customSchedule[d] = db.customSchedule[d].filter(l => l.classId !== req.params.className);
        if (db.customSchedule[d].length === 0) delete db.customSchedule[d];
    }
    saveToDisk();
    res.json({ success: true });
});

app.get('/api/subjects', (req, res) => res.json(db.subjects));
app.post('/api/subjects', (req, res) => {
    if (!isValidString(req.body.subject, 50)) return res.status(400).json({ success: false });
    if (!db.subjects.includes(req.body.subject)) { db.subjects.push(req.body.subject); saveToDisk(); }
    res.json({ success: true });
});

app.post('/api/custom-column', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false, message: 'Только учитель' });
    if (!isValidString(req.body.date, 10)) return res.status(400).json({ success: false, message: 'Неверный формат даты' });
    const date = req.body.date;
    if (!db.customColumns.includes(date)) { db.customColumns.push(date); }
    if (!saveToDisk()) return res.status(500).json({ success: false, message: 'Ошибка записи на диск' });
    log(`Добавлен столбец ${date}. Всего: ${db.customColumns.length}. Список: ${JSON.stringify(db.customColumns)}`);
    res.json({ success: true, count: db.customColumns.length, customColumns: db.customColumns });
});

app.get('/api/data', (req, res) => {
    res.json({ grades: db.grades, homeworks: db.homeworks, tests: db.tests, customSchedule: db.customSchedule, subjects: db.subjects, customColumns: db.customColumns });
});

app.post('/api/grade', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false });
    if (!isValidLogin(req.body.studentLogin) || !isValidString(req.body.date, 10)) return res.status(400).json({ success: false });
    const { studentLogin, date, gradeData, updateIndex } = req.body;
    if (!db.grades[studentLogin]) db.grades[studentLogin] = {};
    if (gradeData === null) {
        if (updateIndex !== undefined && updateIndex !== -1 && db.grades[studentLogin][date]) {
            db.grades[studentLogin][date].splice(updateIndex, 1);
            if (db.grades[studentLogin][date].length === 0) delete db.grades[studentLogin][date];
        } else delete db.grades[studentLogin][date];
    } else {
        if (!Array.isArray(db.grades[studentLogin][date])) db.grades[studentLogin][date] = [];
        if (updateIndex !== undefined && updateIndex !== -1 && db.grades[studentLogin][date][updateIndex]) db.grades[studentLogin][date][updateIndex] = gradeData;
        else db.grades[studentLogin][date].push(gradeData);
    }
    if (!saveToDisk()) return res.status(500).json({ success: false });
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

app.post('/api/homework', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false });
    if (!isValidString(req.body.date, 10) || typeof req.body.text !== 'string') return res.status(400).json({ success: false });
    if (!db.homeworks[req.body.date]) db.homeworks[req.body.date] = {};
    db.homeworks[req.body.date][req.body.subject] = { text: req.body.text, files: req.body.files || [] };
    saveToDisk();
    res.json({ success: true });
});

app.post('/api/test', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false });
    if (!isValidString(req.body.date, 10) || typeof req.body.text !== 'string') return res.status(400).json({ success: false });
    if (!db.tests[req.body.date]) db.tests[req.body.date] = {};
    db.tests[req.body.date][req.body.subject] = req.body.text;
    if (!saveToDisk()) return res.status(500).json({ success: false });
    log(`Назначена К/Р ${req.body.date} / ${req.body.subject}`);
    res.json({ success: true });
});

app.post('/api/schedule', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false });
    const { date, lesson } = req.body;
    if (!isValidString(date, 10) || !lesson || !isValidString(lesson.time, 20) || !isValidString(lesson.subject, 100)) return res.status(400).json({ success: false });
    if (!db.customSchedule[date]) db.customSchedule[date] = [];
    db.customSchedule[date].push(lesson);
    saveToDisk();
    res.json({ success: true });
});

app.delete('/api/schedule/:date/:index', (req, res) => {
    if (req.query.role !== 'teacher') return res.status(403).json({ success: false });
    if (db.customSchedule[req.params.date]) {
        db.customSchedule[req.params.date].splice(parseInt(req.params.index), 1);
        if (db.customSchedule[req.params.date].length === 0) delete db.customSchedule[req.params.date];
        saveToDisk();
    }
    res.json({ success: true });
});

app.listen(PORT, () => log(`Сервер МЭШ запущен: http://localhost:${PORT}`)); 
