// SPDX-License-Identifier: AGPL-3.0-only
import {db,readFile} from './projects.js?v=0120en'
const el=id=>document.getElementById(id)
let running=false, channel, timer
const peers=new Map(), id=crypto.randomUUID()
function send(state){channel?.postMessage({id,state})}
function show(){
 for(const [key,last] of peers)if(Date.now()-last>35000)peers.delete(key)
 el('otherRuns').textContent=peers.size?'Another ESEMpower tab is running. Simultaneous simulations share memory and CPU. Avoid editing the same project in two tabs.':channel?'':'Cross-tab alerts unavailable in this browser.'
 el('otherRuns').hidden=!el('otherRuns').textContent
}
export function announce(value){
 running=value;clearInterval(timer);send(value?'active':'idle')
 if(value)timer=setInterval(()=>send('active'),8000)
}
function watch(){
 try{
 channel=new BroadcastChannel('esempower-active-v1')
 channel.onmessage=({data})=>{
  if(data?.state==='query'){if(running)send('active');return}
  if(data?.state==='active')peers.set(data.id,Date.now())
  else peers.delete(data?.id)
  show()
 }
 send('query')
 addEventListener('pagehide',()=>send('idle'))
 addEventListener('pageshow',()=>{send('query');if(running)send('active')})
 setInterval(show,8000)
 }catch{}
 show()
}
export function job(){
 const ctrl=new AbortController(),signal=ctrl.signal
 return {stop:()=>ctrl.abort(),get stopped(){return signal.aborted},
 check(){signal.throwIfAborted()},
 wait(p){return new Promise((resolve,reject)=>{
 const cancel=()=>reject(signal.reason)
 if(signal.aborted)cancel()
 else signal.addEventListener('abort',cancel,{once:true})
 Promise.resolve(p).then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel))
 })}
 }
}
async function usage(){
 const d=await db
 return new Promise((resolve,reject)=>{
 const tx=d.transaction('projects','readonly'),cursor=tx.objectStore('projects').openCursor()
 let bytes=0,count=0
 cursor.onsuccess=()=>{const c=cursor.result;if(c){count++;bytes+=new Blob([JSON.stringify(c.value)]).size;c.continue()}}
 tx.oncomplete=()=>resolve({bytes,count});tx.onabort=()=>reject(tx.error)
 })
}
async function measure(){
 const out=el('storageInfo')
 el('measure').disabled=true
 out.textContent='Reading local projects…'
 try{
 const {bytes,count}=await usage()
 const size=n=>(n/1048576).toFixed(2)+' MiB'
 out.textContent=count+' projects · '+size(bytes)+' as JSON (estimated).'
 try{const s=await navigator.storage.estimate()
 if(Number.isFinite(s.usage)&&s.quota>0)out.textContent+=' Entire origin · '+size(s.usage)+' used of '+size(s.quota)+' estimated quota.'}catch{}
 }catch{out.textContent='Local storage unavailable. Download a backup.'}
 finally{el('measure').disabled=false}
}
function equal(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
 const keys=Object.keys(a)
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
}
async function audit(){
 const out=el('isolationResult')
 out.textContent='Checking files…';el('auditSessions').disabled=true
 try{
 const a=(await readFile(el('isolated').files[0])).s,b=(await readFile(el('sequential').files[0])).s
 if(!a.engineHash||!a.packageInfo||a.engineHash!==b.engineHash||a.packageInfo!==b.packageInfo||!equal(a.c,b.c))throw Error('Use matching designs, seeds, engines and environments.')
 for(const s of [a,b])if(!s.raw||s.rows.some(r=>r.done!==s.c.reps))throw Error('Both projects need complete runs with individual storage.')
 if(!equal(a.reference,b.reference)||!equal(a.target,b.target))throw Error('Population reference or target mismatch.')
 let gaps=0,first=''
 a.raw.forEach((group,i)=>group.forEach((x,j)=>{
 if(!equal(x,b.raw[i][j])){gaps++;if(!first)first='N = '+a.rows[i].n+', attempt '+(j+1)}
 }))
 const sameRows=equal(a.rows,b.rows)
 out.textContent=(gaps?gaps+' differing attempts. First difference at '+first+'.':a.rows.length*a.c.reps+' attempt records match exactly.')+(sameRows?' Accumulated rows match.':' Accumulated rows differ.')+(a.rows.some(r=>!r.valid)?' At least one N has no valid fits.':'')+' File comparison cannot verify how the runs were started.'
 }catch(e){out.textContent=e.message}
 finally{el('auditSessions').disabled=false}
}
export function setup(){
 watch()
 el('measure').onclick=measure
 el('auditSessions').onclick=audit
 for(const id of ['isolated','sequential'])el(id).onchange=()=>el('isolationResult').textContent=''
}
