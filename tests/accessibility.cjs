const { chromium }=require('playwright');
const {source}=require('axe-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  await page.goto('http://127.0.0.1:8000/');
  await page.locator('#roll:enabled').waitFor();
  await page.addScriptTag({content:source});
  async function audit(label){
   const results=await page.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
   const violations=results.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));
   console.log(label,JSON.stringify(violations));
   return violations;
  }
  const findings=[];
  findings.push(...await audit('Initial board'));
  await page.locator('#teacherMode').click();
  findings.push(...await audit('Classroom view'));
  await page.locator('#roll').click();
  findings.push(...await audit('Question dialog'));
  await page.locator('#showAnswer').click();
  findings.push(...await audit('Answer revealed'));
  await page.locator('#markWrong').click();
  await page.locator('#closeCard').click();
  await page.locator('#endTurn').click();
  findings.push(...await audit('Learning report'));
  await page.locator('#reviewMistakes').click();
  findings.push(...await audit('Mistake review'));
  await page.goto('http://127.0.0.1:8000/instructions.html');
  await page.addScriptTag({content:source});
  findings.push(...await audit('Instructions'));
  assert.equal(findings.length,0,'Automated WCAG-tagged findings require remediation');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
