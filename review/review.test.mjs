import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {validate,rules} from './validate.mjs'
import {packet,render} from './review.mjs'
const body=readFileSync(new URL('sample.md',import.meta.url),'utf8')
const form=readFileSync(new URL('../.github/pull_request_template.md',import.meta.url),'utf8')
const data=rules.map(({id})=>'- '+id+' | 0 |').join('\n')
const ok=(b,d=data)=>validate(b,d).errors.length===0
test('Ukrainian, compound names and attached video',()=>{
  assert.equal(rules.length,35)
  assert.ok(ok(body.replace('Тестова','Мар’яна').replace('Учасниця','Гончар-Коваль').replace(/https:.+/,'https://github.com/user-attachments/assets/12345678')))
  assert.ok(ok(body.replace('Учасниця','van der Meer')))
  assert.ok(!ok(form))
  for(const name of ['', 'Прізвище','@myhandle','123','...','_','Test'])assert.ok(!ok(body.replace('Учасниця',name)),name)
  assert.ok(!ok(body.replace('Тестова','')))
  assert.ok(!ok(body.replace('[x]','[ ]')))
  assert.ok(!ok(body.replace(/https:.+/,'<!-- https://github.com/user-attachments/assets/x -->')))
  assert.ok(!ok(body.replace('Відмова:','')))
})
test('35 scores, evidence and reasons',()=>{
  assert.ok(ok(body))
  for(const d of ['',data.slice(12),data+'\n- 1.1 | 1 | test',data.replace('0','н/з'),data.replace('0','2'),data.replace('0','3')])assert.ok(!ok(body,d))
  assert.ok(ok(body,data.replace('0 |','н/з | немає черги')))
})
test('review separates claims and independent judgment, escapes output',()=>{
  const {fields,ratings}=validate(body,data)
  const input=packet(fields,ratings,[{filename:'gate.js',patch:'+if(!test) stop()'}])
  assert.ok(input.includes('gate.js')&&!input.includes('Тестова')&&!input.includes('Учасниця'))
  const result={questions:'Що перевірити?',comment:'@team <img> |',rows:rules.map(({id})=>({id,score:id==='1.2'?'1':'?',note:'gate.js'}))}
  const md=render(result,ratings)
  assert.ok(md.includes('| 1.2 | 0 | 1 | gate.js |'))
  assert.ok(!md.includes('@team')&&!md.includes('<img>'))
  result.rows.pop()
  assert.throws(()=>render(result,ratings))
})
