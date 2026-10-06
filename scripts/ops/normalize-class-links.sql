SELECT id, course_id, join_class_url, recorded_class_url
FROM course_modules
WHERE (join_class_url IS NOT NULL AND (btrim(join_class_url) = '' OR btrim(join_class_url) !~* '^https?://'))
   OR (recorded_class_url IS NOT NULL AND (btrim(recorded_class_url) = '' OR btrim(recorded_class_url) !~* '^https?://'));

UPDATE course_modules
SET join_class_url = CASE
  WHEN btrim(join_class_url) = '' THEN NULL
  WHEN btrim(join_class_url) !~* '^https?://' THEN 'https://' || btrim(join_class_url)
  ELSE btrim(join_class_url)
END
WHERE join_class_url IS NOT NULL;

UPDATE course_modules
SET recorded_class_url = CASE
  WHEN btrim(recorded_class_url) = '' THEN NULL
  WHEN btrim(recorded_class_url) !~* '^https?://' THEN 'https://' || btrim(recorded_class_url)
  ELSE btrim(recorded_class_url)
END
WHERE recorded_class_url IS NOT NULL;
