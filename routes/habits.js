const express = require('express');
const habits = require('../database/habitsRepository');
const logs = require('../database/logsRepository');
const { todayISO, isValidDate, isValidMonth } = require('../database/dateUtils');

const router = express.Router();

const FILTERS = ['all', 'done', 'pending'];
const MAX_NAME_LENGTH = 60;

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function validateName(body, exceptId = null) {
  const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) return { error: 'Название привычки не может быть пустым' };
  if (name.length > MAX_NAME_LENGTH) {
    return { error: `Название не должно быть длиннее ${MAX_NAME_LENGTH} символов` };
  }
  if (habits.nameExists(name, exceptId)) {
    return { error: 'Привычка с таким названием уже существует', status: 409 };
  }
  return { name };
}

router.param('id', (req, res, next, value) => {
  const id = parseId(value);
  if (!id) return res.status(400).json({ error: 'Некорректный id привычки' });
  if (!habits.getById(id, todayISO())) {
    return res.status(404).json({ error: 'Привычка не найдена' });
  }
  req.habitId = id;
  next();
});

router.get('/', (req, res) => {
  const filter = req.query.filter ?? 'all';
  if (!FILTERS.includes(filter)) {
    return res.status(400).json({ error: 'filter должен быть all, done или pending' });
  }
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  res.json(habits.getAll({ today: todayISO(), filter, q }));
});

router.get('/:id', (req, res) => {
  res.json(habits.getById(req.habitId, todayISO()));
});

router.post('/', (req, res) => {
  const { name, error, status } = validateName(req.body);
  if (error) return res.status(status ?? 400).json({ error });
  res.status(201).json(habits.create(name, todayISO()));
});

router.put('/:id', (req, res) => {
  const { name, error, status } = validateName(req.body, req.habitId);
  if (error) return res.status(status ?? 400).json({ error });
  res.json(habits.update(req.habitId, name, todayISO()));
});

router.delete('/:id', (req, res) => {
  habits.remove(req.habitId);
  res.status(204).end();
});

router.get('/:id/logs', (req, res) => {
  const { month } = req.query;
  if (!isValidMonth(month)) {
    return res.status(400).json({ error: 'Параметр month должен быть в формате YYYY-MM' });
  }
  res.json({ month, dates: logs.getByMonth(req.habitId, month) });
});

router.post('/:id/logs', (req, res) => {
  const today = todayISO();
  const date = req.body?.date ?? today;
  if (!isValidDate(date)) {
    return res.status(400).json({ error: 'Дата должна быть в формате YYYY-MM-DD' });
  }
  if (date > today) {
    return res.status(400).json({ error: 'Нельзя отмечать будущие дни' });
  }
  logs.add(req.habitId, date, today);
  res.status(201).json(habits.getById(req.habitId, today));
});

router.delete('/:id/logs/:date', (req, res) => {
  const today = todayISO();
  if (!isValidDate(req.params.date)) {
    return res.status(400).json({ error: 'Дата должна быть в формате YYYY-MM-DD' });
  }
  if (!logs.remove(req.habitId, req.params.date, today)) {
    return res.status(404).json({ error: 'Отметка не найдена' });
  }
  res.json(habits.getById(req.habitId, today));
});

module.exports = router;
