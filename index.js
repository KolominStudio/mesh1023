let currentUser = null;
let grades = {};
let homeworks = {};
let tests = {};
let customSchedule = {};
let classes = [];
let allUsers = [];
let subjectsList = [];
let customColumns = [];
let currentClass = '';
let currentSubject = '';
let currentScheduleDate = ''; 
let activeCell = { studentLogin: null, studentName: null, date: null, selectedGrade: null, editIndex: -1 };
let activeLesson = { date: null, subject: null, files: [] };
let activeDateAction = { date: null, type: null };
let currentLessonText = '';
const API_URL = '/api';

function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function escapeHtml(unsafe) {
    if (typeof unsafe !== 'string') return unsafe || '';
    return unsafe.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

document.addEventListener('DOMContentLoaded', async () => {
    if (localStorage.getItem('mesh_theme') === 'dark') {
        document.body.classList.add('dark-theme');
        document.documentElement.style.backgroundColor = '#0f172a';
    }
    currentScheduleDate = getTodayStr();
    
    const savedUser = sessionStorage.getItem('mesh_currentUser') || localStorage.getItem('mesh_currentUser');
    if (savedUser) { 
        try { currentUser = JSON.parse(savedUser); await initApp(); } 
        catch(e) { sessionStorage.removeItem('mesh_currentUser'); localStorage.removeItem('mesh_currentUser'); document.getElementById('auth-screen').style.display = 'flex'; }
    } 
    else { document.getElementById('auth-screen').style.display = 'flex'; }
});

document.addEventListener('keydown', (e) => {
    if (e.repeat) return; 
    const tag = document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') return;
    if (document.querySelector('.modal.active')) return;

    if (document.querySelector('.highlight-active-cell') && currentUser.role === 'teacher') {
        if (['2', '3', '4', '5'].includes(e.key)) {
            const cell = document.querySelector('.highlight-active-cell');
            const login = cell.dataset.login;
            const date = cell.dataset.date;
            const customType = cell.dataset.customtype || null;
            if (login && date) {
                const gradeData = { mark: e.key, gradeType: customType || 'Ответ на уроке', isPoint: false, comment: '', subject: currentSubject };
                fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentLogin: login, date, gradeData, requesterRole: currentUser.role }) })
                    .then(r => r.json()).then(data => { if (data.success) { fetchData().then(() => renderJournal()); } });
            }
        }
    }
});

function toggleTheme() {
    document.body.classList.toggle('dark-theme');
    const isDark = document.body.classList.contains('dark-theme');
    localStorage.setItem('mesh_theme', isDark ? 'dark' : 'light');
    if(currentUser) {
        fetch(`${API_URL}/profile`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: currentUser.login, newName: currentUser.name, newTheme: isDark ? 'dark' : 'light' }) })
        .then(r => r.json()).then(data => {
            if (data.success && data.user) {
                currentUser = data.user;
                localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser));
                sessionStorage.setItem('mesh_currentUser', JSON.stringify(currentUser));
            }
        }).catch(e => console.warn('Тема сохранена локально'));
    }
}

function toggleMenu() { document.getElementById('sidebar').classList.toggle('open'); }

async function initApp() {
    document.getElementById('auth-screen').style.display = 'none';
    updateUserInfo(); await fetchData(); buildMenu();
    if (currentUser.theme === 'dark') document.body.classList.add('dark-theme');
    else if (currentUser.theme === 'light') document.body.classList.remove('dark-theme');
    if (currentUser.role === 'teacher') switchTab('journal'); else switchTab('schedule');
}

async function fetchData() {
    try {
        const t = Date.now();
        const [dataRes, classesRes, usersRes, subjectsRes] = await Promise.all([
            fetch(`${API_URL}/data?t=${t}`, { cache: 'no-store' }),
            fetch(`${API_URL}/classes?t=${t}`, { cache: 'no-store' }),
            fetch(`${API_URL}/users?t=${t}`, { cache: 'no-store' }),
            fetch(`${API_URL}/subjects?t=${t}`, { cache: 'no-store' })
        ]);
        if (!dataRes.ok) throw new Error('Server returned ' + dataRes.status);
        
        const data = await dataRes.json();
        grades = data.grades || {}; 
        homeworks = data.homeworks || {}; 
        tests = data.tests || {};
        customSchedule = data.customSchedule || {};
        customColumns = data.customColumns || [];
        classes = await classesRes.json() || []; 
        allUsers = await usersRes.json() || []; 
        subjectsList = await subjectsRes.json() || [];
        
        if (!currentClass || !classes.includes(currentClass)) currentClass = classes[0] || '';
        if (!currentSubject || !subjectsList.includes(currentSubject)) currentSubject = subjectsList[0] || '';
    } catch (e) { 
        console.error('fetchData error:', e); 
        alert('Ошибка загрузки: ' + e.message + '\n\n1. Сервер запущен?\n2. Открыт http://localhost:3000?');
    }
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
    } catch(e) { alert('Сервер недоступен. Запустите npm start.'); }
}

function logout() {
    currentUser = null; 
    localStorage.removeItem('mesh_currentUser'); 
    sessionStorage.removeItem('mesh_currentUser'); 
    grades = {}; homeworks = {}; tests = {}; customSchedule = {};
    allUsers = []; classes = []; subjectsList = []; customColumns = [];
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
            <div class="menu-item active" data-tab="journal" onclick="switchTab('journal', this)"><div class="menu-item-left"><span class="icon">📓</span> Журналы</div></div>
            <div class="menu-item" data-tab="schedule" onclick="switchTab('schedule', this)"><div class="menu-item-left"><span class="icon">📅</span> Расписание</div></div>
            <div class="menu-item" data-tab="settings" onclick="switchTab('settings', this)"><div class="menu-item-left"><span class="icon">⚙️</span> Настройки</div></div>`;
    } else {
        menu.innerHTML = `
            <div class="menu-item active" data-tab="schedule" onclick="switchTab('schedule', this)"><div class="menu-item-left"><span class="icon">📅</span> Расписание</div></div>
            <div class="menu-item" data-tab="student_grades" onclick="switchTab('student_grades', this)"><div class="menu-item-left"><span class="icon">⭐</span> Мои оценки</div></div>
            <div class="menu-item" data-tab="student_hw" onclick="switchTab('student_hw', this)"><div class="menu-item-left"><span class="icon">📝</span> Домашние задания</div></div>
            <div class="menu-item" data-tab="settings" onclick="switchTab('settings', this)"><div class="menu-item-left"><span class="icon">⚙️</span> Настройки</div></div>`;
    }
}

function switchTab(tab, element) {
    document.querySelectorAll('.menu-item').forEach(el => el.classList.remove('active'));
    if (element) element.classList.add('active');
    else {
        const tabEl = document.querySelector(`.menu-item[data-tab="${tab}"]`);
        if (tabEl) tabEl.classList.add('active');
    }

    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');
    if (tab === 'schedule') renderSchedule();
    else if (tab === 'journal') renderJournal();
    else if (tab === 'settings') renderSettings();
    else if (tab === 'student_grades') renderStudentGrades();
    else if (tab === 'student_hw') renderStudentHW();
}

function renderJournal() {
    const content = document.getElementById('content-area');
    if (!currentClass || !currentSubject) {
        content.innerHTML = `<div style="text-align:center; padding:50px; color:#64748b;">Нет классов или предметов.</div>`;
        return;
    }
    const isTeacher = currentUser.role === 'teacher';
    const students = allUsers.filter(u => u.role === 'student');
    
    const allDatesInRange = [];
    const today = new Date();
    const startDate = new Date(today.getFullYear(), today.getMonth(), 1);
    const endDate = new Date(today.getFullYear(), today.getMonth() + 2, 0);
    let d = new Date(startDate);
    while (d <= endDate) {
        allDatesInRange.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
        d.setDate(d.getDate() + 1);
    }
    
    const columns = [];
    allDatesInRange.forEach(date => {
        columns.push({ type: 'base', date });
        (customColumns || []).filter(c => c && c.date === date).forEach(c => {
            columns.push({ type: 'custom', date: c.date, customId: c.id, gradeType: c.gradeType });
        });
    });
    (customColumns || []).filter(c => c && !allDatesInRange.includes(c.date)).forEach(c => {
        columns.push({ type: 'custom', date: c.date, customId: c.id, gradeType: c.gradeType });
    });
    
    columns.sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        if (a.type === 'base' && b.type !== 'base') return -1;
        if (a.type !== 'base' && b.type === 'base') return 1;
        return 0;
    });
    
    const monthGroups = {};
    columns.forEach(col => {
        const monthName = new Date(col.date + 'T00:00:00').toLocaleString('ru-RU', { month: 'long', year: 'numeric' });
        if (!monthGroups[monthName]) monthGroups[monthName] = 0;
        monthGroups[monthName]++;
    });

    let html = `
        <div class="journal-controls">
            <div class="journal-controls-left">
                <select class="class-selector" onchange="currentClass = this.value; renderJournal()">${classes.map(c => `<option value="${c}" ${c === currentClass ? 'selected' : ''}>${c} класс</option>`).join('')}</select>
                <select class="class-selector" onchange="currentSubject = this.value; renderJournal()">${subjectsList.map(s => `<option value="${s}" ${s === currentSubject ? 'selected' : ''}>${s}</option>`).join('')}</select>
                ${isTeacher ? `<button class="btn-outline" onclick="document.getElementById('add-column-modal').classList.add('active')">+ Столбец</button>` : ''}
            </div>
        </div>
        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th class="student-name" rowspan="2" style="vertical-align: bottom; padding-bottom: 5px;">Список учащихся</th>
    `;

    for (const [month, count] of Object.entries(monthGroups)) {
        html += `<th colspan="${count}" class="month-header">${month}</th>`;
    }
    html += `</tr><tr>`;

    columns.forEach(col => {
        if (col.type === 'base') {
            const hasTest = tests[col.date] && Object.keys(tests[col.date]).some(k => k.trim().toLowerCase() === currentSubject.trim().toLowerCase());
            const dayNum = parseInt(col.date.split('-')[2]);
            html += `<th class="date-header" onclick="${isTeacher ? `openDateActionModal('${col.date}')` : ''}">
                <div style="font-size:10px; margin-bottom:2px;">${hasTest ? '⚠️' : '🏠'}</div>
                <div>${dayNum}</div>
            </th>`;
        } else {
            const dayNum = parseInt(col.date.split('-')[2]);
            const shortType = col.gradeType.length > 7 ? col.gradeType.substring(0, 6) + '…' : col.gradeType;
            html += `<th class="date-header custom-col-header">
                <div>${dayNum}</div>
                <div style="font-size:8px; color:#b45309; margin-top:2px;">${escapeHtml(shortType)}</div>
                ${isTeacher ? `<button class="btn-delete-col" onclick="event.stopPropagation(); deleteCustomColumn('${col.customId}')" title="Удалить">✕</button>` : ''}
            </th>`;
        }
    });
    
    html += `</tr></thead><tbody>`;

    students.forEach((studentObj, rowIndex) => {
        let rowHtml = `<tr class="journal-row" data-row="${rowIndex}"><td class="student-name">${escapeHtml(studentObj.name)}</td>`;
        
        columns.forEach((col, colIndex) => {
            const cellData = grades[studentObj.login] && grades[studentObj.login][col.date] ? grades[studentObj.login][col.date] : [];
            
            let validGrades;
            if (col.type === 'base') {
                validGrades = Array.isArray(cellData) ? cellData.filter(g => 
                    !g.subject || g.subject.trim().toLowerCase() === currentSubject.trim().toLowerCase()
                ) : [];
            } else {
                validGrades = Array.isArray(cellData) ? cellData.filter(g => 
                    (!g.subject || g.subject.trim().toLowerCase() === currentSubject.trim().toLowerCase()) &&
                    g.gradeType === col.gradeType
                ) : [];
            }
            
            let displayMark = '', isPoint = false, isTest = false;
            if (validGrades.length > 0) {
                const last = validGrades[validGrades.length - 1];
                displayMark = last.mark;
                isPoint = last.isPoint;
                isTest = last.gradeType === 'Контрольная работа';
            }
            
            let tdClasses = 'grade-cell';
            if (isPoint) tdClasses += ' cell-point';
            if (isTest) tdClasses += ' cell-test';
            if (col.type === 'custom') tdClasses += ' custom-col-cell';
            
            const customTypeAttr = col.type === 'custom' ? `data-customtype="${escapeHtml(col.gradeType)}"` : '';
            
            rowHtml += `<td class="${tdClasses}" data-col="${colIndex + 1}" data-login="${studentObj.login}" data-date="${col.date}" ${customTypeAttr}
                        onmouseenter="highlightCell(this, ${colIndex + 1}, ${rowIndex}); showTooltip(event, this)"
                        onmouseleave="removeHighlight(); hideTooltip()" 
                        ${isTeacher ? `onclick="openGradeModalFromCell(this)"` : ''}>
                ${displayMark ? `<span class="mark-${displayMark}">${displayMark}</span>` : ''}
            </td>`;
        });
        
        rowHtml += `</tr>`;
        html += rowHtml;
    });
    html += `</tbody></table></div>`;
    content.innerHTML = html;
}

async function saveNewColumn() {
    const dateInput = document.getElementById('new-column-date');
    const typeInput = document.getElementById('new-column-type');
    const date = dateInput.value;
    const gradeType = typeInput.value;
    
    if (!date) return alert('Выберите дату');
    if (!gradeType) return alert('Выберите тип отметки');
    
    try {
        const res = await fetch(`${API_URL}/custom-column`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date, gradeType, requesterRole: currentUser.role })
        });
        
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            return alert('Ошибка сервера (' + res.status + '): ' + (err.message || 'не удалось'));
        }
        
        const data = await res.json();
        if (!data.success) return alert('Ошибка: ' + (data.message || '?'));
        
        closeModal('add-column-modal');
        dateInput.value = '';
        
        await fetchData();
        renderJournal();
        
        alert(`✓ Столбец "${gradeType}" на ${date.split('-').reverse().join('.')} добавлен.\nВсего столбцов: ${data.customColumns.length}`);
    } catch(e) {
        alert('Ошибка сети: ' + e.message);
    }
}

async function deleteCustomColumn(id) {
    if (!confirm('Удалить этот столбец? Оценки в нём останутся в базовой ячейке.')) return;
    try {
        const res = await fetch(`${API_URL}/custom-column/${id}`, { method: 'DELETE' });
        if (!res.ok) { alert('Ошибка удаления'); return; }
        await fetchData();
        renderJournal();
    } catch(e) { alert('Ошибка сети'); }
}

function renderSchedule() {
    const content = document.getElementById('content-area');
    if (!currentClass) { content.innerHTML = `<div style="text-align:center; padding:50px;">Нет классов.</div>`; return; }
    const isTeacher = currentUser.role === 'teacher';
    const isStudent = currentUser.role === 'student';
    let d = new Date(currentScheduleDate);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const dayDates = [];
    for(let i=0; i<6; i++) {
        const year = monday.getFullYear(), month = String(monday.getMonth() + 1).padStart(2, '0'), dayStr = String(monday.getDate()).padStart(2, '0');
        dayDates.push({ dateStr: `${year}-${month}-${dayStr}`, displayDate: `${dayStr}.${month}`, dayName: weekDays[i] });
        monday.setDate(monday.getDate() + 1);
    }
    const myGrades = isStudent ? (grades[currentUser.login] || {}) : {};
    let html = `
        <div class="schedule-controls">
            <div style="display:flex; align-items:center; gap:10px;">
                <div style="font-size:18px; font-weight:bold;">Расписание уроков</div>
                <div style="display:flex; align-items:center; gap:5px; border:1px solid var(--border-color); padding:5px 10px; border-radius:6px;">
                    <button class="btn-text" onclick="changeWeek(-7)" style="font-size:16px;">‹</button>
                    <input type="date" value="${currentScheduleDate}" onchange="currentScheduleDate = this.value; renderSchedule()" style="border:none; background:transparent; font-size:14px; color:var(--text-color);">
                    <button class="btn-text" onclick="changeWeek(7)" style="font-size:16px;">›</button>
                </div>
            </div>
            ${isTeacher ? `<select class="class-selector" onchange="currentClass = this.value; renderSchedule()">${classes.map(c => `<option value="${c}" ${c === currentClass ? 'selected' : ''}>${c} класс</option>`).join('')}</select>` : ''}
        </div>
        <div class="schedule-wrapper">
            <div class="schedule-header-row">
                <div class="schedule-header-cell"></div>
                ${dayDates.map(dd => `<div class="schedule-header-cell">${dd.displayDate}<br><span style="font-weight:normal; color:#888;">${dd.dayName}</span></div>`).join('')}
            </div>
            <div class="schedule-body-grid">
                <div class="schedule-time-col">${['07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00'].map(t => `<div class="schedule-time-slot">${t}</div>`).join('')}</div>
                ${dayDates.map(dayObj => {
                    const lessons = (customSchedule[dayObj.dateStr] || []).filter(l => l.classId === currentClass);
                    return `<div class="schedule-day-col">
                        ${lessons.map((lesson, index) => {
                            let hour = 8;
                            const timeMatch = lesson.time.match(/(\d{1,2}):/);
                            if (timeMatch) hour = parseInt(timeMatch[1]);
                            let topPos = (hour - 7) * 100;
                            if (topPos < 0) topPos = 0;

                            let gradeBadge = '';
                            if (isStudent) {
                                const dayGrades = myGrades[dayObj.dateStr] || [];
                                const lessonSubjNorm = lesson.subject.trim().toLowerCase();
                                const foundGrade = dayGrades.find(g => g.subject && g.subject.trim().toLowerCase() === lessonSubjNorm);
                                if (foundGrade) {
                                    const isTestMark = foundGrade.gradeType === 'Контрольная работа';
                                    const isPointMark = foundGrade.isPoint;
                                    let cls = 'student-grade-badge';
                                    if (isTestMark) cls += ' is-test';
                                    if (isPointMark) cls += ' is-point';
                                    gradeBadge = `<div class="${cls}" onclick="event.stopPropagation(); showStudentGradeDetail('${dayObj.dateStr}', '${escapeHtml(lesson.subject)}')">${foundGrade.mark}</div>`;
                                }
                            }

                            const testsForDay = tests[dayObj.dateStr] || {};
                            const lessonSubjNorm = lesson.subject.trim().toLowerCase();
                            const testSubjectKey = Object.keys(testsForDay).find(k => k.trim().toLowerCase() === lessonSubjNorm);
                            const isTestScheduled = !!testSubjectKey;
                            const testBadge = isTestScheduled ? `<div class="test-badge" onclick="event.stopPropagation(); document.getElementById('test-warning-modal').classList.add('active')">К/Р</div>` : '';

                            const safeSubject = escapeHtml(lesson.subject);
                            const safeTeacher = escapeHtml(lesson.teacher || 'Учитель');
                            return `<div class="schedule-lesson-card" style="top: ${topPos + 5}px; height: 90px;" data-date="${dayObj.dateStr}" data-subject="${safeSubject}" onclick="${isStudent ? 'openStudentLessonDetail(this.dataset.date, this.dataset.subject)' : ''}">
                                ${gradeBadge}
                                ${testBadge}
                                <div class="time">${lesson.time}</div>
                                <div class="subject">${safeSubject}</div>
                                <div style="color:#64748b; font-size:9px;">${safeTeacher}</div>
                                ${isTeacher ? `<div class="hover-actions">
                                    <button onclick="event.stopPropagation(); switchTab('journal')">К журналу</button>
                                    <button data-date="${dayObj.dateStr}" data-subject="${safeSubject}" onclick="event.stopPropagation(); openLessonModal(this.dataset.date, this.dataset.subject)">К уроку</button>
                                    <button data-date="${dayObj.dateStr}" data-index="${index}" onclick="event.stopPropagation(); deleteLesson(this.dataset.date, parseInt(this.dataset.index))" style="color:red; border-color:red;">Удалить</button>
                                </div>` : ''}
                            </div>`;
                        }).join('')}
                    </div>`;
                }).join('')}
            </div>
        </div>
    `;
    if (isTeacher) {
        const teacherOptions = allUsers.filter(u => u.role === 'teacher').map(t => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`).join('');
        const subjectOptions = subjectsList.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
        html += `<div class="settings-section" style="margin-top:20px;"><h3>Добавить урок (${currentClass})</h3>
            <div class="form-row"><input type="date" id="sch-date" class="form-control" value="${currentScheduleDate}" style="flex:1;"><input type="time" id="sch-time" class="form-control" style="flex:1;"></div>
            <div class="form-row"><select id="sch-subject" class="form-control" style="flex:1;">${subjectOptions}</select><input type="text" id="sch-topic" class="form-control" placeholder="Тема урока" style="flex:1;"></div>
            <div class="form-row"><select id="sch-teacher" class="form-control" style="flex:1;">${teacherOptions}</select><button class="btn-solid" onclick="addLesson()" id="btn-add-lesson">Добавить урок</button></div>
        </div>`;
    }
    content.innerHTML = html;
}

function openStudentLessonDetail(date, subject) {
    const lessons = (customSchedule[date] || []).filter(l => l.classId === currentClass);
    const lesson = lessons.find(l => l.subject === subject);
    if (!lesson) return;

    document.getElementById('sl-title').innerText = lesson.subject;
    document.getElementById('sl-date').innerText = date.split('-').reverse().join('.');
    document.getElementById('sl-teacher').innerText = lesson.teacher || 'Не указан';
    document.getElementById('sl-topic').innerText = lesson.topic || 'Тема не указана';
    
    const hw = homeworks[date] && homeworks[date][lesson.subject] ? homeworks[date][lesson.subject] : null;
    const hwText = document.getElementById('sl-hw-text');
    const hwFiles = document.getElementById('sl-hw-files');
    
    if (hw && hw.text) hwText.innerText = hw.text;
    else hwText.innerText = 'Заданий нет';
    
    hwFiles.innerHTML = '';
    if (hw && hw.files && hw.files.length > 0) {
        hw.files.forEach(f => {
            const fileName = f.name || f;
            const fileData = f.data || '';
            if (fileData) {
                hwFiles.innerHTML += `<a href="${fileData}" download="${escapeHtml(fileName)}" style="display:inline-block; padding:8px 12px; background:var(--primary-blue); color:white; text-decoration:none; border-radius:6px; font-size:12px; margin:3px 0;">📎 Скачать ${escapeHtml(fileName)}</a>`;
            }
        });
    }
    
    document.getElementById('student-lesson-modal').classList.add('active');
}

function showStudentGradeDetail(date, subject) {
    const dayGrades = grades[currentUser.login] && grades[currentUser.login][date] ? grades[currentUser.login][date] : [];
    const matchingGrades = dayGrades.filter(g => g.subject === subject);
    if (matchingGrades.length === 0) return;
    
    const g = matchingGrades[matchingGrades.length - 1];
    document.getElementById('sg-mark').innerText = g.mark;
    document.getElementById('sg-mark').style.color = g.mark === '5' ? '#16a34a' : g.mark === '4' ? '#2563eb' : g.mark === '3' ? '#d97706' : '#dc2626';
    document.getElementById('sg-type').innerText = g.gradeType || 'Ответ на уроке';
    document.getElementById('sg-comment').innerText = g.comment ? `"${g.comment}"` : '';
    document.getElementById('student-grade-modal').classList.add('active');
}

function renderStudentGrades() {
    const content = document.getElementById('content-area');
    const myGrades = grades[currentUser.login] || {};
    const subjectsData = {};

    Object.keys(myGrades).forEach(date => {
        const gradesOnDate = myGrades[date];
        if (!Array.isArray(gradesOnDate)) return;
        gradesOnDate.forEach(g => {
            const subj = g.subject || 'Другой предмет';
            if (!subjectsData[subj]) subjectsData[subj] = { total: 0, count: 0, grades: [] };
            if (g.mark && g.mark !== 'Н') {
                subjectsData[subj].total += parseInt(g.mark);
                subjectsData[subj].count++;
            }
            subjectsData[subj].grades.push({ date, mark: g.mark, type: g.gradeType, comment: g.comment });
        });
    });

    let html = `<div style="font-size:18px; font-weight:bold; margin-bottom:15px;">Мои оценки</div><div class="grades-grid">`;
    if (Object.keys(subjectsData).length === 0) html += `<div style="color:#64748b;">Оценок пока нет.</div>`;

    for (const [subject, data] of Object.entries(subjectsData)) {
        const avg = data.count > 0 ? (data.total / data.count).toFixed(2) : '-';
        html += `<div class="subject-card" data-subject="${escapeHtml(subject)}" onclick="openSubjectGrades(this.dataset.subject)">
                <div class="subject-title">${escapeHtml(subject)}</div>
                <div class="subject-avg">${avg}</div>
            </div>`;
    }
    html += `</div>`;
    content.innerHTML = html;
}

function openSubjectGrades(subject) {
    const content = document.getElementById('content-area');
    const myGrades = grades[currentUser.login] || {};
    let html = `<button class="back-btn" onclick="renderStudentGrades()" style="margin-bottom:15px; color:var(--primary-blue); background:none; border:none; cursor:pointer;">← Назад к предметам</button>`;
    html += `<div style="font-size:18px; font-weight:bold; margin-bottom:15px;">${escapeHtml(subject)}</div>`;
    
    const subjectGrades = [];
    Object.keys(myGrades).forEach(date => {
        const list = myGrades[date];
        if (!Array.isArray(list)) return;
        list.forEach(g => {
            if ((g.subject || 'Другой предмет') === subject) subjectGrades.push({ date, ...g });
        });
    });

    subjectGrades.sort((a,b) => a.date.localeCompare(b.date)).forEach(g => {
        let color = g.mark === '5' ? '#16a34a' : g.mark === '4' ? '#2563eb' : g.mark === '3' ? '#d97706' : '#dc2626';
        html += `<div class="student-card" style="padding:15px; margin-bottom:10px; background:var(--card-bg); border-radius:8px; display:flex; justify-content:space-between; box-shadow:0 1px 3px rgba(0,0,0,0.1);">
            <div>
                <div style="font-weight:bold;">${g.date.split('-').reverse().join('.')}</div>
                <div style="color:#64748b; font-size:12px;">${escapeHtml(g.type || 'Урок')}</div>
                ${g.comment ? `<div style="font-size:11px; font-style:italic; color:#888;">"${escapeHtml(g.comment)}"</div>` : ''}
            </div>
            <div style="font-size:24px; font-weight:bold; color:${color};">${g.mark}</div>
        </div>`;
    });
    content.innerHTML = html;
}

function renderStudentHW() {
    const content = document.getElementById('content-area');
    let html = `<div style="font-size:18px; font-weight:bold; margin-bottom:15px;">Домашние задания и К/Р</div>`;
    
    const allDates = [...new Set([...Object.keys(homeworks), ...Object.keys(tests)])].sort().reverse();
    if (allDates.length === 0) html += `<div style="color:#64748b;">Заданий пока нет.</div>`;

    allDates.forEach(date => {
        if (homeworks[date]) {
            Object.keys(homeworks[date]).forEach(subject => {
                const hw = homeworks[date][subject];
                if(hw && hw.text) {
                    html += `<div style="background:var(--card-bg); padding:15px; border-radius:8px; margin-bottom:10px; box-shadow:0 1px 3px rgba(0,0,0,0.1);">
                        <div style="font-weight:bold; margin-bottom:5px;">${escapeHtml(subject)} <span style="color:#64748b; font-weight:normal; font-size:12px;">(${date.split('-').reverse().join('.')})</span></div>
                        <div style="background:var(--bg-gray); padding:10px; border-radius:6px; font-size:14px; white-space:pre-wrap;">${escapeHtml(hw.text)}</div>`;
                    
                    if (hw.files && hw.files.length > 0) {
                        html += `<div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:8px;">`;
                        hw.files.forEach(f => {
                            const fileName = f.name || f;
                            const fileData = f.data || '';
                            if (fileData) {
                                html += `<a href="${fileData}" download="${escapeHtml(fileName)}" style="display:inline-block; padding:6px 12px; background:var(--primary-blue); color:white; text-decoration:none; border-radius:6px; font-size:13px;">📎 Скачать ${escapeHtml(fileName)}</a>`;
                            }
                        });
                        html += `</div>`;
                    }
                    
                    html += `</div>`;
                }
            });
        }
        if (tests[date]) {
            Object.keys(tests[date]).forEach(subject => {
                if(tests[date][subject]) {
                    html += `<div style="background:#fee2e2; padding:15px; border-radius:8px; margin-bottom:10px; border:1px solid #fca5a5;">
                        <div style="font-weight:bold; color:#dc2626; margin-bottom:5px;">⚠️ ${escapeHtml(subject)} - Контрольная работа <span style="font-weight:normal; font-size:12px;">(${date.split('-').reverse().join('.')})</span></div>
                        <div style="color:#991b1b; font-size:14px;">${escapeHtml(tests[date][subject])}</div>
                    </div>`;
                }
            });
        }
    });
    content.innerHTML = html;
}

function changeWeek(days) {
    let d = new Date(currentScheduleDate);
    d.setDate(d.getDate() + days);
    currentScheduleDate = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    renderSchedule();
}

function openGradeModalFromCell(el) {
    if (currentUser.role !== 'teacher') return;
    const login = el.dataset.login;
    const date = el.dataset.date;
    const customType = el.dataset.customtype || null;
    const studentObj = allUsers.find(u => u.login === login);
    openGradeModal(login, studentObj ? studentObj.name : login, date, customType);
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
        const res = await fetch(`${API_URL}/schedule`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, lesson: { classId: currentClass, time, subject, topic, teacher }, requesterRole: currentUser.role }) });
        if (!res.ok) { alert('Ошибка сервера'); return; }
        await fetchData(); currentScheduleDate = date; renderSchedule();
    } catch(e) { alert('Ошибка сети'); } finally { if(btn) { btn.disabled = false; btn.innerText = 'Добавить урок'; } }
}

async function deleteLesson(date, index) {
    if (!confirm('Удалить урок?')) return;
    try {
        await fetch(`${API_URL}/schedule/${date}/${index}?role=${currentUser.role}`, { method: 'DELETE' });
        await fetchData(); renderSchedule();
    } catch(e) { alert('Ошибка сети'); }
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
    
    if (hwData === null) {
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
            filesHtml = `<div class="hw-files" style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:10px;">` + hwData.files.map(f => {
                const fileName = f.name || f;
                return `<div class="file-chip" style="background:var(--border-color); padding:5px 10px; border-radius:15px; font-size:12px;">📎 ${escapeHtml(fileName)}</div>`;
            }).join('') + `</div>`;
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

async function handleFileAttach(event) {
    const files = event.target.files;
    const container = document.getElementById('lm-files-container');
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 2 * 1024 * 1024) { alert(`Файл ${file.name} слишком большой (макс 2 МБ)`); continue; }
        
        try {
            const data = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = e => resolve(e.target.result);
                reader.onerror = reject;
                reader.readAsDataURL(file);
            });
            activeLesson.files.push({ name: file.name, data });
            container.innerHTML += `<div class="file-chip" style="background:var(--border-color); padding:5px 10px; border-radius:15px; font-size:12px; margin-bottom:5px;">📎 ${escapeHtml(file.name)}</div>`;
        } catch(e) {
            alert(`Не удалось прочитать файл ${file.name}`);
        }
    }
}

async function saveHomeworkFromModal() {
    const btn = document.getElementById('btn-save-hw'); if(btn) { btn.disabled = true; btn.innerText = 'Сохранение...'; }
    try {
        const text = document.getElementById('lm-hw-text').value;
        const res = await fetch(`${API_URL}/homework`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: activeLesson.date, subject: activeLesson.subject, text, files: activeLesson.files, requesterRole: currentUser.role }) });
        if (!res.ok) { alert('Ошибка сохранения ДЗ'); return; }
        if(!homeworks[activeLesson.date]) homeworks[activeLesson.date] = {};
        homeworks[activeLesson.date][activeLesson.subject] = { text, files: activeLesson.files };
        currentLessonText = text; alert('ДЗ сохранено!'); closeModal('lesson-modal');
    } catch(e) { alert('Ошибка сети'); } finally { if(btn) { btn.disabled = false; btn.innerText = 'Сохранить'; } }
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
    const subject = document.getElementById('ht-subject').value; const text = document.getElementById('ht-text').value;
    try {
        const url = activeDateAction.type === 'hw' ? `${API_URL}/homework` : `${API_URL}/test`;
        const body = activeDateAction.type === 'hw' 
            ? { date: activeDateAction.date, subject, text, files: [], requesterRole: currentUser.role }
            : { date: activeDateAction.date, subject, text, requesterRole: currentUser.role };
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!res.ok) { alert('Ошибка сохранения'); return; }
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
            const MAX_WIDTH = 100; const scale = MAX_WIDTH / img.width;
            canvas.width = MAX_WIDTH; canvas.height = img.height * scale;
            const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            document.getElementById('avatar-preview').src = canvas.toDataURL('image/jpeg', 0.8);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file); 
}

async function saveProfile() {
    try {
        const currentPass = document.getElementById('settings-current-pass')?.value || '';
        const newPass = document.getElementById('settings-pass').value;
        if (newPass && !currentPass) return alert('Введите текущий пароль для смены пароля');
        const res = await fetch(`${API_URL}/profile`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: currentUser.login, currentPassword: currentPass, newName: document.getElementById('settings-name').value, newPassword: newPass, newAvatar: document.getElementById('avatar-preview').src }) });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            return alert('Ошибка: ' + (err.message || 'не удалось'));
        }
        const data = await res.json();
        if (data.success && data.user) {
            currentUser = data.user; localStorage.setItem('mesh_currentUser', JSON.stringify(currentUser)); sessionStorage.setItem('mesh_currentUser', JSON.stringify(currentUser)); updateUserInfo(); alert('Профиль сохранен!');
        } else alert(data.message || 'Ошибка');
    } catch(e) { alert('Ошибка сети'); }
}

async function addUser(role) {
    const p = role === 'student' ? 'new-s-' : 'new-t-';
    const name = document.getElementById(`${p}name`).value;
    const login = document.getElementById(`${p}login`).value;
    const password = document.getElementById(`${p}pass`).value;
    if(!name || !login || !password) return alert('Заполните все поля');
    try {
        const res = await fetch(`${API_URL}/users`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, login, password, role }) });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            return alert('Ошибка (' + res.status + '): ' + (err.message || 'не удалось'));
        }
        const data = await res.json();
        if (data.success) { await fetchData(); renderSettings(); alert('Пользователь добавлен'); }
        else alert('Ошибка: ' + (data.message || '?'));
    } catch(e) { alert('Ошибка сети'); }
}

async function deleteUser(login) { if (!confirm('Удалить пользователя?')) return; await fetch(`${API_URL}/users/${login}`, { method: 'DELETE' }); await fetchData(); renderSettings(); }
async function addSubject() { const subject = document.getElementById('new-subject-name').value.trim(); if (!subject) return; await fetch(`${API_URL}/subjects`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject }) }); await fetchData(); renderSettings(); }

function openGradeModal(studentLogin, studentName, date, presetType) {
    if (currentUser.role !== 'teacher') return;
    activeCell = { studentLogin, studentName, date, selectedGrade: null, editIndex: -1 };
    
    document.getElementById('gm-student-name').innerText = studentName;
    document.getElementById('gm-date').innerText = date;
    document.getElementById('gm-absent').checked = false;
    document.getElementById('gm-point').checked = false;
    document.getElementById('fix-until-box').style.display = 'none';
    document.getElementById('gm-comment').value = '';
    document.getElementById('gm-date-fix').value = '';
    document.querySelectorAll('.grade-btn-new').forEach(btn => btn.classList.remove('active'));
    
    document.getElementById('gm-type').value = presetType || 'Ответ на уроке';
    
    const cellData = grades[studentLogin] && grades[studentLogin][date] ? grades[studentLogin][date] : [];
    const validGrades = Array.isArray(cellData) ? cellData.filter(g => 
        (!g.subject || g.subject.trim().toLowerCase() === currentSubject.trim().toLowerCase()) &&
        (!presetType || g.gradeType === presetType)
    ) : [];
    
    if (validGrades.length > 0) {
        const existing = validGrades[validGrades.length - 1];
        activeCell.editIndex = cellData.lastIndexOf(existing);
        activeCell.selectedGrade = existing.mark;
        
        document.getElementById('gm-absent').checked = existing.mark === 'Н';
        document.getElementById('gm-point').checked = existing.isPoint || false;
        document.getElementById('gm-comment').value = existing.comment || '';
        document.getElementById('gm-type').value = existing.gradeType || presetType || 'Ответ на уроке';
        
        if (existing.isPoint) {
            document.getElementById('fix-until-box').style.display = 'block';
            document.getElementById('gm-date-fix').value = existing.dateFix || '';
        }
        
        const btn = Array.from(document.querySelectorAll('.grade-btn-new')).find(b => b.innerText === existing.mark);
        if (btn) btn.classList.add('active');
    }
    
    document.getElementById('grade-modal').classList.add('active');
}

function selectGradeBtn(btn, grade) { document.querySelectorAll('.grade-btn-new').forEach(b => b.classList.remove('active')); btn.classList.add('active'); activeCell.selectedGrade = grade; }

async function saveGrade() {
    if (currentUser.role !== 'teacher') return alert('Только учитель может ставить оценки');
    const btn = document.getElementById('btn-save-grade'); if(btn) { btn.disabled = true; btn.innerText = 'Добавление...'; }
    try {
        const isAbsent = document.getElementById('gm-absent').checked;
        const isPoint = document.getElementById('gm-point').checked;
        const comment = document.getElementById('gm-comment').value;
        const type = document.getElementById('gm-type').value;
        const dateFix = document.getElementById('gm-date-fix').value;
        let gradeData = null;
        if (isAbsent) gradeData = { mark: 'Н', gradeType: 'Не был' };
        else if (activeCell.selectedGrade) gradeData = { mark: activeCell.selectedGrade, isPoint, comment, gradeType: type, dateFix, subject: currentSubject };
        else { alert('Выберите оценку!'); return; }
        
        const res = await fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentLogin: activeCell.studentLogin, date: activeCell.date, gradeData, requesterRole: currentUser.role, updateIndex: activeCell.editIndex }) });
        
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            return alert('Ошибка (' + res.status + '): ' + (err.message || 'не удалось'));
        }
        
        const data = await res.json();
        if (!data.success) return alert('Ошибка: ' + (data.message || '?'));
        
        await fetchData(); closeModal('grade-modal'); renderJournal();
    } catch (e) { alert('Ошибка сети: ' + e.message); } finally { if(btn) { btn.disabled = false; btn.innerText = 'Добавить'; } }
}

async function deleteGrade() {
    if (activeCell.editIndex === undefined || activeCell.editIndex < 0) return alert('Нет сохраненной оценки для удаления');
    if (!confirm('Удалить эту оценку?')) return;
    try {
        await fetch(`${API_URL}/grade/${activeCell.studentLogin}/${activeCell.date}/${activeCell.editIndex}`, { method: 'DELETE' });
        await fetchData(); closeModal('grade-modal'); renderJournal();
    } catch(e) { alert('Ошибка сети'); }
}

async function deleteAllGrades() {
    if(!confirm('Удалить ВСЕ оценки из этой клетки?')) return;
    await fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentLogin: activeCell.studentLogin, date: activeCell.date, gradeData: null, requesterRole: currentUser.role }) });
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
    const login = el.dataset.login; const date = el.dataset.date;
    if (!login || !date) return;
    const cellData = grades[login] && grades[login][date] ? grades[login][date] : [];
    const validGrades = Array.isArray(cellData) ? cellData.filter(g => !g.subject || g.subject.trim().toLowerCase() === currentSubject.trim().toLowerCase()) : [];
    if (validGrades.length === 0) return;
    const tip = document.getElementById('dynamic-tooltip');
    const lastGrade = validGrades[validGrades.length - 1];
    let commentHtml = lastGrade.comment ? `<div class="tooltip-comment-box"><span>комментарий к оценке</span>${escapeHtml(lastGrade.comment)}</div>` : '';
    let listHtml = `<div class="tooltip-grades-box"><div class="tt-header">Оценки в ячейке</div>`;
    validGrades.forEach(g => { listHtml += `<div class="tt-item"><div class="tt-mark">${g.mark}</div><div class="tt-details"><div class="tt-type-label">форма контроля</div><div class="tt-type">${escapeHtml(g.gradeType || 'Ответ на уроке')}</div></div></div>`; });
    listHtml += `</div>`;
    tip.innerHTML = commentHtml + listHtml; tip.style.display = 'flex';
    let x = e.clientX + 15, y = e.clientY + 15;
    if (x + 250 > window.innerWidth) x = e.clientX - 250;
    if (y + 200 > window.innerHeight) y = e.clientY - 200;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
}

function hideTooltip() { document.getElementById('dynamic-tooltip').style.display = 'none'; }

function closeModal(id) { 
    if(id === 'lesson-modal') {
        const currentText = document.getElementById('lm-hw-text')?.value;
        if(currentText !== undefined && currentText !== currentLessonText) {
            if(!confirm('Вы не сохранили изменения. Выйти без сохранения?')) return;
        }
    }
    document.getElementById(id).classList.remove('active'); 
}
