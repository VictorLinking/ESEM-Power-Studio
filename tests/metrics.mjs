// Tests JavaScript calculations directly, without webR or a DOM.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('app.js','utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
const ctx=vm.createContext({inv:false,hier:false,log(){},structuredClone});
vm.runInContext(slice('function rankCheck(','function matrixCheck(')+slice('function fresh(','const fmt='),ctx);
vm.runInContext(`
  if(!rankCheck([[.7,.1],[.1,.7],[.6,.1]]))throw Error('valid rank');
  const c={L:[[.7,.1],[.1,.7]],primary:[1,2],model:'esem',focus:'primary',sizes:[200],reps:1000,criteria:{alpha:.05,ciLevel:95,nearZero:.05,maxAbsBias:.025,minConv:95,minValid:95,minPower:80,maxBias:5,maxSE:10,minCov:91,maxCov:98,minCong:.95}};
  var s=fresh(c);setReference(s,{truth:[.65,.03,.17,.65],eligible:true});
  var row=s.rows[0];
  record(row,{conv:true,valid:true,est:[.65,.03,.17,.65],se:[.02,.02,.02,.02],congruence:1,fit:[1,1,0,0]},s);
  if(row.cells[0].cov!==1)throw Error('coverage must use rotated reference');
  row.done=row.conv=row.known=row.valid=row.congN=1000;row.congSum=990;
  row.cells.forEach(v=>Object.assign(v,{n:1000,sum:650,sq:422.9,seN:1000,seSum:20,seEst:650,seSq:422.9,pow:900,cov:950}));
  var result=summary(row,s);
  if(result.status!=='Meets'||result.bias>1e-8||result.power!==90)throw Error(JSON.stringify(result));
  s.reference.eligible=false;if(summary(row,s).status!=='Unavailable')throw Error('unsafe ordinal decision');
  s.reference.eligible=true;row.cells[0].pow=800;if(summary(row,s).status!=='MC uncertain')throw Error('MC screen missing');
  var boundary=wilson(0,100);
`,ctx);
assert.throws(()=>vm.runInContext('rankCheck(Array.from({length:9},()=>[.2,.2,.2]))',ctx),/rank deficient/);
assert.ok(ctx.boundary[1]>0);
console.log('PASS: rank check, reference-based coverage, Monte Carlo intervals and decision gating.');
