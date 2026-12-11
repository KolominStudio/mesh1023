// --- ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ ---
let currentUser = null;
let grades = {};
let homeworks = {};
let tests = {};
let customSchedule = {};
let classes = [];
let allUsers = [];
let subjectsList = [];
let currentClass = '';
let currentSubject = '';
let activeCell = { student: null, date: null };
let activeDateAction = { date: null, type: null };
const API_URL = '/api';
const today = new Date().toISOString().split('T')[0];

// --- ИНИЦИАЛИЗАЦИЯ ---
document.addEventListener('DOMContentLoaded', async () => {
    const savedUser = localStorage.getItem('mesh_currentUser');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        await initApp();
    } else {
        document.getElementById('auth-screen').style.display = 'flex';
        document.getElementById('sidebar').style.display = 'none';
    }
});

async function initApp() {
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('sidebar').style.display = 'flex';
    updateUserInfo();
    await fetchData();
    buildMenu();
    
    if (currentUser.role === 'teacher') switchTab('journal');
    else switchTab('schedule');
}

async function fetchData() {
    try {
        const [dataRes, classesRes, usersRes] = await Promise.all([
            fetch(`${API_URL}/data`), fetch(`${API_URL}/classes`), fetch(`${API_URL}/users`)
        ]);
        const data = await dataRes.json();
        grades = data.grades; homeworks = data.homeworks; tests = data.tests || {};
        customSchedule = data.customSchedule || {};
        subjectsList = data.subjects || ["Математика", "Русский язык", "Литература"];
        classes = await classesRes.json();
        allUsers = await usersRes.json();
        currentClass = classes[0] || '4-А';
        currentSubject = subjectsList[0] || 'Математика';
    } catch (e) { console.error(e); }
}

// --- АВТОРИЗАЦИЯ ---
function toggleAuthScreen(screen) {
    if (screen === 'register') {
        document.getElementById('login-box').classList.add('hidden');
        document.getElementById('register-box').classList.remove('hidden');
    } else {
        document.getElementById('register-box').classList.add('hidden');
        document.getElementById('login-box').classList.remove('hidden');
    }
}
async function login() {
    const res = await fetch(`${API_URL}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: document.getElementById('login-username').value, password: document.getElementById('login-password').value }) });
    const data = await res.json();
    if (data.success) { currentUser = data.user; localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser)); initApp(); } else alert(data.message);
}
async function register() {
    const res = await fetch(`${API_URL}/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: document.getElementById('reg-name').value, login: document.getElementById('reg-username').value, password: document.getElementById('reg-password').value, role: document.getElementById('reg-role').value }) });
    const data = await res.json();
    if (data.success) { alert('Аккаунт создан!'); toggleAuthScreen('login'); } else alert(data.message);
}
function logout() { currentUser = null; localStorage.removeItem('mesh_currentUser'); document.getElementById('auth-screen').style.display = 'flex'; document.getElementById('sidebar').style.display = 'none'; }
function updateUserInfo() {
    document.getElementById('user-name').innerHTML = `${currentUser.name} <span style="color:${currentUser.role === 'teacher' ? '#007bff' : '#d97706'}; font-size:12px; font-weight:bold;">${currentUser.role === 'teacher' ? 'УЧИТЕЛЬ' : 'УЧЕНИК'}</span>`;
    document.getElementById('user-avatar').innerHTML = currentUser.avatar ? `<img src="${currentUser.avatar}">` : currentUser.name.charAt(0);
}

// --- НАВИГАЦИЯ ---
function buildMenu() {
    const menu = document.getElementById('sidebar-menu');
    if (currentUser.role === 'teacher') {
        menu.innerHTML = `
            <div class="menu-item active" onclick="switchTab('journal')"><span class="icon">📓</span> Журнал</div>
            <div class="menu-item" onclick="switchTab('schedule')"><span class="icon">📅</span> Расписание</div>
            <div class="menu-item" onclick="switchTab('settings')"><span class="icon">⚙️</span> Настройки</div>`;
    } else {
        menu.innerHTML = `
            <div class="menu-item active" onclick="switchTab('schedule')"><span class="icon">📅</span> Расписание</div>
            <div class="menu-item" onclick="switchTab('grades')"><span class="icon">⭐</span> Оценки</div>
            <div class="menu-item" onclick="switchTab('assignments')"><span class="icon">📝</span> Задания</div>
            <div class="menu-item" onclick="switchTab('settings')"><span class="icon">⚙️</span> Настройки</div>`;
    }
}
function switchTab(tab) {
    document.querySelectorAll('.menu-item').forEach(el => el.classList.remove('active'));
    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');
    
    if (tab === 'schedule') renderSchedule();
    else if (tab === 'journal') renderJournal();
    else if (tab === 'settings') renderSettings();
    else if (tab === 'grades') renderStudentGrades();
    else if (tab === 'assignments') renderStudentAssignments();
}
function toggleMenu() { document.getElementById('sidebar').classList.toggle('open'); }

// --- ЖУРНАЛ УЧИТЕЛЯ ---
function renderJournal() {
    const content = document.getElementById('content-area');
    const students = allUsers.filter(u => u.role === 'student').map(u => u.name);
    const weekDates = [];
    let d = new Date();
    for(let i=0; i<7; i++) {
        weekDates.push(d.toISOString().split('T')[0]);
        d.setDate(d.getDate() + 1);
    }

    let html = `
        <div class="journal-controls">
            <select class="class-selector" onchange="currentClass = this.value; renderJournal()">${classes.map(c => `<option value="${c}" ${c === currentClass ? 'selected' : ''}>${c} класс</option>`).join('')}</select>
            <select class="class-selector" onchange="currentSubject = this.value; renderJournal()">${subjectsList.map(s => `<option value="${s}" ${s === currentSubject ? 'selected' : ''}>${s}</option>`).join('')}</select>
        </div>
        <div class="table-wrapper">
            <table>
                <thead><tr><th class="student-name">Учащиеся</th>
    `;

    weekDates.forEach(date => {
        const hasTest = tests[date] && tests[date][currentSubject];
        html += `<th class="date-header" style="position:relative; cursor:pointer;" onclick="openDateActionModal('${date}')">
            <div>${date.split('-').reverse().slice(0,2).join('.')}</div>
            ${hasTest ? `<div style="color:#dc2626; font-size:7px; font-weight:bold; margin-top:2px;">К/Р</div>` : '<div style="font-size:8px;">🏠</div>'}
        </th>`;
    });
    html += `</tr></thead><tbody>`;

    students.forEach(student => {
        html += `<tr><td class="student-name">${student}</td>`;
        weekDates.forEach(date => {
            const gradeData = grades[student] && grades[student][date] ? grades[student][date] : null;
            const mark = gradeData ? gradeData.mark : '';
            const type = gradeData && gradeData.gradeType ? gradeData.gradeType : '';
            const isPoint = gradeData && gradeData.isPoint;
            const isTest = type === 'Контрольная работа';

            let classes = 'grade-cell';
            if (isPoint) classes += ' cell-point';
            if (isTest) classes += ' cell-test';

            const hoverEvents = mark ? `onmouseenter="showTooltip(event, '${mark}', '${type}', '${gradeData.comment || ''}')" onmouseleave="hideTooltip()"` : '';

            html += `<td class="${classes}" ${hoverEvents} onclick="openGradeModal('${student}', '${date}')">
                ${mark ? `<span class="mark-${mark}">${mark}</span>` : ''}
            </td>`;
        });
        html += `</tr>`;
    });
    html += `</tbody></table></div>`;
    content.innerHTML = html;
}

function openDateActionModal(date) {
    activeDateAction.date = date;
    document.getElementById('da-title').innerText = `Действие на ${date.split('-').reverse().join('.')}`;
    document.getElementById('date-action-modal').classList.add('active');
}

function openHwOrTestModal(type) {
    closeModal('date-action-modal');
    activeDateAction.type = type;
    document.getElementById('ht-title').innerText = type === 'hw' ? 'Домашнее задание' : 'Контрольная работа';
    document.getElementById('ht-subject').value = currentSubject;
    document.getElementById('ht-text').value = type === 'hw' ? (homeworks[activeDateAction.date]?.[currentSubject] || '') : (tests[activeDateAction.date]?.[currentSubject] || '');
    document.getElementById('hw-test-modal').classList.add('active');
}

async function saveHwOrTest() {
    const subject = document.getElementById('ht-subject').value;
    const text = document.getElementById('ht-text').value;
    
    if (activeDateAction.type === 'hw') {
        await fetch(`${API_URL}/homework`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: activeDateAction.date, subject, text }) });
        if(!homeworks[activeDateAction.date]) homeworks[activeDateAction.date] = {};
        homeworks[activeDateAction.date][subject] = text;
    } else {
        await fetch(`${API_URL}/test`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: activeDateAction.date, subject, text }) });
        if(!tests[activeDateAction.date]) tests[activeDateAction.date] = {};
        tests[activeDateAction.date][subject] = text;
    }
    closeModal('hw-test-modal');
    renderJournal();
}

function openGradeModal(student, date) {
    activeCell = { student, date };
    document.getElementById('gm-title').innerText = `${student} | ${date}`;
    
    const existing = grades[student] && grades[student][date];
    document.getElementById('gm-type').value = existing && existing.gradeType ? existing.gradeType : 'Ответ на уроке';
    document.getElementById('gm-comment').value = existing && existing.comment ? existing.comment : '';
    document.getElementById('gm-point').checked = existing && existing.isPoint ? true : false;
    document.getElementById('fix-until-box').style.display = document.getElementById('gm-point').checked ? 'block' : 'none';
    document.getElementById('gm-date-fix').value = existing && existing.dateFix ? existing.dateFix : '';

    document.getElementById('grade-modal').classList.add('active');
}

async function setGrade(mark) {
    const type = document.getElementById('gm-type').value;
    const comment = document.getElementById('gm-comment').value;
    const isPoint = document.getElementById('gm-point').checked;
    const dateFix = document.getElementById('gm-date-fix').value;
    
    const gradeData = { mark, gradeType: type, comment, isPoint, dateFix, subject: currentSubject };
    
    await fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ student: activeCell.student, date: activeCell.date, gradeData }) });
    
    if (!grades[activeCell.student]) grades[activeCell.student] = {};
    grades[activeCell.student][activeCell.date] = gradeData;
    
    closeModal('grade-modal');
    renderJournal();
}

async function deleteGrade() {
    await fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ student: activeCell.student, date: activeCell.date, gradeData: null }) });
    if (grades[activeCell.student]) delete grades[activeCell.student][activeCell.date];
    closeModal('grade-modal');
    renderJournal();
}

// --- РАСПИСАНИЕ ---
function renderSchedule() {
    const content = document.getElementById('content-area');
    const isTeacher = currentUser.role === 'teacher';
    const todayLessons = (customSchedule[today] || []).filter(l => l.classId === currentClass);
    const todayTests = tests[today] || {};

    let html = `
        <div class="schedule-header">
            <div style="font-size:18px; font-weight:bold;">Расписание на сегодня (${today.split('-').reverse().join('.')})</div>
            ${isTeacher ? `<select class="class-selector" onchange="currentClass = this.value; renderSchedule()">${classes.map(c => `<option value="${c}" ${c === currentClass ? 'selected' : ''}>${c} класс</option>`).join('')}</select>` : ''}
        </div>
        <div class="schedule-list">
    `;

    if (todayLessons.length === 0) html += `<div style="text-align:center; color:#64748b; padding:20px;">На сегодня уроков нет.</div>`;

    todayLessons.forEach((lesson, index) => {
        const hasTest = todayTests[lesson.subject];
        
        html += `
            <div class="lesson-card ${isTeacher ? '' : 'clickable'}" onclick="${isTeacher ? '' : `openLessonDetail('${lesson.subject}', '${lesson.topic || ''}', '${homeworks[today]?.[lesson.subject] || ''}', ${!!hasTest})`}">
                <div class="lesson-time">${lesson.time}</div>
                <div class="lesson-subject">${lesson.subject}</div>
                ${lesson.topic ? `<div class="lesson-topic">Тема: ${lesson.topic}</div>` : ''}
                <div style="color:#64748b; font-size:12px; margin-top:5px;">Учитель: ${lesson.teacher || 'Не указан'}</div>
                ${hasTest ? `<div class="badge-kr" onclick="event.stopPropagation(); document.getElementById('test-warning-modal').classList.add('active')">⚠️ Контрольная работа</div>` : ''}
                ${isTeacher ? `<button class="btn-danger" style="margin-top:10px;" onclick="event.stopPropagation(); deleteLesson('${today}', ${index})">Удалить урок</button>` : ''}
            </div>
        `;
    });
    html += `</div>`;

    if (isTeacher) {
        const teacherOptions = allUsers.filter(u => u.role === 'teacher').map(t => `<option value="${t.name}">${t.name}</option>`).join('');
        html += `
            <div class="settings-section" style="margin-top:20px;">
                <h3>Добавить урок на сегодня (${currentClass})</h3>
                <div class="form-row">
                    <input type="time" id="sch-time" class="form-control">
                    <input type="text" id="sch-subject" class="form-control" placeholder="Предмет">
                </div>
                <div class="form-row">
                    <input type="text" id="sch-topic" class="form-control" placeholder="Тема урока">
                    <select id="sch-teacher" class="form-control">${teacherOptions}</select>
                </div>
                <button class="btn-solid" onclick="addLesson('${today}')">Добавить</button>
            </div>
        `;
    }
    content.innerHTML = html;
}

async function addLesson(date) {
    const time = document.getElementById('sch-time').value;
    const subject = document.getElementById('sch-subject').value;
    const topic = document.getElementById('sch-topic').value;
    const teacher = document.getElementById('sch-teacher').value;
    if (!time || !subject) return alert('Заполните время и предмет');
    await fetch(`${API_URL}/schedule`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, lesson: { classId: currentClass, time, subject, topic, teacher, replacement: '' } }) });
    await fetchData(); renderSchedule();
}

async function deleteLesson(date, index) {
    if (!confirm('Удалить урок?')) return;
    await fetch(`${API_URL}/schedule/${date}/${index}`, { method: 'DELETE' });
    await fetchData(); renderSchedule();
}

// --- КАРТОЧКА УРОКА (Ученик) ---
function openLessonDetail(subject, topic, hw, isTest) {
    document.getElementById('ld-title').innerText = subject;
    document.getElementById('ld-content').innerHTML = `
        <div style="margin-bottom:15px;">
            <div style="font-size:12px; color:#64748b; text-transform:uppercase; margin-bottom:3px;">Тема урока</div>
            <div style="font-weight:500; font-size:15px;">${topic || 'Тема не указана'}</div>
        </div>
        <div style="margin-bottom:15px;">
            <div style="font-size:12px; color:#64748b; text-transform:uppercase; margin-bottom:3px;">Домашнее задание</div>
            <div style="background:#f8fafc; padding:10px; border-radius:6px; border:1px solid #e2e8f0; white-space:pre-wrap;">${hw || 'Заданий нет'}</div>
        </div>
        ${isTest ? `<div style="color:#dc2626; font-weight:bold; text-align:center; padding:10px; background:#fee2e2; border-radius:6px;">Запланирована контрольная работа!</div>` : ''}
    `;
    document.getElementById('lesson-detail-modal').classList.add('active');
}

// --- ОЦЕНКИ УЧЕНИКА ---
function renderStudentGrades() {
    const myGrades = grades[currentUser.name] || {};
    const subjectsData = {};

    Object.keys(myGrades).forEach(date => {
        const g = myGrades[date];
        const subj = g.subject || 'Другой предмет';
        if (!subjectsData[subj]) subjectsData[subj] = { total: 0, count: 0, grades: [] };
        if (g.mark && g.mark !== 'Н') {
            subjectsData[subj].total += parseInt(g.mark);
            subjectsData[subj].count++;
        }
        subjectsData[subj].grades.push({ date, mark: g.mark, type: g.gradeType, comment: g.comment });
    });

    let html = `<div style="font-size:18px; font-weight:bold; margin-bottom:15px;">Мои оценки</div><div class="grades-grid">`;

    if (Object.keys(subjectsData).length === 0) html += `<div style="color:#64748b;">Оценок пока нет.</div>`;

    for (const [subject, data] of Object.entries(subjectsData)) {
        const avg = data.count > 0 ? (data.total / data.count).toFixed(2) : '-';
        html += `<div class="subject-card" onclick="openSubjectGrades('${subject}')">
                <div class="subject-title">${subject}</div>
                <div class="subject-avg">${avg}</div>
            </div>`;
    }
    html += `</div>`;
    document.getElementById('content-area').innerHTML = html;
}

function openSubjectGrades(subject) {
    const myGrades = grades[currentUser.name] || {};
    let html = `<button class="back-btn" onclick="renderStudentGrades()">← Назад к предметам</button>
                <div style="font-size:18px; font-weight:bold; margin-bottom:15px;">${subject}</div>`;
    const subjectGrades = [];
    Object.keys(myGrades).forEach(date => {
        if ((myGrades[date].subject || 'Другой предмет') === subject) subjectGrades.push({ date, ...myGrades[date] });
    });

    subjectGrades.sort((a,b) => a.date.localeCompare(b.date)).forEach(g => {
        let color = g.mark === '5' ? '#16a34a' : g.mark === '4' ? '#2563eb' : g.mark === '3' ? '#d97706' : '#dc2626';
        html += `<div class="student-card" style="padding:15px; margin-bottom:10px; background:white; border-radius:8px; display:flex; justify-content:space-between; box-shadow:0 1px 3px rgba(0,0,0,0.1);">
            <div>
                <div style="font-weight:bold;">${g.date.split('-').reverse().join('.')}</div>
                <div style="color:#64748b; font-size:12px;">${g.type || 'Урок'}</div>
                ${g.comment ? `<div style="font-size:11px; font-style:italic; color:#888;">"${g.comment}"</div>` : ''}
            </div>
            <div style="font-size:24px; font-weight:bold; color:${color};">${g.mark}</div>
        </div>`;
    });
    document.getElementById('content-area').innerHTML = html;
}

// --- ЗАДАНИЯ (Ученик) ---
function renderStudentAssignments() {
    let html = `<div style="font-size:18px; font-weight:bold; margin-bottom:15px;">Домашние задания и К/Р</div>`;
    const allDates = [...new Set([...Object.keys(homeworks), ...Object.keys(tests)])].sort().reverse();
    if (allDates.length === 0) html += `<div style="color:#64748b;">Заданий пока нет.</div>`;

    allDates.forEach(date => {
        if (homeworks[date]) {
            Object.keys(homeworks[date]).forEach(subject => {
                if(homeworks[date][subject]) {
                    html += `<div style="background:white; padding:15px; border-radius:8px; margin-bottom:10px; box-shadow:0 1px 3px rgba(0,0,0,0.1);">
                        <div style="font-weight:bold; margin-bottom:5px;">${subject} <span style="color:#64748b; font-weight:normal; font-size:12px;">(${date.split('-').reverse().join('.')})</span></div>
                        <div style="background:#f8fafc; padding:10px; border-radius:6px; font-size:14px;">${homeworks[date][subject]}</div>
                    </div>`;
                }
            });
        }
        if (tests[date]) {
            Object.keys(tests[date]).forEach(subject => {
                if(tests[date][subject]) {
                    html += `<div style="background:#fee2e2; padding:15px; border-radius:8px; margin-bottom:10px; border:1px solid #fca5a5;">
                        <div style="font-weight:bold; color:#dc2626; margin-bottom:5px;">⚠️ ${subject} - Контрольная работа <span style="font-weight:normal; font-size:12px;">(${date.split('-').reverse().join('.')})</span></div>
                        <div style="color:#991b1b; font-size:14px;">${tests[date][subject]}</div>
                    </div>`;
                }
            });
        }
    });
    document.getElementById('content-area').innerHTML = html;
}

// --- ТУЛТИП ---
function showTooltip(e, mark, type, comment) {
    const tip = document.getElementById('dynamic-tooltip');
    let color = mark === '5' ? '#16a34a' : mark === '4' ? '#2563eb' : mark === '3' ? '#d97706' : '#dc2626';
    tip.innerHTML = `<div class="tt-header">Оценки в ячейке</div>
        <div class="tt-row"><div class="tt-grade" style="color: ${color};">${mark}</div>
        <div><div style="font-size:10px; color:#94a3b8; text-transform:uppercase;">Форма контроля</div>
        <div style="font-weight:500;">${type}</div>
        ${comment ? `<div class="tt-comment">"${comment}"</div>` : ''}</div></div>`;
    tip.style.display = 'block';
    let x = e.pageX + 15, y = e.pageY + 15;
    if (x + 200 > window.innerWidth) x = e.pageX - 200;
    if (y + 150 > window.innerHeight) y = e.pageY - 150;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
function hideTooltip() { document.getElementById('dynamic-tooltip').style.display = 'none'; }

// --- НАСТРОЙКИ ---
async function renderSettings() {
    const students = allUsers.filter(u => u.role === 'student');
    const teachers = allUsers.filter(u => u.role === 'teacher');
    let html = `<div style="font-size:18px; font-weight:bold; margin-bottom:15px;">Настройки</div>
        <div class="settings-section"><h3>Мой профиль</h3>
        <div class="form-row"><input type="text" id="settings-name" class="form-control" value="${currentUser.name}"><input type="password" id="settings-pass" class="form-control" placeholder="Новый пароль"></div>
        <div class="form-row" style="align-items:center;"><input type="file" id="settings-avatar-file" accept="image/*" class="form-control" onchange="handleAvatarUpload(event)"><img src="${currentUser.avatar || ''}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;" id="avatar-preview"></div>
        <button class="btn-solid" onclick="saveProfile()">Сохранить</button></div>`;

    if (currentUser.role === 'teacher') {
        html += `<div class="settings-section"><h3>Управление классами</h3>
            <div class="user-list" style="max-height:100px;">${classes.map(c => `<div class="user-row"><span>${c}</span><button class="btn-danger" onclick="deleteClass('${c}')">Удалить</button></div>`).join('')}</div>
            <div class="form-row"><input type="text" id="new-class-name" class="form-control" placeholder="Новый класс"><button class="btn-solid" onclick="addClass()">Добавить</button></div></div>
            <div class="settings-section"><h3>Ученики (${students.length})</h3>
            <div class="user-list">${students.map(s => `<div class="user-row"><span>${s.name} (${s.login})</span><button class="btn-danger" onclick="deleteUser('${s.login}')">Удалить</button></div>`).join('')}</div>
            <div class="form-row"><input type="text" id="new-s-name" class="form-control" placeholder="Имя"><input type="text" id="new-s-login" class="form-control" placeholder="Логин"><input type="text" id="new-s-pass" class="form-control" placeholder="Пароль"><button class="btn-solid" onclick="addUser('student')">Добавить</button></div></div>
            <div class="settings-section"><h3>Учителя (${teachers.length})</h3>
            <div class="user-list">${teachers.map(t => `<div class="user-row"><span>${t.name} (${t.login})</span>${t.login !== 'Tim' ? `<button class="btn-danger" onclick="deleteUser('${t.login}')">Удалить</button>` : ''}</div>`).join('')}</div>
            <div class="form-row"><input type="text" id="new-t-name" class="form-control" placeholder="Имя"><input type="text" id="new-t-login" class="form-control" placeholder="Логин"><input type="text" id="new-t-pass" class="form-control" placeholder="Пароль"><button class="btn-solid" onclick="addUser('teacher')">Добавить</button></div></div>`;
    }
    document.getElementById('content-area').innerHTML = html;
}
function handleAvatarUpload(event) { const file = event.target.files[0]; if (!file) return; const reader = new FileReader(); reader.onload = e => document.getElementById('avatar-preview').src = e.target.result; reader.readAsDataURL(file); }
async function saveProfile() {
    const res = await fetch(`${API_URL}/profile`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: currentUser.login, newName: document.getElementById('settings-name').value, newPassword: document.getElementById('settings-pass').value, newAvatar: document.getElementById('avatar-preview').src }) });
    const data = await res.json();
    if (data.success) { currentUser = data.user; localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser)); updateUserInfo(); alert('Сохранено!'); }
}
async function addUser(role) {
    const p = role === 'student' ? 'new-s-' : 'new-t-';
    const res = await fetch(`${API_URL}/users`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: document.getElementById(`${p}name`).value, login: document.getElementById(`${p}login`).value, password: document.getElementById(`${p}pass`).value, role }) });
    if ((await res.json()).success) { await fetchData(); renderSettings(); } else alert('Логин занят');
}
async function deleteUser(login) { if (!confirm('Удалить?')) return; await fetch(`${API_URL}/users/${login}`, { method: 'DELETE' }); await fetchData(); renderSettings(); }
async function addClass() { const className = document.getElementById('new-class-name').value.trim(); if (!className) return; await fetch(`${API_URL}/classes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ className }) }); await fetchData(); renderSettings(); }
async function deleteClass(className) { if (!confirm(`Удалить класс ${className}?`)) return; await fetch(`${API_URL}/classes/${className}`, { method: 'DELETE' }); await fetchData(); renderSettings(); }

function closeModal(id) { document.getElementById(id).classList.remove('active'); }
