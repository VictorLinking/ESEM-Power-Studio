import {store,readFile,openProject} from './projects.js?v=0120en'
const el=id=>document.getElementById(id)
const msg=e=>el('feedback').textContent=e.message||e
async function load(){
 const all=(await store('getAll')).sort((a,b)=>b.updated-a.updated)
 el('recent').replaceChildren()
 for(const p of all){
 const div=document.createElement('div'),check=document.createElement('input'),title=document.createElement('strong')
 div.className='projectrow'; check.type='checkbox';check.value=p.id;check.setAttribute('aria-label','Compare '+p.name)
 title.textContent=p.name
 const s=p.s,n=s.rows.reduce((a,b)=>a+b.done,0),total=s.rows.length*s.c.reps
 let info=document.createElement('small')
 info.textContent=[s.c.model.toUpperCase(),s.c.L.length+' items',n===total?'Completed':n?n+' / '+total:'Draft',new Date(p.updated).toLocaleString('en-US')].join(' · ')
 div.append(check,title,info)
 function action(label,fn){let b=document.createElement('button');b.className='secondary';b.textContent=label;b.onclick=()=>Promise.resolve(fn()).catch(msg);div.append(b)}
 action('Open',()=>openProject(p))
 action('Duplicate',async()=>{let copy=structuredClone(p);copy.id=crypto.randomUUID();copy.name+=' · copy';copy.updated=Date.now();await store('put',copy);await load()})
 action('Delete',async()=>{if(confirm('Delete this local copy?')){await store('delete',p.id);await load()}})
 el('recent').append(div)
 }
 el('compare').hidden=!all.length
 el('compare').onclick=()=>{
 const a=all.filter(p=>Array.from(document.querySelectorAll('#recent :checked')).some(x=>x.value===p.id))
 if(a.length<2)return msg('Select at least two projects.')
 el('comparison').replaceChildren()
 for(let p of a){
 let d=document.createElement('div');d.className='panel';let c=p.s.c
 d.textContent=[p.name,c.model+' · '+c.estimator+' · '+c.rotation,c.k+' domains · '+c.L.length+' items',c.reps+' attempts per N · seed '+c.seed,'Power target '+c.criteria.minPower+'%',...(p.summary||p.s.rows).map(r=>'N '+r.n+' · '+r.done+' attempted · '+(r.status||'Open and save to summarize')+(r.power!=null?' · '+(c.model==='invariance'?'rejection ':'power ')+r.power.toFixed(2)+'%':''))].join('\n');el('comparison').append(d)
 }
 msg('Check designs, criteria and completion before comparing rates.')
 }
}
async function take(f){try{let p=await readFile(f);await store('put',p);openProject(p)}catch(e){msg(e)}}
el('open').onclick=()=>el('upload').click()
el('upload').onchange=e=>take(e.target.files[0])
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{e.preventDefault();take(e.dataTransfer.files[0])}
window.onpageshow=()=>load().catch(()=>msg('Local history unavailable. Open a laboratory to use file exports.'))
