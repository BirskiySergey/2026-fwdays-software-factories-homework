import {readFileSync,existsSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {feedback,publish} from './feedback.mjs'
const {RUNNER_TEMP:dir,GITHUB_REPOSITORY:repo,GITHUB_TOKEN:token,GITHUB_STEP_SUMMARY:summary}=process.env
const load=name=>JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'))
const state=load('state')
const model=existsSync(join(dir,'scores.json'))?load('scores'):null
const body=feedback(state,model,repo)
const status=await publish(state,body,async(path,method='GET',text)=>{
  const response=await fetch('https://api.github.com/repos/'+repo+'/'+path,{
    method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:text?JSON.stringify({body:text}):undefined
  })
  if(!response.ok)throw Error('GitHub '+response.status)
  return response.json()
})
console.log(status)
if(status!=='stale'){
  appendFileSync(summary,body+'\n')
  if(!state.number)console.log(body.split('\n').filter(l=>l.includes('[1.2]')).join('\n'))
  if(state.errors.length||!model)process.exitCode=1
}
