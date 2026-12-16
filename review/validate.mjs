import {readFileSync} from 'node:fs'
export const rules=readFileSync(new URL('../checklist.md',import.meta.url),'utf8').split(/\r?\n/)
  .map(line=>line.match(/^- \[ \] (\d\.\d) (.+)$/)).filter(Boolean).map(([,id,rule])=>({id,rule}))
if(new Set(rules.map(r=>r.id)).size!==35)throw Error('Invalid rubric')
const clean=s=>s.normalize('NFC').replace(/<!--[\s\S]*?-->/g,'').replace(/\r/g,'')
const blank=/^(?:[-.…_?]+|n\/?a|todo|test|тест|ім[’'ʼ]я|прізвище|name|surname|first name|last name|your name|john doe|приклад|вкажіть.*)$/iu
export function validate(body,assessment){
  const text=clean(body)
  const errors=[], fields={}, ratings={}
  for(const field of ['Ім’я','Прізвище','Проєкт','Фабрика','Перевірка','Відмова','Приймання','Обмеження']){
    const key=field==='Ім’я'?"Ім[’ʼ']я":field
    const hits=Array.from(text.matchAll(new RegExp('^'+key+':(.*)$','gmiu')))
    const value=hits[0]?.[1].trim()||''
    fields[field]=value
    if(hits.length!==1||!value||blank.test(value)) errors.push('Заповніть один рядок «'+field+'».')
    else if((field==='Ім’я'||field==='Прізвище')&&
      (!/^\p{L}[\p{L}\p{M}]*(?:[ ’ʼ‘ʼ\u0027‐‑-][\p{L}\p{M}]+)*$/u.test(value)||value.length>90))
      errors.push('Перевірте поле «'+field+'». Потрібне повне написання за реєстрацією.')
  }
  if(!/^- \[x\] Підтверджую, що ім’я та прізвище відповідають реєстрації на курс\.[ \t]*$/im.test(text))
    errors.push('Підтвердьте правильність імені та прізвища позначкою [x].')
  const section=text.split(/^## Відеодемо[ \t]*$/m)[1]?.split(/^## /m)[0]||''
  const video=section.match(/https:\/\/[^\s)<>]+/i)?.[0]
  let validURL=false
  try{const u=new URL(video);validURL=u.hostname.includes('.')&&!/(^|\.)example\.(org|net|com)$|\.invalid$/i.test(u.hostname)&&!u.username&&!u.password}catch{}
  if(!validURL)errors.push('Додайте відео або HTTPS-посилання під заголовком «Відеодемо».')
  if(!assessment)errors.push('Додайте factory-assessment.md у корінь гілки. Експортуйте його з чекліста курсу.')
  else {
    const rows=clean(assessment).split('\n').filter(line=>line.startsWith('- ')).map(line=>line.slice(2).split('|').map(x=>x.trim()))
    for(const {id} of rules){
      const matches=rows.filter(row=>row[0]===id)
      const [,score,...rest]=matches[0]||[]
      const evidence=rest.join('|').trim()
      if(matches.length!==1||!['0','1','2','н/з'].includes(score)||score!=='0'&&(!evidence||blank.test(evidence))) {
        errors.push(id+' — потрібна одна оцінка 0, 1, 2 або н/з. Для 1 і 2 додайте доказ, для н/з — пояснення.')
      }else ratings[id]={score,evidence}
    }
  }
  return {errors,fields,ratings,video}
}
