// Run from the site root with node tests/planning.mjs
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const source=fs.readFileSync('app.js','utf8')
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b))
const ctx=vm.createContext({inv:false,hier:false,assert,structuredClone,log(){}})
vm.runInContext(part('function targetLabel(','function selectedIndices(')+part('function coverageFloor(','function precisionHint(')+part('function fresh(','const fmt=')+part('function decisionSummary(','function showDecisions('),ctx)
vm.runInContext(`
assert.equal(coverageFloor(91,98),156)
for(const [lo,hi] of [[91,98],[90,99],[0,100],[50,75],[10,30],[1,50]]){
 const n=coverageFloor(lo,hi)
 for(let i=1;i<=n;i++)assert.equal(Array.from({length:i+1},(_,k)=>wilson(k,i)).some(([l,h])=>l>=lo&&h<=hi),i===n)
}
const c={model:'esem',L:[[.65,.03],[.1,.65]],primary:[1,2],k:2,focus:'custom',selected:[0,1],sizes:[300],reps:1000,criteria:{nearZero:.05,minPower:80,minValid:95,minConv:95,minCong:.95,minCov:91,maxCov:98,maxBias:5,maxAbsBias:.025,maxSE:10}}
const s=fresh(c);setReference(s,{truth:c.L.flat(),eligible:true})
assert.deepEqual(s.target,[0,1])
const r=s.rows[0],calc=()=>decisionSummary(r,s)
assert.equal(calc().status,'Partial')
r.done=r.valid=r.conv=r.known=r.congN=1000;r.congSum=990
function fill(v,m){Object.assign(v,{n:1000,seN:1000,sum:m*1000,sq:m*m*1000+.3996,seEst:m*1000,seSq:m*m*1000+.3996,seSum:20,pow:900,cov:950})}
const [x,y]=r.cells;fill(x,.65);fill(y,.03);y.pow=0
assert.equal(calc().status,'Meets');assert.equal(calc().issues.length,0)
function check(state,criterion,target){const a=calc();assert.equal(a.status,state);assert.ok(a.issues.some(d=>d.criterion===criterion&&d.state===state&&d.target===target))}
x.pow=800;check('MC uncertain','Power (%)','x1 → F1')
x.pow=700;check('Does not meet','Power (%)','x1 → F1')
x.pow=900;y.cov=980;check('MC uncertain','Coverage (%)','x1 → F2')
y.cov=990;check('Does not meet','Coverage (%)','x1 → F2')
fill(y,.06);check('Does not meet','Absolute bias','x1 → F2')
fill(y,.03);y.seN=999;check('Unavailable','Usable SEs','x1 → F2')
fill(y,.03);x.seSum=30;check('Does not meet','SE bias (%)','x1 → F1')
fill(x,.7);check('Does not meet','Relative bias (%)','x1 → F1')
fill(x,.65);r.congSum=900;check('Does not meet','Congruence','Model')
r.congSum=990;s.reference.eligible=false;assert.equal(calc().status,'Unavailable');assert.equal(calc().issues[0].state,'Diagnostic only')
const b={...c,model:'besem',L:[[.5,.6,0],[.5,0,.6]],focus:'primary'}
const bs=fresh(b);setReference(bs,{truth:b.L.flat()});assert.deepEqual(bs.target,[0,1,3,5]);assert.equal(targetLabel(b,0),'x1 → G')
hier=true
const h={...c,model:'second',gamma:[.5,.6],selected:[0,5]}
assert.deepEqual(availableTargets(h),[0,3,4,5]);assert.equal(targetLabel(h,5),'F2 → H')
const hs=fresh(h);setReference(hs,{truth:[...h.L.flat(),...h.gamma]});assert.deepEqual(hs.target,[0,5])
inv=true;hier=false;s.reference.eligible=true;c.effect=0;c.maxType1=5;r.tests=1000;r.reject=60
check('Does not meet','Type I error (%)','Model')
`,ctx)
console.log('PASS: planning, Wilson feasibility, selected targets and decision diagnostics')
