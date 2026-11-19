INSERT INTO module_enrollments (student_id, module_id, course_id, price_paid)
SELECT DISTINCT paid.student_id, cm.id, cm.course_id, 0
FROM module_enrollments paid
JOIN enrollments e
  ON e.student_id = paid.student_id
 AND e.course_id = paid.course_id
 AND e.status = 'active'
JOIN course_modules cm
  ON cm.course_id = paid.course_id
 AND cm.is_published = true
 AND cm.type = 'regular'
JOIN module_bundles mb
  ON mb.id = cm.bundle_id
 AND mb.price::numeric = 0
WHERE paid.status IN ('active', 'completed')
  AND paid.price_paid::numeric > 0
ON CONFLICT (student_id, module_id) DO NOTHING;
