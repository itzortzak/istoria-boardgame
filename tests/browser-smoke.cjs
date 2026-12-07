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
          const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>e.tagName+'.'+e.className)}));
          assert.ok(overflow.scroll<=overflow.width+1,'Page overflow: '+JSON.stringify(overflow));
          await page.locator('#roll').focus();
          await page.keyboard.press('Enter');
          await page.locator('#cardDialog[open]').waitFor();
          assert.equal(await page.evaluate(()=>document.activeElement.id),'cardTitle');
          await page.keyboard.press('Escape');
          assert.ok(await page.locator('#cardDialog').isVisible());
          assert.ok(await page.locator('#cardQ').innerText());
          assert.ok(await page.locator('#cardA').isHidden());
          assert.ok(await page.locator('#markCorrect').isDisabled());
          assert.ok(await page.locator('#cardDialog').evaluate(el=>el.scrollWidth <= el.clientWidth+1), 'Dialog overflow at '+width);
          await page.locator('#showAnswer').focus();
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(()=>document.activeElement.id),'cardA');
          assert.equal(await page.locator('#showAnswer').getAttribute('aria-expanded'),'true');
          assert.ok(await page.locator('#cardA').isVisible());
          await page.locator('#markCorrect').click();
          assert.ok(await page.locator('#markCorrect').isDisabled());
          assert.equal(await page.evaluate(()=>document.activeElement.id),'closeCard');
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(()=>document.activeElement.id),'endTurn');
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(()=>document.activeElement.id),'roll');
          assert.match(await page.locator('#turnPill').innerText(),/Μπίσμαρκ/);
          await page.reload();
          await page.locator('#roll:enabled').waitFor();
          assert.match(await page.locator('#turnPill').innerText(),/Μπίσμαρκ/);
          assert.match(await page.locator('#players .player').first().innerText(),/1 πόντοι/);
          if(width===390 || width===1280){
            await page.locator('#teacherMode').click();
            assert.ok(await page.locator('body').evaluate(el=>el.classList.contains('teacherView')));
            assert.ok(await page.locator('#classScore').isVisible());
            await page.locator('#teamSettings summary').click();
            await page.locator('#teamName0').fill('Ομάδα Α');
            await page.locator('#applyTeams').click();
            assert.match(await page.locator('#classScore').innerText(),/Ομάδα Α/);
            await page.reload();
            await page.locator('#roll:enabled').waitFor();
            assert.ok(await page.locator('#classScore').isVisible());
            assert.match(await page.locator('#classScore').innerText(),/Ομάδα Α/);
            await page.locator('#teacherMode').click();
            page.once('dialog',d=>d.accept());
            await page.locator('#gameFormat').selectOption('quiz');
            await page.locator('#roundLimit').selectOption('3');
            await page.locator('#playersCount').selectOption('1');
            await page.locator('#chapterFilter').selectOption('MULTI');
            await page.locator('#chapter-A').uncheck();
            await page.locator('#timerSeconds').selectOption('20');
            await page.locator('#newGame').click();
            assert.ok(await page.locator('#board').isHidden());
            for(let i=0;i<3;i++){
              await page.locator('#roll').click();
              assert.ok(await page.locator('#cardTimer').isVisible());
              if(i===0){
                await page.locator('#pauseTimer').click();
                assert.match(await page.locator('#cardTimer').innerText(),/Παύση/);
                await page.locator('#textSize').click();
                assert.equal(await page.locator('#textSize').getAttribute('aria-pressed'),'true');
                await page.locator('#pauseTimer').click();
                assert.match(await page.locator('#cardTimer').innerText(),/Χρόνος/);
              }
              await page.locator('#showAnswer').click();
              await page.locator('#markCorrect').click();
              await page.locator('#closeCard').click();
              await page.locator('#endTurn').click();
            }
            assert.ok(await page.locator('#gameResults').isVisible());
            assert.match(await page.locator('#ranking').innerText(),/3 πόντοι/);
            assert.ok(await page.locator('#roll').isDisabled());
            assert.match(await page.locator('#statsSummary').innerText(),/100%/);
            page.once('dialog',d=>d.accept());
            await page.locator('#newGame').click();
            await page.locator('#roll').click();
            await page.locator('#showAnswer').click();
            await page.locator('#markWrong').click();
            await page.locator('#closeCard').click();
            await page.locator('#endTurn').click();
            assert.match(await page.locator('#statsSummary').innerText(),/0%/);
            await page.locator('#reviewMistakes').click();
            assert.ok(await page.locator('#reviewDialog').isVisible());
            assert.ok(await page.locator('#reviewAnswerBox').isHidden());
            await page.locator('#revealReview').click();
            assert.ok(await page.locator('#reviewAnswerBox').isVisible());
            await page.locator('#nextReview').click();
            assert.ok(await page.locator('#reviewDialog').isHidden());
            assert.match(await page.locator('#statsSummary').innerText(),/0%/);
            const downloadPromise=page.waitForEvent('download');
            await page.locator('#exportStats').click();
            const download=await downloadPromise;
            assert.equal(download.suggestedFilename(),'istoria-results.csv');
            await page.reload();
            await page.locator('#roll:enabled').waitFor();
            assert.match(await page.locator('#statsSummary').innerText(),/0%/);
          }
          assert.deepEqual(errors,[]);
          console.log(name+' '+width+'px PASS');
        } finally { await context.close(); }
      }
    } finally { await browser.close(); }
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
