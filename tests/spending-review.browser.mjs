import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import {once} from 'node:events';
import test from 'node:test';
import {strFromU8, unzipSync} from 'fflate';
import {chromium} from 'playwright';

test('Spending review acceptance criteria', async t => {
  Object.assign(process.env, {
    APP_ORIGIN:'http://localhost', GOOGLE_CLIENT_ID:'test-client', GOOGLE_CLIENT_SECRET:'test-secret',
    ALLOWED_EMAILS:'reviewer@example.test,partner@example.test', DATABASE_URL:'file::memory:',
    VERCEL:'', VERCEL_ENV:''
  });
  const {default:app} = await import('../index.js');
  const {client,migrate} = await import('../database.js');
  await migrate();
  const session = randomBytes(24).toString('hex');
  const hash = createHash('sha256').update(session).digest('hex');
  const purchases = [
    ['housing','a','a-pocket','Housing costs',850000000000,'2025-02-05'],
    ['travel','a','a-pocket','Travel',600000000000,'2024-02-07'],
    ['food','a','a-pocket','Food',85000000,'2025-02-05'],
    ['utilities','a',null,'Utilities',7500000,'2025-02-05'],
    ['gifts','a','a-pocket','Gifts',7500000,'2024-02-05'],
    ['own-shared','a','shared-pocket','Transport',200000,'2025-02-06'],
    ['partner-shared','b','shared-pocket','Health',120000,'2025-02-06'],
    ['prior-shared','b','shared-pocket','Health',50000,'2024-02-06'],
    ['partner-private','b','b-pocket','Private purchase',999000000999,'2025-02-06'],
    ['recorded-only','a','a-pocket','Food',35000,'2022-02-06'],
    ['same-now','a','a-pocket','Food',50000,'2018-02-06'],
    ['same-before','a','a-pocket','Food',50000,'2017-02-06']
  ];
  await client.batch([
    {sql:'INSERT INTO sessions VALUES (?,?,?,?)',args:[hash,'a','reviewer@example.test',Date.now()+600000]},
    "INSERT INTO budgets(id,owner,name,scope) VALUES ('a-pocket','a','Personal A','personal'),('b-pocket','b','Personal B','personal'),('shared-pocket','a','Shared','shared')",
    ...purchases.map(args=>({sql:"INSERT INTO expenses(id,owner,budget_id,category,amount,day,note) VALUES (?,?,?,?,?,?,'Test purchase')",args}))
  ],'write');
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:'+server.address().port;
  t.after(async ()=>{
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    client.close();
  });
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  t.after(()=>browser.close());

  for(const width of [320,390,1440]){
    await t.test(`waterfall is prominent and table amounts fit at ${width} px`,async ()=>{
      const context = await browser.newContext({viewport:{width,height:850},deviceScaleFactor:1,hasTouch:width<768,isMobile:width<768});
      try{
        await context.addCookies([{name:'corn-session',value:session,url:base}]);
        const page = await context.newPage();
        await page.goto(base+'/?cycle=2025-02-01#expenses');
        await page.getByRole('button',{name:'Spending review',exact:true}).click();
        const waterfall = page.getByRole('heading',{name:'Category waterfall'});
        const monthly = page.getByRole('heading',{name:'Monthly spending',exact:true});
        const chart = page.getByRole('list',{name:'Category changes and their share of movement'});
        await chart.waitFor();
        assert.ok((await waterfall.boundingBox()).y < 850);
        assert.ok((await waterfall.boundingBox()).y < (await monthly.boundingBox()).y);
        assert.deepEqual(await chart.locator('.waterfall-name').allTextContents(),
          ['Housing costs','Travel','Food','Others','Net change']);
        assert.equal(await chart.locator('small').count(),4);

        const table = page.getByRole('table',{name:'Category drivers'});
        if(width<768){
          assert.ok(await table.getByRole('cell',{name:'Rp850B',exact:true}).isVisible());
          assert.ok(await table.getByRole('cell',{name:'Rp7,5M',exact:true}).first().isVisible());
          assert.ok(await table.getByRole('cell',{name:'Rp200K',exact:true}).first().isVisible());
          assert.ok(await table.locator('.review-amount-compact .compact-money').evaluateAll(spans=>spans.every(span=>{
            const amount=span.getBoundingClientRect(), cell=span.closest('td').getBoundingClientRect();
            return getComputedStyle(span).whiteSpace==='nowrap' && amount.left>=cell.left-.1 && amount.right<=cell.right+.1;
          })));
        }else assert.ok(await table.getByRole('cell',{name:'Rp850.000.000.000',exact:true}).isVisible());

        await page.getByRole('button',{name:'Trailing 12 months'}).click();
        await chart.waitFor();
        assert.ok((await waterfall.boundingBox()).y < (await monthly.boundingBox()).y);
        await page.getByRole('button',{name:'Total spending',exact:true}).click();
        await page.getByText('Your expenses and all shared-pocket expenses, counted once.').waitFor();
        await chart.waitFor();
        assert.equal(await page.getByText('Private purchase',{exact:true}).count(),0);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
        await page.getByRole('button',{name:'Hide amounts'}).click();
        assert.equal(await chart.count(),0);
        assert.ok(await waterfall.isVisible());
      }finally{
        await context.close();
      }
    });
  }

  await t.test('fallback chart identifies the recorded period or gives an empty state',async ()=>{
    const context=await browser.newContext();
    try{
      await context.addCookies([{name:'corn-session',value:session,url:base}]);
      const page=await context.newPage();
      for(const [cycle,message] of [
        ['2022-02-01','No prior-period records. Showing selected-period spending.'],
        ['2023-02-01','No selected-period records. Showing prior-period spending.'],
        ['2018-02-01','Category totals match in both periods. Showing selected-period spending.'],
        ['2020-02-01','Record an expense to see the category waterfall.']
      ]){
        await page.goto(base+'/?cycle='+cycle+'#expenses');
        await page.getByRole('button',{name:'Spending review',exact:true}).click();
        await page.getByText(message,{exact:false}).waitFor();
        const fallback=page.getByRole('list',{name:'Recorded spending by category'});
        assert.equal(await fallback.count(),cycle.startsWith('2020')?0:1);
      }
    }finally{
      await context.close();
    }
  });

  await t.test('Total uses a union of personal and shared expenses in JSON and Excel',async ()=>{
    const context=await browser.newContext({baseURL:base});
    try{
      await context.addCookies([{name:'corn-session',value:session,url:base}]);
      for(const window of ['ytd','ttm']){
        const url='/api/spending-review?cycle=2025-02-01&window='+window+'&scope=';
        const amounts=[['mine',850092700000],['shared',320000],['total',850092820000]];
        for(const [scope,amount] of amounts){
          const reply=await context.request.get(url+scope);
          assert.equal(reply.status(),200);
          const report=await reply.json();
          assert.equal(report.current.amount,amount);
          assert.ok(report.categories.every(category=>category.name!=='Private purchase'));
          assert.equal(report.waterfall.reduce((sum,step)=>sum+step.change,0),report.current.amount-report.prior.amount);
        }
        const excel=await context.request.get(url+'total&format=xlsx');
        assert.equal(excel.status(),200);
        assert.match(excel.headers()['content-disposition'],/cornucopia-(ytd|ttm)-total-/);
        const sheet=strFromU8(unzipSync(await excel.body())['xl/worksheets/sheet1.xml']);
        assert.match(sheet,/Total spending/);
        assert.match(sheet,/<c r="B6" s="\d+"><v>850092820000<\/v>/);
        assert.doesNotMatch(sheet,/Private purchase/);
      }
    }finally{
      await context.close();
    }
  });
});
