// SPDX-License-Identifier: AGPL-3.0-only
import {labs,readFile} from './projects.js?v=0120en'
import {analyze} from './audit.mjs?v=0120en'
const $=id=>document.getElementById(id)
if(localStorage.getItem('esempower-theme')==='dark')document.body.classList.add('dark')
$('theme').onclick=()=>localStorage.setItem('esempower-theme',document.body.classList.toggle('dark')?'dark':'light')
$('go').onclick=()=>{
 const id=$('lab').value
 location.href=labs[id==='null'?'invariance':id]+'?benchmark='+$('kind').value+(id==='null'?'&null':'')+($('seed').value==='8731'?'&seed2':'')
}
let result
function reset(){
 result=null;$('save').disabled=$('csv').disabled=true
 $('state').textContent='';$('output').replaceChildren()
}
for(const id of ['project','native'])$(id).onchange=reset
function add(tag,text,parent=$('output')){
 const el=document.createElement(tag);el.textContent=text;parent.append(el);return el
}
function table(title,rows){
 if(!rows.length)return
 add('h3',title)
 const box=add('div','');box.className='scroll6'
 const t=add('table','',box),head=t.createTHead().insertRow(),body=t.createTBody()
 for(const k of Object.keys(rows[0]))add('th',k,head)
 for(const row of rows){
  const tr=body.insertRow()
  for(const v of Object.values(row))add('td',v==null?'—':typeof v==='number'?Number(v.toPrecision(6)):v,tr)
 }
}
function download(ext,text){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type:ext==='csv'?'text/csv':'application/json'}))
 a.download='ESEMpower-audit.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('check').onclick=async()=>{
 reset()
 $('check').disabled=$('project').disabled=$('native').disabled=true
 try{
 const p=await readFile($('project').files[0]),f=$('native').files[0]
 if(f?.size>128*1024**2)throw Error('Native file exceeds 128 MiB.')
 const report=analyze(p.s,f?JSON.parse(await f.text()):null)
 const c=report.design
 $('state').textContent=[p.name,c.model,c.type,'Seed '+c.seed,report.groups.some(g=>g.stats.attempts<c.reps)?'Partial run':'Complete run',f?'Paired audit':'Browser only'].join(' · ')
 table('Attempt counts and conditional estimates',report.groups.map(g=>g.stats))
 if(f){
 add('p','Maximum absolute reference difference = '+report.maxReferenceGap.toPrecision(5))
 table('Largest absolute differences by measure',report.groups.flatMap(g=>Object.entries(g.comparison).filter(([k])=>!/(Index|Attempt)$/.test(k)).map(([k,v])=>({N:g.stats.N,measure:k,value:v,attempt:g.comparison[k+'Attempt'],index:g.comparison[k+'Index']}))))
 add('p','Status and availability differences are counts. All other values compare valid pairs. Indices start at one.')
 }
 for(const g of report.groups)for(const [reason,n] of Object.entries(g.failures))add('p','N = '+g.stats.N+' · '+n+' × '+reason)
 if(c.model!=='invariance'){
 const width=c.L[0].length
 add('p','Loading indices follow the matrix row by row ('+width+' columns). Higher-order loadings follow the last item. Rates use matched pairs with positive standard errors.')
 table('Parameter recovery',report.groups.flatMap(g=>g.metrics))
 const nulls=report.groups.flatMap(g=>g.nullChecks)
 if(nulls.length)table('Wald rejection at numerical zero (absolute reference ≤ 1e-8)',nulls)
 }
 const statuses=p.summary?.map(x=>x.status)||[]
 const transitions=c.sizes.flatMap((n,i)=>i&&n-c.sizes[i-1]>1&&statuses.length===c.sizes.length&&statuses[i]!==statuses[i-1]&&[statuses[i],statuses[i-1]].every(x=>['Meets','Does not meet','MC uncertain'].includes(x))?[Math.floor((n+c.sizes[i-1])/2)]:[])
 const grid=transitions.length?transitions:c.sizes.flatMap((n,i)=>i&&n-c.sizes[i-1]>1?[Math.floor((n+c.sizes[i-1])/2)]:[])
 if(grid.length){
 add('p',(transitions.length?'Midpoints where saved decisions change':'Midpoints of all available intervals')+' · '+grid.join(', ')+'. Review the design and confirm any candidate independently.')
 const next=add('button','Open follow-up grid →')
 next.className='secondary'
 next.onclick=()=>{sessionStorage.setItem('refine6',JSON.stringify({...c,sizes:grid,seed:c.seed%2147483646+1}));location.href=labs[c.model]+'?refine'}
 }
 result=report;$('save').disabled=$('csv').disabled=false
 }catch(e){reset();$('state').textContent=e.message}
 finally{$('check').disabled=$('project').disabled=$('native').disabled=false}
}
$('save').onclick=()=>download('json',JSON.stringify(result,null,2))
$('csv').onclick=()=>{
 const rows=result.groups.flatMap(g=>g.metrics.length?g.metrics.map(m=>({...g.stats,...m})):g.stats)
 const keys=[...new Set(rows.flatMap(Object.keys))]
 download('csv',[keys.join(','),...rows.map(r=>keys.map(k=>Number.isFinite(r[k])?r[k]:'').join(','))].join('\r\n'))
}
