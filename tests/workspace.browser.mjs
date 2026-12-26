import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import test from 'node:test';
import {strToU8,unzipSync,zipSync} from 'fflate';
import {chromium} from 'playwright';

const cycle = '2025-02-01';
const statePath = '/api/state?cycle='+cycle;
const frames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

test('Workspace interaction and visibility', {timeout:60000}, async t => {
  let app;
  const server = createServer((req,res) => app(req,res));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:'+server.address().port;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  const emails = {a:'owner@example.test',b:'partner@example.test'};
  Object.assign(process.env, {
    APP_ORIGIN:base, GOOGLE_CLIENT_ID:'test-client', GOOGLE_CLIENT_SECRET:'test-secret',
    ALLOWED_EMAILS:Object.values(emails).join(','), DATABASE_URL:'file::memory:', VERCEL:'', VERCEL_ENV:''
  });
  app = (await import('../index.js')).default;
  const {client,migrate} = await import('../database.js');
  t.after(() => client.close());
  await migrate();
  const sessions = Object.fromEntries(Object.keys(emails).map(owner => [owner,randomBytes(24).toString('hex')]));
  const purchases = [
    ['coffee','a','personal-pocket',24000,'Food','Coffee','2025-02-20'],
    ['market','b','shared-pocket',18000,'Food','Market','2025-02-18'],
    ['train','a','personal-pocket',12000,'Transport','Train','2025-02-18'],
    ['meal','a','shared-pocket',30000,'Food','Family meal','2025-02-13'],
    ['lunch','a','personal-pocket',27000,'Food','Lunch','2025-02-10'],
    ['bus','a','personal-pocket',2000,'Transport','Bus','2025-02-02'],
    ['previous','a','shared-pocket',19000,'Food','Previous cycle','2025-01-11']
  ];
  await client.batch([
    ...Object.entries(sessions).map(([owner,token]) => ({
      sql:'INSERT INTO sessions VALUES (?,?,?,?)',args:[createHash('sha256').update(token).digest('hex'),owner,emails[owner],Date.now()+600000]
    })),
    "INSERT INTO budgets(id,owner,name,scope,type) VALUES ('personal-pocket','a','My commute','personal','needs'),('shared-pocket','a','Family food','shared','needs')",
    "INSERT INTO limits_by_cycle VALUES ('personal-pocket','2025-01-28',50000)",
    "INSERT INTO pocket_adjustments VALUES ('commute-match','personal-pocket','2025-02-20',60000,75000,'a')",
    "INSERT INTO shared_contributions(owner,budget_id,start,amount) VALUES ('a','shared-pocket','2025-01-28',100000),('b','shared-pocket','2025-01-28',80000)",
    "INSERT INTO income_entries(id,owner,scope,start,name,amount) VALUES ('salary','a','personal','2025-01-28','Salary',200000)",
    ...purchases.map(args => ({sql:'INSERT INTO expenses(id,owner,budget_id,amount,category,note,day) VALUES (?,?,?,?,?,?,?)',args})),
    ...[
      ['vault-jan','a','Vault',5000000,'2025-01-10'],['vault-feb','a','Vault',7000000,'2025-02-10'],
      ['other','a','Locker',10000000,'2025-02-10'],['partner-vault','b','Vault',3000000,'2025-02-10']
    ].map(args => ({sql:"INSERT INTO assets(id,owner,platform,price,day,name,kind,classification,currency,quantity,fx) VALUES (?,?,?,?,?,'Gold','Gold','non-current','IDR',1,1)",args}))
  ],'write');
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  t.after(() => browser.close());

  async function context(owner,width=1440){
    const result = await browser.newContext({baseURL:base,viewport:{width,height:850},hasTouch:width<768,isMobile:width<768});
    await result.addCookies([{name:'corn-session',value:sessions[owner],url:base}]);
    return result;
  }
  const open = (page,tab,month=cycle) => page.goto('/?cycle='+month+'#'+tab);
  const post = (context,action,data,month=cycle) => context.request.post('/api/'+action+(month?'?cycle='+month:''),{data,headers:{origin:base}});
  const state = async context => (await context.request.get(statePath)).json();
  const pocket = (page,id) => page.locator('details[data-disclosure="pocket:'+id+'"]');
  const holding = (page,platform) => page.locator('details.holding').filter({has:page.getByText(platform,{exact:true})});
  const dates = page => page.locator('#expense-transactions time').evaluateAll(nodes => nodes.map(node => node.dateTime));

  await t.test('iPhone alert links open the same review from a fragment or an encoded path', async () => {
    const owner = await context('a',390);
    try{
      const page = await owner.newPage();
      const notification = "You've transferred Rp322.000 to Example Recipient. Need help? Contact Tanya Jago at 1500 746.\nR&D + 10% #1";
      const encoded = encodeURIComponent(notification);
      const text = page.getByLabel('Alert text',{exact:true});
      const amount = page.getByLabel('Amount in rupiah',{exact:true});
      for(const prefix of ['/imports#text=','/imports%23text%3D']){
        assert.equal((await page.goto(prefix+encoded)).status(),200);
        assert.equal(await text.inputValue(),notification);
        assert.equal(await amount.inputValue(),'322.000');
        assert.equal(page.url(),base+'/imports');
      }
      assert.equal((await page.goto('/imports%23text%3D%ZZ')).status(),200);
      assert.match(await page.getByRole('status').textContent(),/Paste the alert text/);
      assert.equal(page.url(),base+'/imports');

      await page.goto('/imports%23text%3D'+encoded);
      await page.getByLabel('Merchant or description',{exact:true}).fill('Example Recipient');
      await page.getByRole('button',{name:'Save suggestion'}).click();
      await page.waitForURL('**/#inbox');
      const suggestions = (await (await owner.request.get('/api/state')).json()).suggestions;
      assert.ok(suggestions.some(suggestion=>suggestion.amount===322000&&suggestion.note==='Example Recipient'));
    }finally{await owner.close()}
  });

  await t.test('Expense and review chips share a compact, theme-aware selected style', async () => {
    const owner = await context('a',360);
    try{
      const page = await owner.newPage();
      const styles = button => button.evaluate(node => {
        const label = getComputedStyle(node.firstElementChild);
        return {font:label.fontSize,radius:label.borderRadius,fill:label.backgroundColor,height:node.offsetHeight};
      });
      const group = name => page.getByRole('group',{name,exact:true});
      await open(page,'expenses');
      const fills = new Set();
      for(const theme of ['light','dark']){
        await page.emulateMedia({colorScheme:theme});
        await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
        const selected = await styles(group('Expense scope').getByRole('button',{pressed:true}));
        const idle = await styles(group('Expense scope').getByRole('button',{name:'Shared',exact:true}));
        assert.equal(selected.font,'12px');
        assert.ok(parseInt(selected.radius,10)>=selected.height && selected.height>=44);
        assert.notEqual(selected.fill,idle.fill);
        fills.add(selected.fill);
        assert.equal((await styles(group('Transaction category').getByRole('button',{pressed:true}))).fill,selected.fill);

        await page.getByRole('button',{name:'Spending review',exact:true}).click();
        for(const name of ['Review window','Review scope']){
          const filter = await styles(group(name).getByRole('button',{pressed:true}));
          assert.equal(filter.font,selected.font);
          assert.equal(filter.radius,selected.radius);
          assert.equal(filter.fill,selected.fill);
        }
        await page.getByRole('button',{name:'Back to transactions'}).click();
      }
      assert.equal(fills.size,2);
    }finally{await owner.close()}
  });

  await t.test('The account menu exports the selected cycle and previews a reviewed Excel import', async () => {
    const owner = await context('a',360);
    try{
      const page = await owner.newPage();
      const account = page.locator('.account-menu:visible > summary');
      const tools = page.getByRole('group',{name:'Spreadsheet tools'});
      await open(page,'expenses');
      const transactions = page.locator('.transactions-card');
      await transactions.getByRole('heading',{name:'Transactions'}).waitFor();
      assert.equal(await transactions.getByRole('button',{name:/Export/}).count(),0);
      await page.getByRole('button',{name:'Personal',exact:true}).click();
      await account.click();
      const download = page.waitForEvent('download');
      await tools.getByRole('button',{name:'Export CSV'}).click();
      const csv=await readFile(await (await download).path(),'utf8');
      assert.match(csv,/Coffee/);
      assert.doesNotMatch(csv,/Family meal|Market/);

      await open(page,'home');
      await account.click();
      await tools.getByRole('button',{name:'Export Excel'}).click();
      const report = page.getByRole('dialog',{name:'Monthly Excel report'});
      const workbookDownload=page.waitForEvent('download');
      await report.getByRole('button',{name:'Download Excel'}).click();
      const excel=await workbookDownload;
      assert.equal(excel.suggestedFilename(),'cornucopia-2025-02.xlsx');
      assert.ok(unzipSync(await readFile(await excel.path()))['xl/worksheets/sheet1.xml']);

      const files=unzipSync(await readFile(new URL('../reports/expense-template.xlsx',import.meta.url)));
      const rows=[['source_row','action','scope','amount_idr','pocket','description','date','proposed_L1'],
        ['60','allocation','personal',45000,'My commute','Planned fare','',''],
        ['61','expense','personal',17000,'My commute','Imported fare',new Date('2024-11-03'),'Transport']];
      const sheet=rows.map((cells,index)=>'<row r="'+(index+1)+'">'+cells.map((value,column)=>{
        const ref=String.fromCharCode(65+column)+(index+1);
        return typeof value==='number'?'<c r="'+ref+'"><v>'+value+'</v></c>':value instanceof Date?
          '<c r="'+ref+'" t="d"><v>'+value.toISOString()+'</v></c>':
          '<c r="'+ref+'" t="inlineStr"><is><t>'+value+'</t></is></c>';
      }).join('')+'</row>').join('');
      files['xl/worksheets/sheet1.xml']=strToU8('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>');
      const month='2024-11-01';
      await open(page,'budgets',month);
      await account.click();
      await tools.getByRole('button',{name:'Import budgets and expenses'}).click();
      const importer = page.getByRole('dialog',{name:'Import budgets and expenses'});
      await importer.getByLabel('Reviewed Excel or CSV').setInputFiles({name:'reviewed.xlsx',
        mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(zipSync(files))});
      await importer.getByRole('button',{name:'Preview import'}).click();
      await importer.getByText('2 new · 0 already imported · 0 skipped').waitFor();
      const cycleState=async()=> (await owner.request.get('/api/state?cycle='+month)).json();
      assert.ok(!(await cycleState()).expenses.some(row=>row.note==='Imported fare'));
      await importer.getByRole('button',{name:'Confirm import'}).click();
      await importer.getByText('2 rows imported.').waitFor();
      const imported=await cycleState();
      assert.ok(imported.expenses.some(row=>row.note==='Imported fare'&&row.day==='2024-11-03'&&row.amount===17000));
      assert.equal(imported.budgets.find(b=>b.id==='personal-pocket').my_allocation,45000);
    }finally{await owner.close()}
  });

  for(const width of [360,1440]){
    await t.test(`Transactions lead Expenses and filters apply before the two-day limit at ${width}px`, async () => {
      const owner = await context('a',width);
      try{
        const page = await owner.newPage();
        await open(page,'expenses');
        const title = page.getByRole('heading',{name:'Transactions',exact:true});
        await title.waitFor();
        assert.ok((await title.boundingBox()).y < (await page.getByRole('heading',{name:'Spending by category'}).boundingBox()).y);
        assert.deepEqual(await dates(page),['2025-02-20','2025-02-18']);
        assert.equal(await page.locator('#expense-transactions .expense-row').count(),3);

        const chips = page.getByRole('group',{name:'Transaction category'});
        await chips.getByRole('button',{name:'Food',exact:true}).click();
        assert.deepEqual(await dates(page),['2025-02-20','2025-02-18']);
        const expand = page.getByRole('button',{name:'View all',exact:true});
        assert.ok(await expand.locator('svg').isVisible());
        await expand.click();
        assert.deepEqual(await dates(page),['2025-02-20','2025-02-18','2025-02-13','2025-02-10']);
        assert.equal(await chips.getByRole('button',{name:'Food',exact:true}).getAttribute('aria-pressed'),'true');
        assert.equal(await page.getByRole('button',{name:'Show last 2 days'}).getAttribute('aria-expanded'),'true');
        await page.getByRole('button',{name:'Show last 2 days'}).click();
        await chips.getByRole('button',{name:'Transport',exact:true}).click();
        assert.deepEqual(await dates(page),['2025-02-18','2025-02-02']);
        await page.getByRole('button',{name:'Shared',exact:true}).click();
        assert.deepEqual(await dates(page),['2025-02-18','2025-02-13']);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth===innerWidth));
        await page.getByRole('button',{name:'All',exact:true}).click();
        await page.getByRole('button',{name:'Overview',exact:true}).click();
        await page.locator('.recent-card').getByRole('button',{name:'View all'}).click();
        assert.equal((await dates(page)).length,5);
      }finally{await owner.close()}
    });

    await t.test(`Expense form shows the selected pocket balance and allocation usage at ${width}px`, async () => {
      const owner = await context('a',width);
      try{
        const page = await owner.newPage();
        await open(page,'home');
        const log = page.getByRole('button',{name:width<768?'Log':'Add expense',exact:true});
        await log.click();
        const form = page.getByRole('dialog');
        const funding = form.getByRole('combobox',{name:'Spend from pocket',exact:true});
        const info = form.getByRole('status');
        assert.equal(await funding.inputValue(),'daily-a');
        assert.deepEqual(await info.locator('span').allTextContents(),['Rp0 remaining']);

        await funding.selectOption('personal-pocket');
        assert.deepEqual(await info.locator('span').allTextContents(),['Rp60.000 remaining','130% used']);
        const row = await info.boundingBox();
        const left = await info.getByText('Rp60.000 remaining').boundingBox();
        const right = await info.getByText('130% used').boundingBox();
        assert.ok(Math.abs(left.x-row.x)<1 && Math.abs(right.x+right.width-row.x-row.width)<1);
        assert.ok(await info.evaluate(node=>parseFloat(getComputedStyle(node).fontSize)<
          parseFloat(getComputedStyle(document.querySelector('[name="budget_id"]')).fontSize)));

        await funding.selectOption('shared-pocket');
        assert.deepEqual(await info.locator('span').allTextContents(),['Rp132.000 remaining','26.7% used']);
        await funding.selectOption('');
        assert.equal(await info.isVisible(),false);
        await form.getByRole('button',{name:'Close'}).click();

        await page.getByRole('button',{name:'Hide amounts'}).click();
        await log.click();
        await funding.selectOption('shared-pocket');
        assert.deepEqual(await info.locator('span').allTextContents(),['•••• remaining','•••• used']);
      }finally{await owner.close()}
    });
  }

  await t.test('Pocket actions have icons and the full balance rule can be saved', async () => {
    const owner = await context('a',360);
    try{
      const page = await owner.newPage();
      await open(page,'budgets');
      const row = pocket(page,'personal-pocket');
      await row.locator('summary').click();
      for(const name of ['Add allocation note','Match bank balance','Delete pocket']){
        const button = row.getByRole('button',{name,exact:true});
        assert.ok(await button.locator('svg').isVisible());
        assert.equal(await button.getAttribute('title'),name);
      }
      await row.getByRole('button',{name:'Match bank balance'}).click();
      const match = page.getByRole('dialog',{name:'Match My commute to bank'});
      await match.getByRole('heading',{name:'Match My commute to bank'}).waitFor();
      await match.getByRole('button',{name:'Close'}).click();
      await row.getByRole('button',{name:'Edit pocket'}).click();
      const form = page.getByRole('dialog',{name:'Edit pocket'});
      const monthEnd = form.getByRole('combobox',{name:'At month end'});
      assert.deepEqual(await monthEnd.locator('option').allTextContents(),
        ['Reset remaining balance','Carry positive balance forward','Carry full balance forward']);
      await monthEnd.selectOption({label:'Carry full balance forward'});
      await form.getByRole('button',{name:'Save pocket'}).click();
      await row.getByText('Carries positive and negative balances',{exact:false}).waitFor();

      await open(page,'budgets','2025-03-01');
      await row.locator('summary').click();
      await row.getByText('Rp60.000 carried in',{exact:false}).waitFor();
      await row.getByRole('button',{name:'Edit pocket'}).click();
      assert.equal(await monthEnd.inputValue(),'carry-balance');
    }finally{await owner.close()}
  });

  await t.test('Personal and shared pockets can be recovered with the original transactions and allocations', async () => {
    const owner = await context('a',360), partner = await context('b');
    try{
      const page = await owner.newPage();
      const before = await state(owner);
      const originalRows = (await client.execute('SELECT * FROM expenses ORDER BY id')).rows;
      const personal = {id:'personal-pocket'}, shared = {id:'shared-pocket'};
      assert.equal((await post(partner,'archive-pocket',personal)).status(),400);
      await open(page,'budgets');
      for(const [id,name] of [[personal.id,'My commute'],[shared.id,'Family food']]){
        const row = pocket(page,id);
        await row.locator('summary').click();
        await row.getByRole('button',{name:'Delete pocket'}).click();
        const confirm = page.getByRole('dialog',{name:'Delete '+name+'?'});
        if(id===shared.id)assert.match(await confirm.textContent(),/everyone’s active budgets/);
        await confirm.getByRole('button',{name:'Delete pocket'}).click();
        await row.waitFor({state:'detached'});
      }
      const archived = await state(owner);
      assert.deepEqual(archived.expenses,before.expenses);
      assert.deepEqual(archived.previousExpenses,before.previousExpenses);
      for(const {id} of [personal,shared]){
        const {archived_at,...pocket}=archived.budgets.find(b=>b.id===id);
        const {archived_at:originalArchive,...original}=before.budgets.find(b=>b.id===id);
        assert.equal(originalArchive,null);
        assert.ok(archived_at>0);
        assert.deepEqual(pocket,original);
      }
      const partnerState = await state(partner);
      assert.ok(partnerState.budgets.find(b=>b.id===shared.id).archived_at);
      assert.equal(partnerState.budgets.some(b=>b.id===personal.id),false);
      assert.equal((await post(partner,'restore-pocket',personal)).status(),400);
      assert.equal((await post(partner,'expense',{...partnerState.expenses.find(x=>x.id==='market'),id:'blocked'})).status(),400);

      const draft = await post(partner,'quick-add',{amount:32000,note:'Draft'},'');
      const suggestion = await draft.json();
      assert.equal((await post(partner,'approve',{id:suggestion.id,budget_id:shared.id},'')).status(),400);
      assert.ok((await (await partner.request.get('/api/state')).json()).suggestions.some(row=>row.id===suggestion.id));
      const preview = await post(owner,'csv-import',{mode:'preview',start:'2025-01-28',csv:
        'action,scope,source_row,amount_idr,pocket,description,date,proposed_L1\nexpense,shared,1,15000,Family food,Test,2025-02-06,Food'});
      assert.equal(preview.status(),400);
      assert.match((await preview.json()).error,/restore Family food/);

      await page.getByRole('button',{name:'Allocate income'}).click();
      const allocation = page.getByRole('dialog',{name:'Allocate personal income'});
      await allocation.getByText('Rp150.000 is allocated to deleted pockets.',{exact:false}).waitFor();
      assert.equal(await allocation.getByLabel('Family food',{exact:true}).count(),0);
      await allocation.getByLabel('Daily Expense',{exact:true}).fill('50000');
      await allocation.getByRole('button',{name:'Apply allocations'}).click();
      await allocation.waitFor({state:'hidden'});
      const planned = await state(owner);
      assert.equal(planned.budgets.find(b=>b.id===shared.id).my_allocation,100000);
      assert.equal(planned.budgets.find(b=>b.id===personal.id).my_allocation,50000);
      assert.equal(planned.budgets.find(b=>b.id==='daily-a').my_allocation,50000);

      await open(page,'expenses');
      await page.getByRole('button',{name:/Coffee.*Edit expense/}).click();
      const funding = page.getByLabel('Spend from pocket');
      assert.equal(await funding.inputValue(),personal.id);
      assert.match(await funding.locator('option:checked').textContent(),/My commute.*Deleted/);
      await page.getByRole('button',{name:'Close',exact:true}).click();
      await page.getByRole('button',{name:'Log',exact:true}).click();
      assert.equal(await funding.locator('option[value="personal-pocket"],option[value="shared-pocket"]').count(),0);
      await page.getByRole('button',{name:'Close',exact:true}).click();

      await open(page,'budgets');
      const deleted = page.locator('details[data-disclosure="deleted-pockets"]');
      await deleted.locator('summary').click();
      for(const [id,name] of [[personal.id,'My commute'],[shared.id,'Family food']]){
        await deleted.getByRole('button',{name:'Restore '+name}).click();
        await pocket(page,id).waitFor();
      }
      assert.equal(await deleted.count(),0);
      assert.equal((await state(partner)).budgets.find(b=>b.id===shared.id).archived_at,null);
      assert.deepEqual((await client.execute('SELECT * FROM expenses ORDER BY id')).rows,originalRows);
    }finally{await owner.close();await partner.close()}
  });

  await t.test('Holding visibility persists across cycles and valuations and keeps monthly asset totals', async () => {
    const owner = await context('a',360), partner = await context('b');
    try{
      const page = await owner.newPage();
      const before = await state(owner);
      await open(page,'assets');
      assert.equal((await post(partner,'hide-holding',{id:'vault-feb'})).status(),400);
      await holding(page,'Vault').locator('summary').click();
      await holding(page,'Vault').getByRole('button',{name:'Hide holding'}).click();
      const hidden = page.locator('details[data-disclosure="hidden-holdings"]');
      await hidden.locator(':scope > summary').waitFor();
      assert.equal(await page.locator('.holding-group .holding').count(),1);
      assert.ok(await page.locator('.asset-totals').getByText('Rp17M').isVisible());
      assert.deepEqual((await state(owner)).monthlyAssets,before.monthlyAssets);
      assert.equal((await state(partner)).assets.find(x=>x.id==='partner-vault').hidden,0);

      const valuation = {name:'Gold',platform:'Vault',kind:'Gold',classification:'non-current',currency:'IDR',day:'2025-02-12',total_value:8000000,id:'vault-update'};
      assert.equal((await post(owner,'asset',valuation)).status(),200);
      assert.ok((await state(owner)).assets.filter(x=>x.platform==='Vault').every(x=>x.hidden));
      await open(page,'assets','2025-01-01');
      await hidden.locator(':scope > summary').click();
      await holding(page,'Vault').locator('summary').click();
      await holding(page,'Vault').getByRole('button',{name:'Unhide holding'}).click();
      await page.locator('.holding-group .holding').filter({hasText:'Vault'}).waitFor();
      assert.ok((await state(owner)).assets.every(x=>!x.hidden));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth===innerWidth));
    }finally{await owner.close();await partner.close()}
  });

  await t.test('Polling defers during editing and keeps expanded sections when a shared balance changes', async () => {
    const owner = await context('a'), partner = await context('b');
    try{
      const page = await owner.newPage();
      await page.clock.install();
      await open(page,'budgets');
      const row = pocket(page,'shared-pocket');
      await row.locator('summary').click();
      const original = await row.elementHandle();
      const idlePoll = page.waitForResponse('**'+statePath);
      await page.clock.fastForward(20000);
      await (await idlePoll).finished();
      await frames(page);
      assert.ok(await original.evaluate(node=>node.isConnected&&node.open));

      assert.equal((await post(partner,'expense',{id:'shared-update',budget_id:'shared-pocket',amount:15500,day:'2025-02-22',note:'Shared update'})).status(),200);
      const release = Promise.withResolvers();
      await page.route('**'+statePath,async route=>{
        const response = await route.fetch();
        await release.promise;
        await route.fulfill({response});
      },{times:1});
      const underway = page.waitForRequest('**'+statePath);
      const delayedPoll = page.waitForResponse('**'+statePath);
      await page.evaluate(() => dispatchEvent(new Event('focus')));
      await underway;
      await row.getByRole('button',{name:/allocation note/}).click();
      const dialog = page.getByRole('dialog',{name:'Allocation note for Family food'});
      await dialog.getByLabel('Note (optional)').fill('Keep this draft');
      release.resolve();
      await delayedPoll;
      await frames(page);
      assert.ok(await original.evaluate(node=>node.isConnected&&node.open));
      assert.ok(await dialog.isVisible());
      assert.equal(await dialog.getByLabel('Note (optional)').inputValue(),'Keep this draft');
      await dialog.getByRole('button',{name:'Close',exact:true}).click();
      await page.evaluate(() => dispatchEvent(new Event('focus')));
      await row.locator('summary').getByText('Rp116.500',{exact:true}).waitFor();
      assert.ok(await row.evaluate(node=>node.open));
      assert.equal(await original.evaluate(node=>node.isConnected),false);

      const finish = Promise.withResolvers();
      await page.route('**/api/allocation-note?cycle=*',async route=>{
        const response = await route.fetch();
        await finish.promise;
        await route.fulfill({response});
      },{times:1});
      await row.getByRole('button',{name:/allocation note/}).click();
      await dialog.getByLabel('Note (optional)').fill('A saved note');
      const submitted = page.waitForRequest('**/api/allocation-note?cycle=*');
      await dialog.getByRole('button',{name:'Save note'}).click();
      await submitted;
      await dialog.getByRole('button',{name:'Close',exact:true}).click();
      await page.getByRole('button',{name:'Add income'}).click();
      const newDialog = page.getByRole('dialog',{name:'Add personal income'});
      await newDialog.getByLabel('Notes (optional)').fill('Another draft');
      finish.resolve();
      await row.getByText('A saved note',{exact:true}).waitFor();
      assert.ok(await newDialog.isVisible());
      assert.equal(await newDialog.getByLabel('Notes (optional)').inputValue(),'Another draft');
    }finally{await owner.close();await partner.close()}
  });
});
