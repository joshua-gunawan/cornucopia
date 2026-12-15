import {readFile} from 'node:fs/promises';
import {DOMParser, XMLSerializer} from '@xmldom/xmldom';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {incomeCategories, spendingCategories, savingsCategory} from './monthly-report.mjs';

export const spreadsheetMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const template = new URL('./reports/expense-template.xlsx', import.meta.url);
const reviewTemplate = new URL('./reports/spending-review-template.xlsx', import.meta.url);
const sheetPath = 'xl/worksheets/sheet1.xml';
const chartPath = 'xl/charts/chart1.xml';
const parser = new DOMParser();
const serializer = new XMLSerializer();
const sheetNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const chartNs = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const xmlNs = 'http://www.w3.org/XML/1998/namespace';
const serialDate = day => (Date.parse(day) - Date.UTC(1899, 11, 30)) / 86400000;
const units = amount => amount / 1000;
const categoryOrder = [...spendingCategories, savingsCategory, ''].sort((a, b) => {
  if(!a || !b) return Number(!a) - Number(!b);
  return a.localeCompare(b, 'en');
});
const groups = ['Charity', 'Needs', 'Savings', 'Wants', 'Uncategorized'];

function append(parent, name, attributes = {}, value){
  const doc = parent.ownerDocument;
  const element = doc.createElementNS(parent.namespaceURI, name);
  for(const [key, text] of Object.entries(attributes)) element.setAttribute(key, String(text));
  if(value !== undefined) element.appendChild(doc.createTextNode(String(value)));
  parent.appendChild(element);
  return element;
}

function writeCell(row, address, styleId, input){
  const cell = append(row, 'c', {r:address, ...(styleId ? {s:styleId} : {})});
  if(!input || input.value == null) return;
  if(input.formula){
    if(typeof input.value === 'string') cell.setAttribute('t', 'str');
    append(cell, 'f', {}, input.formula);
    append(cell, 'v', {}, input.value);
  }else if(typeof input.value === 'string'){
    cell.setAttribute('t', 'inlineStr');
    const text = input.value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, ' ');
    append(append(cell, 'is'), 't', {}, text).setAttributeNS(xmlNs, 'xml:space', 'preserve');
  }else append(cell, 'v', {}, input.value);
}

function layout(report){
  const bills = [...report.allocations, ...report.transactions.filter(row => row.bill)];
  const spending = report.transactions.filter(row => !row.bill);
  const incomeExtra = Math.max(0, report.income.length - 4);
  const billExtra = Math.max(0, bills.length - 20);
  const savingsExtra = Math.max(0, report.savings.length - 2);
  const expenseShift = incomeExtra + billExtra + savingsExtra;
  const billStart = 11 + incomeExtra;
  const savingsStart = 33 + incomeExtra + billExtra;
  const expenseStart = 37 + expenseShift;
  return {
    bills, spending, incomeExtra, billExtra, savingsExtra, billStart, savingsStart, expenseStart,
    totalIncome: 8 + incomeExtra,
    last: Math.max(208 + expenseShift, expenseStart + spending.length - 1),
    endOfExpenseLabel: Math.max(73 + expenseShift, expenseStart + spending.length - 1)
  };
}

function styleRow(row, positions){
  const {incomeExtra, billExtra, savingsExtra, totalIncome, savingsStart, expenseStart} = positions;
  if(row < totalIncome) return Math.min(row, 6 + Number(row === totalIncome - 1));
  if(row < savingsStart - 1) return Math.min(row - incomeExtra, 30 + Number(row === savingsStart - 2));
  if(row < expenseStart) {
    const shifted = row - incomeExtra - billExtra;
    if(row === expenseStart - 1) return 36;
    if(row === expenseStart - 2) return 35;
    return Math.min(shifted, 34);
  }
  const shifted = row - incomeExtra - billExtra - savingsExtra;
  return shifted > 204 ? 70 : shifted;
}

function createSheet(doc, report, positions){
  const root = doc.documentElement;
  const sheetData = root.getElementsByTagNameNS(sheetNs, 'sheetData')[0];
  const styles = new Map();
  for(const row of Array.from(sheetData.childNodes)){
    if(row.nodeType !== 1) continue;
    const cells = Array.from(row.childNodes).filter(cell => cell.nodeType === 1);
    styles.set(Number(row.getAttribute('r')), {
      height: row.getAttribute('ht'),
      cells: new Map(cells.map(cell => [cell.getAttribute('r').replace(/\d+$/, ''), cell.getAttribute('s')]))
    });
  }
  while(sheetData.firstChild) sheetData.removeChild(sheetData.firstChild);
  const {bills, spending, totalIncome, billStart, savingsStart, expenseStart, last, endOfExpenseLabel} = positions;
  const cells = new Map();
  function put(address, value, formula){
    const [, col, index] = address.match(/^([A-Z]+)(\d+)$/);
    if(!cells.has(Number(index))) cells.set(Number(index), new Map());
    cells.get(Number(index)).set(col, {value, formula});
  }
  const headers = {
    A1:'MONTH', A2:'STARTING DATE', A3:'REMAINING BUDGET', A4:'DAY LEFT', A5:'ADJUSTED DAILY BUDGET',
    A7:'Amounts in Rp thousands',
    D1:'TYPE', E1:'DESCRIPTION', F1:'DATE', G1:'AMOUNT', H1:'NOTES', I1:'CATEGORIES', D3:'INCOME',
    K1:'CATEGORIES - L0', L1:'Category', M1:'AMOUNT', N1:'PERCENTAGE'
  };
  for(const [address, label] of Object.entries(headers)) put(address, label);
  put('B1', serialDate(report.period.end.slice(0, 7) + '-01'));
  put('B2', Number(report.period.start.slice(-2)));
  put('S2', serialDate(report.asOf));
  put('B3', units(report.preview.remaining), 'ROUND(G'+totalIncome+'-SUM(G'+billStart+':G'+last+'),3)');
  put('B4', report.daysLeft, 'MAX(0,DATE(YEAR(B1),MONTH(B1),B2-1)-MAX(S2,DATE(YEAR(B1),MONTH(B1)-1,B2)-1))');
  put('B5', report.daysLeft ? units(Math.floor(report.preview.remaining / report.daysLeft)) : 'Month Complete',
    'IF(B4=0,"Month Complete",INT(ROUND(B3*1000,0)/B4)/1000)');
  put('D'+totalIncome, 'TOTAL INCOME');
  put('G'+totalIncome, units(report.preview.income), 'ROUND(SUM(G3:G'+(totalIncome-2)+'),3)');
  put('D'+(billStart-1), 'EXPENSE & SAVING');
  put('E'+(billStart-1), 'MONTHLY ALLOCATION / BILLS');
  put('E'+(savingsStart-1), 'SAVINGS');
  if(!report.savings.length) put('E'+savingsStart, 'Savings');
  put('E'+(expenseStart-1), 'DAILY EXPENSE');
  const sections = [[3, report.income], [billStart, bills], [savingsStart, report.savings], [expenseStart, spending]];
  for(const [start, rows] of sections){
    rows.forEach((item, offset) => {
      const row = start + offset;
      put('E'+row, item.description);
      if(item.day) put('F'+row, serialDate(item.day));
      put('G'+row, units(item.amount));
      if(item.note) put('H'+row, item.note);
      if(item.category) put('I'+row, item.category);
    });
  }
  const combined = [...bills, ...report.savings, ...spending];
  const groupTotals = new Map(groups.map(group => [group, 0]));
  const totals = new Map(categoryOrder.map(category => [category, 0]));
  for(const row of combined) totals.set(row.category, totals.get(row.category) + row.amount);
  const grandTotal = report.preview.income - report.preview.remaining;
  const summaryTotal = categoryOrder.length + 2;
  for(const [index, category] of categoryOrder.entries()){
    const row = index + 2;
    const group = category ? category.split(' ')[0] : 'Uncategorized';
    const amount = totals.get(category);
    groupTotals.set(group, groupTotals.get(group) + amount);
    put('K'+row, group);
    put('L'+row, category || 'Uncategorized');
    const criterion = category ? 'L'+row : '""';
    put('M'+row, units(amount), 'ROUND(SUMIF($I$'+billStart+':$I$'+last+','+criterion+',$G$'+billStart+':$G$'+last+'),3)');
    put('N'+row, grandTotal ? amount / grandTotal : 0, 'IFERROR(M'+row+'/$M$'+summaryTotal+',0)');
  }
  put('L'+summaryTotal, 'Grand Total');
  put('M'+summaryTotal, units(grandTotal), 'ROUND(SUM(G'+billStart+':G'+last+'),3)');
  put('N'+summaryTotal, grandTotal ? 1 : 0, 'IFERROR(M'+summaryTotal+'/M'+summaryTotal+',0)');
  const chartAmounts = groups.map(group => units(Math.max(0, groupTotals.get(group))));
  groups.forEach((group, index) => {
    const row = index + 2;
    put('Q'+row, group);
    put('R'+row, chartAmounts[index], 'MAX(0,SUMIF(K2:K'+(summaryTotal-1)+',Q'+row+',M2:M'+(summaryTotal-1)+'))');
  });

  for(let index = 1; index <= last; index++){
    const style = styles.get(styleRow(index, positions));
    const row = append(sheetData, 'row', {r: index, ...(style?.height ? {ht:style.height, customHeight:1} : {})});
    const values = cells.get(index) || new Map();
    const columns = [...new Set([...(style?.cells.keys() ?? []), ...values.keys()])].sort();
    for(const col of columns){
      const styleId = ('KLMN'.includes(col) && index <= summaryTotal ? styles.get(index) : style)?.cells.get(col);
      writeCell(row, col+index, styleId, values.get(col));
    }
  }
  root.getElementsByTagNameNS(sheetNs, 'dimension')[0].setAttribute('ref', 'A1:S'+last);
  const margins = root.getElementsByTagNameNS(sheetNs, 'pageMargins')[0];
  const merges = append(root, 'mergeCells', {count:2});
  root.insertBefore(merges, margins);
  append(merges, 'mergeCell', {ref:'D3:D'+(totalIncome-1)});
  append(merges, 'mergeCell', {ref:'D'+(billStart-1)+':D'+endOfExpenseLabel});
  const validation = append(root, 'dataValidations', {count:2});
  root.insertBefore(validation, margins);
  const setList = (range, choices) => append(append(validation, 'dataValidation',
    {type:'list', allowBlank:1, showErrorMessage:1, sqref:range}), 'formula1', {}, '"'+choices.join(',')+'"');
  setList('I3:I'+(totalIncome-2), incomeCategories);
  setList('I'+billStart+':I'+(savingsStart-3)+' I'+savingsStart+':I'+(expenseStart-3)+' I'+expenseStart+':I'+last,
    [...spendingCategories, savingsCategory]);
  return chartAmounts;
}

function addChartCache(doc, name, cacheName, values){
  const reference = doc.getElementsByTagNameNS(chartNs, name)[0];
  const cache = append(reference, cacheName);
  if(cacheName === 'numCache') append(cache, 'formatCode', {}, 'General');
  append(cache, 'ptCount', {val:values.length});
  values.forEach((value, index) => append(append(cache, 'pt', {idx:index}), 'v', {}, value));
}

export async function writeMonthlyWorkbook(report){
  const files = unzipSync(await readFile(template));
  const sheet = parser.parseFromString(strFromU8(files[sheetPath]), 'application/xml');
  const amounts = createSheet(sheet, report, layout(report));
  const chart = parser.parseFromString(strFromU8(files[chartPath]), 'application/xml');
  addChartCache(chart, 'strRef', 'strCache', groups);
  addChartCache(chart, 'numRef', 'numCache', amounts);
  files[sheetPath] = strToU8(serializer.serializeToString(sheet));
  files[chartPath] = strToU8(serializer.serializeToString(chart));
  return zipSync(files);
}

export async function writeSpendingReviewWorkbook(report, mode, scope){
  const files = unzipSync(await readFile(reviewTemplate));
  const sheet = parser.parseFromString(strFromU8(files[sheetPath]), 'application/xml');
  const sheetData = sheet.getElementsByTagNameNS(sheetNs, 'sheetData')[0];
  const styles = Object.fromEntries(Array.from(sheetData.getElementsByTagNameNS(sheetNs, 'c'))
    .map(cell=>[cell.getAttribute('r'),cell.getAttribute('s')]));
  while(sheetData.firstChild) sheetData.removeChild(sheetData.firstChild);
  let index = 0;
  function write(values, role=''){
    const row = append(sheetData, 'row', {r:++index});
    values.forEach((value, i)=>{
      const col = String.fromCharCode(65+i);
      const style = role==='title'?styles.A1:role==='header'?styles[col+'2']:
        typeof value==='number'?(role==='comparison'&&i===4?styles.E4:styles.B3):null;
      writeCell(row, col+index, style, {value});
    });
  }
  const {current,prior,comparable,classified,categories,oneOffs}=report;
  function comparison(label, selected, previous){
    const change=comparable?selected-previous:null;
    write([label,current.recorded?selected:null,prior.recorded?previous:null,change,
      comparable&&previous>0?change/previous:null],'comparison');
  }
  const range = value => value.months[0].start+' – '+value.months.at(-1).end;
  const coverage = value => value.recorded+' of '+value.months.length+' months with records; '+value.imported+' with imported entries';
  const note = month => !month.count?'No records':month.imported?'Includes imports':'Recorded';
  const comparisonHeader = ['Spending group','Selected (IDR)','Prior (IDR)','Change (IDR)','Change (%)'];
  write([mode==='ytd'?'Year-to-date spending review':'Trailing 12 months spending review'],'title');
  write(['Scope',scope==='shared'?'Shared spending':'My spending']);
  write(['Selected period',range(current),coverage(current)]);
  write(['Prior period',range(prior),coverage(prior)]);
  write(comparisonHeader,'header');
  comparison('Total spending',current.amount,prior.amount);
  comparison('Excluding confirmed one-offs',current.amount-classified['one-off'].current,prior.amount-classified['one-off'].prior);
  for(const [id,label] of [['regular','Regular'],['one-off','One-off'],['unclassified','Unclassified']]){
    comparison(label,classified[id].current,classified[id].prior);
  }
  write([]);
  write(['Selected month','Selected (IDR)','Selected coverage','Prior month','Prior (IDR)','Prior coverage'],'header');
  current.months.forEach((month,i)=>{
    const previous=prior.months[i];
    write([month.start+' – '+month.end,month.count?month.amount:null,note(month),
      previous.start+' – '+previous.end,previous.count?previous.amount:null,note(previous)]);
  });
  write([]);
  write(['Category',...comparisonHeader.slice(1)],'header');
  for(const category of categories) comparison(category.name,category.current,category.prior);
  if(oneOffs.length){
    write([]);
    write(['Largest one-offs','Date','Amount (IDR)'],'header');
    for(const row of oneOffs) write([row.description,row.day,row.amount]);
  }
  sheet.getElementsByTagNameNS(sheetNs, 'dimension')[0].setAttribute('ref','A1:F'+index);
  files[sheetPath]=strToU8(serializer.serializeToString(sheet));
  return zipSync(files);
}
