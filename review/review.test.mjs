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
import {hash,prepare} from './automatic.mjs'
import {feedback,publish,marker} from './feedback.mjs'
const state={number:42,sha:'a'.repeat(40),bodyHash:hash(body),errors:[],scores:rules.map(()=> '2'),anchors:[hash('@evil')]}

test('bounded packet excludes identity, video, assessment and removed files',()=>{
  const {fields,ratings}=validate(body,data)
  const p=prepare(fields,ratings,[{filename:'factory-assessment.md',patch:'private'},{filename:'gone',status:'removed',patch:'private'},
    ...Array(10).fill({filename:'file',patch:'a'.repeat(2000)})])
  assert.doesNotMatch(JSON.stringify(p),/Учасниця|Тестова|recordings|private/)
  assert.equal(p.patches.map(x=>x.diff).join('').length,5000)
})
test('trusted comments only, including fallback and format errors',()=>{
  const md=feedback(state,{'1.2':'2:F1','1.3':'1:F2','1.1':'@team',focus:'@team'},'a/b')
  assert.equal(md.split('\n').filter(l=>l.startsWith('| [')).length,35)
  assert.match(md,/2 \| 2 \| \[F1\]/)
  assert.doesNotMatch(md,/@|F2/)
  assert.match(feedback(state,null),/недоступний/)
  assert.match(feedback({...state,errors:validate(form,'').errors}),/Відеодемо/)
})
test('create once, update only our comment, skip obsolete and sample runs',async()=>{
  const comments=[{id:1,user:{login:'student',type:'User'},body:marker}]
  const pr={state:'open',base:{ref:'main'},body,head:{sha:state.sha}}
  const writes=[]
  const api=async(path,method,text)=>{
    if(!method)return path==='pulls/42'?pr:comments
    writes.push([path,method])
    comments[1]={id:2,user:{login:'github-actions[bot]',type:'Bot'},body:text}
  }
  assert.equal(await publish({...state,number:0},marker,api),'sample')
  assert.equal(await publish(state,marker,api),'created')
  assert.equal(await publish(state,marker,api),'unchanged')
  assert.equal(await publish(state,marker+' edit',api),'updated')
  for(const changes of [{sha:'new'},{bodyHash:'changed'}])assert.equal(await publish({...state,...changes},marker,api),'stale')
  pr.state='closed'
  assert.equal(await publish(state,marker,api),'stale')
  assert.deepEqual(writes,[['issues/42/comments','POST'],['issues/comments/2','PATCH']])
})
