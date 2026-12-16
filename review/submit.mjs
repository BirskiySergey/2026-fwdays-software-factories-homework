import {readFileSync, appendFileSync} from 'node:fs'
import {validate,rules} from './validate.mjs'
const {GITHUB_REPOSITORY:repo,GITHUB_TOKEN:token,GITHUB_STEP_SUMMARY:summary,PR_NUMBER:number}=process.env
const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH))
const checkOnly=!!event.pull_request
const sample=!checkOnly && number==='0'
async function api(path){
  const response=await fetch('https://api.github.com/repos/'+repo+'/'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'}})
  if(!response.ok)throw Error('GitHub '+response.status)
  return response.json()
}
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
function write(text){appendFileSync(summary,text+'\n')}
if(!checkOnly&&!/^\d+$/.test(number))throw Error('PR number required')
const pr=sample ? {number:0,body:read('sample.md'),head:{sha:'sample'},base:{ref:'main'}} :
  checkOnly ? event.pull_request : await api('pulls/'+number)
if(pr.base.ref!=='main')throw Error('Виберіть main як базу PR.')
const files=[]
if(!sample){
  for(let page=1;page<=30;page++){
    const batch=await api('pulls/'+pr.number+'/files?per_page=100&page='+page)
    files.push(...batch)
    if(batch.length<100)break
  }
}
const assessment=files.find(f=>f.filename==='factory-assessment.md'&&f.status!=='removed')
let data=sample?rules.map(({id})=>'- '+id+' | 0 |').join('\n'):''
if(assessment){
  const blob=await api('git/blobs/'+assessment.sha)
  if(blob.size>100000||blob.encoding!=='base64')throw Error('factory-assessment.md має бути текстом до 100 КБ')
  data=Buffer.from(blob.content,'base64').toString('utf8')
}
const {errors,fields,ratings}=validate(pr.body||'',data)
write('## '+(sample?'Навчальна перевірка':'PR #'+pr.number)+' · '+pr.head.sha+'\n')
if(errors.length){
  write('### Доповніть подання\n'+errors.map(e=>'- '+e).join('\n'))
  for(const message of errors)console.error('::error::'+message)
  process.exit(1)
}
write('Формат заповнений. Викладач звіряє ім’я з реєстрацією, доступ до відео й докази.\n')
if(!checkOnly){
  const {review}=await import('./review.mjs')
  const patches=sample?[{filename:'factory.js',patch:'+if (!task.test) return "BLOCKED"'}]:files
    .filter(f=>f.filename!=='factory-assessment.md'&&f.patch&&f.status!=='removed')
    .map(f=>({filename:f.filename,patch:f.patch}))
  const result=await review({fields,ratings,patches,token})
  if(!sample){
    const current=await api('pulls/'+pr.number)
    if(current.head.sha!==pr.head.sha||current.body!==pr.body)throw Error('PR змінився. Повторіть перевірку.')
  }
  write(result)
}
