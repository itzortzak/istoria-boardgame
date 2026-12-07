const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const bytes=fs.readFileSync('cards.json');
const cards=JSON.parse(bytes.toString('utf8'));
const baseline='d85a2bac2d8cdcc426af22c769502cb2b408d7d4';
const chapters=['A','B','C','Δ','Ε','ΣΤ','Ζ'];
const types=['Σωστό/Λάθος','Ορισμός','Πολλαπλής επιλογής (MCQ)'];
const expected=[[232,6,31],[178,4,30],[225,4,33],[44,4,13],[45,5,10],[42,6,7],[20,5,6]];
const normalize=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('el');

test('IEP bank is byte-for-byte identical to production v3.0.1',()=>{
  const actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(actual,baseline,'Protected cards.json has changed. Restore the original bank; do not update this baseline without explicit author approval.');
});
test('all 950 cards have unique codes and normalized question texts',()=>{
  assert.equal(cards.length,950);
  assert.equal(new Set(cards.map(c=>c.code)).size,950);
  assert.equal(new Set(cards.map(c=>normalize(c.q))).size,950);
});
test('bank metadata, answer labels and MCQ structure remain intact',()=>{
  for(const c of cards){
    assert.ok(typeof c.q==='string'&&c.q.trim()&&typeof c.a==='string'&&c.a.trim(),c.code);
    assert.ok(chapters.includes(c.prefix)&&types.includes(c.type),c.code);
    assert.ok(Number.isInteger(c.page)&&c.page>0,c.code);
    assert.ok(c.validation_status&&c.validated_on,c.code);
    if(c.type===types[0]) assert.match(c.a,/^(Σωστό|Λάθος)/,c.code);
    if(c.type===types[2]) for(const l of ['α','β','γ','δ']) assert.match(c.q,new RegExp('^'+l+'[.)]','m'),c.code);
    const page=c.a.match(/\(σελ\.\s*(\d+)\)/);
    if(page)assert.equal(Number(page[1]),c.page,c.code);
  }
  assert.deepEqual(chapters.map(ch=>types.map(t=>cards.filter(c=>c.prefix===ch&&c.type===t).length)),expected);
});
