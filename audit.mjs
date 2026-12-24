// SPDX-License-Identifier: AGPL-3.0-only
// Acklam normal quantile approximation.
function qnorm(p){const a=[-39.6968302866538,220.946098424521,-275.928510446969,138.357751867269,-30.6647980661472,2.50662827745924],b=[-54.4760987982241,161.585836858041,-155.698979859887,66.8013118877197,-13.2806815528857],c=[-.00778489400243029,-.322396458041136,-2.40075827716184,-2.54973253934373,4.37466414146497,2.93816398269878],d=[.00778469570904146,.32246712907004,2.445134137143,3.75440866190742];const poly=(v,x)=>v.reduce((s,y)=>s*x+y,0);if(p<.02425){let q=Math.sqrt(-2*Math.log(p));return poly(c,q)/(poly(d,q)*q+1)}if(p>1-.02425)return -qnorm(1-p);let q=p-.5,r=q*q;return poly(a,r)*q/(poly(b,r)*r+1)}
const finite=x=>typeof x==='number'&&Number.isFinite(x),array=x=>Array.isArray(x)?x:[x];
const sum=a=>a.reduce((x,y)=>x+y,0),avg=a=>a.length?sum(a)/a.length:null
function moments(a){
 const n=a.length,mean=avg(a),ss=sum(a.map(x=>(x-mean)**2))
 return {mean,ss,sd:n>1?Math.sqrt(ss/(n-1)):null}
}
function rate(a){
 const p=avg(a)
 const [lo,hi]=wilson(sum(a),a.length).map(x=>x===null?null:x/100)
 return {rate:p,lo,hi,mcse:a.length?Math.sqrt(p*(1-p)/a.length):null}
}
export function recovery(attempts,j,t,c){
 const a=attempts.filter(x=>finite(x.est?.[j])&&finite(x.se?.[j])&&x.se[j]>0)
 const e=a.map(x=>x.est[j]),se=a.map(x=>x.se[j]),n=e.length
 const {mean,ss,sd}=moments(e),m=avg(se)
 const z=qnorm(1-c.alpha/2),zc=qnorm(.5+c.ciLevel/200)
 const cov=rate(e.map((x,i)=>+(Math.abs(x-t)<=zc*se[i])))
 const rej=rate(e.map((x,i)=>+(Math.abs(x/se[i])>=z)))
 let jack=null
 if(n>=4&&sd>0){
  const loo=e.map((x,i)=>{
   const v=(ss-(x-mean)**2*n/(n-1))/(n-2)
   return v>1e-14*sd**2?(m*n-se[i])/(n-1)/Math.sqrt(v)-1:null
  })
  if(loo.every(finite))jack=Math.sqrt((n-1)/n*moments(loo).ss)
 }
 return {index:j+1,truth:t,pairs:n,bias:n?mean-t:null,biasMCSE:n>1?sd/Math.sqrt(n):null,RMSE:n?Math.sqrt(avg(e.map(x=>(x-t)**2))):null,empiricalSD:sd,meanSE:m,SEbias:sd>0?m/sd-1:null,SEbiasMCSE:jack,coverage:cov.rate,coverageMCSE:cov.mcse,coverageLow:cov.lo,coverageHigh:cov.hi,power:Math.abs(t)>=c.nearZero?rej.rate:null,powerMCSE:Math.abs(t)>=c.nearZero?rej.mcse:null,powerLow:Math.abs(t)>=c.nearZero?rej.lo:null,powerHigh:Math.abs(t)>=c.nearZero?rej.hi:null}
}
function compare(a,b){
 const out={statusDifferences:0,availabilityDifferences:0}
 for(let i=0;i<a.length;i++){
  const x=a[i],y=b[i]
  if(x.valid!==y.valid||x.conv!==y.conv)out.statusDifferences++
  if(!x.valid||!y.valid)continue
  for(const k of ['est','se','pvalue','fit','congruence','dfChange']){
   const u=array(x[k]),v=array(y[k])
   for(let j=0;j<Math.max(u.length,v.length);j++){
    if(finite(u[j])!==finite(v[j]))out.availabilityDifferences++
    else if(finite(u[j])&&(!(k in out)||Math.abs(u[j]-v[j])>out[k])){
     out[k]=Math.abs(u[j]-v[j]);out[k+'Attempt']=i+1;out[k+'Index']=j+1
    }
   }
  }
 }
 return out
}
export function analyze(s,b){
 if(!s.raw||!s.reference||!s.raw.some(a=>a.length))throw Error('Run a study with individual storage enabled and save it first.')
 const c=s.c,inv=c.model==='invariance',truth=s.reference.truth
 if(b&&(!s.engineHash||b.engineHash!==s.engineHash||b.configJSON!==JSON.stringify(c)||b.results.length!==s.rows.length||b.reference.truth.length!==truth.length||!b.reference.truth.every(finite)))throw Error('Engine, reference dimensions or design mismatch.')
 if(!finite(c.criteria.alpha)||c.criteria.alpha<=0||c.criteria.alpha>=1||!finite(c.criteria.ciLevel)||c.criteria.ciLevel<=0||c.criteria.ciLevel>=100||!finite(c.criteria.nearZero)||c.criteria.nearZero<=0)throw Error('Invalid statistical criteria.')
 const groups=s.raw.map((a,i)=>{
  const N=c.sizes[i],v=a.filter(x=>x.valid===true),na=b?.results[i]
  if(b&&(na.n!==N||na.replications.length!==a.length))throw Error('N or attempt counts differ. Use complete matched runs.')
  if(v.length!==s.rows[i].valid||a.some(x=>typeof x.valid!=='boolean'))throw Error('Invalid attempt records.')
  if(v.some(x=>inv?(!finite(x.pvalue)||x.pvalue<0||x.pvalue>1):(!Array.isArray(x.est)||!Array.isArray(x.se)||x.est.length!==truth.length||x.se.length!==truth.length)))throw Error('Incomplete model output in a valid attempt.')
  const g=v.map(x=>x.congruence).filter(finite),p=v.map(x=>x.pvalue).filter(x=>finite(x)&&x>=0&&x<=1)
  const r=rate(p.map(x=>+(x<c.criteria.alpha)))
  const failures={}
  for(const x of a)if(!x.valid){const key='Failure · '+(x.message||'unspecified');failures[key]=(failures[key]||0)+1}
  const stats={N,attempts:a.length,converged:a.filter(x=>x.conv===true).length,unknown:a.filter(x=>typeof x.conv!=='boolean'&&x.convergence!=='inferred').length,inferred:a.filter(x=>x.convergence==='inferred').length,valid:v.length,failed:a.length-v.length,...(inv?{tests:p.length,[c.effect===0?'typeI':'power']:r.rate,MCSE:r.mcse,low:r.lo,high:r.hi}:{congruenceN:g.length,congruence:avg(g),congruenceMCSE:g.length>1?moments(g).sd/Math.sqrt(g.length):null})}
  // Only numerical zeros on the calibrated scale qualify for this separate diagnostic.
  const nullChecks=[]
  if(!inv && ['esem','besem'].includes(c.model) && c.type==='ordinal'){
   truth.forEach((t,j)=>{
    if(Math.abs(t)>1e-8)return
    const usable=v.filter(x=>finite(x.est[j])&&finite(x.se[j])&&x.se[j]>0)
    const r=rate(usable.map(x=>+(Math.abs(x.est[j]/x.se[j])>=qnorm(1-c.criteria.alpha/2))))
    nullChecks.push({N,index:j+1,reference:t,usable:usable.length,rejection:r.rate,mcse:r.mcse})
   })
  }
  return {stats,nullChecks,failures,comparison:b?compare(a,na.replications):null,metrics:inv?[]:s.target.map(j=>{
   const m=recovery(v,j,truth[j],c.criteria)
   return {N,...m,overallDetection:m.power==null?null:m.power*m.pairs/a.length}
  })}
 })
 return {design:c,engineHash:s.engineHash,browser:s.packageInfo,native:b?.environment,maxReferenceGap:b?Math.max(...truth.map((x,i)=>Math.abs(x-b.reference.truth[i]))):null,groups}
}
function wilson(k,n){if(!n)return [null,null];let z=1.95996398454,p=k/n,d=1+z*z/n,m=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [100*Math.max(0,m-h),100*Math.min(1,m+h)]}
