// SPDX-License-Identifier: AGPL-3.0-only
export const labs={esem:'esem.html',invariance:'invariancia.html',besem:'bifactor.html',second:'segunda-ordem.html'}
export const db=new Promise((ok,no)=>{
 const r=indexedDB.open('esempower-workspace',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'})
 r.onsuccess=()=>ok(r.result)
 r.onerror=()=>no(r.error)
})
export async function store(op,arg){
 const d=await db
 return new Promise((ok,no)=>{
 const tx=d.transaction('projects',op.startsWith('get')?'readonly':'readwrite')
 const req=tx.objectStore('projects')[op](arg)
 tx.oncomplete=()=>ok(req.result)
 tx.onabort=()=>no(tx.error)
 })
}
export function wrap(s){
 return {format:'ESEMpower',version:1,id:crypto.randomUUID(),name:s.c.model+' study',author:'',notes:'',updated:Date.now(),s}
}
export function validate(p){
 if(p?.format!=='ESEMpower'||p.version!==1||!Object.hasOwn(labs,p.s?.c?.model)||typeof p.name!=='string'||!p.name.trim()||!/^[-a-f0-9]{36}$/.test(p.id))throw Error('Unknown project format.')
 const {c,rows,target,version,reference}=p.s
 if(c.planning!==undefined&&(!['practical','inferential'].includes(c.planning)||c.seedScheme!=='spread1'))throw Error('Invalid planning method or seed schedule.')
 if(c.planning==='practical'&&c.model!=='invariance'){
  if(![c.floorLoad,c.maxMAE,c.minRecovery].every(Number.isFinite)||rows.some(r=>r.valid&&(!Number.isInteger(r.assessed)||r.assessed!==r.valid||!Number.isInteger(r.recovered)||r.recovered<0||r.recovered>r.valid||!Number.isFinite(r.errorSum)||r.errorSum<0)))throw Error('Invalid recovery data.')
 }
 const int=Number.isInteger
 if(version!==2||!int(c.reps)||c.reps<1||c.reps>5000||!Array.isArray(rows)||!rows.length||rows.length>25||rows.length!==c.sizes.length||!Array.isArray(target)||!Array.isArray(c.L)||c.L.length>60||!Array.isArray(c.primary)||!Array.isArray(c.Phi)||!Array.isArray(c.probs))throw Error('Incomplete design.')
 if(p.s.raw&&(!Array.isArray(p.s.raw)||p.s.raw.length!==rows.length||p.s.raw.some((a,i)=>!Array.isArray(a)||a.length!==rows[i].done)))throw Error('Incomplete replication archive.')
 if(!['continuous','ordinal'].includes(c.type)||!['normal','t5','skew'].includes(c.dist)||!['primary','nonzero','custom'].includes(c.focus)||!int(c.batch)||c.batch<1||c.batch>20||!int(c.seed)||c.seed<1||c.seed>2147483646)throw Error('Invalid simulation settings.')
 if(rows.some(r=>r.valid>r.done||r.conv>r.known||r.reject>r.tests||r.tests>r.valid||r.fitSum.length!==4||r.fitN.length!==4||r.cells.some(v=>v.n>r.valid||v.seN>v.n||v.pow>v.seN||v.cov>v.seN)))throw Error('Inconsistent attempt counts.')
 const count=c.L.flat().length+(c.model==='second'?c.k:0)
 if(c.focus==='custom'){
  const q=c.L[0].length
  if(c.model==='invariance'||!Array.isArray(c.selected)||!c.selected.length||c.selected.some((j,i)=>{
   const row=Math.floor(j/q)
   return !int(j)||j<0||j>=count||(i&&j<=c.selected[i-1])||(c.model==='second'&&row<c.L.length&&c.primary.indexOf(c.primary[row])===row&&j%q!==c.primary[row]-1)
  })||((reference||target.length)&&JSON.stringify(target)!==JSON.stringify(c.selected)))throw Error('Invalid custom targets.')
 }
 if(rows.some(r=>r.done)&&(!reference||!Array.isArray(reference.truth)||reference.truth.length!==count||!reference.truth.every(Number.isFinite)||target.some(j=>!int(j)||j<0||j>=count)))throw Error('Invalid population reference.')
 rows.forEach((r,i)=>{
 if(!int(r.n)||r.n!==c.sizes[i]||!int(r.done)||r.done<0||r.done>c.reps||r.cells.length!==target.length||!['conv','valid','known','tests','reject'].every(k=>int(r[k])&&r[k]>=0&&r[k]<=r.done)||!r.fitSum.every(Number.isFinite)||!r.fitN.every(int)||r.cells.some(a=>Object.values(a).some(v=>!Number.isFinite(v))))throw Error('Invalid result counts.')
 })
 return p
}
export async function readFile(f){
 if(!f||f.size>128*1024*1024)throw Error('Select a file up to 128 MiB.')
 let p=JSON.parse(await f.text())
 if(p.version===2&&p.c)p=wrap(p)
 validate(p);p.id=crypto.randomUUID();p.updated=Date.now()
 return p
}
export function openProject(p,edit=false){location.href=labs[p.s.c.model]+'?project='+p.id+(edit?'&edit=1':'')+(p.s.rows.some(r=>r.done)?'#results':'')}
