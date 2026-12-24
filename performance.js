// SPDX-License-Identifier: AGPL-3.0-only
const el=id=>document.getElementById(id)
const limit=Math.min(4,Math.max(1,navigator.hardwareConcurrency||2))
const profiles={
 standard:[1,0,1,'Original execution. One R instance, with progress after each batch.'],
 eco:[1,500,3,'One instance with a 500 ms break after each batch. Longer runs are possible.'],
 balanced:[Math.min(2,limit),50,2,'Up to two instances with short breaks. Extra memory required.'],
 fast:[limit,0,3,'Up to four instances. Higher memory use and startup cost. Try a small pilot first.']
}
export function mount(){
 const mode=el('perfMode'),workers=el('perfWorkers')
 for(let i=1;i<=limit;i++)workers.add(new Option(String(i),String(i)))
 function update(){
  const custom=mode.value==='custom'
  el('perfCustom').hidden=!custom
  el('perfNote').textContent=custom?'Each instance needs its own R memory. Batch size limits parallelism.':profiles[mode.value][3]
 }
 mode.onchange=update;update()
}
export function options(){
 const mode=el('perfMode').value
 const [workers,delay,refresh]=profiles[mode]||['perfWorkers','perfDelay','perfRefresh'].map(id=>Number(el(id).value))
 if(!Number.isInteger(workers)||workers<1||workers>limit||![0,50,250,500,1000].includes(delay)||![1,2,3,5,10].includes(refresh))throw Error('Invalid performance settings')
 return {mode,workers,delay,refresh}
}
export async function splitBatch(pool,n,first,last){
 const size=last-first+1,count=Math.min(size,pool.length)
 const jobs=pool.slice(0,count).map(async(w,i)=>{
  const a=first+Math.floor(i*size/count),b=first+Math.floor((i+1)*size/count)-1
  const data=JSON.parse(await w.evalRString('run_batch('+n+','+a+','+b+')'))
  if(!Array.isArray(data)||data.length!==b-a+1)throw Error('Unexpected parallel batch length')
  return data
 })
 const results=await Promise.allSettled(jobs)
 const failure=results.find(x=>x.status==='rejected')
 if(failure)throw failure.reason
 return results.flatMap(x=>x.value)
}
export async function closeExtras(pool){
 await Promise.allSettled(pool.splice(1).map(async w=>w.close()))
}
export async function prepare(pool,count,env,source,c,stop,log){
 if(count<2||stop())return
 try{
 const main=pool[0],base='https://webr.r-wasm.org/'+env.release+'/'
 const mod=await import(base+'webr.mjs')
 const repo=env.repo==='default repository'?'':env.repo
 const versions=await main.evalRString('package_versions()')
 // Only transfer the freshly calibrated, in-memory R object from this run.
 const payload=await main.evalRString('as.character(jsonlite::base64_enc(serialize(config,NULL)))')
  while(pool.length<count&&!stop()){
   log('Preparing R instance '+(pool.length+1)+' of '+count)
   const w=new mod.WebR(mod.ChannelType?.PostMessage!==undefined?{channelType:mod.ChannelType.PostMessage,baseUrl:base}:{baseUrl:base})
   pool.push(w)
   await w.init()
   for(const p of c.model==='second'?['jsonlite','lavaan']:['jsonlite','lavaan','bifactory']){
    if(stop())return
    if(await w.evalRString('if(requireNamespace("'+p+'",quietly=TRUE)) "yes" else "no"')==='no'){
     try{await w.installPackages([p],repo?{repos:env.release==='latest'?[repo,'https://repo.r-wasm.org/']:[repo]}:{})}
     catch(e){log('Extra instance package '+p+' · '+e.message)}
    }
   }
   await w.evalRVoid(source)
   if(await w.evalRString('package_versions()')!==versions)throw Error('R environments differ')
   await w.evalRVoid('config <- unserialize(jsonlite::base64_dec('+JSON.stringify(payload)+'));check_packages(config$model,config$type,config$rotation)')
   const ref='jsonlite::toJSON(config$reference_info,auto_unbox=TRUE,na="null",digits=NA)'
   if(await w.evalRString(ref)!==await main.evalRString(ref))throw Error('Reference mismatch')
  }
 }catch(e){await closeExtras(pool);log('Extra instance unavailable · continuing on one instance · '+e.message)}
}
