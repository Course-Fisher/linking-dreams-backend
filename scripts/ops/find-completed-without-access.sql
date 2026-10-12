SELECT
  t.id AS transaction_id,
  t.student_id,
  u.name AS student_name,
  t.course_id,
  c.title AS course_title,
  t.amount,
  t.status AS transaction_status,
  t.created_at,
  e.status AS enrollment_status,
  e.access_type,
  (
    SELECT COUNT(*)
    FROM transaction_modules tm
    WHERE tm.transaction_id = t.id
  ) AS purchased_classes,
  (
    SELECT COUNT(*)
    FROM transaction_modules tm
    JOIN module_enrollments me
      ON me.module_id = tm.module_id
      AND me.student_id = t.student_id
      AND me.status IN ('active', 'completed')
    WHERE tm.transaction_id = t.id
  ) AS classes_with_access,
  (
    SELECT COUNT(*)
    FROM ledger_entries le
    WHERE le.transaction_id = t.id AND le.type = 'sale'
  ) AS sale_entries
FROM transactions t
JOIN "user" u ON u.id = t.student_id
JOIN courses c ON c.id = t.course_id
LEFT JOIN enrollments e
  ON e.student_id = t.student_id AND e.course_id = t.course_id
WHERE t.status = 'completed'
  AND t.amount::numeric > 0
  AND (
    e.id IS NULL
    OR e.status NOT IN ('active', 'completed')
    OR (
      EXISTS (SELECT 1 FROM transaction_modules tm WHERE tm.transaction_id = t.id)
      AND e.access_type <> 'full'
      AND EXISTS (
        SELECT 1
        FROM transaction_modules tm
        LEFT JOIN module_enrollments me
          ON me.module_id = tm.module_id
          AND me.student_id = t.student_id
          AND me.status IN ('active', 'completed')
        WHERE tm.transaction_id = t.id AND me.id IS NULL
      )
    )
  )
ORDER BY t.created_at DESC;
