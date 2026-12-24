import assert from 'node:assert/strict'
import {recovery,analyze} from '../audit.mjs'
const criteria={alpha:.05,ciLevel:95,nearZero:.05}
const a=[.3,.4,.5,.6,.7].map(e=>({est:[e],se:[.1],valid:true,conv:true}))
const m=recovery(a,0,.5,criteria)
assert.equal(m.coverage,.6)
assert.ok(m.coverageLow<.6&&m.coverageHigh>.6)
assert.ok(Math.abs(m.bias)<1e-12)
assert.ok(Math.abs(m.SEbias-(.1/Math.sqrt(.025)-1))<1e-12)
const loo=a.map((_,i)=>recovery(a.filter((_,k)=>k!==i),0,.5,criteria).SEbias)
const avg=loo.reduce((x,y)=>x+y)/5
assert.ok(Math.abs(m.SEbiasMCSE-Math.sqrt(.8*loo.reduce((s,x)=>s+(x-avg)**2,0)))<1e-12)
assert.equal(recovery([],0,.5,criteria).bias,null)
assert.equal(recovery(a,0,0,criteria).power,null)
const c={criteria,model:'invariance',sizes:[100],effect:0}
const s={c,engineHash:'test',reference:{truth:[1]},rows:[{valid:2}],raw:[[{valid:true,pvalue:.01},{valid:false},{valid:true,pvalue:.2}]]}
assert.equal(analyze(s).groups[0].stats.typeI,.5)
assert.throws(()=>analyze(s,{}),/mismatch/)
const b={engineHash:'test',configJSON:JSON.stringify(c),results:[{n:100,replications:structuredClone(s.raw[0])}],reference:s.reference}
b.results[0].replications[2].pvalue=.5
assert.equal(analyze(s,b).groups[0].comparison.pvalueAttempt,3)
console.log('Recovery, jackknife, null rejection, missing targets and paired checks passed.')
