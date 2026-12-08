-- Текущая серия (streak) привычки: количество подряд идущих дней с отметками.
-- Параметры: $habit_id — id привычки, $today — сегодняшняя дата (YYYY-MM-DD).
--
-- 1. anchor — самая свежая отметка среди «сегодня» и «вчера».
--    Если сегодня ещё не отмечено, серия не прерывается: у пользователя есть весь день.
--    Если нет ни сегодняшней, ни вчерашней отметки, anchor = NULL и серия равна 0.
-- 2. chain — рекурсивно идём назад по одному дню, пока для предыдущей даты есть запись.
-- 3. COUNT(*) по chain — длина серии.

WITH RECURSIVE anchor(d) AS (
  SELECT MAX(date)
  FROM habit_logs
  WHERE habit_id = $habit_id
    AND date IN ($today, date($today, '-1 day'))
),
chain(d) AS (
  SELECT d FROM anchor WHERE d IS NOT NULL
  UNION ALL
  SELECT date(chain.d, '-1 day')
  FROM chain
  WHERE EXISTS (
    SELECT 1
    FROM habit_logs
    WHERE habit_id = $habit_id
      AND date = date(chain.d, '-1 day')
  )
)
SELECT COUNT(*) AS streak FROM chain;
