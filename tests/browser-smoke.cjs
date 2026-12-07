const { chromium, firefox, webkit } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
    const browser = await engine.launch({headless:true});
    try {
      for (const width of [320,390,768,1280,1920]) {
        const context = await browser.newContext({viewport:{width,height:width < 768 ? 720 : 900}, reducedMotion:'reduce'});
        try {
          const page = await context.newPage();
          const errors=[];
          page.on('pageerror', e=>errors.push(e.message));
          await page.goto('http://127.0.0.1:8000/');
          await page.locator('#roll:enabled').waitFor();
          assert.equal(await page.locator('#board .sq').count(),40);
          assert.equal(await page.locator('#board .current').count(),1);
          assert.equal(await page.locator('#board .token').count(),5);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1), 'Page overflow at '+width);
          await page.locator('#roll').click();
          await page.locator('#cardDialog[open]').waitFor();
          assert.ok(await page.locator('#cardQ').innerText());
          assert.ok(await page.locator('#cardA').isHidden());
          assert.ok(await page.locator('#markCorrect').isDisabled());
          assert.ok(await page.locator('#cardDialog').evaluate(el=>el.scrollWidth <= el.clientWidth+1), 'Dialog overflow at '+width);
          await page.locator('#showAnswer').click();
          assert.ok(await page.locator('#cardA').isVisible());
          await page.locator('#markCorrect').click();
          assert.ok(await page.locator('#markCorrect').isDisabled());
          await page.locator('#closeCard').click();
          await page.locator('#endTurn').click();
          assert.match(await page.locator('#turnPill').innerText(),/Μπίσμαρκ/);
          await page.reload();
          await page.locator('#roll:enabled').waitFor();
          assert.match(await page.locator('#turnPill').innerText(),/Μπίσμαρκ/);
          assert.match(await page.locator('#players .player').first().innerText(),/1 πόντοι/);
          assert.deepEqual(errors,[]);
          console.log(name+' '+width+'px PASS');
        } finally { await context.close(); }
      }
    } finally { await browser.close(); }
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
