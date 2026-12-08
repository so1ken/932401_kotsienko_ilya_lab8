const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { todayISO, addDays } = require('./dateUtils');

const dataDir = path.join(__dirname, '..', 'data');
const dbPath = process.env.HABITS_DB || path.join(dataDir, 'habits.db');

if (dbPath !== ':memory:') {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

const SEED = [
  { name: 'Утренняя зарядка', days: [-5, -4, -3, -2, -1] },
  { name: 'Чтение 20 минут', days: [-3, -2, -1, 0] },
  { name: 'Два литра воды', days: [-7, -6, -4, -3, -2, -1, 0] },
  { name: 'Медитация', days: [] }
];

function seed() {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM habits').get();
  if (total > 0) return;

  const today = todayISO();
  const insertHabit = db.prepare('INSERT INTO habits (name) VALUES (?)');
  const insertLog = db.prepare('INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)');

  db.exec('BEGIN');
  try {
    for (const item of SEED) {
      const { lastInsertRowid } = insertHabit.run(item.name);
      for (const offset of item.days) {
        insertLog.run(lastInsertRowid, addDays(today, offset));
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

seed();

module.exports = db;
