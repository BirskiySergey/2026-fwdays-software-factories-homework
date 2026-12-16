import {readFileSync, appendFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {prepare,hash} from './automatic.mjs'
import {execFileSync} from 'node:child_process'
import {validate,rules} from './validate.mjs'
const {GITHUB_TOKEN:token,GITHUB_STEP_SUMMARY:summary}=process.env
const local=!summary
const repo=local?'koldovsky/2026-fwdays-software-factories-homework':process.env.GITHUB_REPOSITORY
const number=local?process.argv[2]:process.env.PR_NUMBER
const event=local?{}:JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH))
const checkOnly=!!event.pull_request
const sample=!checkOnly && number==='0'
async function api(path){
  if(local)return JSON.parse(execFileSync('gh',['api','repos/'+repo+'/'+path],{encoding:'utf8',maxBuffer:30000000}))
  const response=await fetch('https://api.github.com/repos/'+repo+'/'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'}})
  if(!response.ok)throw Error('GitHub '+response.status)
  return response.json()
}
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
function write(text){if(local){console.error(text);return}appendFileSync(summary,text+'\n')}
if(!checkOnly&&!/^\d+$/.test(number))throw Error('PR number required')
const pr=sample ? {number:0,body:read('sample.md'),head:{sha:'sample'},base:{ref:'main'}} :
  checkOnly ? event.pull_request : await api('pulls/'+number)
if(pr.base.ref!=='main')throw Error('Виберіть main як базу PR.')
const files=sample?[{filename:'admission.mjs',patch:'+export const accept = task => Array.isArray(task.tests) && task.tests.some(t=>t.requirement === task.id)'},{filename:'admission.test.mjs',patch:'+assert.equal(accept({id:"A",tests:[]}),false)\n+assert.equal(accept({id:"A",tests:[{requirement:"A"}]}),true)'},{filename:'test.log',patch:'+node --test admission.test.mjs · 2 assertions, PASS'}]:[]
if(!sample){
  for(let page=1;page<=30;page++){
    const batch=await api('pulls/'+pr.number+'/files?per_page=100&page='+page)
    files.push(...batch)
    if(batch.length<100)break
  }
}
const assessment=files.find(f=>f.filename==='factory-assessment.md'&&f.status!=='removed')
let data=sample?rules.map(({id})=>'- '+id+(id==='1.2'?' | 2 | admission.test.mjs, test.log':' | 0 |')).join('\n'):''
if(assessment){
  const blob=await api('git/blobs/'+assessment.sha)
  if(blob.size<=100000&&blob.encoding==='base64')data=Buffer.from(blob.content,'base64').toString('utf8')
}
const {errors,fields,ratings}=validate(pr.body||'',data)
if(assessment&&!data)errors.splice(0,errors.length,'factory-assessment.md має бути непорожнім текстом до 100 КБ.')
write('## '+(sample?'Навчальна перевірка':'PR #'+pr.number)+' · '+pr.head.sha+'\n')
if(!local&&process.env.AUTO_REVIEW==='1'){
  const packet=errors.length?null:prepare(fields,ratings,files)
  const save=(name,value)=>writeFileSync(join(process.env.RUNNER_TEMP,name+'.json'),JSON.stringify(value))
  if(packet)save('packet',packet)
  save('state',{number:pr.number,sha:pr.head.sha,bodyHash:hash(pr.body),errors,
    scores:packet?.claims.map(c=>c.score),anchors:packet?.patches.map(p=>p.anchor)})
  appendFileSync(process.env.GITHUB_OUTPUT,'ready='+!errors.length+'\n')
  process.exit(0)
}
if(errors.length){
  write('### Доповніть подання\n'+errors.map(e=>'- '+e).join('\n'))
  for(const message of errors)console.error('::error::'+message)
  process.exit(1)
}
write('Формат заповнений. Викладач звіряє ім’я з реєстрацією, доступ до відео й докази.\n')
if(local){
  const {packet,infer,render}=await import('./review.mjs')
  const extra=process.argv.indexOf('--evidence')
  if(extra>=0)files.unshift({filename:'instructor-evidence.md',patch:readFileSync(process.argv[extra+1],'utf8')})
  const input=packet(fields,ratings,files)
  if(process.argv.includes('--packet'))console.log(input)
  else {
    const report=render(infer(input),ratings)
    if(!sample){
      const current=await api('pulls/'+pr.number)
      if(current.head.sha!==pr.head.sha||current.body!==pr.body)throw Error('PR змінився. Повторіть перевірку.')
    }
    console.log('# PR '+pr.number+' · '+pr.head.sha+'\n\n'+report)
  }
}
