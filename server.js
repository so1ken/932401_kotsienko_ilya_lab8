const path = require('node:path');
const express = require('express');
const habitsRepository = require('./database/habitsRepository');
const habitsRouter = require('./routes/habits');
const { todayISO } = require('./database/dateUtils');

const app = express();
const PORT = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');

app.use(express.json());
app.use(express.static(publicDir));

app.get('/api/status', (req, res) => {
  const today = todayISO();
  res.json({ status: 'ok', today, ...habitsRepository.getStats(today) });
});

app.use('/api/habits', habitsRouter);

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Маршрут не найден' });
});

app.use((req, res) => {
  res.status(404).sendFile(path.join(publicDir, '404.html'));
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Некорректный JSON в теле запроса' });
  }
  console.error(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
    console.log('База данных SQLite готова');
  });
}

module.exports = app;
