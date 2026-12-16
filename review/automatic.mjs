import {createHash} from 'node:crypto'
import {rules} from './validate.mjs'
export const hash=s=>createHash('sha256').update(s||'').digest('hex')
export function prepare(fields,ratings,files){
  const context=Object.fromEntries(['Проєкт','Фабрика','Перевірка','Відмова','Приймання','Обмеження'].map(k=>[k,fields[k].slice(0,250)]))
  const claims=rules.map(({id})=>({id,score:ratings[id].score,proof:ratings[id].evidence.slice(0,90)}))
  const patches=[]
  let left=5000
  for(const f of files){
    if(!left||patches.length===8)break
    if(!f.patch||f.status==='removed'||f.filename==='factory-assessment.md')continue
    const diff=f.patch.slice(0,Math.min(left,1500))
    patches.push({file:f.filename.slice(0,120),diff,anchor:hash(f.filename)})
    left-=diff.length
  }
  return {context,claims,patches}
}
