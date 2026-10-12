SELECT
  le.transaction_id,
  SUM(le.gross_amount) AS paid,
  MAX(le.split_percentage) AS split,
  SUM(le.amount) AS booked_share,
  ROUND(SUM(le.gross_amount) * MAX(le.split_percentage) / 100, 2) AS correct_share,
  ROUND(SUM(le.gross_amount) * MAX(le.split_percentage) / 100, 2) - SUM(le.amount) AS difference,
  MAX(le.id) FILTER (WHERE le.settlement_id IS NULL) AS entry_to_adjust
FROM ledger_entries le
WHERE le.type = 'sale'
  AND le.source_type = 'module_enrollment'
  AND le.transaction_id IS NOT NULL
GROUP BY le.transaction_id
HAVING ROUND(SUM(le.gross_amount) * MAX(le.split_percentage) / 100, 2) <> SUM(le.amount)
ORDER BY le.transaction_id;

BEGIN;

WITH drift AS (
  SELECT
    le.transaction_id,
    ROUND(SUM(le.gross_amount) * MAX(le.split_percentage) / 100, 2) - SUM(le.amount) AS difference,
    MAX(le.id) FILTER (WHERE le.settlement_id IS NULL) AS entry_id
  FROM ledger_entries le
  WHERE le.type = 'sale'
    AND le.source_type = 'module_enrollment'
    AND le.transaction_id IS NOT NULL
  GROUP BY le.transaction_id
  HAVING ROUND(SUM(le.gross_amount) * MAX(le.split_percentage) / 100, 2) <> SUM(le.amount)
)
UPDATE ledger_entries le
SET amount = le.amount + drift.difference
FROM drift
WHERE le.id = drift.entry_id
RETURNING le.id, le.transaction_id, le.amount;

COMMIT;
