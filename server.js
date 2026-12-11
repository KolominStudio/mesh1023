const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(__dirname)); 

function initDB() {
    if (!fs.existsSync(DB_FILE)) {
        const defaultUsers = [{ login: 'Tim', password: '123456', name: 'Тим', role: 'teacher', avatar: '' }];
        for (let i = 1; i <= 30; i++) {
            defaultUsers.push({ login: `student${i}`, password: `pass${i}`, name: `Ученик ${i}`, role: 'student', avatar: '' });
        }
        const initialData = { 
            users: defaultUsers, 
            grades: {}, 
            homeworks: {}, 
            tests: {},     
            customSchedule: {}, 
            classes: ["4-А", "5-Б", "7-А"],
            subjects: ["Математика", "Русский язык", "Литература", "Окружающий мир"]
        };
        fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
    }
}
function readDB() { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
function writeDB(data) { fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2)); }
initDB();

app.post('/api/login', (req, res) => {
    const user = readDB().users.find(u => u.login === req.body.login && u.password === req.body.password);
    if (user) res.json({ success: true, user });
    else res.status(401).json({ success: false, message: 'Неверный логин или пароль' });
});
app.post('/api/register', (req, res) => {
    const db = readDB();
    if (db.users.find(u => u.login === req.body.login)) return res.status(400).json({ success: false, message: 'Логин занят' });
    db.users.push({ ...req.body, avatar: '' }); writeDB(db); res.json({ success: true });
});
app.post('/api/profile', (req, res) => {
    const db = readDB();
    const idx = db.users.findIndex(u => u.login === req.body.login);
    if (idx !== -1) {
        db.users[idx].name = req.body.newName;
        if (req.body.newPassword) db.users[idx].password = req.body.newPassword;
        if (req.body.newAvatar !== undefined) db.users[idx].avatar = req.body.newAvatar;
        writeDB(db); res.json({ success: true, user: db.users[idx] });
    } else res.status(404).json({ success: false });
});
app.get('/api/users', (req, res) => res.json(readDB().users));
app.post('/api/users', (req, res) => {
    const db = readDB();
    if (db.users.find(u => u.login === req.body.login)) return res.status(400).json({ success: false });
    db.users.push({ ...req.body, avatar: '' }); writeDB(db); res.json({ success: true });
});
app.delete('/api/users/:login', (req, res) => {
    const db = readDB(); db.users = db.users.filter(u => u.login !== req.params.login); writeDB(db); res.json({ success: true });
});
app.get('/api/classes', (req, res) => res.json(readDB().classes || []));
app.post('/api/classes', (req, res) => {
    const db = readDB(); if (!db.classes.includes(req.body.className)) { db.classes.push(req.body.className); writeDB(db); } res.json({ success: true });
});
app.delete('/api/classes/:className', (req, res) => {
    const db = readDB(); db.classes = db.classes.filter(c => c !== req.params.className); writeDB(db); res.json({ success: true });
});

app.get('/api/data', (req, res) => {
    const db = readDB();
    res.json({ grades: db.grades, homeworks: db.homeworks || {}, tests: db.tests || {}, customSchedule: db.customSchedule || {}, subjects: db.subjects || [] });
});

// Обновлено для поддержки массива оценок в одной ячейке
app.post('/api/grade', (req, res) => {
    const db = readDB();
    if (!db.grades[req.body.student]) db.grades[req.body.student] = {};
    
    if (req.body.gradeData === null) {
        delete db.grades[req.body.student][req.body.date]; 
    } else {
        if (!Array.isArray(db.grades[req.body.student][req.body.date])) {
            db.grades[req.body.student][req.body.date] = [];
        }
        db.grades[req.body.student][req.body.date].push(req.body.gradeData);
    }
    writeDB(db); res.json({ success: true });
});

app.delete('/api/grade/:student/:date/:index', (req, res) => {
    const db = readDB();
    const { student, date, index } = req.params;
    if (db.grades[student] && db.grades[student][date]) {
        db.grades[student][date].splice(index, 1);
        if (db.grades[student][date].length === 0) delete db.grades[student][date];
        writeDB(db);
    }
    res.json({ success: true });
});

app.post('/api/homework', (req, res) => {
    const db = readDB();
    if (!db.homeworks[req.body.date]) db.homeworks[req.body.date] = {};
    db.homeworks[req.body.date][req.body.subject] = { 
        text: req.body.text, 
        files: req.body.files || [] 
    };
    writeDB(db); res.json({ success: true });
});

app.post('/api/test', (req, res) => {
    const db = readDB();
    if (!db.tests[req.body.date]) db.tests[req.body.date] = {};
    db.tests[req.body.date][req.body.subject] = req.body.text;
    writeDB(db); res.json({ success: true });
});

app.post('/api/schedule', (req, res) => {
    const db = readDB();
    if (!db.customSchedule[req.body.date]) db.customSchedule[req.body.date] = [];
    db.customSchedule[req.body.date].push(req.body.lesson);
    writeDB(db); res.json({ success: true });
});

app.delete('/api/schedule/:date/:index', (req, res) => {
    const db = readDB();
    if (db.customSchedule[req.params.date]) {
        db.customSchedule[req.params.date].splice(req.params.index, 1);
        if (db.customSchedule[req.params.date].length === 0) delete db.customSchedule[req.params.date];
        writeDB(db);
    }
    res.json({ success: true });
});

app.listen(PORT, () => console.log(`Сервер запущен на порту ${PORT}`));
