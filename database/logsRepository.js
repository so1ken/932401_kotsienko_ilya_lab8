const db = require('./database');
const { recalcStreak } = require('./habitsRepository');

const monthQuery = db.prepare(
  `SELECT date FROM habit_logs
   WHERE habit_id = ? AND date >= ? AND date < ?
   ORDER BY date`
);

function nextMonth(month) {
  const [year, m] = month.split('-').map(Number);
  return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, '0')}`;
}

function getByMonth(habitId, month) {
  return monthQuery
    .all(habitId, `${month}-01`, `${nextMonth(month)}-01`)
    .map((row) => row.date);
}

function add(habitId, date, today) {
  db.prepare('INSERT OR IGNORE INTO habit_logs (habit_id, date) VALUES (?, ?)').run(habitId, date);
  recalcStreak(habitId, today);
}

function remove(habitId, date, today) {
  const { changes } = db
    .prepare('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?')
    .run(habitId, date);
  recalcStreak(habitId, today);
  return changes > 0;
}

module.exports = { getByMonth, add, remove };
