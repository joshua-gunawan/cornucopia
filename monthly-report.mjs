export const incomeCategories = ['Salary', 'Bonus / THR', 'Other Income'];
export const spendingCategories = [
  'Charity / Gift Pocket', 'Needs - Food', 'Needs - Groceries', 'Needs - Others',
  'Needs - Rent', 'Needs - Transport', 'Needs - Utilities', 'Wants - Fashion', 'Wants - Others'
];
export const savingsCategory = 'Savings / Investment';

const normalize = value => String(value ?? '').trim().toLowerCase();
const byText = (a, b) => a.localeCompare(b, 'en');
const known = new Map(spendingCategories.map(category => [normalize(category), category]));
const actualCategories = new Map([
  ['food', 'Needs - Food'], ['groceries', 'Needs - Groceries'],
  ['transport', 'Needs - Transport'], ['rent', 'Needs - Rent'], ['utilities', 'Needs - Utilities'],
  ['fashion', 'Wants - Fashion'], ['wants', 'Wants - Others'], ['gifts / charity', 'Charity / Gift Pocket']
]);
const pocketCategories = new Map([
  ['groceries', 'Needs - Groceries'], ['car expense', 'Needs - Transport'], ['transport', 'Needs - Transport'],
  ['rent', 'Needs - Rent'], ['utilities', 'Needs - Utilities'], ['laundry', 'Needs - Others'],
  ['gifts', 'Charity / Gift Pocket'], ['family pocket', 'Charity / Gift Pocket'],
  ['hangout', 'Wants - Others'], ['wants', 'Wants - Others'], ['self-care / fashion', 'Wants - Others']
]);
const pocketOrder = ['rent', 'utilities', 'groceries', 'car expense', 'transport', 'gifts', 'family pocket',
  'hangout', 'wants', 'self-care / fashion', 'laundry', 'others'];

function transactionCategory(expense, pocket){
  const name = normalize(pocket?.name);
  const category = normalize(expense.category);
  if(expense.budget_id === null || name === 'hangout') return 'Wants - Others';
  if(name === 'groceries' && ['food', 'needs - food'].includes(category)) return 'Needs - Groceries';
  return known.get(category) || actualCategories.get(category) || pocketCategories.get(name) ||
    (pocket?.type === 'wants' ? 'Wants - Others' : pocket?.type === 'needs' && name !== 'daily expense' ? 'Needs - Others' : '');
}

const total = rows => rows.reduce((sum, row) => sum + row.amount, 0);
const dayMs = 86400000;

export function monthlyReport({period, asOf, incomes, pockets, expenses, overrides = new Map()}){
  const income = incomes.map(row => ({
    description: row.name || row.income_type || 'Other Income', day: null, amount: row.amount,
    category: incomeCategories.find(type => normalize(type) === normalize(row.income_type)) || 'Other Income'
  }));
  const byId = new Map(pockets.map(pocket => [pocket.id, pocket]));
  const planned = pockets.filter(pocket => pocket.allocation > 0 && normalize(pocket.name) !== 'daily expense');
  const rank = pocket => {
    const index = pocketOrder.indexOf(normalize(pocket.name));
    return index === -1 ? pocketOrder.length : index;
  };
  planned.sort((a, b) => rank(a) - rank(b) || byText(a.name, b.name) || byText(a.id, b.id));
  const allocated = new Set(planned.map(pocket => pocket.id));
  const allocations = [];
  const savings = [];
  for(const pocket of planned){
    const name = normalize(pocket.name);
    const saving = pocket.type === 'savings' || name === 'savings & investment';
    const row = {description: pocket.name, day: null, amount: pocket.allocation, note: pocket.note,
      category: saving ? savingsCategory : pocketCategories.get(name) ||
        (pocket.type === 'needs' ? 'Needs - Others' : pocket.type === 'wants' ? 'Wants - Others' : '')};
    (saving ? savings : allocations).push(row);
  }
  const transactions = expenses.map(expense => {
    const pocket = byId.get(expense.budget_id);
    const covered = allocated.has(expense.budget_id);
    const name = normalize(pocket?.name);
    const category = overrides.get(expense.id) ?? transactionCategory(expense, pocket);
    const bill = !covered && ['rent', 'utilities'].includes(name);
    const value = Math.abs(expense.amount).toLocaleString('id-ID');
    const note = !covered ? '' : expense.amount < 0 ? 'Refund Rp'+value+' to '+pocket.name : 'Rp'+value+' from '+pocket.name;
    return {id: expense.id, description: expense.note || expense.category, day: expense.day, amount: covered ? 0 : expense.amount,
      actual: expense.amount, category, originalCategory: expense.category, pocket: pocket?.name || 'Unbudgeted', bill, note};
  });
  const preview = {
    income: total(income), allocations: total(allocations), savings: total(savings),
    spending: transactions.reduce((sum, row) => sum + row.actual, 0),
    remaining: total(income) - total(allocations) - total(savings) - total(transactions)
  };
  const cutoff = Math.max(Date.parse(asOf), Date.parse(period.start) - dayMs);
  const daysLeft = Math.max(0, (Date.parse(period.end) - cutoff) / dayMs);
  return {period, asOf, income, allocations, savings, transactions, preview, daysLeft};
}
