const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); 

// --- БАЗА ДАННЫХ ---
function initDB() {
    if (!fs.existsSync(DB_FILE)) {
        const defaultUsers = [{ login: 'Tim', password: '123456', name: 'Тим', role: 'teacher', avatar: '' }];
        for (let i = 1; i <= 30; i++) {
            defaultUsers.push({ login: `student${i}`, password: `pass${i}`, name: `Ученик ${i}`, role: 'student', avatar: '' });
        }
        const initialData = { users: defaultUsers, grades: {}, homeworks: {} };
        fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
        console.log('База данных создана (db.json)');
    }
}
function readDB() { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
function writeDB(data) { fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2)); }
initDB();

// --- API ---
app.post('/api/login', (req, res) => {
    const { login, password } = req.body;
    const db = readDB();
    const user = db.users.find(u => u.login === login && u.password === password);
    if (user) res.json({ success: true, user });
    else res.status(401).json({ success: false, message: 'Неверный логин или пароль' });
});

app.post('/api/register', (req, res) => {
    const { name, login, password, role } = req.body;
    const db = readDB();
    if (db.users.find(u => u.login === login)) return res.status(400).json({ success: false, message: 'Логин занят' });
    const newUser = { login, password, name, role, avatar: '' };
    db.users.push(newUser);
    writeDB(db);
    res.json({ success: true, message: 'Аккаунт создан' });
});

app.get('/api/data', (req, res) => {
    const db = readDB();
    res.json({ grades: db.grades, homeworks: db.homeworks });
});

app.post('/api/grade', (req, res) => {
    const { student, date, gradeData } = req.body;
    const db = readDB();
    if (!db.grades[student]) db.grades[student] = {};
    if (gradeData === null) delete db.grades[student][date]; 
    else db.grades[student][date] = gradeData; 
    writeDB(db);
    res.json({ success: true });
});

app.post('/api/homework', (req, res) => {
    const { date, text } = req.body;
    const db = readDB();
    db.homeworks[date] = text;
    writeDB(db);
    res.json({ success: true });
});

app.post('/api/profile', (req, res) => {
    const { login, newName, newPassword, newAvatar } = req.body;
    const db = readDB();
    const userIndex = db.users.findIndex(u => u.login === login);
    if (userIndex !== -1) {
        db.users[userIndex].name = newName;
        if (newPassword) db.users[userIndex].password = newPassword;
        db.users[userIndex].avatar = newAvatar;
        writeDB(db);
        res.json({ success: true, user: db.users[userIndex] });
    } else {
        res.status(404).json({ success: false, message: 'Пользователь не найден' });
    }
});

app.listen(PORT, () => console.log(`Сервер МЭШ запущен на порту ${PORT}`)); 
