// From site root: node tests/recovery.mjs [pilot.json ...]
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const code=fs.readFileSync('app.js','utf8')
const part=(x,y)=>code.slice(code.indexOf(x),code.indexOf(y))
const ctx=vm.createContext({inv:false,hier:false,log(){},structuredClone,assert})
vm.runInContext(part('function targetLabel(','function availableTargets(')+part('function fresh(','const fmt=')+part('function decisionSummary(','function showDecisions('),ctx)
vm.runInContext(`
const c={model:'esem',planning:'practical',L:[[.5],[-.5],[.01],[.15]],primary:[1,1,1,1],focus:'nonzero',reps:5,sizes:[500],floorLoad:.3,maxMAE:.1,minRecovery:80,criteria:{minConv:95,minValid:95,nearZero:.05,maxAbsBias:.025,alpha:.05,ciLevel:95,minPower:80}}
const s=fresh(c);setReference(s,{eligible:true,truth:c.L.flat()})
const r=s.rows[0],a=()=>decisionSummary(r,s)
function run(est){record(r,{valid:true,conv:true,est,se:[null,null,null,null],fit:[],congruence:1},s)}
run([.5,-.5,.06,.15]);assert.equal(a().status,'Partial')
for(let i=0;i<4;i++)run(c.L.flat())
assert.equal(a().status,'Meets');assert.equal(a().recovery,80);assert.equal(a().misses[0].count,1)
c.reps++;run([.5,.5,.01,.15]);assert.equal(a().status,'Does not meet')
c.reps++;record(r,{valid:false,conv:false},s);assert.equal(a().overallRecovery,400/7)
c.planning='inferential';assert.equal(a().status,'Unavailable')
inv=true;c.planning='practical';c.effect=0;c.maxType1=5
r.valid=r.known=r.conv=r.tests=r.done=c.reps=100;r.reject=5
assert.equal(a().status,'Meets');r.reject=6;assert.equal(a().status,'Does not meet')
c.effect=.1;r.reject=80;assert.equal(a().status,'Meets');r.tests=99;assert.equal(a().status,'Unavailable')
inv=false
`,ctx)
console.log('Practical recovery checks passed')
for(const path of process.argv.slice(2)){
 const {c,reference,runs}=JSON.parse(fs.readFileSync(path))
 const s=ctx.fresh(c);ctx.setReference(s,reference)
 const r=s.rows[0]
 for(const x of runs)ctx.record(r,x,s)
 const a=ctx.decisionSummary(r,s)
 console.log(path,a.status,a.confirmedPct,a.valid,a.recovered,a.recovery,a.recoveryCI,a.mae)
}
