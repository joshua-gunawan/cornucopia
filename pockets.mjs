// Array positions are the rollover values stored in pocket_rules.
export const rolloverModes = [
 {value:'reset',label:'Reset remaining balance',summary:'Resets each month'},
 {value:'rollover',label:'Carry positive balance forward',summary:'Carries positive balances'},
 {value:'carry-balance',label:'Carry full balance forward',summary:'Carries positive and negative balances'},
];

// Each rule applies to the closing balance of its effective cycle and later cycles.
// Recompute from recorded transactions so edits to earlier months propagate forward.
export const pocketLedger = `
WITH RECURSIVE
params AS (SELECT ? AS target, ? AS cutoff, ? AS viewer),
visible AS (SELECT b.* FROM budgets b, params WHERE b.owner=viewer OR b.scope='shared'),
months(id,start) AS (
 SELECT id, COALESCE((SELECT MIN(r.start) FROM pocket_rules r WHERE r.budget_id=v.id AND r.start<=target),target)
 FROM visible v,params
 UNION ALL
 SELECT id,date(start,'+1 month') FROM months,params WHERE start<target
),
activity AS (
 SELECT m.id,m.start,
 COALESCE((SELECT amount FROM limits_by_cycle l WHERE l.budget_id=m.id AND
 (l.start=m.start OR (m.start<='2026-11-28' AND l.start<=m.start)) ORDER BY l.start DESC LIMIT 1),0)
 + COALESCE((SELECT SUM(c.amount) FROM shared_contributions c WHERE c.budget_id=m.id AND c.start=m.start),0) AS allocation,
 COALESCE((SELECT rollover FROM pocket_rules r WHERE r.budget_id=m.id AND r.start<=m.start ORDER BY r.start DESC LIMIT 1),0) AS rollover,
 COALESCE((SELECT SUM(delta) FROM pocket_adjustments a WHERE a.budget_id=m.id AND a.day>=m.start AND a.day<date(m.start,'+1 month') AND a.day<=cutoff),0) AS adjustment,
 COALESCE((SELECT SUM(amount) FROM expenses e WHERE e.budget_id=m.id AND e.day>=m.start AND e.day<date(m.start,'+1 month') AND e.day<=cutoff),0) AS spent
 FROM months m,params
),
balances(id,start,opening) AS (
 SELECT id,MIN(start),0 FROM months GROUP BY id
 UNION ALL
 SELECT b.id,date(b.start,'+1 month'),
 CASE a.rollover
  WHEN 1 THEN MAX(0,b.opening+a.allocation+a.adjustment-a.spent)
  WHEN 2 THEN b.opening+a.allocation+a.adjustment-a.spent
  ELSE 0
 END
 +COALESCE((SELECT amount FROM pocket_merge_carry c WHERE c.budget_id=b.id AND c.start=date(b.start,'+1 month')),0)
 FROM balances b JOIN activity a ON a.id=b.id AND a.start=b.start,params WHERE b.start<target
),
selected AS (
 SELECT v.id,v.name,v.scope,v.type,a.allocation AS limit_idr,a.rollover,a.adjustment,b.opening,
 b.opening+a.allocation+a.adjustment-a.spent AS bank_balance
 FROM balances b JOIN visible v ON v.id=b.id JOIN activity a ON a.id=b.id AND a.start=b.start,params WHERE b.start=target
)
`;
