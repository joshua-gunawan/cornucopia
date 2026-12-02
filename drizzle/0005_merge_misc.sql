CREATE TABLE merge_pockets AS
SELECT b.id AS old_id, first_value(b.id) OVER (
 PARTITION BY b.scope, CASE WHEN b.scope='personal' THEN b.owner ELSE '' END
 ORDER BY (lower(trim(b.name))='others') DESC,b.id
) AS target
FROM budgets b WHERE lower(trim(b.name)) IN ('misc','others');
--> statement-breakpoint
-- Preserve the sum of historical openings even if the two old pockets had different month-end rules.
CREATE TABLE pocket_merge_carry(budget_id TEXT NOT NULL REFERENCES budgets(id), start TEXT NOT NULL, amount INTEGER NOT NULL, PRIMARY KEY(budget_id,start));
--> statement-breakpoint
CREATE TABLE merge_closings AS
WITH RECURSIVE months(target,start) AS (
 SELECT m.target,min(r.start) FROM merge_pockets m JOIN pocket_rules r ON r.budget_id=m.old_id
 WHERE m.target IN (SELECT target FROM merge_pockets GROUP BY target HAVING count(*)>1)
 GROUP BY m.target
 UNION ALL
 SELECT target,date(start,'+1 month') FROM months WHERE date(start,'+1 month')<=date('now','+7 hours','-27 days','start of month','+27 days')
), activity AS (
 SELECT m.old_id,x.target,x.start,
 coalesce((SELECT rollover FROM pocket_rules WHERE budget_id=m.old_id AND start<=x.start ORDER BY start DESC LIMIT 1),0) roll,
 coalesce((SELECT amount FROM limits_by_cycle WHERE budget_id=m.old_id AND (start=x.start OR (x.start<='2026-11-28' AND start<=x.start)) ORDER BY start DESC LIMIT 1),0)
 +coalesce((SELECT sum(delta) FROM pocket_adjustments WHERE budget_id=m.old_id AND day>=x.start AND day<date(x.start,'+1 month')),0)
 -coalesce((SELECT sum(amount) FROM expenses WHERE budget_id=m.old_id AND day>=x.start AND day<date(x.start,'+1 month')),0) movement
 FROM months x JOIN merge_pockets m ON m.target=x.target
), history(id,target,start,closing,roll) AS (
 SELECT old_id,target,start,movement,roll FROM activity a WHERE start=(SELECT min(start) FROM months WHERE target=a.target)
 UNION ALL
 SELECT h.id,h.target,a.start,a.movement+h.roll*max(0,h.closing),a.roll FROM history h JOIN activity a ON a.old_id=h.id AND a.start=date(h.start,'+1 month')
)
SELECT target,start,sum(closing) combined,sum(roll*max(0,closing)) carried FROM history
WHERE date(start,'+1 month')<=date('now','+7 hours','-27 days','start of month','+27 days') GROUP BY target,start;
--> statement-breakpoint
CREATE TABLE merged_limits AS
SELECT d.target,d.start,sum(coalesce((
 SELECT l.amount FROM limits_by_cycle l WHERE l.budget_id=m.old_id
 AND (l.start=d.start OR (d.start<='2026-11-28' AND l.start<=d.start))
 ORDER BY l.start DESC LIMIT 1
),0)) AS amount
FROM (SELECT DISTINCT m.target,l.start FROM limits_by_cycle l JOIN merge_pockets m ON m.old_id=l.budget_id) d
JOIN merge_pockets m ON m.target=d.target GROUP BY d.target,d.start;
--> statement-breakpoint
UPDATE expenses SET budget_id=m.target FROM merge_pockets m WHERE expenses.budget_id=m.old_id AND m.old_id<>m.target;
--> statement-breakpoint
UPDATE pocket_adjustments SET budget_id=m.target FROM merge_pockets m WHERE pocket_adjustments.budget_id=m.old_id AND m.old_id<>m.target;
--> statement-breakpoint
INSERT OR IGNORE INTO pocket_rules(budget_id,start,rollover)
SELECT m.target,r.start,r.rollover FROM pocket_rules r JOIN merge_pockets m ON m.old_id=r.budget_id
WHERE m.old_id<>m.target AND NOT EXISTS(SELECT 1 FROM pocket_rules t WHERE t.budget_id=m.target AND t.start<=r.start)
ORDER BY r.start,m.old_id;
--> statement-breakpoint
DELETE FROM pocket_rules WHERE budget_id IN(SELECT old_id FROM merge_pockets WHERE old_id<>target);
--> statement-breakpoint
DELETE FROM limits_by_cycle WHERE budget_id IN(SELECT old_id FROM merge_pockets);
--> statement-breakpoint
INSERT INTO limits_by_cycle SELECT target,start,amount FROM merged_limits;
--> statement-breakpoint
DELETE FROM budgets WHERE id IN(SELECT old_id FROM merge_pockets WHERE old_id<>target);
--> statement-breakpoint
UPDATE budgets SET name='Others' WHERE id IN(SELECT target FROM merge_pockets);
--> statement-breakpoint
INSERT INTO pocket_merge_carry
SELECT target,date(c.start,'+1 month'),carried-max(0,combined)*coalesce((SELECT rollover FROM pocket_rules WHERE budget_id=c.target AND start<=c.start ORDER BY start DESC LIMIT 1),0) AS difference
FROM merge_closings c WHERE difference<>0;
--> statement-breakpoint
DROP TABLE merge_closings;
--> statement-breakpoint
DROP TABLE merged_limits;
--> statement-breakpoint
DROP TABLE merge_pockets;
