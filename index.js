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
let currentScheduleDate = ''; 
let activeCell = { studentLogin: null, studentName: null, date: null, selectedGrade: null };
let activeLesson = { date: null, subject: null, files: [] };
let activeDateAction = { date: null, type: null };
let currentLessonText = '';
const API_URL = '/api';

function getTodayStr() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function escapeHtml(unsafe) {
    if (typeof unsafe !== 'string') return unsafe || '';
    return unsafe
         .replace(/&/g, "&amp;").replace(/</g, "&lt;")
         .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}

document.addEventListener('DOMContentLoaded', async () => {
    if (localStorage.getItem('mesh_theme') === 'dark') {
        document.body.classList.add('dark-theme');
        document.documentElement.style.backgroundColor = '#0f172a';
    }
    currentScheduleDate = getTodayStr();
    
    const savedUser = sessionStorage.getItem('mesh_currentUser') || localStorage.getItem('mesh_currentUser');
    if (savedUser) { 
        try {
            currentUser = JSON.parse(savedUser); 
            await initApp(); 
        } catch(e) { 
            sessionStorage.removeItem('mesh_currentUser');
            localStorage.removeItem('mesh_currentUser');
            document.getElementById('auth-screen').style.display = 'flex'; 
        }
    } 
    else { document.getElementById('auth-screen').style.display = 'flex'; }
});

document.addEventListener('keydown', (e) => {
    if (e.repeat) return; 
    const tag = document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') return;
    if (document.querySelector('.modal.active')) return;

    if (document.querySelector('.highlight-active-cell')) {
        if (['2', '3', '4', '5'].includes(e.key)) {
            const cell = document.querySelector('.highlight-active-cell');
            const login = cell.dataset.login;
            const date = cell.dataset.date;
            if (login && date) quickSetGrade(login, date, e.key);
        }
    }
});

async function quickSetGrade(login, date, mark) {
    const gradeData = { mark, gradeType: 'Ответ на уроке', isPoint: false, comment: '', subject: currentSubject };
    try {
        await fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentLogin: login, date, gradeData }) });
        await fetchData(); renderJournal();
    } catch(e) { alert('Ошибка сети. Проверьте подключение.'); }
}

// ФИКС 14-ГО АУДИТА: обработка ошибки сети при смене темы
function toggleTheme() {
    document.body.classList.toggle('dark-theme');
    const isDark = document.body.classList.contains('dark-theme');
    localStorage.setItem('mesh_theme', isDark ? 'dark' : 'light');
    
    if(currentUser) {
        const newTheme = isDark ? 'dark' : 'light';
        fetch(`${API_URL}/profile`, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ 
                login: currentUser.login, 
                newName: currentUser.name, 
                newTheme 
            }) 
        }).then(r => r.json()).then(data => {
            if (data.success && data.user) {
                currentUser = data.user;
                localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser));
                sessionStorage.setItem('mesh_currentUser', JSON.stringify(currentUser));
            }
        }).catch(e => console.warn('Тема сохранена только локально:', e));
    }
}

function toggleMenu() { document.getElementById('sidebar').classList.toggle('open'); }

async function initApp() {
    document.getElementById('auth-screen').style.display = 'none';
    updateUserInfo(); 
    await fetchData(); 
    buildMenu();
    
    if (currentUser.theme === 'dark') {
        document.body.classList.add('dark-theme');
        localStorage.setItem('mesh_theme', 'dark');
    } else if (currentUser.theme === 'light') {
        document.body.classList.remove('dark-theme');
        localStorage.setItem('mesh_theme', 'light');
    }

    if (currentUser.role === 'teacher') switchTab('journal'); else switchTab('schedule');
}

async function fetchData() {
    try {
        const [dataRes, classesRes, usersRes, subjectsRes] = await Promise.all([
            fetch(`${API_URL}/data`), fetch(`${API_URL}/classes`), fetch(`${API_URL}/users`), fetch(`${API_URL}/subjects`)
        ]);
        const data = await dataRes.json();
        grades = data.grades || {}; homeworks = data.homeworks || {}; tests = data.tests || {};
        customSchedule = data.customSchedule || {};
        classes = await classesRes.json() || []; 
        allUsers = await usersRes.json() || []; 
        subjectsList = await subjectsRes.json() || [];
        
        currentClass = classes.length > 0 ? classes[0] : '';
        currentSubject = subjectsList.length > 0 ? subjectsList[0] : '';
    } catch (e) { console.error('Ошибка загрузки:', e); }
}

async function login() {
    const loginVal = document.getElementById('login-username').value;
    const passVal = document.getElementById('login-password').value;
    if (!loginVal || !passVal) return alert('Введите логин и пароль');
    try {
        const res = await fetch(`${API_URL}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: loginVal, password: passVal }) });
        const data = await res.json();
        if (data.success) { 
            currentUser = data.user; 
            localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser)); 
            sessionStorage.setItem('mesh_currentUser', JSON.stringify(currentUser)); 
            await initApp(); 
        } 
        else alert(data.message);
    } catch(e) { alert('Сервер недоступен.'); }
}

function logout() {
    currentUser = null; 
    localStorage.removeItem('mesh_currentUser'); 
    sessionStorage.removeItem('mesh_currentUser'); 
    grades = {}; homeworks = {}; tests = {}; customSchedule = {};
    allUsers = []; classes = []; subjectsList = [];
    
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('content-area').innerHTML = '';
    document.getElementById('sidebar-menu').innerHTML = '';
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('login-username').value = ''; document.getElementById('login-password').value = '';
}

function updateUserInfo() {
    if (!currentUser) return;
    document.getElementById('top-user-name').innerText = currentUser.name || 'Пользователь';
    document.getElementById('top-user-role').innerText = currentUser.role === 'teacher' ? 'УЧИТЕЛЬ' : 'УЧЕНИК';
    const safeName = currentUser.name || '?';
    document.getElementById('top-user-avatar').innerHTML = currentUser.avatar ? `<img src="${currentUser.avatar}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;">` : (safeName.charAt(0) || '?');
}

function buildMenu() {
    if (!currentUser) return;
    const menu = document.getElementById('sidebar-menu');
    if (currentUser.role === 'teacher') {
        menu.innerHTML = `
            <div class="menu-item active" onclick="switchTab('journal')"><div class="menu-item-left"><span class="icon">📓</span> Журналы</div></div>
            <div class="menu-item" onclick="switchTab('schedule')"><div class="menu-item-left"><span class="icon">📅</span> Расписание</div></div>
            <div class="menu-item" onclick="switchTab('settings')"><div class="menu-item-left"><span class="icon">⚙️</span> Настройки</div></div>`;
    } else {
        menu.innerHTML = `
            <div class="menu-item active" onclick="switchTab('schedule')"><div class="menu-item-left"><span class="icon">📅</span> Расписание</div></div>
            <div class="menu-item" onclick="switchTab('settings')"><div class="menu-item-left"><span class="icon">⚙️</span> Настройки</div></div>`;
    }
}

function switchTab(tab) {
    document.querySelectorAll('.menu-item').forEach(el => el.classList.remove('active'));
    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');
    if (tab === 'schedule') renderSchedule();
    else if (tab === 'journal') renderJournal();
    else if (tab === 'settings') renderSettings();
}

function renderJournal() {
    const content = document.getElementById('content-area');
    if (!currentClass || !currentSubject) {
        content.innerHTML = `<div style="text-align:center; padding:50px; color:#64748b;">Нет доступных классов или предметов. Добавьте их в настройках.</div>`;
        return;
    }

    const students = allUsers.filter(u => u.role === 'student');
    const weekDates = [];
    
    let d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); 
    d.setDate(diff); 

    for(let i=0; i<7; i++) {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const dayStr = String(d.getDate()).padStart(2, '0');
        weekDates.push(`${year}-${month}-${dayStr}`);
        d.setDate(d.getDate() + 1);
    }

    let html = `
        <div class="journal-controls">
            <div class="journal-controls-left">
                <select class="class-selector" onchange="currentClass = this.value; renderJournal()">${classes.map(c => `<option value="${c}" ${c === currentClass ? 'selected' : ''}>${c} класс</option>`).join('')}</select>
                <select class="class-selector" onchange="currentSubject = this.value; renderJournal()">${subjectsList.map(s => `<option value="${s}" ${s === currentSubject ? 'selected' : ''}>${s}</option>`).join('')}</select>
                <button class="btn-outline" onclick="exportToCSV()" style="display:flex; align-items:center; gap:5px;">📥 Скачать</button>
            </div>
        </div>
        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th class="student-name" rowspan="2" style="vertical-align: bottom; padding-bottom: 5px;">Список учащихся</th>
                        <th colspan="${weekDates.length}" style="font-size:10px; color:#999; text-transform:uppercase;">Текущая неделя</th>
                        <th rowspan="2" style="background:var(--card-bg); width:50px; font-size:10px; vertical-align:bottom;">ср. балл</th>
                    </tr>
                    <tr>
    `;

    weekDates.forEach((date) => {
        const dArr = date.split('-');
        const dateStr = `${dArr[2]}.${dArr[1]}`;
        html += `<th class="date-header" onclick="openDateActionModal('${date}')"><div style="font-size:12px; margin-bottom:2px;">🏠</div><div>${dateStr}</div></th>`;
    });
    html += `</tr></thead><tbody>`;

    students.forEach((studentObj, rowIndex) => {
        let total = 0, count = 0;
        let rowHtml = `<tr class="journal-row" data-row="${rowIndex}"><td class="student-name">${escapeHtml(studentObj.name)}</td>`;
        
        weekDates.forEach((date, colIndex) => {
            const cellData = grades[studentObj.login] && grades[studentObj.login][date] ? grades[studentObj.login][date] : [];
            const validGrades = Array.isArray(cellData) ? cellData.filter(g => !g.subject || g.subject === currentSubject) : [];
            
            let displayMark = ''; let isPoint = false; let isTest = false;
            if (validGrades.length > 0) {
                displayMark = validGrades[validGrades.length - 1].mark;
                isPoint = validGrades[validGrades.length - 1].isPoint;
                isTest = validGrades[validGrades.length - 1].gradeType === 'Контрольная работа';
                validGrades.forEach(g => { if (g.mark && g.mark !== 'Н') { total += parseInt(g.mark); count++; } });
            }

            let tdClasses = 'grade-cell';
            if (isPoint) tdClasses += ' cell-point';
            if (isTest) tdClasses += ' cell-test';

            rowHtml += `<td class="${tdClasses}" data-col="${colIndex + 1}" data-login="${studentObj.login}" data-date="${date}"
                        onmouseenter="highlightCell(this, ${colIndex + 1}, ${rowIndex}); showTooltip(event, this)"
                        onmouseleave="removeHighlight(); hideTooltip()" 
                        onclick="openGradeModalFromCell(this)">
                ${displayMark ? `<span class="mark-${displayMark}">${displayMark}</span>` : ''}
            </td>`;
        });
        const avg = count > 0 ? (total / count).toFixed(2) : '';
        rowHtml += `<td style="font-weight:bold; background:var(--card-bg); font-size:12px;">${avg}</td></tr>`;
        html += rowHtml;
    });
    html += `</tbody></table></div>`;
    content.innerHTML = html;
}

function openGradeModalFromCell(el) {
    const login = el.dataset.login;
    const date = el.dataset.date;
    const studentObj = allUsers.find(u => u.login === login);
    openGradeModal(login, studentObj ? studentObj.name : login, date);
}

function exportToCSV() {
    let d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); 
    d.setDate(diff); 

    let csvHeaders = `"Ученик";`;
    const weekDates = [];
    for(let i=0; i<7; i++) {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const dayStr = String(d.getDate()).padStart(2, '0');
        weekDates.push(`${year}-${month}-${dayStr}`);
        csvHeaders += `"${d.getDate()}.${d.getMonth()+1}";`;
        d.setDate(d.getDate() + 1);
    }
    csvHeaders += `"Средний балл"\n`;

    let csv = csvHeaders;
    const students = allUsers.filter(u => u.role === 'student');
    students.forEach(studentObj => {
        let row = `"${escapeHtml(studentObj.name).replace(/"/g, '""')}"`;
        let total = 0, count = 0;
        weekDates.forEach(dateStr => {
            const cellData = grades[studentObj.login] && grades[studentObj.login][dateStr] ? grades[studentObj.login][dateStr] : [];
            const validGrades = Array.isArray(cellData) ? cellData.filter(g => !g.subject || g.subject === currentSubject) : [];
            if (validGrades.length > 0) {
                const mark = validGrades[validGrades.length - 1].mark;
                row += `;"${mark}"`;
                if (mark !== 'Н') { total += parseInt(mark); count++; }
            } else { row += `;""`; }
        });
        row += `;"${count > 0 ? (total/count).toFixed(2) : ''}"`;
        csv += row + "\n";
    });

    const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob);
    link.download = `Журнал_${currentClass}_${currentSubject}.csv`; link.click();
}

function renderSchedule() {
    const content = document.getElementById('content-area');
    if (!currentClass) {
        content.innerHTML = `<div style="text-align:center; padding:50px; color:#64748b;">Нет доступных классов.</div>`;
        return;
    }

    const isTeacher = currentUser.role === 'teacher';
    const dayLessons = (customSchedule[currentScheduleDate] || []).filter(l => l.classId === currentClass);
    
    let html = `
        <div class="schedule-header" style="display:flex; justify-content:space-between; margin-bottom:15px; align-items:center; flex-wrap:wrap; gap:10px;">
            <div style="font-size:18px; font-weight:bold;">Расписание на ${currentScheduleDate.split('-').reverse().join('.')}</div>
            <div style="display:flex; gap:10px;">
                <input type="date" class="class-selector" value="${currentScheduleDate}" onchange="currentScheduleDate = this.value; renderSchedule()">
                ${isTeacher ? `<select class="class-selector" onchange="currentClass = this.value; renderSchedule()">${classes.map(c => `<option value="${c}" ${c === currentClass ? 'selected' : ''}>${c} класс</option>`).join('')}</select>` : ''}
            </div>
        </div>
        <div class="schedule-list">
    `;

    if (dayLessons.length === 0) html += `<div style="text-align:center; color:#64748b; padding:20px;">На этот день уроков нет.</div>`;

    dayLessons.forEach((lesson, index) => {
        html += `
            <div class="lesson-card" style="background:var(--card-bg); color:var(--text-color); border-left: 4px solid var(--primary-blue); padding: 15px; border-radius: 8px; margin-bottom: 10px; position: relative;">
                <div class="lesson-time" style="color:#64748b; font-size:12px; font-weight:bold; margin-bottom:5px;">${lesson.time}</div>
                <div class="lesson-subject" style="font-weight:bold; font-size:16px; color:#0d47a1;">${escapeHtml(lesson.subject)}</div>
                ${lesson.topic ? `<div class="lesson-topic" style="font-size:13px; color:var(--text-color); margin-top:5px;">Тема: ${escapeHtml(lesson.topic)}</div>` : ''}
                <div style="color:#64748b; font-size:12px; margin-top:5px;">Учитель: ${escapeHtml(lesson.teacher || 'Не указан')}</div>
                ${isTeacher ? `
                <div class="lesson-hover-actions" style="display:flex; gap:5px; margin-top:10px;">
                    <button onclick="switchTab('journal')" style="font-size:11px; padding:5px 10px; border:1px solid var(--primary-blue); background:transparent; color:var(--primary-blue); border-radius:4px; cursor:pointer;">К журналу</button>
                    <button onclick="openLessonModal('${currentScheduleDate}', '${escapeHtml(lesson.subject)}')" style="font-size:11px; padding:5px 10px; border:1px solid var(--primary-blue); background:transparent; color:var(--primary-blue); border-radius:4px; cursor:pointer;">К уроку (ДЗ)</button>
                    <button style="font-size:11px; padding:5px 10px; border:1px solid red; background:transparent; color:red; border-radius:4px; cursor:pointer;" onclick="deleteLesson('${currentScheduleDate}', ${index})">Удалить</button>
                </div>` : ''}
            </div>
        `;
    });
    html += `</div>`;

    if (isTeacher) {
        const teacherOptions = allUsers.filter(u => u.role === 'teacher').map(t => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`).join('');
        const subjectOptions = subjectsList.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        html += `
            <div class="settings-section" style="margin-top:20px;">
                <h3>Добавить урок (${currentClass})</h3>
                <div class="form-row">
                    <input type="date" id="sch-date" class="form-control" value="${currentScheduleDate}" style="flex:1;">
                    <input type="time" id="sch-time" class="form-control" style="flex:1;">
                </div>
                <div class="form-row">
                    <select id="sch-subject" class="form-control" style="flex:1;">${subjectOptions}</select>
                    <input type="text" id="sch-topic" class="form-control" placeholder="Тема урока" style="flex:1;">
                </div>
                <div class="form-row">
                    <select id="sch-teacher" class="form-control" style="flex:1;">${teacherOptions}</select>
                    <button class="btn-solid" onclick="addLesson()" id="btn-add-lesson">Добавить урок</button>
                </div>
            </div>
        `;
    }
    content.innerHTML = html;
}

async function addLesson() {
    const btn = document.getElementById('btn-add-lesson');
    if(btn) { btn.disabled = true; btn.innerText = 'Добавление...'; }
    
    try {
        const date = document.getElementById('sch-date').value;
        const time = document.getElementById('sch-time').value;
        const subject = document.getElementById('sch-subject').value;
        const topic = document.getElementById('sch-topic').value;
        const teacher = document.getElementById('sch-teacher').value;
        if (!date || !time) { alert('Заполните дату и время'); return; }
        
        await fetch(`${API_URL}/schedule`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, lesson: { classId: currentClass, time, subject, topic, teacher } }) });
        await fetchData(); 
        currentScheduleDate = date; 
        renderSchedule();
    } catch(e) {
        alert('Ошибка сети');
    } finally {
        if(btn) { btn.disabled = false; btn.innerText = 'Добавить урок'; }
    }
}

async function deleteLesson(date, index) {
    if (!confirm('Удалить урок?')) return;
    await fetch(`${API_URL}/schedule/${date}/${index}`, { method: 'DELETE' });
    await fetchData(); renderSchedule();
}

function openLessonModal(date, subject) {
    activeLesson = { date, subject, files: [] }; 
    document.getElementById('lm-title').innerText = subject;
    document.getElementById('lm-date').innerText = date.split('-').reverse().join('.');
    const hwData = homeworks[date] && homeworks[date][subject] ? homeworks[date][subject] : null;
    currentLessonText = hwData && hwData.text ? hwData.text : '';
    renderHomeworkPane(hwData);
    document.getElementById('lesson-modal').classList.add('active');
}

function renderHomeworkPane(hwData) {
    const pane = document.getElementById('lm-hw-content');
    const oldFooter = document.querySelector('.lm-right .lm-footer');
    if (oldFooter) oldFooter.remove(); 
    
    if (!hwData || (!hwData.text && (!hwData.files || hwData.files.length === 0))) {
        pane.innerHTML = `
            <div class="hw-empty-img" style="text-align:center; margin-bottom:20px;">
                <svg viewBox="0 0 200 150" width="200" height="150"><circle cx="100" cy="75" r="70" fill="#f0f4f8"/><path d="M70 100 Q100 130 130 100" stroke="#a0aec0" stroke-width="5" fill="none"/><circle cx="80" cy="70" r="5" fill="#a0aec0"/><circle cx="120" cy="70" r="5" fill="#a0aec0"/></svg>
            </div>
            <div style="text-align: center; color: var(--text-color); font-weight: 500; margin-bottom: 10px;">Домашнее задание отсутствует</div>
        `;
        const footerDiv = document.createElement('div');
        footerDiv.className = 'lm-footer'; footerDiv.style.padding = '15px 20px'; footerDiv.style.borderTop = '1px solid var(--border-color)'; footerDiv.style.textAlign = 'center';
        footerDiv.innerHTML = `<button class="btn-add-hw" style="width:100%; padding:12px; border:2px solid var(--border-color); background:transparent; color:var(--text-color); border-radius:8px; cursor:pointer;" onclick="initHomeworkForm()">+ Создать домашнее задание</button>`;
        document.querySelector('.lm-right').appendChild(footerDiv);
    } else {
        let filesHtml = '';
        if (hwData.files && hwData.files.length > 0) {
            filesHtml = `<div class="hw-files" style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:10px;">` + hwData.files.map(f => `<div class="file-chip" style="background:var(--border-color); padding:5px 10px; border-radius:15px; font-size:12px;">📎 ${escapeHtml(f)}</div>`).join('') + `</div>`;
            activeLesson.files = [...hwData.files];
        }
        pane.innerHTML = `
            <div class="hw-form" style="display:flex; flex-direction:column; height:100%;">
                <textarea class="hw-textarea" id="lm-hw-text" placeholder="Введите текст домашнего задания...">${escapeHtml(hwData.text)}</textarea>
                <div id="lm-files-container">${filesHtml}</div>
                <div style="display:flex; justify-content:space-between;">
                    <button class="btn-outline" onclick="document.getElementById('hw-file-input').click()">+ Прикрепить файл</button>
                    <input type="file" id="hw-file-input" style="display:none;" multiple onchange="handleFileAttach(event)">
                    <button class="btn-solid" onclick="saveHomeworkFromModal()" id="btn-save-hw">Сохранить</button>
                </div>
            </div>
        `;
    }
}

function initHomeworkForm() { 
    activeLesson.files = []; 
    currentLessonText = '';
    renderHomeworkPane({ text: '', files: [] }); 
}

function handleFileAttach(event) {
    const files = event.target.files;
    const container = document.getElementById('lm-files-container');
    for (let i = 0; i < files.length; i++) {
        activeLesson.files.push(files[i].name);
        container.innerHTML += `<div class="file-chip" style="background:var(--border-color); padding:5px 10px; border-radius:15px; font-size:12px; margin-bottom:5px;">📎 ${escapeHtml(files[i].name)}</div>`;
    }
}

async function saveHomeworkFromModal() {
    const btn = document.getElementById('btn-save-hw');
    if(btn) { btn.disabled = true; btn.innerText = 'Сохранение...'; }

    try {
        const text = document.getElementById('lm-hw-text').value;
        if (text.length > 5000) { alert('Текст слишком длинный (макс 5000 символов)'); return; }
        await fetch(`${API_URL}/homework`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: activeLesson.date, subject: activeLesson.subject, text, files: activeLesson.files }) });
        if(!homeworks[activeLesson.date]) homeworks[activeLesson.date] = {};
        homeworks[activeLesson.date][activeLesson.subject] = { text, files: activeLesson.files };
        currentLessonText = text;
        alert('ДЗ сохранено!'); closeModal('lesson-modal');
    } catch(e) {
        alert('Ошибка сети');
    } finally {
        if(btn) { btn.disabled = false; btn.innerText = 'Сохранить'; }
    }
}

function openDateActionModal(date) {
    activeDateAction.date = date; document.getElementById('da-title').innerText = `Действие на ${date.split('-').reverse().join('.')}`;
    document.getElementById('date-action-modal').classList.add('active');
}

function openDateActionModalForHW(type) {
    closeModal('date-action-modal'); activeDateAction.type = type;
    document.getElementById('ht-title').innerText = type === 'hw' ? 'Домашнее задание' : 'Контрольная работа';
    document.getElementById('ht-subject').value = currentSubject;
    if (type === 'hw') document.getElementById('ht-text').value = (homeworks[activeDateAction.date]?.[currentSubject]?.text) || '';
    else document.getElementById('ht-text').value = (tests[activeDateAction.date]?.[currentSubject]) || '';
    document.getElementById('hw-test-modal').classList.add('active');
}

async function saveHwOrTest() {
    const subject = document.getElementById('ht-subject').value;
    const text = document.getElementById('ht-text').value;
    try {
        if (activeDateAction.type === 'hw') await fetch(`${API_URL}/homework`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: activeDateAction.date, subject, text, files: [] }) });
        else await fetch(`${API_URL}/test`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: activeDateAction.date, subject, text }) });
        await fetchData(); closeModal('hw-test-modal'); renderJournal();
    } catch(e) { alert('Ошибка сети'); }
}

async function renderSettings() {
    const content = document.getElementById('content-area');
    const students = allUsers.filter(u => u.role === 'student');
    const teachers = allUsers.filter(u => u.role === 'teacher');
    let html = `
        <div style="font-size:18px; font-weight:bold; margin-bottom:15px;">Настройки</div>
        <div class="settings-section">
            <h3>Мой профиль</h3>
            <div class="form-row">
                <input type="text" id="settings-name" class="form-control" value="${escapeHtml(currentUser.name)}" style="flex:1;">
            </div>
            <div class="form-row">
                <input type="password" id="settings-current-pass" class="form-control" placeholder="Текущий пароль (для смены)">
                <input type="password" id="settings-pass" class="form-control" placeholder="Новый пароль">
            </div>
            <div class="form-row" style="align-items:center;">
                <input type="file" id="settings-avatar-file" accept="image/*" class="form-control" onchange="handleAvatarUpload(event)" style="flex:1;">
                <img src="${currentUser.avatar || ''}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;" id="avatar-preview">
            </div>
            <button class="btn-solid" onclick="saveProfile()">Сохранить профиль</button>
        </div>`;

    if (currentUser.role === 'teacher') {
        html += `
            <div class="settings-section">
                <h3>Предметы</h3>
                <div class="user-list" style="max-height:100px;">${subjectsList.map(s => `<div class="user-row"><span>${escapeHtml(s)}</span></div>`).join('')}</div>
                <div class="form-row"><input type="text" id="new-subject-name" class="form-control" placeholder="Новый предмет"><button class="btn-solid" onclick="addSubject()">Добавить</button></div>
            </div>
            <div class="settings-section">
                <h3>Ученики (${students.length})</h3>
                <div class="user-list">${students.map(s => `<div class="user-row"><span>${escapeHtml(s.name)} (${escapeHtml(s.login)})</span><button class="btn-danger" onclick="deleteUser('${s.login}')">Удалить</button></div>`).join('')}</div>
                <div class="form-row">
                    <input type="text" id="new-s-name" class="form-control" placeholder="Имя">
                    <input type="text" id="new-s-login" class="form-control" placeholder="Логин">
                    <input type="text" id="new-s-pass" class="form-control" placeholder="Пароль">
                    <button class="btn-solid" onclick="addUser('student')">Добавить</button>
                </div>
            </div>`;
    }
    content.innerHTML = html;
}

function handleAvatarUpload(event) { 
    const file = event.target.files[0]; if (!file) return; 
    const reader = new FileReader(); 
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            const canvas = document.createElement('canvas');
            const MAX_WIDTH = 100; 
            const scale = MAX_WIDTH / img.width;
            canvas.width = MAX_WIDTH;
            canvas.height = img.height * scale;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            document.getElementById('avatar-preview').src = canvas.toDataURL('image/jpeg', 0.8);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file); 
}

// ФИКС 14-ГО АУДИТА: проверка текущего пароля
async function saveProfile() {
    try {
        const currentPass = document.getElementById('settings-current-pass')?.value || '';
        const newPass = document.getElementById('settings-pass').value;
        
        if (newPass && !currentPass) {
            return alert('Введите текущий пароль для смены пароля');
        }
        
        const res = await fetch(`${API_URL}/profile`, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ 
                login: currentUser.login,
                currentPassword: currentPass,
                newName: document.getElementById('settings-name').value, 
                newPassword: newPass, 
                newAvatar: document.getElementById('avatar-preview').src 
            }) 
        });
        const data = await res.json();
        if (data.success && data.user) {
            currentUser = data.user;
            localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser));
            sessionStorage.setItem('mesh_currentUser', JSON.stringify(currentUser));
            updateUserInfo();
            alert('Профиль сохранен!');
        } else {
            alert(data.message || 'Ошибка сохранения');
        }
    } catch(e) { alert('Ошибка сети'); }
}

async function addUser(role) {
    const p = role === 'student' ? 'new-s-' : 'new-t-';
    const name = document.getElementById(`${p}name`).value; const login = document.getElementById(`${p}login`).value; const password = document.getElementById(`${p}pass`).value;
    if(!name || !login || !password) return alert('Заполните все поля');
    const res = await fetch(`${API_URL}/users`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, login, password, role }) });
    if ((await res.json()).success) { await fetchData(); renderSettings(); } else alert('Логин занят');
}

async function deleteUser(login) { if (!confirm('Удалить пользователя?')) return; await fetch(`${API_URL}/users/${login}`, { method: 'DELETE' }); await fetchData(); renderSettings(); }
async function addSubject() { const subject = document.getElementById('new-subject-name').value.trim(); if (!subject) return; await fetch(`${API_URL}/subjects`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject }) }); await fetchData(); renderSettings(); }

function openGradeModal(studentLogin, studentName, date) {
    activeCell = { studentLogin, studentName, date, selectedGrade: null };
    document.getElementById('gm-student-name').innerText = studentName;
    document.getElementById('gm-date').innerText = date;
    document.getElementById('gm-absent').checked = false; document.getElementById('gm-point').checked = false;
    document.getElementById('fix-until-box').style.display = 'none'; document.getElementById('gm-comment').value = '';
    document.getElementById('gm-date-fix').value = ''; document.getElementById('gm-type').value = 'Ответ на уроке'; 
    document.querySelectorAll('.grade-btn-new').forEach(btn => btn.classList.remove('active'));
    document.getElementById('grade-modal').classList.add('active');
}

function selectGradeBtn(btn, grade) {
    document.querySelectorAll('.grade-btn-new').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); activeCell.selectedGrade = grade;
}

async function saveGrade() {
    const btn = document.getElementById('btn-save-grade');
    if(btn) { btn.disabled = true; btn.innerText = 'Добавление...'; }

    try {
        const isAbsent = document.getElementById('gm-absent').checked;
        const isPoint = document.getElementById('gm-point').checked;
        const comment = document.getElementById('gm-comment').value;
        const type = document.getElementById('gm-type').value;
        const dateFix = document.getElementById('gm-date-fix').value;
        let gradeData = null;
        if (isAbsent) gradeData = { mark: 'Н', gradeType: 'Не был' };
        else if (activeCell.selectedGrade) gradeData = { mark: activeCell.selectedGrade, isPoint, comment, gradeType: type, dateFix, subject: currentSubject };
        else { 
            alert('Выберите оценку!'); 
            return; 
        }

        await fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentLogin: activeCell.studentLogin, date: activeCell.date, gradeData }) });
        await fetchData(); closeModal('grade-modal'); renderJournal();
    } catch (e) {
        alert('Ошибка сети');
    } finally {
        if(btn) { btn.disabled = false; btn.innerText = 'Добавить'; }
    }
}

async function deleteGrade() {
    if(!confirm('Удалить последнюю оценку?')) return;
    const cellData = grades[activeCell.studentLogin] && grades[activeCell.studentLogin][activeCell.date] ? grades[activeCell.studentLogin][activeCell.date] : [];
    if (!Array.isArray(cellData) || cellData.length === 0) return closeModal('grade-modal');
    const index = cellData.length - 1;
    await fetch(`${API_URL}/grade/${activeCell.studentLogin}/${activeCell.date}/${index}`, { method: 'DELETE' });
    await fetchData(); closeModal('grade-modal'); renderJournal();
}

async function deleteAllGrades() {
    if(!confirm('Удалить ВСЕ оценки из этой клетки?')) return;
    await fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentLogin: activeCell.studentLogin, date: activeCell.date, gradeData: null }) });
    await fetchData(); closeModal('grade-modal'); renderJournal();
}

function highlightCell(cellElement, colIndex, rowIndex) {
    removeHighlight(); 
    const row = document.querySelector(`tr[data-row="${rowIndex}"]`); if (row) row.classList.add('highlight-row');
    const colCells = document.querySelectorAll(`[data-col="${colIndex}"]`); colCells.forEach(c => c.classList.add('highlight-col'));
    cellElement.classList.add('highlight-active-cell');
}

function removeHighlight() {
    document.querySelectorAll('.highlight-row').forEach(el => el.classList.remove('highlight-row'));
    document.querySelectorAll('.highlight-col').forEach(el => el.classList.remove('highlight-col'));
    document.querySelectorAll('.highlight-active-cell').forEach(el => el.classList.remove('highlight-active-cell'));
}

function showTooltip(e, el) {
    const login = el.dataset.login;
    const date = el.dataset.date;
    if (!login || !date) return;
    
    const cellData = grades[login] && grades[login][date] ? grades[login][date] : [];
    const validGrades = Array.isArray(cellData) ? cellData.filter(g => !g.subject || g.subject === currentSubject) : [];
    
    if (validGrades.length === 0) return;

    const tip = document.getElementById('dynamic-tooltip');
    const lastGrade = validGrades[validGrades.length - 1];
    let commentHtml = lastGrade.comment ? `<div class="tooltip-comment-box"><span>комментарий к оценке</span>${escapeHtml(lastGrade.comment)}</div>` : '';
    let listHtml = `<div class="tooltip-grades-box"><div class="tt-header">Оценки в ячейке</div>`;
    validGrades.forEach(g => {
        listHtml += `<div class="tt-item"><div class="tt-mark">${g.mark}</div><div class="tt-details"><div class="tt-type-label">форма контроля</div><div class="tt-type">${escapeHtml(g.gradeType || 'Ответ на уроке')}</div></div></div>`;
    });
    listHtml += `</div>`;

    tip.innerHTML = commentHtml + listHtml;
    tip.style.display = 'flex';
    
    let x = e.clientX + 15, y = e.clientY + 15;
    if (x + 250 > window.innerWidth) x = e.clientX - 250;
    if (y + 200 > window.innerHeight) y = e.clientY - 200;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
}

function hideTooltip() { document.getElementById('dynamic-tooltip').style.display = 'none'; }

// ФИКС 14-ГО АУДИТА: убрано ограничение currentLessonText !== '' для корректной работы
function closeModal(id) { 
    if(id === 'lesson-modal') {
        const currentText = document.getElementById('lm-hw-text')?.value;
        if(currentText !== undefined && currentText !== currentLessonText) {
            if(!confirm('Вы не сохранили изменения. Выйти без сохранения?')) return;
        }
    }
    document.getElementById(id).classList.remove('active'); 
}
