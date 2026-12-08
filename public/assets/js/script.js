const THEME_KEY = 'habits_theme';
const MONTHS = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
];

const $ = (selector) => document.querySelector(selector);

function plural(n, forms) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

const daysLabel = (n) => `${n} ${plural(n, ['день', 'дня', 'дней'])}`;

function initTheme() {
  const button = $('#theme-toggle');
  if (!button) return;

  const apply = (dark) => {
    document.body.classList.toggle('dark-theme', dark);
    button.textContent = dark ? 'Светлая тема' : 'Тёмная тема';
    button.setAttribute('aria-pressed', String(dark));
  };

  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    saved = null;
  }
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  apply(saved ? saved === 'dark' : prefersDark);

  button.addEventListener('click', () => {
    const dark = !document.body.classList.contains('dark-theme');
    apply(dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      /* localStorage недоступен */
    }
  });
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}

function initApp() {
  const state = {
    today: '',
    habits: [],
    filter: 'all',
    query: '',
    calendarHabitId: null,
    year: 0,
    month: 0,
    markedDates: new Set(),
    editingId: null,
    deletingId: null
  };

  const els = {
    list: $('#habit-list'),
    empty: $('#empty'),
    search: $('#search'),
    filter: $('#filter'),
    addBtn: $('#add-btn'),
    habitDialog: $('#habit-dialog'),
    habitForm: $('#habit-form'),
    habitTitle: $('#habit-dialog-title'),
    habitName: $('#habit-name'),
    habitError: $('#habit-error'),
    confirmDialog: $('#confirm-dialog'),
    confirmText: $('#confirm-text'),
    toast: $('#toast'),
    tabs: [$('#tab-habits'), $('#tab-calendar')],
    panels: [$('#panel-habits'), $('#panel-calendar')],
    calendar: $('#calendar'),
    calendarEmpty: $('#calendar-empty'),
    calendarHabit: $('#calendar-habit'),
    calendarBody: $('#calendar-body'),
    monthTitle: $('#month-title')
  };

  let toastTimer;
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('visible'), 3000);
  }

  function formatDate(iso) {
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  }

  async function loadStatus() {
    const status = await api('/api/status');
    state.today = status.today;
    $('#stat-habits').textContent = status.habits;
    $('#stat-done').textContent = status.done_today;
    $('#stat-streak').textContent = status.best_streak;
    $('#today-label').textContent = `Сегодня ${formatDate(status.today)}`;
  }

  async function loadHabits() {
    const params = new URLSearchParams({ filter: state.filter, q: state.query });
    state.habits = await api(`/api/habits?${params}`);
    renderHabits();
  }

  async function refresh() {
    await Promise.all([loadStatus(), loadHabits()]);
    await renderCalendarSelect();
  }

  function createHabitCard(habit) {
    const item = document.createElement('li');
    item.className = 'habit-card';
    if (habit.done_today) item.classList.add('is-done');
    item.dataset.id = habit.id;

    const head = document.createElement('div');
    head.className = 'habit-head';
    const title = document.createElement('h3');
    title.textContent = habit.name;
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = `Серия: ${daysLabel(habit.streak)}`;
    head.append(title, badge);

    const progressWrap = document.createElement('div');
    progressWrap.className = 'progress-wrap';
    const progressLabel = document.createElement('label');
    progressLabel.textContent = `За 7 дней: ${habit.week_done} из 7`;
    const progress = document.createElement('progress');
    progress.max = 7;
    progress.value = habit.week_done;
    progress.id = `progress-${habit.id}`;
    progressLabel.htmlFor = progress.id;
    progressWrap.append(progressLabel, progress);

    const meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = habit.last_date
      ? `Всего отметок: ${habit.total_done}. Последняя: ${formatDate(habit.last_date)}`
      : 'Отметок пока нет';

    const actions = document.createElement('div');
    actions.className = 'habit-actions';
    actions.append(
      makeButton(habit.done_today ? 'Отмена отметки' : 'Выполнено сегодня', 'toggle',
        habit.done_today ? 'btn btn-success' : 'btn btn-primary', { 'aria-pressed': String(habit.done_today) }),
      makeButton('Календарь', 'calendar', 'btn btn-ghost'),
      makeButton('Изменить', 'edit', 'btn btn-ghost', { 'aria-label': `Изменить привычку «${habit.name}»` }),
      makeButton('Удалить', 'delete', 'btn btn-ghost btn-danger-text', { 'aria-label': `Удалить привычку «${habit.name}»` })
    );

    item.append(head, progressWrap, meta, actions);
    return item;
  }

  function makeButton(text, action, className, attrs = {}) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.dataset.action = action;
    button.className = className;
    for (const [name, value] of Object.entries(attrs)) button.setAttribute(name, value);
    return button;
  }

  function renderHabits() {
    els.list.replaceChildren(...state.habits.map(createHabitCard));
    const isEmpty = state.habits.length === 0;
    els.empty.hidden = !isEmpty;
    if (isEmpty) {
      els.empty.textContent = state.query || state.filter !== 'all'
        ? 'По вашему запросу ничего не найдено.'
        : 'Привычек пока нет. Добавьте первую.';
    }
  }

  async function toggleToday(habit) {
    try {
      if (habit.done_today) {
        await api(`/api/habits/${habit.id}/logs/${state.today}`, { method: 'DELETE' });
        showToast('Отметка снята');
      } else {
        await api(`/api/habits/${habit.id}/logs`, { method: 'POST', body: '{}' });
        showToast('Отлично, привычка отмечена');
      }
      await refresh();
      if (state.calendarHabitId === habit.id) await loadMonth();
    } catch (error) {
      showToast(error.message);
    }
  }

  function openHabitDialog(habit = null) {
    state.editingId = habit ? habit.id : null;
    els.habitTitle.textContent = habit ? 'Изменить привычку' : 'Новая привычка';
    els.habitName.value = habit ? habit.name : '';
    els.habitError.textContent = '';
    els.habitName.removeAttribute('aria-invalid');
    els.habitDialog.showModal();
    els.habitName.focus();
  }

  async function submitHabit(event) {
    event.preventDefault();
    const name = els.habitName.value.trim();
    if (!name) {
      els.habitError.textContent = 'Введите название привычки';
      els.habitName.setAttribute('aria-invalid', 'true');
      els.habitName.focus();
      return;
    }

    const editing = state.editingId !== null;
    try {
      await api(editing ? `/api/habits/${state.editingId}` : '/api/habits', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify({ name })
      });
      els.habitDialog.close();
      showToast(editing ? 'Привычка обновлена' : 'Привычка добавлена');
      await refresh();
    } catch (error) {
      els.habitError.textContent = error.message;
      els.habitName.setAttribute('aria-invalid', 'true');
    }
  }

  function askDelete(habit) {
    state.deletingId = habit.id;
    els.confirmDialog.returnValue = '';
    els.confirmText.textContent = `Привычка «${habit.name}» и все её отметки будут удалены.`;
    els.confirmDialog.showModal();
  }

  async function confirmDelete() {
    if (els.confirmDialog.returnValue !== 'confirm' || state.deletingId === null) return;
    const id = state.deletingId;
    state.deletingId = null;
    try {
      await api(`/api/habits/${id}`, { method: 'DELETE' });
      showToast('Привычка удалена');
      if (state.calendarHabitId === id) state.calendarHabitId = null;
      await refresh();
    } catch (error) {
      showToast(error.message);
    }
  }

  function selectTab(index) {
    els.tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      els.panels[i].hidden = !active;
    });
    if (index === 1) openCalendar();
  }

  function onTabKeydown(event) {
    const current = els.tabs.indexOf(event.target);
    let next = null;
    if (event.key === 'ArrowRight') next = (current + 1) % els.tabs.length;
    if (event.key === 'ArrowLeft') next = (current - 1 + els.tabs.length) % els.tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = els.tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    selectTab(next);
    els.tabs[next].focus();
  }

  async function renderCalendarSelect() {
    const all = state.filter === 'all' && !state.query
      ? state.habits
      : await api('/api/habits');
    els.calendarHabit.replaceChildren(
      ...all.map((habit) => new Option(habit.name, habit.id))
    );
    const hasHabits = all.length > 0;
    els.calendar.hidden = !hasHabits;
    els.calendarEmpty.hidden = hasHabits;
    if (!hasHabits) {
      state.calendarHabitId = null;
      return;
    }
    if (!all.some((habit) => habit.id === state.calendarHabitId)) {
      state.calendarHabitId = all[0].id;
    }
    els.calendarHabit.value = String(state.calendarHabitId);
  }

  async function openCalendar() {
    await renderCalendarSelect();
    if (state.calendarHabitId === null) return;
    if (!state.year) {
      const [year, month] = state.today.split('-').map(Number);
      state.year = year;
      state.month = month - 1;
    }
    await loadMonth();
  }

  async function loadMonth() {
    if (state.calendarHabitId === null || !state.year) return;
    const month = `${state.year}-${String(state.month + 1).padStart(2, '0')}`;
    const data = await api(`/api/habits/${state.calendarHabitId}/logs?month=${month}`);
    state.markedDates = new Set(data.dates);
    renderCalendar();
  }

  function renderCalendar() {
    els.monthTitle.textContent = `${MONTHS[state.month]} ${state.year}`;
    const firstWeekday = (new Date(state.year, state.month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
    const prefix = `${state.year}-${String(state.month + 1).padStart(2, '0')}`;

    const rows = [];
    let row = document.createElement('tr');
    for (let i = 0; i < firstWeekday; i += 1) row.append(document.createElement('td'));

    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${prefix}-${String(day).padStart(2, '0')}`;
      const marked = state.markedDates.has(iso);
      const future = iso > state.today;

      const cell = document.createElement('td');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'day';
      button.textContent = day;
      button.dataset.date = iso;
      button.disabled = future;
      button.setAttribute('aria-pressed', String(marked));
      button.setAttribute('aria-label', `${day} ${MONTHS[state.month].toLowerCase()}${marked ? ', выполнено' : ''}`);
      if (marked) button.classList.add('is-marked');
      if (iso === state.today) {
        button.classList.add('is-today');
        button.setAttribute('aria-current', 'date');
      }
      cell.append(button);
      row.append(cell);

      if (row.children.length === 7) {
        rows.push(row);
        row = document.createElement('tr');
      }
    }
    if (row.children.length > 0) rows.push(row);
    els.calendarBody.replaceChildren(...rows);
  }

  async function toggleCalendarDay(date) {
    const marked = state.markedDates.has(date);
    try {
      if (marked) {
        await api(`/api/habits/${state.calendarHabitId}/logs/${date}`, { method: 'DELETE' });
      } else {
        await api(`/api/habits/${state.calendarHabitId}/logs`, {
          method: 'POST',
          body: JSON.stringify({ date })
        });
      }
      await Promise.all([loadStatus(), loadHabits(), loadMonth()]);
      els.calendarBody.querySelector(`[data-date="${date}"]`)?.focus();
    } catch (error) {
      showToast(error.message);
    }
  }

  function shiftMonth(delta) {
    const date = new Date(state.year, state.month + delta, 1);
    state.year = date.getFullYear();
    state.month = date.getMonth();
    loadMonth();
  }

  els.list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const id = Number(button.closest('.habit-card').dataset.id);
    const habit = state.habits.find((item) => item.id === id);
    if (!habit) return;

    switch (button.dataset.action) {
      case 'toggle':
        toggleToday(habit);
        break;
      case 'edit':
        openHabitDialog(habit);
        break;
      case 'delete':
        askDelete(habit);
        break;
      case 'calendar':
        state.calendarHabitId = habit.id;
        selectTab(1);
        break;
      default:
    }
  });

  let searchTimer;
  els.search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = els.search.value.trim();
      loadHabits().catch((error) => showToast(error.message));
    }, 250);
  });

  els.filter.addEventListener('change', () => {
    state.filter = els.filter.value;
    loadHabits().catch((error) => showToast(error.message));
  });

  els.addBtn.addEventListener('click', () => openHabitDialog());
  els.habitForm.addEventListener('submit', submitHabit);
  $('#habit-cancel').addEventListener('click', () => els.habitDialog.close());
  els.confirmDialog.addEventListener('close', confirmDelete);

  els.tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(index));
    tab.addEventListener('keydown', onTabKeydown);
  });

  els.calendarHabit.addEventListener('change', () => {
    state.calendarHabitId = Number(els.calendarHabit.value);
    loadMonth().catch((error) => showToast(error.message));
  });
  $('#prev-month').addEventListener('click', () => shiftMonth(-1));
  $('#next-month').addEventListener('click', () => shiftMonth(1));
  els.calendarBody.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-date]');
    if (button) toggleCalendarDay(button.dataset.date);
  });

  refresh().catch((error) => {
    els.empty.hidden = false;
    els.empty.textContent = `Не удалось загрузить данные: ${error.message}`;
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  if ($('#habit-list')) initApp();
});
