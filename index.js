// --- ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ ---
let currentUser = null;
let grades = {};
let homeworks = {};
const API_URL = '/api';

const students = Array.from({ length: 30 }, (_, i) => `Ученик ${i + 1}`);
const dates = ['02.09', '04.09', '05.09', '07.09', '09.09', '11.09', '12.09'];
let activeCell = { student: null, date: null, selectedGrade: null };

// --- ИНИЦИАЛИЗАЦИЯ ---
document.addEventListener('DOMContentLoaded', () => {
    const savedUser = localStorage.getItem('mesh_currentUser');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        initApp();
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
    switchTab('schedule', document.querySelectorAll('.menu-item')[0]);
}

// --- API ---
async function fetchData() {
    try {
        const res = await fetch(`${API_URL}/data`);
        const data = await res.json();
        grades = data.grades;
        homeworks = data.homeworks;
    } catch (e) {
        console.error('Ошибка загрузки данных', e);
        alert('Не удалось подключиться к серверу!');
    }
}

// --- АВТОРИЗАЦИЯ ---
function toggleAuthScreen(screen) {
    document.getElementById('login-box').style.display = screen === 'login' ? 'block' : 'none';
    document.getElementById('register-box').style.display = screen === 'register' ? 'block' : 'none';
}

async function login() {
    const loginVal = document.getElementById('login-username').value.trim();
    const passVal = document.getElementById('login-password').value;
    
    try {
        const res = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login: loginVal, password: passVal })
        });
        const data = await res.json();
        
        if (data.success) {
            currentUser = data.user;
            localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser));
            initApp();
        } else {
            alert(data.message || 'Ошибка входа');
        }
    } catch (e) {
        alert('Ошибка сервера при входе');
    }
}

async function register() {
    const name = document.getElementById('reg-name').value.trim();
    const user = document.getElementById('reg-username').value.trim();
    const pass = document.getElementById('reg-password').value;
    const role = document.getElementById('reg-role').value;
    
    if (!name || !user || !pass) return alert('Заполните все поля');
    
    try {
        const res = await fetch(`${API_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, login: user, password: pass, role })
        });
        const data = await res.json();
        
        if (data.success) {
            alert('Аккаунт создан! Войдите.');
            toggleAuthScreen('login');
        } else {
            alert(data.message);
        }
    } catch (e) {
        alert('Ошибка сервера при регистрации');
    }
}

function logout() {
    currentUser = null;
    localStorage.removeItem('mesh_currentUser');
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('sidebar').style.display = 'none';
}

function updateUserInfo() {
    document.getElementById('user-name').innerHTML = `${currentUser.name} <span style="color:${currentUser.role === 'teacher' ? '#007bff' : '#d97706'}; font-size:12px; font-weight:bold;">${currentUser.role === 'teacher' ? 'УЧИТЕЛЬ' : 'УЧЕНИК'}</span>`;
    const avatarEl = document.getElementById('user-avatar');
    avatarEl.innerHTML = currentUser.avatar ? `<img src="${currentUser.avatar}" style="width:100%;height:100%;object-fit:cover;">` : currentUser.name.charAt(0).toUpperCase();
}

// --- НАВИГАЦИЯ ---
function toggleMenu() { document.getElementById('sidebar').classList.toggle('open'); }

function switchTab(tab, element) {
    document.querySelectorAll('.menu-item').forEach(el => el.classList.remove('active'));
    if (element) element.classList.add('active');
    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');

    const content = document.getElementById('content-area');
    if (tab === 'schedule') renderSchedule();
    else if (tab === 'journal') renderJournal();
    else if (tab === 'settings') renderSettings();
    else content.innerHTML = `<div style="text-align:center; margin-top:50px; color:#64748b;"><h2>В разработке</h2></div>`;
}

// --- РАСПИСАНИЕ ---
function renderSchedule() {
    const content = document.getElementById('content-area');
    const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const times = ['07:00', '08:00', '09:00', '10:00'];
    
    let html = `
        <div class="schedule-header-bar">
            <div class="schedule-title">Расписание уроков</div>
            <div style="display:flex; gap:10px;">
                <div class="schedule-date-picker">
                    <span>‹</span> 07 – 13 сентября 2026 года <span>›</span>
                </div>
                <button class="btn-icon" style="background:white; color:black; border:1px solid #ccc;">
                    ⚙️ Настройки отображения
                </button>
            </div>
        </div>
        
        <div class="schedule-grid">
            <div class="grid-header" style="background:#f8fafc;"></div>
            ${days.map((d, i) => `<div class="grid-header">${10 + i} сентября<br>${d}</div>`).join('')}
            
            <div class="grid-time-col">
                ${times.map(t => `<div class="time-slot">${t}</div>`).join('')}
            </div>
            
            <!-- ПН -->
            <div class="grid-day-col">
                <div class="time-slot" style="border-bottom:none;"></div>
                <div class="time-slot" style="border-bottom:none;"></div>
                <div class="schedule-lesson-block" style="top: 125px;">
                    <div class="lesson-time">2. 08:55 - 09:40 | каб. Тe1</div>
                    <div class="lesson-title">Математика 4-А</div>
                    <div class="lesson-sub">Учитель: Иванова А.С.</div>
                    <div class="lesson-icons"><span class="icon-house">🏠</span></div>
                    <div class="lesson-hover-actions">
                        <button onclick="openJournalFromSchedule()">К журналу</button>
                        <button>К уроку</button>
                    </div>
                </div>
            </div>
            
            <!-- ВТ -->
            <div class="grid-day-col">
                <div class="time-slot" style="border-bottom:none;"></div>
                <div class="time-slot" style="border-bottom:none;"></div>
                <div class="schedule-lesson-block" style="top: 125px;">
                    <div class="lesson-time">1. 08:05 - 08:50 | каб. Тe1</div>
                    <div class="lesson-title">Русский язык 7-А 111</div>
                    <div class="lesson-sub">Русский язык как развивающееся...</div>
                    <div class="lesson-icons"><span class="icon-house" style="color:#dc2626;">🏠</span></div>
                    <div class="lesson-hover-actions">
                        <button onclick="openJournalFromSchedule()">К журналу</button>
                        <button>К уроку</button>
                    </div>
                </div>
                <div class="schedule-lesson-block" style="top: 250px;">
                    <div class="lesson-time">2. 08:55 - 09:40 | каб. Тe1</div>
                    <div class="lesson-title">Математика 4-А...</div>
                    <div class="lesson-icons"><span class="icon-house" style="color:#dc2626;">🏠</span></div>
                    <div class="lesson-hover-actions">
                        <button onclick="openJournalFromSchedule()">К журналу</button>
                        <button>К уроку</button>
                    </div>
                </div>
            </div>

            <!-- СР -->
            <div class="grid-day-col">
                 <div class="time-slot" style="border-bottom:none;"></div>
                 <div class="schedule-lesson-block" style="top: 5px;">
                    <div class="lesson-time">1. 08:00 - 08:45 | каб. Тe1</div>
                    <div class="lesson-title">Математика 4-А УД4А</div>
                    <div class="lesson-icons"><span class="icon-house" style="color:#16a34a;">🏠</span></div>
                    <div class="lesson-hover-actions">
                        <button onclick="openJournalFromSchedule()">К журналу</button>
                        <button>К уроку</button>
                    </div>
                </div>
                <div class="schedule-lesson-block" style="top: 125px; border:1px solid #007bff;">
                    <div class="lesson-time">2. 08:55 - 09:40 | каб. Тe1</div>
                    <div class="lesson-title">Иностранный (английский) язык 4-А 1</div>
                    <div class="lesson-sub">Девочки 123</div>
                    <div class="lesson-icons"><span class="icon-house" style="color:#dc2626;">🏠</span></div>
                    <div class="lesson-hover-actions">
                        <button onclick="openJournalFromSchedule()">К журналу</button>
                        <button>К уроку</button>
                    </div>
                </div>
            </div>

            <!-- ЧТ -->
            <div class="grid-day-col">
                <div class="schedule-lesson-block" style="top: 5px;">
                    <div class="lesson-time">1. 07:55 - 08:25 | каб. Тe1</div>
                    <div class="lesson-title">География 7-А 111</div>
                    <div class="lesson-icons"><span class="icon-house" style="color:#dc2626;">🏠</span></div>
                    <div class="lesson-hover-actions">
                        <button onclick="openJournalFromSchedule()">К журналу</button>
                        <button>К уроку</button>
                    </div>
                </div>
            </div>

            <!-- ПТ -->
            <div class="grid-day-col"></div>

            <!-- СБ -->
            <div class="grid-day-col">
                <div class="schedule-lesson-block" style="top: 5px;">
                    <div class="lesson-time">1. 08:00 - 08:25 | каб. Тe1</div>
                    <div class="lesson-title">Алгебра ...</div>
                    <div class="lesson-icons"><span class="icon-house" style="color:#dc2626;">🏠</span></div>
                    <div class="lesson-hover-actions">
                        <button onclick="openJournalFromSchedule()">К журналу</button>
                        <button>К уроку</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    content.innerHTML = html;
}

function openJournalFromSchedule() {
    const menuItems = document.querySelectorAll('.menu-item');
    for (let item of menuItems) {
        if (item.innerText.includes('Журналы классов')) { switchTab('journal', item); break; }
    }
}

// --- ЖУРНАЛ ---
function renderJournal() {
    const content = document.getElementById('content-area');
    const isTeacher = currentUser.role === 'teacher';
    
    let html = `
        <div class="journal-header">
            <div class="journal-title"><span style="cursor:pointer;" onclick="switchTab('schedule', document.querySelectorAll('.menu-item')[0])">←</span> Журнал Математика 4-А класс</div>
        </div>
        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th class="student-name" style="vertical-align: bottom; padding-bottom: 5px;">Список учащихся</th>
                        ${dates.map(date => `
                            <th class="date-header" onclick="${isTeacher ? `openHWModal('${date}')` : ''}">
                                <div style="font-size:10px; margin-bottom:2px;">🏠</div><div>${date}</div>
                            </th>
                        `).join('')}
                        <th class="date-header" style="background:#f1f5f9; font-weight:bold;">Ср. балл</th>
                    </tr>
                </thead>
                <tbody>
    `;

    students.forEach(student => {
        html += `<tr><td class="student-name">${student}</td>`;
        let total = 0, count = 0;
        dates.forEach(date => {
            const gradeObj = grades[student] && grades[student][date] ? grades[student][date] : null;
            const grade = gradeObj ? gradeObj.mark : '';
            if (grade && grade !== 'Н') { total += parseInt(grade); count++; }
            html += `<td class="grade-cell" onclick="${isTeacher ? `openGradeModal('${student}', '${date}')` : ''}">
                         ${grade ? `<span class="mark-${grade}">${grade}</span>` : ''}
                     </td>`;
        });
        const avg = count > 0 ? (total / count).toFixed(2) : '';
        html += `<td style="font-weight:bold; background:#f8fafc; font-size:9px;">${avg}</td></tr>`;
    });

    html += `</tbody></table></div>`;
    content.innerHTML = html;
}

// --- ОКНО ОЦЕНОК ---
function openGradeModal(student, date) {
    activeCell = { student, date, selectedGrade: null };
    document.getElementById('gm-student-name').innerText = student;
    document.getElementById('gm-date').innerText = date;
    
    document.getElementById('gm-absent').checked = false;
    document.getElementById('gm-point').checked = false;
    document.getElementById('gm-comment').value = '';
    document.getElementById('gm-topic').value = '';
    document.getElementById('gm-date-fix').value = '';
    document.querySelectorAll('.grade-btn-new').forEach(btn => btn.classList.remove('active'));

    const existing = grades[student] && grades[student][date];
    if (existing) {
        if (existing.mark) {
            const btn = Array.from(document.querySelectorAll('.grade-btn-new')).find(b => b.innerText === existing.mark);
            if (btn) btn.classList.add('active');
            activeCell.selectedGrade = existing.mark;
        }
        document.getElementById('gm-comment').value = existing.comment || '';
        document.getElementById('gm-topic').value = existing.topic || '';
    }
    document.getElementById('grade-modal').classList.add('active');
}

function selectGradeBtn(btn, grade) {
    document.querySelectorAll('.grade-btn-new').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeCell.selectedGrade = grade;
}

async function saveGrade() {
    if (!activeCell.student || !activeCell.date) return;
    
    const isAbsent = document.getElementById('gm-absent').checked;
    const isPoint = document.getElementById('gm-point').checked;
    const comment = document.getElementById('gm-comment').value;
    const topic = document.getElementById('gm-topic').value;
    const gradeType = document.getElementById('gm-type').value;
    const dateFix = document.getElementById('gm-date-fix').value;
    
    let gradeData = null;
    if (isAbsent) {
        gradeData = { mark: 'Н' };
    } else if (activeCell.selectedGrade) {
        gradeData = { mark: activeCell.selectedGrade, isPoint, comment, topic, gradeType, dateFix };
    }

    try {
        await fetch(`${API_URL}/grade`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student: activeCell.student, date: activeCell.date, gradeData })
        });
        
        if (!grades[activeCell.student]) grades[activeCell.student] = {};
        if (gradeData) grades[activeCell.student][activeCell.date] = gradeData;
        else delete grades[activeCell.student][activeCell.date];

        closeModal('grade-modal');
        renderJournal();
    } catch (e) {
        alert('Ошибка сохранения на сервере');
    }
}

async function deleteGrade() {
    if (!activeCell.student || !activeCell.date) return;
    try {
        await fetch(`${API_URL}/grade`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student: activeCell.student, date: activeCell.date, gradeData: null })
        });
        if (grades[activeCell.student]) delete grades[activeCell.student][activeCell.date];
        closeModal('grade-modal');
        renderJournal();
    } catch (e) {
        alert('Ошибка удаления');
    }
}

// --- ДЗ ---
function openHWModal(date) {
    activeCell.date = date;
    document.getElementById('hw-modal-title').innerText = `ДЗ на ${date}`;
    document.getElementById('hw-text').value = homeworks[date] || '';
    document.getElementById('hw-modal').classList.add('active');
}

async function saveHomework() {
    if (!activeCell.date) return;
    const text = document.getElementById('hw-text').value;
    try {
        await fetch(`${API_URL}/homework`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date: activeCell.date, text })
        });
        homeworks[activeCell.date] = text;
        closeModal('hw-modal');
        alert('ДЗ сохранено!');
    } catch (e) {
        alert('Ошибка сервера');
    }
}

// --- НАСТРОЙКИ ---
function renderSettings() {
    document.getElementById('content-area').innerHTML = `
        <div class="journal-header"><div class="journal-title">Настройки профиля</div></div>
        <div style="background:white; padding:20px; border-radius:8px; max-width:500px;">
            <div class="form-group"><label class="form-label">Имя</label><input type="text" id="settings-name" class="form-control" value="${currentUser.name}"></div>
            <div class="form-group"><label class="form-label">Новый пароль</label><input type="password" id="settings-pass" class="form-control" placeholder="Оставьте пустым, чтобы не менять"></div>
            <div class="form-group"><label class="form-label">Ссылка на аватар (URL)</label><input type="text" id="settings-avatar" class="form-control" value="${currentUser.avatar || ''}"></div>
            <button class="btn-solid" onclick="saveProfile()">Сохранить</button>
        </div>
    `;
}

async function saveProfile() {
    const newName = document.getElementById('settings-name').value.trim();
    const newPass = document.getElementById('settings-pass').value;
    const newAvatar = document.getElementById('settings-avatar').value.trim();
    if (!newName) return alert('Имя не может быть пустым');
    
    try {
        const res = await fetch(`${API_URL}/profile`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login: currentUser.login, newName, newPassword: newPass, newAvatar })
        });
        const data = await res.json();
        
        if (data.success) {
            currentUser = data.user;
            localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser));
            updateUserInfo();
            alert('Профиль обновлен на сервере!');
        }
    } catch (e) {
        alert('Ошибка сохранения профиля');
    }
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
    activeCell = { student: null, date: null, selectedGrade: null };
}

window.onclick = function(event) { if (event.target.classList.contains('modal')) event.target.classList.remove('active'); } 
