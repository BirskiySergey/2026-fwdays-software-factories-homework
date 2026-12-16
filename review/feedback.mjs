import {rules} from './validate.mjs'
import {hash} from './automatic.mjs'
export const marker='<!-- fwdays-factory-review:v1 -->'
const link=id=>'['+id+'](https://koldovsky.github.io/2026-crash-course-software-factories/principles.html#p'+id.replace('.','-')+')'
export function feedback({number,sha,errors,scores,anchors},model,repo){
  const lines=[marker,'## Автоперевірка ДЗ · `'+sha.slice(0,10)+'`','']
  if(errors.length){
    lines.push('**Доповніть цей PR.** Після зміни опису або нового коміту перевірка повториться.','',...errors.map(e=>'- '+e))
  }else{
    lines.push('Формат заповнено. Остаточне рішення ухвалює викладач після перегляду відео й доказів.','')
    if(!model)lines.push('Аналіз доказів тимчасово недоступний. Викладач може перезапустити перевірку в Actions.')
    else{
      const rows=rules.map(({id,rule},i)=>{
        const claim=scores[i], answer=model[id]
        const match=/^([12]):F([1-8])$/.exec(answer)
        const anchor=match&&anchors[Number(match[2])-1]
        const score=anchor?match[1]:answer==='N'&&claim==='н/з'?'н/з':answer==='0'&&claim==='0'?'0':'?'
        const file=anchor?'[F'+match[2]+'](https://github.com/'+repo+'/pull/'+number+'/files#diff-'+anchor+')':'—'
        return {id,rule,claim,score,file}
      })
      const gaps=rows.filter(r=>['1','2'].includes(r.claim)&&(r.score==='?'||Number(r.score)<Number(r.claim)))
      const next=gaps.length?gaps:rows.filter(r=>r.id===model.focus)
      lines.push(gaps.length?'**Де варто уточнити доказ** · додайте шлях до файлу, журнал або таймкод у цьому PR.':'**Для обговорення з викладачем**','',
        ...next.slice(0,3).map(r=>'- '+link(r.id)+' '+r.rule),'',
        'Перевірка обмежена текстом та уривками змін (файлів у пакеті — '+anchors.length+'). Нулі перенесено із самооцінки. Код не запускався, відео й зовнішні посилання потребують перегляду викладача. «?» означає, що потрібна ручна перевірка. Посилання F ведуть до можливих доказів.','',
        '<details><summary>35 принципів · попередній аналіз без підсумкового бала</summary>','',
        '| Принцип | Самооцінка | Модель | Файл |','|---|---|---|---|',
        ...rows.map(r=>'| '+link(r.id)+' '+r.rule.split('.')[0]+' | '+r.claim+' | '+r.score+' | '+r.file+' |'),'','</details>')
    }
  }
  return lines.join('\n')
}
export async function publish(state,body,api){
  if(!state.number)return 'sample'
  let found
  for(let page=1;!found;page++){
    const batch=await api('issues/'+state.number+'/comments?per_page=100&page='+page)
    found=batch.find(c=>c.user?.login==='github-actions[bot]'&&c.user.type==='Bot'&&c.body?.startsWith(marker))
    if(batch.length<100)break
  }
  const pr=await api('pulls/'+state.number)
  if(pr.state!=='open'||pr.base.ref!=='main'||pr.head.sha!==state.sha||hash(pr.body)!==state.bodyHash)return 'stale'
  if(found?.body===body)return 'unchanged'
  await api(found?'issues/comments/'+found.id:'issues/'+state.number+'/comments',found?'PATCH':'POST',body)
  return found?'updated':'created'
}
