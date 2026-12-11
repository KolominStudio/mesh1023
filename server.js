const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');
const BACKUP_FILE = path.join(__dirname, 'db.json.backup');
const LOG_FILE = path.join(__dirname, 'error.log');
const LOCK_FILE = path.join(__dirname, '.lock');

app.use(cors());
app.use(express.json({ limit: '10mb' }));

function log(msg) {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch(e) {}
}

if (fs.existsSync(LOCK_FILE)) {
    try {
        const pid = parseInt(fs.readFileSync(LOCK_FILE, 'utf8'));
        try { process.kill(pid, 0); console.error(`Сервер уже запущен (PID ${pid})`); process.exit(1); }
        catch(e) { fs.unlinkSync(LOCK_FILE); }
    } catch(e) {}
}
fs.writeFileSync(LOCK_FILE, String(process.pid));
process.on('exit', () => { try { fs.unlinkSync(LOCK_FILE); } catch(e){} });
process.on('SIGINT', () => { try { fs.unlinkSync(LOCK_FILE); } catch(e){} process.exit(0); });
process.on('uncaughtException', (e) => log('!!! uncaughtException: ' + e.stack));

let db = null;
let lastSaveTime = null;
let lastSaveError = null;

function saveToDisk() {
    if (!db) { lastSaveError = 'db is null'; return false; }
    const data = JSON.stringify(db, null, 2);
    try {
        fs.writeFileSync(DB_FILE, data);
        lastSaveTime = new Date();
        lastSaveError = null;
        return true;
    } catch (e1) { log(`Save 1: ${e1.message}`); }
    try {
        fs.writeFileSync(BACKUP_FILE, data);
        lastSaveTime = new Date();
        lastSaveError = null;
        log('Saved to BACKUP');
        return true;
    } catch (e2) { log(`Save 2: ${e2.message}`); }
    lastSaveError = 'All save strategies failed';
    log('!!! CRITICAL: cannot save DB');
    return false;
}

function getEmptyDB() {
    const users = [{ login: 'Tim', password: '123456', name: 'Тим', role: 'teacher', avatar: '', theme: 'light' }];
    for (let i = 1; i <= 30; i++) users.push({ login: `student${i}`, password: `pass${i}`, name: `Ученик ${i}`, role: 'student', avatar: '', theme: 'light' });
    return { users, grades: {}, homeworks: {}, tests: {}, customSchedule: {}, customColumns: [], classes: ["4-А", "5-Б", "7-А"], subjects: ["Математика", "Русский язык", "Литература", "Окружающий мир"] };
}

function migrateCustomColumns() {
    if (db.customColumns && db.customColumns.length > 0 && typeof db.customColumns[0] === 'string') {
        db.customColumns = db.customColumns.map(dateStr => ({
            id: 'col_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            date: dateStr,
            gradeType: 'Ответ на уроке'
        }));
        log('Migrated old customColumns to new format');
    }
    if (!Array.isArray(db.customColumns)) db.customColumns = [];
}

function initDB() {
    const candidates = [DB_FILE, BACKUP_FILE].filter(f => fs.existsSync(f));
    candidates.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    let loaded = false;
    for (const f of candidates) {
        try { db = JSON.parse(fs.readFileSync(f, 'utf8')); loaded = true; log(`Loaded from ${path.basename(f)}`); break; }
        catch(e) { log(`Cannot parse ${f}: ${e.message}`); }
    }
    if (!loaded) { db = getEmptyDB(); log('Created empty DB'); }
    if (!Array.isArray(db.users)) db.users = [];
    if (!db.grades || typeof db.grades !== 'object') db.grades = {};
    if (!db.homeworks || typeof db.homeworks !== 'object') db.homeworks = {};
    if (!db.tests || typeof db.tests !== 'object') db.tests = {};
    if (!db.customSchedule || typeof db.customSchedule !== 'object') db.customSchedule = {};
    if (!Array.isArray(db.classes)) db.classes = [];
    if (!Array.isArray(db.subjects)) db.subjects = [];
    migrateCustomColumns();
    saveToDisk();
}
initDB();

app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    next();
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.js', (req, res) => res.sendFile(path.join(__dirname, 'index.js')));
app.use((req, res, next) => {
    if (req.url.includes('.json') || req.url.includes('server.js') || req.url.includes('package.json')) return res.status(403).send('Access Denied');
    next();
});

app.get('/api/health', (req, res) => {
    let dbFileInfo = {};
    try {
        if (fs.existsSync(DB_FILE)) {
            const s = fs.statSync(DB_FILE);
            dbFileInfo = { exists: true, size: s.size, mtime: s.mtime.toISOString(), age_seconds: Math.floor((Date.now() - s.mtimeMs) / 1000) };
        } else dbFileInfo = { exists: false };
    } catch(e) { dbFileInfo = { error: e.message }; }
    
    res.json({
        status: 'ok', pid: process.pid,
        usersCount: db.users.length,
        customColumnsCount: db.customColumns.length,
        customColumns: db.customColumns,
        lastSaveTime: lastSaveTime ? lastSaveTime.toISOString() : null,
        lastSaveError,
        dbFile: dbFileInfo
    });
});

function isValidString(str, maxLen = 100) { return typeof str === 'string' && str.length > 0 && str.length <= maxLen; }
function isValidLogin(str) { return typeof str === 'string' && /^[a-zA-Z0-9_]+$/.test(str) && str.length <= 30; }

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
    if (req.body.newAvatar !== undefined) user.avatar = req.body.newAvatar;
    if (req.body.newTheme && ['dark', 'light'].includes(req.body.newTheme)) user.theme = req.body.newTheme;
    if (!saveToDisk()) return res.status(500).json({ success: false, message: 'Ошибка сохранения' });
    res.json({ success: true, user });
});

app.get('/api/users', (req, res) => res.json(db.users));
app.post('/api/users', (req, res) => {
    if (!isValidLogin(req.body.login) || !isValidString(req.body.name) || typeof req.body.password !== 'string') return res.status(400).json({ success: false });
    if (db.users.find(u => u.login === req.body.login)) return res.status(400).json({ success: false, message: 'Логин занят' });
    db.users.push({ login: req.body.login, password: req.body.password, name: req.body.name, role: req.body.role, avatar: '', theme: 'light' });
    if (!saveToDisk()) return res.status(500).json({ success: false, message: 'Ошибка записи' });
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
    if (!isValidString(req.body.date, 10)) return res.status(400).json({ success: false, message: 'Неверная дата' });
    if (!isValidString(req.body.gradeType, 100)) return res.status(400).json({ success: false, message: 'Неверный тип работы' });
    
    const id = 'col_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    const newCol = { id, date: req.body.date, gradeType: req.body.gradeType };
    db.customColumns.push(newCol);
    
    if (!saveToDisk()) return res.status(500).json({ success: false, message: 'Ошибка записи: ' + (lastSaveError || '?') });
    
    log(`Added custom column: ${req.body.date} / ${req.body.gradeType} (id=${id}). Total: ${db.customColumns.length}`);
    
    res.json({ success: true, column: newCol, customColumns: db.customColumns, lastSaveTime: lastSaveTime.toISOString() });
});

app.delete('/api/custom-column/:id', (req, res) => {
    const before = db.customColumns.length;
    db.customColumns = db.customColumns.filter(c => c.id !== req.params.id);
    if (db.customColumns.length === before) return res.status(404).json({ success: false, message: 'Не найдено' });
    if (!saveToDisk()) return res.status(500).json({ success: false });
    log(`Deleted custom column ${req.params.id}`);
    res.json({ success: true });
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
    if (!saveToDisk()) return res.status(500).json({ success: false, message: 'Ошибка записи' });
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
    if (!saveToDisk()) return res.status(500).json({ success: false });
    res.json({ success: true });
});

app.post('/api/test', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false });
    if (!isValidString(req.body.date, 10) || typeof req.body.text !== 'string') return res.status(400).json({ success: false });
    if (!db.tests[req.body.date]) db.tests[req.body.date] = {};
    db.tests[req.body.date][req.body.subject] = req.body.text;
    if (!saveToDisk()) return res.status(500).json({ success: false });
    res.json({ success: true });
});

app.post('/api/schedule', (req, res) => {
    if (req.body.requesterRole !== 'teacher') return res.status(403).json({ success: false });
    const { date, lesson } = req.body;
    if (!isValidString(date, 10) || !lesson) return res.status(400).json({ success: false });
    if (!db.customSchedule[date]) db.customSchedule[date] = [];
    db.customSchedule[date].push(lesson);
    if (!saveToDisk()) return res.status(500).json({ success: false });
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

app.listen(PORT, () => log(`Server started: http://localhost:${PORT}`));
