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
let activeCell = { student: null, date: null, selectedGrade: null };
let activeLesson = { date: null, subject: null, type: null, files: [] };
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
    }
});

async function initApp() {
    // document.getElementById('auth-screen').style.display = 'none';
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

function updateUserInfo() {
    document.getElementById('top-user-name').innerText = currentUser.name;
    document.getElementById('top-user-role').innerText = currentUser.role === 'teacher' ? 'УЧИТЕЛЬ' : 'УЧЕНИК';
    document.getElementById('top-user-avatar').innerHTML = currentUser.avatar ? `<img src="${currentUser.avatar}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;">` : currentUser.name.charAt(0);
}

// --- НАВИГАЦИЯ ---
function buildMenu() {
    const menu = document.getElementById('sidebar-menu');
    if (currentUser.role === 'teacher') {
        menu.innerHTML = `
            <div class="menu-item active" onclick="switchTab('journal')"><div class="menu-item-left"><span class="icon">📓</span> Журналы классов</div></div>
            <div class="menu-item" onclick="switchTab('schedule')"><div class="menu-item-left"><span class="icon">📅</span> Расписание</div></div>
            <div class="menu-item" onclick="switchTab('myclass')"><div class="menu-item-left"><span class="icon">👥</span> Мой класс</div></div>
            <div class="menu-item" onclick="switchTab('settings')"><div class="menu-item-left"><span class="icon">⚙️</span> Настройки</div></div>`;
    } else {
        menu.innerHTML = `
            <div class="menu-item active" onclick="switchTab('schedule')"><div class="menu-item-left"><span class="icon">📅</span> Расписание</div></div>
            <div class="menu-item" onclick="switchTab('grades')"><div class="menu-item-left"><span class="icon">⭐</span> Оценки</div></div>
            <div class="menu-item" onclick="switchTab('assignments')"><div class="menu-item-left"><span class="icon">📝</span> Задания</div></div>
            <div class="menu-item" onclick="switchTab('settings')"><div class="menu-item-left"><span class="icon">⚙️</span> Настройки</div></div>`;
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
    else if (tab === 'myclass') renderMyClass();
}
function toggleMenu() { document.getElementById('sidebar').classList.toggle('open'); }

// --- МОЙ КЛАСС ---
function renderMyClass() {
    const content = document.getElementById('content-area');
    
    // Группируем классы по параллелям (например, "4-А" -> параллель "4")
    const parallels = {};
    classes.forEach(c => {
        const parallel = c.split('-')[0];
        if (!parallels[parallel]) parallels[parallel] = [];
        parallels[parallel].push(c);
    });

    let html = `<div style="font-size:18px; font-weight:bold; margin-bottom:15px;">Мой класс</div>
                <div class="my-class-container">`;

    for (const [parallel, classList] of Object.entries(parallels)) {
        html += `<div class="parallel-block">
            <div class="parallel-title">${parallel} параллель</div>
            <div style="margin-bottom: 10px; color:#64748b; font-size:14px;">Классы: ${classList.join(', ')}</div>
            <div style="font-size:14px; font-weight:500; margin-bottom:10px;">Предметы:</div>
            <div class="subject-list">`;
        
        subjectsList.forEach(subj => {
            html += `<div class="subject-item" onclick="currentClass='${classList[0]}'; currentSubject='${subj}'; switchTab('journal')">${subj}</div>`;
        });

        html += `</div></div>`;
    }
    
    html += `</div>`;
    content.innerHTML = html;
}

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
            <div class="journal-controls-left">
                <select class="class-selector" onchange="currentClass = this.value; renderJournal()">${classes.map(c => `<option value="${c}" ${c === currentClass ? 'selected' : ''}>${c} класс</option>`).join('')}</select>
                <select class="class-selector" onchange="currentSubject = this.value; renderJournal()">${subjectsList.map(s => `<option value="${s}" ${s === currentSubject ? 'selected' : ''}>${s}</option>`).join('')}</select>
            </div>
        </div>
        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th class="student-name" rowspan="2" style="vertical-align: bottom; padding-bottom: 5px;">Список учащихся</th>
                        <th colspan="${weekDates.length}" style="font-size:10px; color:#999; text-transform:uppercase;">Текущая неделя</th>
                        <th rowspan="2" style="background:#f1f5f9; width:50px; font-size:10px; vertical-align:bottom;">ср. балл</th>
                    </tr>
                    <tr>
    `;

    weekDates.forEach((date, index) => {
        const hasTest = tests[date] && tests[date][currentSubject];
        html += `<th class="date-header" style="position:relative; cursor:pointer;" onclick="openDateActionModal('${date}')">
            <div style="font-size:10px; margin-bottom:2px;">🏠</div>
            <div>${date.split('-')[2]}</div>
        </th>`;
    });
    html += `</tr></thead><tbody>`;

    students.forEach((student, rowIndex) => {
        let total = 0, count = 0;
        let rowHtml = `<tr class="journal-row" data-row="${rowIndex}"><td class="student-name">${student}</td>`;
        
        weekDates.forEach((date, colIndex) => {
            const cellData = grades[student] && grades[student][date] ? grades[student][date] : [];
            // Фильтруем по текущему предмету, если он указан
            const validGrades = Array.isArray(cellData) ? cellData.filter(g => !g.subject || g.subject === currentSubject) : [];
            
            let displayMark = '';
            let isPoint = false;
            let isTest = false;

            if (validGrades.length > 0) {
                // Показываем последнюю оценку (или можно выводить стек)
                displayMark = validGrades[validGrades.length - 1].mark;
                isPoint = validGrades[validGrades.length - 1].isPoint;
                isTest = validGrades[validGrades.length - 1].gradeType === 'Контрольная работа';

                validGrades.forEach(g => {
                    if (g.mark && g.mark !== 'Н') {
                        total += parseInt(g.mark);
                        count++;
                    }
                });
            }

            let tdClasses = 'grade-cell';
            if (isPoint) tdClasses += ' cell-point';
            if (isTest) tdClasses += ' cell-test';

            rowHtml += `<td class="${tdClasses}" data-col="${colIndex + 1}" 
                        onmouseenter="highlightCell(this, ${colIndex + 1}, ${rowIndex}); showTooltip(event, ${JSON.stringify(validGrades).replace(/"/g, '&quot;')})" 
                        onmouseleave="removeHighlight(); hideTooltip()" 
                        onclick="openGradeModal('${student}', '${date}')">
                ${displayMark ? `<span class="mark-${displayMark}">${displayMark}</span>` : ''}
            </td>`;
        });
        
        const avg = count > 0 ? (total / count).toFixed(2) : '';
        rowHtml += `<td style="font-weight:bold; background:#f8fafc; font-size:12px;">${avg}</td></tr>`;
        html += rowHtml;
    });
    
    html += `</tbody></table></div>`;
    content.innerHTML = html;
}

// --- ТУЛТИП (КАК НА ФОТО) ---
function showTooltip(e, gradesArray) {
    if (!gradesArray || gradesArray.length === 0) return;
    const tip = document.getElementById('dynamic-tooltip');
    
    // Проверяем комментарий (берем из последней оценки, если есть)
    const lastGrade = gradesArray[gradesArray.length - 1];
    let commentHtml = '';
    if (lastGrade.comment) {
        commentHtml = `<div class="tooltip-comment-box">
            <span>комментарий к оценке</span>
            ${lastGrade.comment}
        </div>`;
    }

    let listHtml = `<div class="tooltip-grades-box">
        <div class="tt-header">Оценки в ячейке</div>`;
    
    gradesArray.forEach(g => {
        listHtml += `<div class="tt-item">
            <div class="tt-mark">${g.mark}</div>
            <div class="tt-details">
                <div class="tt-type-label">форма контроля</div>
                <div class="tt-type">${g.gradeType || 'Ответ на уроке'}</div>
            </div>
        </div>`;
    });
    listHtml += `</div>`;

    tip.innerHTML = commentHtml + listHtml;
    tip.style.display = 'flex';
    
    let x = e.pageX + 15, y = e.pageY + 15;
    if (x + 250 > window.innerWidth) x = e.pageX - 250;
    if (y + 200 > window.innerHeight) y = e.pageY - 200;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
function hideTooltip() { document.getElementById('dynamic-tooltip').style.display = 'none'; }

// --- НАПРАВЛЯЮЩИЕ ---
function highlightCell(cellElement, colIndex, rowIndex) {
    removeHighlight(); 
    const row = document.querySelector(`tr[data-row="${rowIndex}"]`);
    if (row) row.classList.add('highlight-row');
    const colCells = document.querySelectorAll(`[data-col="${colIndex}"]`);
    colCells.forEach(c => c.classList.add('highlight-col'));
    cellElement.classList.add('highlight-active-cell');
}
function removeHighlight() {
    document.querySelectorAll('.highlight-row').forEach(el => el.classList.remove('highlight-row'));
    document.querySelectorAll('.highlight-col').forEach(el => el.classList.remove('highlight-col'));
    document.querySelectorAll('.highlight-active-cell').forEach(el => el.classList.remove('highlight-active-cell'));
}

// --- ОКНО ОЦЕНКИ ---
function openGradeModal(student, date) {
    activeCell = { student, date, selectedGrade: null };
    document.getElementById('gm-student-name').innerText = student;
    document.getElementById('gm-date').innerText = date;
    
    document.getElementById('gm-absent').checked = false;
    document.getElementById('gm-point').checked = false;
    document.getElementById('fix-until-box').style.display = 'none';
    document.getElementById('gm-comment').value = '';
    document.getElementById('gm-date-fix').value = '';
    document.querySelectorAll('.grade-btn-new').forEach(btn => btn.classList.remove('active'));

    // Если есть оценки, берем последнюю для редактирования
    const cellData = grades[student] && grades[student][date] ? grades[student][date] : [];
    const validGrades = Array.isArray(cellData) ? cellData.filter(g => !g.subject || g.subject === currentSubject) : [];
    
    if (validGrades.length > 0) {
        const existing = validGrades[validGrades.length - 1];
        if (existing.mark) {
            const btn = Array.from(document.querySelectorAll('.grade-btn-new')).find(b => b.innerText === existing.mark);
            if (btn) btn.classList.add('active');
            activeCell.selectedGrade = existing.mark;
        }
        document.getElementById('gm-comment').value = existing.comment || '';
        document.getElementById('gm-point').checked = existing.isPoint || false;
        if (existing.isPoint) document.getElementById('fix-until-box').style.display = 'block';
        document.getElementById('gm-date-fix').value = existing.dateFix || '';
        if (existing.gradeType) document.getElementById('gm-type').value = existing.gradeType;
    }

    document.getElementById('grade-modal').classList.add('active');
}

function selectGradeBtn(btn, grade) {
    document.querySelectorAll('.grade-btn-new').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeCell.selectedGrade = grade;
}

async function saveGrade() {
    const isAbsent = document.getElementById('gm-absent').checked;
    const isPoint = document.getElementById('gm-point').checked;
    const comment = document.getElementById('gm-comment').value;
    const type = document.getElementById('gm-type').value;
    const dateFix = document.getElementById('gm-date-fix').value;
    
    let gradeData = null;
    if (isAbsent) {
        gradeData = { mark: 'Н', gradeType: 'Не был' };
    } else if (activeCell.selectedGrade) {
        gradeData = { mark: activeCell.selectedGrade, isPoint, comment, gradeType: type, dateFix, subject: currentSubject };
    } else {
        alert('Выберите оценку!'); return;
    }

    await fetch(`${API_URL}/grade`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ student: activeCell.student, date: activeCell.date, gradeData }) });
    
    await fetchData(); // Перезагружаем данные, чтобы массив обновился
    closeModal('grade-modal');
    renderJournal();
}

async function deleteGrade() {
    const cellData = grades[activeCell.student] && grades[activeCell.student][activeCell.date] ? grades[activeCell.student][activeCell.date] : [];
    if (!Array.isArray(cellData) || cellData.length === 0) return closeModal('grade-modal');
    
    // Удаляем последнюю оценку
    const index = cellData.length - 1;
    await fetch(`${API_URL}/grade/${activeCell.student}/${activeCell.date}/${index}`, { method: 'DELETE' });
    
    await fetchData();
    closeModal('grade-modal');
    renderJournal();
}

// --- РАСПИСАНИЕ И УРОК ---
function renderSchedule() {
    const content = document.getElementById('content-area');
    const isTeacher = currentUser.role === 'teacher';
    const todayLessons = (customSchedule[today] || []).filter(l => l.classId === currentClass);
    
    let html = `
        <div class="schedule-header">
            <div style="font-size:18px; font-weight:bold;">Расписание на сегодня (${today.split('-').reverse().join('.')})</div>
        </div>
        <div class="schedule-list">
    `;

    if (todayLessons.length === 0) html += `<div style="text-align:center; color:#64748b; padding:20px;">На сегодня уроков нет.</div>`;

    todayLessons.forEach((lesson, index) => {
        html += `
            <div class="lesson-card ${isTeacher ? '' : 'clickable'}" onclick="${isTeacher ? '' : `openStudentLesson('${lesson.subject}')`}">
                <div class="lesson-time">${lesson.time}</div>
                <div class="lesson-subject">${lesson.subject}</div>
                ${lesson.topic ? `<div class="lesson-topic">Тема: ${lesson.topic}</div>` : ''}
                <div style="color:#64748b; font-size:12px; margin-top:5px;">Учитель: ${lesson.teacher || 'Не указан'}</div>
                
                ${isTeacher ? `
                <div class="lesson-hover-actions">
                    <button onclick="event.stopPropagation(); switchTab('journal')">К журналу</button>
                    <button onclick="event.stopPropagation(); openLessonModal('${today}', '${lesson.subject}')">К уроку</button>
                </div>
                ` : ''}
            </div>
        `;
    });
    html += `</div>`;
    content.innerHTML = html;
}

// --- ШИРОКОЕ ОКНО УРОКА ---
function openLessonModal(date, subject) {
    activeLesson = { date, subject, type: null, files: [] };
    document.getElementById('lm-title').innerText = subject;
    document.getElementById('lm-date').innerText = date.split('-').reverse().join('.');
    
    const hwData = homeworks[date] && homeworks[date][subject] ? homeworks[date][subject] : null;
    renderHomeworkPane(hwData);
    
    document.getElementById('lesson-modal').classList.add('active');
}

function renderHomeworkPane(hwData) {
    const pane = document.getElementById('lm-hw-content');
    
    if (!hwData || (!hwData.text && (!hwData.files || hwData.files.length === 0))) {
        // Пустое состояние (как на фото)
        pane.innerHTML = `
            <div class="hw-empty-img">
                <!-- Заглушка картинки из МЭШ -->
                <svg viewBox="0 0 200 150" width="200" height="150">
                    <circle cx="100" cy="75" r="70" fill="#f0f4f8"/>
                    <path d="M70 100 Q100 130 130 100" stroke="#a0aec0" stroke-width="5" fill="none"/>
                    <circle cx="80" cy="70" r="5" fill="#a0aec0"/>
                    <circle cx="120" cy="70" r="5" fill="#a0aec0"/>
                </svg>
            </div>
            <div style="text-align: center; color: #333; font-weight: 500; margin-bottom: 10px;">Домашнее задание отсутствует</div>
            <div style="text-align: center; color: #888; font-size: 12px; margin-bottom: 20px;">Вы пока не добавили ни одного домашнего задания на этот урок</div>
        `;
    } else {
        // Форма редактирования/просмотра
        let filesHtml = '';
        if (hwData.files && hwData.files.length > 0) {
            filesHtml = `<div class="hw-files">` + hwData.files.map(f => `<div class="file-chip">📎 ${f}</div>`).join('') + `</div>`;
        }

        pane.innerHTML = `
            <div class="hw-form">
                <textarea class="hw-textarea" id="lm-hw-text" placeholder="Введите текст домашнего задания...">${hwData.text || ''}</textarea>
                <div id="lm-files-container">${filesHtml}</div>
                <div style="display:flex; justify-content:space-between;">
                    <button class="btn-outline" onclick="document.getElementById('hw-file-input').click()">+ Прикрепить файл</button>
                    <input type="file" id="hw-file-input" style="display:none;" multiple onchange="handleFileAttach(event)">
                    <button class="btn-solid" onclick="saveHomeworkFromModal()">Сохранить</button>
                </div>
            </div>
        `;
    }

    // Добавляем кнопку "Создать" в футер
    const footer = document.querySelector('.lm-right .lm-footer');
    if (footer) footer.remove(); // Удаляем старый футер, если был
    
    const footerDiv = document.createElement('div');
    footerDiv.className = 'lm-footer';
    if (!hwData || (!hwData.text && (!hwData.files || hwData.files.length === 0))) {
        footerDiv.innerHTML = `<button class="btn-add-hw" onclick="initHomeworkForm()">+ Создать домашнее задание</button>`;
    }
    document.querySelector('.lm-right').appendChild(footerDiv);
}

function initHomeworkForm() {
    renderHomeworkPane({ text: '', files: [] });
}

function handleFileAttach(event) {
    const files = event.target.files;
    const container = document.getElementById('lm-files-container');
    for (let i = 0; i < files.length; i++) {
        activeLesson.files.push(files[i].name);
        container.innerHTML += `<div class="file-chip">📎 ${files[i].name}</div>`;
    }
}

async function saveHomeworkFromModal() {
    const text = document.getElementById('lm-hw-text').value;
    await fetch(`${API_URL}/homework`, { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ date: activeLesson.date, subject: activeLesson.subject, text, files: activeLesson.files }) 
    });
    
    if(!homeworks[activeLesson.date]) homeworks[activeLesson.date] = {};
    homeworks[activeLesson.date][activeLesson.subject] = { text, files: activeLesson.files };
    
    alert('ДЗ сохранено!');
    closeModal('lesson-modal');
}

function openStudentLesson(subject) {
    // Заглушка для ученика
    alert(`Открыт урок: ${subject}`);
}


// --- НАСТРОЙКИ ---
async function renderSettings() {
    // ... (оставил без изменений)
    const content = document.getElementById('content-area');
    content.innerHTML = `<div style="font-size:18px; font-weight:bold; margin-bottom:15px;">Настройки</div>
        <div style="background:white; padding:20px; border-radius:8px; max-width:500px;">
            <div class="form-group"><label class="form-label">Имя</label><input type="text" id="settings-name" class="form-control" value="${currentUser.name}"></div>
            <div class="form-group"><label class="form-label">Новый пароль</label><input type="password" id="settings-pass" class="form-control" placeholder="Оставьте пустым, чтобы не менять"></div>
            <div class="form-group" style="display:flex; align-items:center; gap:10px;">
                <input type="file" id="settings-avatar-file" accept="image/*" class="form-control" onchange="handleAvatarUpload(event)">
                <img src="${currentUser.avatar || ''}" style="width:40px; height:40px; border-radius:50%; object-fit:cover;" id="avatar-preview">
            </div>
            <button class="btn-solid" onclick="saveProfile()">Сохранить</button>
        </div>`;
}

function closeModal(id) { document.getElementById(id).classList.remove('active'); } 
