const DAY = 86400000;
export const addDays = (day, count) => new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10);
const dateAt = (year, month, day) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
const parts = day => day.split('-').map(Number);
const closeOffset = (close, months) => {
  const [year, month] = parts(close);
  return dateAt(year, month - 1 + months, 27);
};
export const spendingTypes = ['unclassified', 'regular', 'one-off'];

export function lastCompletedClose(period, today){
  if(period.end < today) return period.end;
  const [year, month, day] = parts(today);
  return dateAt(year, month - 1 - Number(day < 28), 27);
}

export function reviewPeriods(mode, period, today){
  if(mode === 'ttm'){
    const last = lastCompletedClose(period, today);
    const intervals = count => Array.from({length:12}, (_, index) => {
      const offset = index - 11 - count;
      return {start:addDays(closeOffset(last, offset - 1), 1), end:closeOffset(last, offset)};
    });
    return {current:intervals(0), prior:intervals(12)};
  }
  const [year, month, day] = parts(period.end < today ? period.end : today);
  const intervals = offset => Array.from({length:month}, (_, index) => {
    const lastOfMonth = new Date(Date.UTC(year + offset, index + 1, 0)).getUTCDate();
    return {
      start:dateAt(year + offset, index, 1),
      end:dateAt(year + offset, index, index === month - 1 ? Math.min(lastOfMonth, day) : lastOfMonth)
    };
  });
  return {current:intervals(0), prior:intervals(-1)};
}

export function spendingReview(periods, expenses, viewer){
  const categories = new Map();
  const classified = Object.fromEntries(spendingTypes.map(type => [type, {current:0, prior:0}]));
  const drivers = {'one-off':[], unclassified:[]};
  function summarize(intervals, side){
    const months = intervals.map(interval => ({...interval, amount:0, count:0, imported:false}));
    for(const row of expenses){
      const month = months.find(bucket => row.day >= bucket.start && row.day <= bucket.end);
      if(!month) continue;
      month.amount += row.amount;
      month.count++;
      month.imported ||= row.id.startsWith('csv-');
      const category = row.category.trim() || 'Uncategorized';
      if(!categories.has(category)) categories.set(category, {name:category, current:0, prior:0});
      categories.get(category)[side] += row.amount;
      const type = row.spending_type || 'unclassified';
      classified[type][side] += row.amount;
      if(side === 'current' && Object.hasOwn(drivers, type)){
        drivers[type].push({id:row.id, amount:row.amount, day:row.day, description:row.note || category, mine:row.owner === viewer});
      }
    }
    return {months, amount:months.reduce((sum, month) => sum + month.amount, 0),
      recorded:months.filter(month => month.count).length, imported:months.filter(month => month.imported).length};
  }
  const current = summarize(periods.current, 'current');
  const prior = summarize(periods.prior, 'prior');
  const comparable = current.recorded > 0 && prior.recorded > 0;
  const top = entries => entries.sort((a,b) => Math.abs(b.amount) - Math.abs(a.amount) || b.day.localeCompare(a.day)).slice(0,5);
  return {current, prior, comparable, classified, categories:[...categories.values()].sort((a,b) => {
    const rank = row => Math.abs(comparable ? row.current - row.prior : row.current);
    return rank(b) - rank(a) || a.name.localeCompare(b.name);
  }), oneOffs:top(drivers['one-off']), toReview:top(drivers.unclassified.filter(row => row.mine))};
}

const key = row => JSON.stringify([row.name, row.platform]);
const initialValue = row => Number(row.quantity) * Number(row.price) * Number(row.fx);
function valueAt(row, day){
  const amount = initialValue(row);
  if(!row.dep_end || day <= row.day) return amount;
  const elapsed = (Date.parse(day) - Date.parse(row.day)) / (Date.parse(row.dep_end) - Date.parse(row.day));
  return amount + (row.residual - amount) * Math.min(1, elapsed);
}

function snapshotsAt(rows, day){
  const holdings = new Map();
  for(const row of rows){
    if(row.day <= day && (!holdings.has(key(row)) || row.day > holdings.get(key(row)).day)) holdings.set(key(row), row);
  }
  return holdings;
}

export function assetMovement(rows, openingDate, closingDate){
  const opening = snapshotsAt(rows, openingDate);
  const closing = snapshotsAt(rows, closingDate);
  const acquisitions = new Map();
  for(const row of rows){
    if(row.acquired_day && row.day <= closingDate &&
      (!acquisitions.has(key(row)) || row.day > acquisitions.get(key(row)).day)) acquisitions.set(key(row), row);
  }
  let openingTotal = 0, closingTotal = 0, missing = 0, carried = 0;
  const byClass = {current:0, 'non-current':0};
  const openingByClass = {current:0, 'non-current':0};
  const holdings = [...closing].map(([id, last]) => {
    const first = opening.get(id);
    const acquired = acquisitions.get(id)?.acquired_day;
    const openedDuringPeriod = !first && acquired > openingDate && acquired <= last.day;
    const before = first ? valueAt(first, openingDate) : openedDuringPeriod ? 0 : null;
    const after = valueAt(last, closingDate);
    if(before === null) missing++;
    else {
      openingTotal += before;
      closingTotal += after;
      if(first){
        openingByClass[first.classification] += before;
        byClass[first.classification] -= before;
      }
      byClass[last.classification] += after;
    }
    const unchanged = first?.day === last.day;
    if(unchanged) carried++;
    return {name:last.name, platform:last.platform, openingDay:first?.day ?? null, acquired:openedDuringPeriod ? acquired : null,
      closingDay:last.day, before, after, unchanged, modelled:Boolean(last.dep_end && last.day < closingDate)};
  }).sort((a,b) => a.name.localeCompare(b.name) || a.platform.localeCompare(b.platform));
  const known = holdings.length > missing;
  return {openingDate, closingDate, opening:known ? openingTotal : null, closing:known ? closingTotal : null,
    delta:known ? closingTotal - openingTotal : null, byClass, openingByClass, missing, carried, holdings};
}

export function assetTrendChange(rows, close){
  const first = rows.reduce((earliest, row) => row.day < earliest ? row.day : earliest, close);
  const yearAgo = closeOffset(close, -12);
  const opening = yearAgo < first ? first : yearAgo;
  if(opening === close) return null;
  const {delta, missing, byClass, openingByClass} = assetMovement(rows, opening, close);
  return {opening, fullYear:opening === yearAgo, comparable:delta !== null, missing, byClass, openingByClass};
}

export function monthlyAssetSummary(period, asOf, rows, incomes, expenses){
  if(asOf < period.start) return null;
  const income = incomes.filter(row => row.mine).reduce((sum, row) => sum + row.amount, 0);
  const spending = expenses.filter(row => row.mine && row.day >= period.start && row.day <= asOf)
    .reduce((sum, row) => sum + row.amount, 0);
  return {income, spending, surplus:income - spending,
    assets:assetMovement(rows, addDays(period.start, -1), asOf)};
}
