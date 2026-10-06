
SELECT e.id, e.student_id, e.course_id
FROM enrollments e
WHERE e.access_type = 'partial'
  AND e.status = 'active'
  AND EXISTS (
    SELECT 1 FROM course_modules cm
    WHERE cm.course_id = e.course_id AND cm.is_published = true AND cm.type = 'regular'
  )
  AND NOT EXISTS (
    SELECT 1 FROM course_modules cm
    WHERE cm.course_id = e.course_id
      AND cm.is_published = true
      AND cm.type = 'regular'
      AND NOT EXISTS (
        SELECT 1 FROM module_enrollments me
        WHERE me.student_id = e.student_id
          AND me.module_id = cm.id
          AND me.status IN ('active', 'completed')
      )
  );

UPDATE enrollments e
SET access_type = 'full'
WHERE e.access_type = 'partial'
  AND e.status = 'active'
  AND EXISTS (
    SELECT 1 FROM course_modules cm
    WHERE cm.course_id = e.course_id AND cm.is_published = true AND cm.type = 'regular'
  )
  AND NOT EXISTS (
    SELECT 1 FROM course_modules cm
    WHERE cm.course_id = e.course_id
      AND cm.is_published = true
      AND cm.type = 'regular'
      AND NOT EXISTS (
        SELECT 1 FROM module_enrollments me
        WHERE me.student_id = e.student_id
          AND me.module_id = cm.id
          AND me.status IN ('active', 'completed')
      )
  );
