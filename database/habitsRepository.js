const fs = require('node:fs');
const path = require('node:path');
const db = require('./database');

const streakQuery = db.prepare(fs.readFileSync(path.join(__dirname, 'streak.sql'), 'utf8'));
const lastDateQuery = db.prepare('SELECT MAX(date) AS last_date FROM habit_logs WHERE habit_id = ?');
const updateStreakQuery = db.prepare('UPDATE habits SET streak = ?, last_date = ? WHERE id = ?');
const allIdsQuery = db.prepare('SELECT id FROM habits');

const SELECT_HABITS = `
  SELECT * FROM (
    SELECT
      h.id,
      h.name,
      h.streak,
      h.last_date,
      EXISTS (
        SELECT 1 FROM habit_logs l WHERE l.habit_id = h.id AND l.date = $today
      ) AS done_today,
      (
        SELECT COUNT(*) FROM habit_logs l
        WHERE l.habit_id = h.id AND l.date BETWEEN date($today, '-6 days') AND $today
      ) AS week_done,
      (
        SELECT COUNT(*) FROM habit_logs l WHERE l.habit_id = h.id
      ) AS total_done
    FROM habits h
    WHERE ($id IS NULL OR h.id = $id)
      AND h.name LIKE '%' || $q || '%' ESCAPE '\\'
  )
  WHERE $filter = 'all'
     OR ($filter = 'done' AND done_today = 1)
     OR ($filter = 'pending' AND done_today = 0)
  ORDER BY id
`;
const selectHabitsQuery = db.prepare(SELECT_HABITS);

function toHabit(row) {
  return { ...row, done_today: Boolean(row.done_today) };
}

function recalcStreak(habitId, today) {
  const { streak } = streakQuery.get({ habit_id: habitId, today });
  const { last_date } = lastDateQuery.get(habitId);
  updateStreakQuery.run(streak, last_date, habitId);
}

function syncStreaks(today) {
  for (const { id } of allIdsQuery.all()) {
    recalcStreak(id, today);
  }
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function getAll({ today, filter = 'all', q = '' }) {
  syncStreaks(today);
  return selectHabitsQuery
    .all({ id: null, today, filter, q: escapeLike(q) })
    .map(toHabit);
}

function getById(id, today) {
  recalcStreak(id, today);
  const row = selectHabitsQuery.get({ id, today, filter: 'all', q: '' });
  return row ? toHabit(row) : null;
}

function nameExists(name, exceptId = null) {
  const target = name.toLowerCase();
  return db
    .prepare('SELECT id, name FROM habits')
    .all()
    .some((row) => row.id !== exceptId && row.name.toLowerCase() === target);
}

function create(name, today) {
  const { lastInsertRowid } = db.prepare('INSERT INTO habits (name) VALUES (?)').run(name);
  return getById(Number(lastInsertRowid), today);
}

function update(id, name, today) {
  const { changes } = db.prepare('UPDATE habits SET name = ? WHERE id = ?').run(name, id);
  return changes ? getById(id, today) : null;
}

function remove(id) {
  return db.prepare('DELETE FROM habits WHERE id = ?').run(id).changes > 0;
}

function getStats(today) {
  syncStreaks(today);
  return db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM habits) AS habits,
         (SELECT COUNT(*) FROM habit_logs) AS logs,
         (SELECT COUNT(DISTINCT habit_id) FROM habit_logs WHERE date = ?) AS done_today,
         (SELECT COALESCE(MAX(streak), 0) FROM habits) AS best_streak`
    )
    .get(today);
}

module.exports = { getAll, getById, nameExists, create, update, remove, recalcStreak, getStats };
