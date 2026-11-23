-- Class times created from a browser outside Nepal were stored shifted. The shift equals
-- Nepal's offset (+05:45) minus the creator's offset, so it is the same for every class
-- a given person created. Review the preview first; the update below ends in ROLLBACK.

SELECT
  m.id,
  c.title AS course,
  m.title AS class,
  (m.live_started_at AT TIME ZONE 'Asia/Kathmandu')::time AS stored_start,
  c.start_hour AS course_start,
  (m.live_started_at AT TIME ZONE 'Asia/Kathmandu')::time - c.start_hour AS shift
FROM course_modules m
JOIN courses c ON c.id = m.course_id
WHERE m.type = 'regular'
  AND m.live_started_at IS NOT NULL
  AND c.start_hour IS NOT NULL
  AND (m.live_started_at AT TIME ZONE 'Asia/Kathmandu')::time <> c.start_hour
ORDER BY c.id, m.live_started_at;

BEGIN;

UPDATE course_modules m
SET live_started_at = (
      ((m.live_started_at AT TIME ZONE 'Asia/Kathmandu')::date + c.start_hour)
      AT TIME ZONE 'Asia/Kathmandu'
    ),
    live_ended_at = (
      ((m.live_started_at AT TIME ZONE 'Asia/Kathmandu')::date + c.end_hour)
      AT TIME ZONE 'Asia/Kathmandu'
    )
FROM courses c
WHERE c.id = m.course_id
  AND m.type = 'regular'
  AND m.status IN ('draft', 'upcoming', 'scheduled')
  AND m.live_started_at IS NOT NULL
  AND c.start_hour IS NOT NULL
  AND c.end_hour IS NOT NULL
  AND (m.live_started_at AT TIME ZONE 'Asia/Kathmandu')::time <> c.start_hour;

ROLLBACK;
-- Replace ROLLBACK with COMMIT once the preview and the row count look right.
