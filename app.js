// Copyright (C) 2026 Victor Linking Magalhães Campos. SPDX-License-Identifier: AGPL-3.0-only
const $=id=>document.getElementById(id), val=id=>$(id).value, num=id=>Number(val(id)), mode=document.body.dataset.mode||'esem',key='esempower-session-v030-en-'+mode;
let L=[],Phi=[],primary=[],runtime=null,session=null,busy=false,paused=false,engineSource='',packageInfo='',engineHash='',environmentConfig=null,clock=0,runStart=0,runDone=0;
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const opts=(id,list)=>{$(id).innerHTML=list.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')};
opts('k',(mode==='second'?[3,4,5,6]:[2,3,4,5,6]).map(x=>[x,x]));$('k').value=mode==='second'?'4':'3';$('modelType').value=mode;$('modelType').closest('label').hidden=true;document.querySelector(`[data-mode="${mode}"]`)?.classList.add('active');
const inv=mode==='invariance',hier=mode==='second';
if(inv) $('specialModel').innerHTML=`<div class="subpanel"><h3>Multigroup design · two groups</h3><div class="fields"><label>Proportion in group 1<input id="ratio" type="number" min=".1" max=".9" step=".05" value=".5"></label><label>Level tested<select id="level"><option value="weak">Metric vs configural</option><option value="strong">Scalar vs metric</option><option value="strict">Strict vs scalar</option></select></label><label>Item with violation (index)<input id="violItem" type="number" min="1" max="60" value="1"></label><label>Magnitude of violation<input id="effect" type="number" min="-1" max="1" step=".05" value=".15"><small>0 = null hypothesis; difference in loading, intercept/threshold, or log variance.</small></label><label>Maximum Type I error (%)<input id="maxType1" type="number" min="0" max="100" value="8"></label></div><p class="hint">Total N; group 2 differs only on the selected item. Domain-based target rotation. The test compares consecutive levels; ordinal strict violations are not implemented.</p></div>`;
if(hier) $('specialModel').innerHTML=`<div class="subpanel"><h3>Hierarchical structure</h3><div class="fields"><label class="wide">Standardized second-order loadings (γ)<input id="gamma" value=".70, .70, .70, .70"><small>One positive value per factor or a common value. Φ is derived from γ. Generate matrices after editing.</small></label></div><p class="hint">The first item in each domain is the anchor: positive primary loading, zero cross-loadings. Other items have free cross-loadings. Anchored ESEM-within-CFA, without post-estimation rotation.</p></div>`;
function gammaValues(){let a=val('gamma').split(',').map(Number);if(a.length===1)a=Array(num('k')).fill(a[0]);if(a.length!==num('k')||a.some(x=>!Number.isFinite(x)||x<=0||x>=1))throw Error('Use one γ loading per factor, strictly between 0 and 1.');return a}
if(hier)$('gamma').value='.70';
if(inv){for(let id of ['maxBias','maxSE','minCong','minCov','maxCov','focus','ciLevel','nearZero','maxAbsBias'])$(id).closest('label').hidden=true;$('criteriaHint').textContent='Conditional power or Type I error of the robust test; classification requires convergence, admissible solutions, and an available test.';$('resultHint').textContent='Total N. Rejection rate conditional on valid tests; overall rejection uses all attempts. ΔCFI and ΔRMSEA = constrained minus unconstrained.';$('resultsTable').querySelector('thead').innerHTML='<tr><th>Total N</th><th>R</th><th>Conv. %</th><th>Valid %</th><th>Rejection %</th><th>Overall %</th><th>MCSE (pp)</th><th>ΔCFI</th><th>ΔRMSEA</th><th>Criteria</th></tr>'}
if(hier){$('criteriaHint').textContent='Primary and nonzero modes include all second-order loadings. Custom mode uses only checked targets; congruence is based on first-order loadings. Fixed anchor cross-loadings are excluded from the targets.';}

const nativeSelected=()=>val('type')==='ordinal'&&$('ordinalEngine')?.value==='bifactory'
function enginePath(native){return native?'./R/native-ordinal.R?v=0120en':'./R/engine.R?v=0120en'}
let loadedNative=false
function engineControls(){
 if(!$('ordinalField'))return
 $('ordinalField').hidden=val('type')!=='ordinal'
 $('starts').closest('label').hidden=nativeSelected()&&mode==='esem'
 explainLimits()
}
$('ordinalEngine')?.addEventListener('change',engineControls)
$('fillItems').onclick=()=>{
 if(!val('itemProbs').trim()||confirm('Replace all item proportions?')){
   $('itemProbs').value=L.map(()=>val('probs')).join('\n')
   $('itemProbs').dispatchEvent(new Event('input',{bubbles:true}))
 }
}
function practical(){return $('practical').checked}
function planConfig(){
 const planning=practical()?'practical':'inferential'
 if(inv||!practical())return {planning}
 const o={planning}
 for(const id of ['minRecovery','maxMAE','floorLoad']){
  if(!$(id).checkValidity()||!val(id))throw Error('Invalid recovery criterion.')
  o[id]=num(id)
 }
 if(o.floorLoad<num('nearZero'))throw Error('Minimum loading must reach the near-zero threshold.')
 return o
}
function showPlan(reset=false){
 const p=practical()
 if(p&&!inv)for(const id of ['minPower','maxBias','maxSE','minCong','minCov','maxCov']){
  if(!$(id).checkValidity()||!val(id))$(id).value=$(id).defaultValue
 }
 if(reset)$('reps').value=p?500:(inv?100:1000)
 $('planHelp').textContent=inv?(p?'Use observed rejection rates. Check Type I error under zero effect and power under a violation in separate runs.':'Require the Wilson bounds to pass as well as the observed rejection rates.'):(p?'Recover all selected loadings together and check their average absolute error. Uncertainty is reported separately.':'Require power, bias, coverage, congruence and Monte Carlo precision to pass together.')
 if(!inv){
  for(const id of ['minPower','maxBias','maxSE','minCong','minCov','maxCov'])$(id).closest('label').hidden=p
  for(const id of ['minRecovery','maxMAE','floorLoad'])$(id).closest('label').hidden=!p
  $('criteriaHint').hidden=p;$('precisionHint').hidden=p
  $('practicalHint').hidden=!p
 }
 workload()
}
for(const id of ['practical','inferential'])$(id).onchange=()=>{showPlan(true);render()}
function planTable(rows){
 const p=session?session.c.planning==='practical':practical()
 $('planStatus').textContent=(session&&session.c.reps<100?'Short pilot · verify with more attempts. ':'')+(p?'Practical Recovery · point estimates':'Inferential Accuracy · precision checks')+((session?.c.type||val('type'))==='ordinal'?' · Experimental ordinal candidate. Verify rotation, admissibility and uncertainty independently.':'')
 $('joint').hidden=!p||inv
 if(!p||inv){$('joint').replaceChildren();return}
 $('joint').innerHTML='<table><thead><tr><th>N</th><th>Confirmed / R %</th><th>Recovered / valid</th><th>Joint %</th><th>95% Wilson %</th><th>All attempts %</th><th>MAE</th><th>Decision</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+[r.n,fmt(r.confirmedPct),r.recovered+' / '+r.assessed,fmt(r.recovery),r.recoveryCI.map(v=>fmt(v)).join(' – '),fmt(r.overallRecovery),fmt(r.mae,4),r.status].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
function ordinalSettings(){
 const extra={seedScheme:'spread1',...planConfig()}
 if(val('type')!=='ordinal')return extra
 if($('pairDiagnostics').checked)extra.pairDiagnostics=true
 if(val('itemProbs').trim()){
  const rows=val('itemProbs').trim().split(/\r?\n/).map(x=>x.split(',').map(Number))
  if(rows.length!==L.length)throw Error('Expected '+L.length+' probability rows in item order.')
  rows.forEach((a,i)=>{
   if(a.length<(inv?3:2)||a.length>7||a.some(x=>!Number.isFinite(x)||x<=0)||Math.abs(a.reduce((x,y)=>x+y,0)-1)>1e-8)throw Error('Check probabilities for x'+(i+1))
  })
  extra.itemProbs=rows
 }
 return extra
}
function dependencies(){$('ordinalOptions').hidden=val('type')!=='ordinal';const b=val('modelType')==='besem',o=val('type')==='ordinal';$('gfield').hidden=!b;$('rhofield').hidden=b||hier;$('starts').closest('label').hidden=hier||inv;$('probfield').hidden=!o;let e=val('estimator'),r=val('rotation');opts('estimator',o?[['WLSMV','WLSMV']]:[['MLR','MLR · robust'],['ML','ML · maximum likelihood']]);if([...$('estimator').options].some(x=>x.value===e))$('estimator').value=e;opts('rotation',hier?[['anchored','EWC anchors (no rotation)']]:inv?[['target','Multigroup target']]:b?[['targetT','Orthogonal target']]:[['geomin','Oblique geomin'],['target','Oblique target'],['oblimin','Oblimin']]);if([...$('rotation').options].some(x=>x.value===r))$('rotation').value=r;engineControls()}
function matrixNames(){return [...(val('modelType')==='besem'?['G']:[]),...Array.from({length:num('k')},(_,i)=>'F'+(i+1))]}
function targetLabel(c,j){
 const q=c.L[0].length,b=c.model==='besem',m=c.L.length*q
 return j>=m?'F'+(j-m+1)+' → H':'x'+(1+Math.floor(j/q))+' → '+(b&&j%q===0?'G':'F'+(j%q+1-Number(b)))
}
function availableTargets(c){
 const q=c.L[0].length,a=[]
 c.L.forEach((row,i)=>row.forEach((_,j)=>{
  if(c.model!=='second'||c.primary.indexOf(c.primary[i])!==i||j===c.primary[i]-1)a.push(i*q+j)
 }))
 if(c.model==='second')for(let j=0;j<c.k;j++)a.push(c.L.length*q+j)
 return a
}
function selectedIndices(){return Array.from(document.querySelectorAll('#targetGrid input:checked'),e=>Number(e.value))}
function drawTargets(selection=[]){
 if(inv)return
 const box=$('targetGrid')
 box.hidden=val('focus')!=='custom'
 box.replaceChildren()
 if(box.hidden)return
 const c={L,primary,model:mode,k:num('k')},allowed=availableTargets(c)
 if(!Array.isArray(selection)||selection.some((j,i)=>!allowed.includes(j)||(i&&j<=selection[i-1])))throw Error('Invalid target selection.')
 for(const j of allowed){
  const label=document.createElement('label'),input=document.createElement('input')
  input.type='checkbox';input.value=j;input.checked=selection.includes(j)
  input.style.width='auto';label.style.display='inline-block';label.style.marginRight='1em'
  label.append(input,' '+targetLabel(c,j));box.append(label)
 }
}
function readSelection(){
 const a=selectedIndices()
 if(inv||!a.length)throw Error('Select at least one target loading before running.')
 return a
}
function coverageFloor(lo,hi){
 if(!(lo>=0&&lo<hi&&hi<=100))return null
 for(let n=1;n<=5000;n++){
  let a=0,b=n+1
  while(a<b){const k=Math.floor((a+b)/2);if(wilson(k,n)[0]>=lo)b=k;else a=k+1}
  if(a<=n&&wilson(a,n)[1]<=hi)return n
 }
 return Infinity
}
function precisionHint(){
 if(inv)return
 const n=coverageFloor(num('minCov'),num('maxCov')),r=num('reps')
 $('precisionHint').textContent=!n?'Check the coverage limits.':(r<n?'Pilot only · no coverage count can pass the Wilson screen with this replication budget. ':'')+(Number.isFinite(n)?'Coverage requires at least '+n+' usable replications per target for any chance of passing. This is a mathematical minimum, not a precision recommendation.':'No feasible count within 5,000 replications.')+' Plan for losses and check Monte Carlo uncertainty.'
}
$('focus').addEventListener('change',()=>drawTargets())
for(const id of ['reps','minCov','maxCov'])for(const event of ['input','change'])$(id).addEventListener(event,precisionHint)
function generate(){let k=num('k'),p=num('items'),b=val('modelType')==='besem';if(!Number.isInteger(p)||p<3||p>10){alert('Use 3–10 items per factor.');return}primary=Array.from({length:k*p},(_,i)=>Math.floor(i/p)+1);L=primary.map((a,i)=>[...(b?[Number((num('general')*(0.8+0.4*(i%p)/(p-1))).toFixed(4))]:[]),...Array.from({length:k},(_,i)=>i+1===a?num('primary'):num('cross'))]);if(hier){let g;try{g=gammaValues()}catch(e){alert(e.message);return}for(let j=1;j<=k;j++){let i=primary.indexOf(j);L[i]=L[i].map((x,h)=>h===j-1?Math.abs(x):0)}Phi=g.map((x,i)=>g.map((y,j)=>i===j?1:x*y));renderMatrices();drawTargets();return}Phi=Array.from({length:k+Number(b)},(_,i)=>Array.from({length:k+Number(b)},(_,j)=>i===j?1:b?0:num('rho')));renderMatrices();drawTargets();}
function renderMatrices(){let names=matrixNames(),b=val('modelType')==='besem';$('loadings').innerHTML=`<table><thead><tr><th>Item</th><th>Domain</th>${names.map(n=>`<th>${n}</th>`).join('')}<th>θ</th></tr></thead><tbody>${L.map((row,i)=>`<tr><td>x${i+1}</td><td><select aria-label="Domain x${i+1}" data-domain="${i}">${Array.from({length:num('k')},(_,j)=>`<option value="${j+1}" ${primary[i]===j+1?'selected':''}>F${j+1}</option>`).join('')}</select></td>${row.map((v,j)=>`<td><input aria-label="Loading x${i+1} ${names[j]}" class="${j===primary[i]-1+Number(b)?'mainload':''}" type="number" step=".01" data-l="${i},${j}" value="${v}"></td>`).join('')}<td id="theta${i}">—</td></tr>`).join('')}</tbody></table>`;$('correlations').innerHTML=`<table><thead><tr><th>Φ</th>${names.map(n=>`<th>${n}</th>`).join('')}</tr></thead><tbody>${Phi.map((r,i)=>`<tr><td>${names[i]}</td>${r.map((v,j)=>`<td><input aria-label="Correlation ${names[i]} ${names[j]}" type="number" step=".01" data-phi="${i},${j}" value="${v}" ${i===j||b||hier?'disabled':''}></td>`).join('')}</tr>`).join('')}</tbody></table>`;matrixCheck();}
function cholesky(a){let n=a.length,c=a.map(r=>r.map(()=>0));for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let t=a[i][j];for(let k=0;k<j;k++)t-=c[i][k]*c[j][k];if(i===j){if(t<=1e-8||!Number.isFinite(t))throw Error('Φ is not positive definite.');c[i][j]=Math.sqrt(t)}else c[i][j]=t/c[j][j]}return c}
function rankCheck(a,tol=1e-8){const p=a.length,q=a[0]?.length||0;if(!q||p<q)throw Error('Invalid Lambda dimensions.');const cols=Array.from({length:q},(_,j)=>a.map(r=>r[j])),norm=v=>Math.hypot(...v),scale=Math.max(...cols.map(norm));let basis=[];for(const col of cols){let v=[...col];for(let pass=0;pass<2;pass++)for(const u of basis){let dot=v.reduce((t,x,i)=>t+x*u[i],0);v=v.map((x,i)=>x-dot*u[i]);}let n=norm(v);if(!Number.isFinite(n)||n<=scale*tol)throw Error('Lambda is rank deficient or numerically ill-conditioned.');basis.push(v.map(x=>x/n));}return true}
function matrixCheck(){try{if(L.some(r=>r.some(x=>!Number.isFinite(x)))||Phi.some(r=>r.some(x=>!Number.isFinite(x))))throw Error('Fill in all cells.');if(Phi.some((r,i)=>r.some((x,j)=>Math.abs(x-Phi[j][i])>1e-8||(i===j&&Math.abs(x-1)>1e-8)||(val('modelType')==='besem'&&i!==j&&Math.abs(x)>1e-8))))throw Error('Φ must be symmetric with unit diagonal; B-ESEM requires orthogonality.');if(L.length!==primary.length||L.some(r=>r.length!==Phi.length))throw Error("Matrix dimensions do not match.");rankCheck(L);cholesky(Phi);let invalid=false;L.forEach((r,i)=>{let t=1-r.reduce((s,x,j)=>s+r.reduce((a,y,k)=>a+x*y*Phi[j][k],0),0);$('theta'+i).textContent=t.toFixed(3);if(t<=1e-6)invalid=true});if(invalid)throw Error('Some residual variances are nonpositive.');if(Array.from({length:num('k')},(_,j)=>primary.filter(x=>x===j+1).length).some(n=>n<3))throw Error('Each domain must have at least 3 items.');$('matrixStatus').textContent='Preliminary checks passed · R will verify singular values and conditioning';$('matrixStatus').className='inline-status';return true}catch(e){$('matrixStatus').textContent=e.message;$('matrixStatus').className='inline-status error';return false}}
function config(){if(!matrixCheck())throw Error('Correct the matrices.');let sizes=[...new Set(val('sizes').split(',').map(x=>Number(x.trim())))].sort((a,b)=>a-b);if(sizes.length>25||sizes.some(n=>!Number.isInteger(n)||n<20||n>10000))throw Error('Use up to 25 integer sample sizes between 20 and 10,000.');let probs=val('probs').split(',').map(Number);if(val('type')==='ordinal'&&(probs.length<2||probs.length>7||probs.some(p=>!Number.isFinite(p)||p<=0)||Math.abs(probs.reduce((a,b)=>a+b,0)-1)>1e-8))throw Error('Proportions must be positive, sum to 1, and specify 2–7 categories.');for(let id of ['reps','seed','starts','batch','minConv','minValid','minPower','maxBias','maxSE','minCong','minCov','maxCov','alpha','ciLevel','nearZero','maxAbsBias'])if(!$(id).checkValidity()||val(id)==='')throw Error('Invalid parameter: '+id);if(!practical()&&!inv&&(num('ciLevel')<num('minCov')||num('ciLevel')>num('maxCov')))throw Error('Coverage bounds must bracket the confidence level.');if(!practical()&&!inv&&num('minCov')>num('maxCov'))throw Error('Coverage bounds are reversed.');let k=num('k'),q=L[0].length,p=L.length;if(((p-q)**2-p-q)/2<=0)throw Error('Model has insufficient degrees of freedom.');let extra={};if(inv){if(val('type')==='ordinal'&&probs.length<3)throw Error('Ordinal invariance requires three or more response categories.');for(let id of ['ratio','violItem','effect','maxType1'])if(!$(id).checkValidity()||val(id)==='')throw Error('Invalid parameter: '+id);if(num('violItem')>p||!Number.isInteger(num('violItem')))throw Error('Invalid violation item.');if(sizes.some(n=>Math.round(n*num('ratio'))<20||n-Math.round(n*num('ratio'))<20))throw Error('Each group requires at least 20 observations.');if(val('type')==='ordinal'&&val('level')==='strict'&&num('effect')!==0)throw Error('Ordinal strict violation is unavailable.');extra={ratio:num('ratio'),level:val('level'),violItem:num('violItem'),effect:num('effect'),maxType1:num('maxType1')};}if(hier){let g=gammaValues();if(Phi.some((r,i)=>r.some((v,j)=>Math.abs(v-(i===j?1:g[i]*g[j]))>1e-8)))throw Error('Regenerate the matrices after changing γ.');for(let j=1;j<=k;j++){let r=L[primary.indexOf(j)];if(r[j-1]<=0||r.some((v,i)=>i!==j-1&&Math.abs(v)>1e-10))throw Error('Anchors must have positive primary loadings and zero cross-loadings.');}extra={gamma:g};}return {...extra,model:val('modelType'),k,L:structuredClone(L),Phi:structuredClone(Phi),primary:[...primary],type:val('type'),...(nativeSelected()?{ordinalEngine:'bifactory'}:{}),estimator:val('estimator'),rotation:val('rotation'),dist:val('dist'),probs,sizes,reps:num('reps'),seed:num('seed'),starts:num('starts'),batch:num('batch'),...ordinalSettings(),focus:val('focus'),...(val('focus')==='custom'?{selected:readSelection()}:{}),criteria:Object.fromEntries(['minConv','minValid','minPower','maxBias','maxSE','minCong','minCov','maxCov','alpha','ciLevel','nearZero','maxAbsBias'].map(id=>[id,num(id)]))}}
function applyConfig(c){if(!c||c.model!==mode||!Number.isInteger(c.k)||c.k<(hier?3:2)||c.k>6||!Array.isArray(c.L)||c.L.length<6||c.L.length>60||!Array.isArray(c.Phi)||!Array.isArray(c.primary))throw Error("Invalid configuration structure");let q=c.k+Number(c.model==="besem");if(c.L.some(r=>!Array.isArray(r)||r.length!==q||r.some(x=>typeof x!=="number"||!Number.isFinite(x)))||c.Phi.length!==q||c.Phi.some(r=>!Array.isArray(r)||r.length!==q||r.some(x=>typeof x!=="number"||!Number.isFinite(x)))||c.primary.length!==c.L.length||c.primary.some(x=>!Number.isInteger(x)||x<1||x>c.k))throw Error("Invalid matrices");if(inv)for(let id of ['ratio','level','violItem','effect','maxType1'])$(id).value=c[id];if(hier)$('gamma').value=c.gamma.join(', ');$('modelType').value=c.model;$('k').value=String(c.k);if(c.ordinalEngine!==undefined&&(c.ordinalEngine!=='bifactory'||c.type!=='ordinal'||!$('ordinalEngine')))throw Error('Unsupported ordinal engine');if($('ordinalEngine'))$('ordinalEngine').value=c.ordinalEngine||'lavaan';$('type').value=c.type;dependencies();$('estimator').value=c.estimator;$('rotation').value=c.rotation;$('dist').value=c.dist;$('probs').value=c.probs.join(', ');
if(c.seedScheme!==undefined&&c.seedScheme!=='spread1')throw Error('Unsupported seed schedule')
$('practical').checked=c.planning==='practical'
$('inferential').checked=!practical()
if(!inv)for(const id of ['minRecovery','maxMAE','floorLoad'])$(id).value=c[id]??$(id).defaultValue
showPlan()
$('pairDiagnostics').checked=!!c.pairDiagnostics
$('itemProbs').value=(c.itemProbs||[]).map(a=>a.join(', ')).join('\n')
$('sizes').value=c.sizes.join(', ');for(let id of ['reps','seed','starts','batch','focus'])$(id).value=c[id];for(let [id,v] of Object.entries(c.criteria))if(["minConv","minValid","minPower","maxBias","maxSE","minCong","minCov","maxCov","alpha","ciLevel","nearZero","maxAbsBias"].includes(id))$(id).value=v;L=structuredClone(c.L);Phi=structuredClone(c.Phi);primary=[...c.primary];$('items').value=Math.round(L.length/c.k);renderMatrices();drawTargets(c.focus==='custom'?c.selected:[]);workload();config()}
function workload(){precisionHint();let ns=val('sizes').split(',').filter(x=>x.trim()).length;$('workload').textContent=(ns*num('reps')).toLocaleString('en-US')+(inv?' multigroup replications (4 levels per replication)':' planned model fits')}
function log(m){$('log').textContent=(new Date().toLocaleTimeString('en-US')+' · '+m+'\n'+$('log').textContent).slice(0,12000)}
async function hashText(t){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')}
import {setup,job,announce} from './sessions.js?v=0120en'
let active=null
function release(){
 const w=runtime
 runtime=null
 $('runtime').textContent='R released · reloads on next use'
 if(w)try{Promise.resolve(w.close()).catch(()=>log('Close failed. Reload this tab.'))}catch{log('Close failed. Reload this tab.')}
}
setup()
$('resetR').onclick=()=>{if(!busy){release();log('R engine reset. Saved results retained.')}}
$('stopRun').onclick=()=>{
 if(!active||active.stopped||!confirm('Stop now? The unfinished batch will be discarded. Completed batches are retained.'))return
 active.stop();$('stopRun').disabled=true
}
async function init(token){const native=nativeSelected();
  if(runtime){let selected=val('webrVersion').trim(),release=selected==='latest'?'latest':selected.startsWith('v')?selected:'v'+selected,repo=val('repo').trim()||'default repository';if(environmentConfig?.release===release&&environmentConfig?.repo===repo&&loadedNative===native)return runtime;let old=runtime;runtime=null;try{await old.close()}catch{}}
  $('runtime').textContent='Loading R/WebAssembly environment…';let w;
  const report=async()=>w.evalRString('paste(R.version.string, R.version$platform, paste(vapply(c("bifactory","lavaan","jsonlite"), function(p) paste0(p, "=", if(requireNamespace(p,quietly=TRUE)) as.character(packageVersion(p)) else "unavailable"), character(1)),collapse=" | "), sep=" | ")');
  try{
    const version=val('webrVersion').trim(), repo=val('repo').trim();
    if(!/^(latest|v?[0-9]+\.[0-9]+\.[0-9]+)$/.test(version))throw Error('Enter latest or a specific webR release (e.g., v0.4.2).');
    if(version!=='latest'&&!repo)throw Error('A pinned runtime requires an explicit compatible package snapshot URL.');
    const release=version==='latest'?'latest':version.startsWith('v')?version:'v'+version;
    const base='https://webr.r-wasm.org/'+release+'/';
    environmentConfig={release,repo:repo||'default repository',mode:release==='latest'?'compatibility':'user-selected snapshot (not validated)'};
    const mod=await import(base+'webr.mjs');
    token?.check();w=new mod.WebR(mod.ChannelType?.PostMessage!==undefined?{channelType:mod.ChannelType.PostMessage,baseUrl:base}:{baseUrl:base});if(token)token.loading=w;await w.init();token?.check();
    $('runtime').textContent='Checking and installing binary packages…';
    token?.check();log('Before installation: '+await report());
    const missing=async p=>!(await w.evalRString(`if(requireNamespace(${JSON.stringify(p)},quietly=TRUE)) 'yes' else 'no'`)==='yes');
    for(const p of (mode==='second'?['jsonlite','lavaan']:['jsonlite','lavaan','bifactory'])){if(await missing(p)){token?.check();log('Installing '+p+' · '+(repo||'default webR repository'));try{await w.installPackages([p],repo?{repos:release==='latest'?[repo,'https://repo.r-wasm.org/']:[repo]}:{});}catch(e){log('Installation of '+p+': '+e.message)}}}
    token?.check();log('After installation: '+await report());
    const response=await fetch(new URL(enginePath(native),import.meta.url),{cache:'no-cache'});if(!response.ok)throw Error('Could not load R/engine.R: HTTP '+response.status);
    const src=await response.text();token?.check();loadedNative=native;engineSource=src;if(/^\s*</.test(engineSource))throw Error('Invalid engine response');const digest=await hashText(engineSource);token?.check();engineHash=digest;await w.evalRVoid(engineSource);token?.check();const info=(await w.evalRString('package_versions()'))+' | webR='+release+' | repo='+environmentConfig.repo+' | SHA256='+engineHash;token?.check();packageInfo=info;runtime=w;log(packageInfo);for(const line of (await w.evalRString('capability_report()')).split('\n'))log(line);token?.check();$('runtime').textContent='R loaded · check model compatibility';return w;
  }catch(e){if(token?.stopped)throw e;runtime=null;if(w){try{log('Final diagnostics: '+await report())}catch{}try{await w.close()}catch{}}$('runtime').textContent='Engine unavailable: '+e.message;log(e.message);log('Initialization failed. A webR binary repository with compatible packages is required; standard CRAN is insufficient.');throw e}
}
async function checkMode(w,c){try{await w.evalRString(`check_packages(${JSON.stringify(c.model)},${JSON.stringify(c.type)},${JSON.stringify(c.rotation)})`);$('runtime').textContent='Compatible API for '+c.model+' / '+c.type+' · statistical validation pending';log('Compatible API: '+c.model+' / '+c.type+' / '+c.rotation);}catch(e){$('runtime').textContent='Model type unavailable: '+e.message;log('Compatibility: '+e.message);throw e}}
function fresh(c,ref=null){return {version:2,c,reference:ref,target:[],rows:c.sizes.map(n=>({n,done:0,conv:0,known:0,valid:0,congSum:0,congN:0,fitSum:[0,0,0,0],fitN:[0,0,0,0],reject:0,tests:0,cells:[],errors:{}})),elapsed:0}}
function setReference(s,ref){if(!ref||!Array.isArray(ref.truth)||ref.truth.length!==s.c.L.flat().length+(s.c.gamma||[]).length||!ref.truth.every(finite))throw Error('Invalid population reference');s.reference=ref;let q=s.c.L[0].length;s.target=[];if(!inv){s.c.L.forEach((r,i)=>r.forEach((x,j)=>{if(hier&&s.c.primary.indexOf(s.c.primary[i])===i&&j!==s.c.primary[i]-1)return;if(s.c.focus==='nonzero'?Math.abs(x)>1e-10:j===s.c.primary[i]-1+Number(s.c.model==='besem')||s.c.model==='besem'&&j===0)s.target.push(i*q+j)}));if(hier)for(let j=0;j<s.c.k;j++)s.target.push(s.c.L.length*q+j);if(s.c.focus==='custom')s.target=[...s.c.selected];if(!s.target.length)throw Error('No target loadings.');}for(let r of s.rows)r.cells=s.target.map(()=>({n:0,sum:0,sq:0,seN:0,seSum:0,seEst:0,seSq:0,pow:0,cov:0}));}
// Acklam normal quantile approximation.
function qnorm(p){const a=[-39.6968302866538,220.946098424521,-275.928510446969,138.357751867269,-30.6647980661472,2.50662827745924],b=[-54.4760987982241,161.585836858041,-155.698979859887,66.8013118877197,-13.2806815528857],c=[-.00778489400243029,-.322396458041136,-2.40075827716184,-2.54973253934373,4.37466414146497,2.93816398269878],d=[.00778469570904146,.32246712907004,2.445134137143,3.75440866190742];const poly=(v,x)=>v.reduce((s,y)=>s*x+y,0);if(p<.02425){let q=Math.sqrt(-2*Math.log(p));return poly(c,q)/(poly(d,q)*q+1)}if(p>1-.02425)return -qnorm(1-p);let q=p-.5,r=q*q;return poly(a,r)*q/(poly(b,r)*r+1)}
const finite=x=>typeof x==='number'&&Number.isFinite(x),array=x=>Array.isArray(x)?x:[x];
function record(row,x,s){row.done++;scoreRecovery(row,x,s);
if(x.ordinal){
 const a=row.ordinal??={rare:0,empty:0,inferred:0,zeroCells:0,cells:0,failures:{},recovery:{}}
 const o=x.ordinal
 if(o.rare)a.rare++
 if(o.empty?.length)a.empty++
 if(x.convergence==='inferred')a.inferred++
 if(!x.valid)a.failures[x.failure]=(a.failures[x.failure]||0)+1
 a.zeroCells+=o.zeroCells||0;a.cells+=o.cells||0
 for(const key of ['minCount','minEigen','weightRcond','maxAbsPoly'])if(finite(o[key]))a[key]=(key==='maxAbsPoly'?Math.max:Math.min)(a[key]??o[key],o[key])
 if(x.valid){
  function add(name,e,t,se){
   if(!finite(e)||!finite(t))return
   const v=a.recovery[name]??={truth:t,n:0,error:0,squared:0,seN:0,covered:0}
   v.n++;v.error+=e-t;v.squared+=(e-t)**2
   if(finite(se)&&se>0){v.seN++;v.covered+=Number(Math.abs(e-t)<=qnorm(.5+s.c.criteria.ciLevel/200)*se)}
  }
  let h=0
  if(o.threshold)s.c.L.forEach((_,i)=>{
   const probs=s.c.itemProbs?.[i]||s.c.probs
   for(let j=1;j<probs.length;j++,h++)add('x'+(i+1)+'|t'+j,o.threshold[h],s.reference.cuts[h],o.thresholdSE?.[h])
  })
  if(s.c.model==='esem'&&x.phi&&s.reference.phi)x.phi.forEach((r,i)=>r.slice(0,i).forEach((v,j)=>add('F'+(i+1)+'~~F'+(j+1),v,s.reference.phi[i][j])))
 }
}
if(typeof x.conv==='boolean'){row.known++;if(x.conv)row.conv++}if(x.warnings)for(const w of array(x.warnings)){let msg='Warning: '+String(w).slice(0,180);if(Object.keys(row.errors).length<20||msg in row.errors)row.errors[msg]=(row.errors[msg]||0)+1;}if(x.message){let m=String(x.message).slice(0,200);if(Object.keys(row.errors).length<20||m in row.errors)row.errors[m]=(row.errors[m]||0)+1;if(row.done<=3)log('N='+row.n+' · '+m)}if(!x.valid)return;row.valid++;if(finite(x.congruence)){row.congSum+=x.congruence;row.congN++}array(x.fit).forEach((v,i)=>{if(i<4&&finite(v)){row.fitSum[i]+=v;row.fitN[i]++}});if(inv){if(finite(x.pvalue)){row.tests++;if(x.pvalue<s.c.criteria.alpha)row.reject++}return}let truth=s.reference.truth,z=qnorm(1-s.c.criteria.alpha/2),zc=qnorm(1-(1-s.c.criteria.ciLevel/100)/2);s.target.forEach((j,i)=>{let t=row.cells[i],e=x.est[j],se=x.se[j];if(!finite(e))return;t.n++;t.sum+=e;t.sq+=e*e;if(finite(se)&&se>0){t.seN++;t.seSum+=se;t.seEst+=e;t.seSq+=e*e;t.pow+=Math.abs(e/se)>=z?1:0;t.cov+=Math.abs(e-truth[j])<=zc*se?1:0}})}
// Wilson intervals avoid zero uncertainty at proportions of 0 or 1. They are
// marginal Monte Carlo intervals, not simultaneous guarantees over all targets.
function wilson(k,n){if(!n)return [null,null];let z=1.95996398454,p=k/n,d=1+z*z/n,m=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [100*Math.max(0,m-h),100*Math.min(1,m+h)]}
function mcse(k,n){return n?100*Math.sqrt((k/n)*(1-k/n)/n):null}
function scoreRecovery(r,x,s){
 const c=s.c
 if(inv||c.planning!=='practical'||!x.valid)return
 let sum=0,pass=true
 for(const [i,j] of s.target.entries()){
  const t=s.reference.truth[j],v=x.est?.[j]
  if(!finite(v))return
  const e=Math.abs(v-t)
  sum+=e
  const ok=Math.abs(t)<c.criteria.nearZero?e<=c.criteria.maxAbsBias:
   Math.abs(t)<c.floorLoad?e<=c.maxMAE:Math.sign(t)*v>=c.floorLoad
  if(!ok){pass=false;r.cells[i].miss=(r.cells[i].miss||0)+1}
 }
 r.assessed=(r.assessed||0)+1
 r.recovered=(r.recovered||0)+Number(pass)
 r.errorSum=(r.errorSum||0)+sum/s.target.length
}
function summary(r,s){
 const a=inference(r,s),c=s.c
 if(c.planning!=='practical')return a
 const issues=[],k=c.criteria
 function check(criterion,value,low,high=100){
  if(!finite(value)||value<low||value>high)issues.push({target:'Model',criterion,value,limit:[low,high],state:finite(value)?'Does not meet':'Unavailable'})
 }
 a.confirmedPct=r.known?100*r.conv/r.done:null
 check(r.done&&!r.known?'No confirmed optimizer status. For native ordinal Bifactor, try Direct lavaan.':'Confirmed convergence / attempts (%)',a.confirmedPct,k.minConv)
 check('Valid solutions (%)',a.valid,k.minValid)
 if(inv){
  check('Usable tests',r.tests,r.valid,r.valid)
  if(c.effect===0)check('Type I error (%)',a.power,0,c.maxType1)
  else check('Conditional power (%)',a.power,k.minPower)
 }else{
  const n=r.assessed||0,h=r.recovered||0
  a.assessed=n;a.recovered=h
  a.recovery=n?100*h/n:null
  a.overallRecovery=r.done?100*h/r.done:null
  a.mae=n?r.errorSum/n:null
  a.recoveryCI=wilson(h,n);a.overallCI=wilson(h,r.done)
  a.misses=r.cells.map((v,i)=>({target:targetLabel(c,s.target[i]),count:v.miss||0})).sort((x,y)=>y.count-x.count)
  check('Complete target sets',n,r.valid,r.valid)
  check('Joint recovery (%)',a.recovery,c.minRecovery)
  check('Mean absolute error',a.mae,0,c.maxMAE)
 }
 if(!s.reference?.eligible)issues.push({target:'Model',criterion:'Missing or archived reference',state:'Unavailable'})
 if(r.done<c.reps)issues.unshift({target:'Model',criterion:'Completed attempts',state:'Partial',value:r.done,limit:[c.reps,c.reps]})
 a.status=r.done<c.reps?'Partial':issues.some(i=>i.state==='Unavailable'||i.criterion==='Complete target sets'||i.criterion==='Usable tests')?'Unavailable':issues.length?'Does not meet':'Meets'
 return {...a,issues}
}
function inference(r,s){let c=s.c.criteria,conv=r.done&&r.known===r.done?100*r.conv/r.done:null,valid=r.done?100*r.valid/r.done:null,fit=r.fitSum.map((v,i)=>r.fitN[i]?v/r.fitN[i]:null),convCI=conv===null?[null,null]:wilson(r.conv,r.done),validCI=wilson(r.valid,r.done),base={n:r.n,done:r.done,conv,valid,fit,convCI,validCI};let screen=()=>convCI[0]>=c.minConv&&validCI[0]>=c.minValid;
if(inv){let power=r.tests?100*r.reject/r.tests:null,powerCI=wilson(r.reject,r.tests);return {...base,power,global:r.done?100*r.reject/r.done:null,mc:mcse(r.reject,r.tests),powerCI,status:r.done<s.c.reps?'Partial':!s.reference?.eligible||!finite(conv)||!finite(power)||r.tests!==r.valid?'Unavailable':conv>=c.minConv&&valid>=c.minValid&&(s.c.effect===0?power<=s.c.maxType1:power>=c.minPower)?(screen()&&(s.c.effect===0?powerCI[1]<=s.c.maxType1:powerCI[0]>=c.minPower)?'Meets':'MC uncertain'):'Does not meet'}}
let truth=s.reference?.truth||[],cells=r.cells,all=(arr,fn)=>arr.length&&arr.every(finite)?fn(...arr):null,rel=[],abs=[],rmse=[],pows=[],cover=[],seBias=[],pCI=[],cCI=[],mc=[],biasUpper=[],biasMC=[];
cells.forEach((v,i)=>{let t=truth[s.target[i]],diff=v.n?v.sum/v.n-t:NaN,sd=v.n>1?Math.sqrt(Math.max(0,(v.sq-v.sum*v.sum/v.n)/(v.n-1))):NaN,err=sd/Math.sqrt(v.n);abs.push(finite(diff)?Math.abs(diff):null);rmse.push(v.n?Math.sqrt(Math.max(0,v.sq/v.n-2*t*v.sum/v.n+t*t)):null);if(Math.abs(t)>=c.nearZero){rel.push(finite(diff)?100*Math.abs(diff)/Math.abs(t):null);biasUpper.push(finite(err)?(Math.abs(diff)+1.96*err)*100/Math.abs(t)<=c.maxBias:false);pows.push(v.seN?100*v.pow/v.seN:null);pCI.push(wilson(v.pow,v.seN));mc.push(mcse(v.pow,v.seN));}else biasUpper.push(finite(err)?Math.abs(diff)+1.96*err<=c.maxAbsBias:false);biasMC.push(finite(err)?err:null);let sdSE=v.seN>1?Math.sqrt(Math.max(0,(v.seSq-v.seEst*v.seEst/v.seN)/(v.seN-1))):0;seBias.push(sdSE>0?100*Math.abs(v.seSum/v.seN-sdSE)/sdSE:null);cover.push(v.seN?100*v.cov/v.seN:null);cCI.push(wilson(v.cov,v.seN));});
let stats={...base,global:r.done?all(cells.flatMap((v,i)=>Math.abs(truth[s.target[i]])>=c.nearZero?[100*v.pow/r.done]:[]),Math.min):null,power:all(pows,Math.min),bias:rel.length?all(rel,Math.max):null,absBias:all(abs,Math.max),rmse:all(rmse,Math.max),biasMC:all(biasMC,Math.max),seBias:all(seBias,Math.max),covMin:all(cover,Math.min),covMax:all(cover,Math.max),cong:r.congN?r.congSum/r.congN:null,mc:all(mc,Math.max),powerCI:[all(pCI.map(x=>x[0]),Math.min),all(pCI.map(x=>x[1]),Math.min)],coverageCI:[all(cCI.map(x=>x[0]),Math.min),all(cCI.map(x=>x[1]),Math.max)]};let nearOK=cells.every((v,i)=>Math.abs(truth[s.target[i]])>=c.nearZero||(finite(abs[i])&&abs[i]<=c.maxAbsBias));let metrics=[stats.conv,stats.valid,stats.power,stats.seBias,stats.covMin,stats.covMax,stats.cong];stats.status=r.done<s.c.reps?'Partial':!s.reference?.eligible||!metrics.every(finite)||!cells.every(x=>x.seN===r.valid)||r.congN!==r.valid?'Unavailable':conv>=c.minConv&&valid>=c.minValid&&stats.power>=c.minPower&&(!rel.length||stats.bias<=c.maxBias)&&nearOK&&stats.seBias<=c.maxSE&&stats.covMin>=c.minCov&&stats.covMax<=c.maxCov&&stats.cong>=c.minCong?(screen()&&stats.powerCI[0]>=c.minPower&&stats.coverageCI[0]>=c.minCov&&stats.coverageCI[1]<=c.maxCov&&biasUpper.every(Boolean)?'Meets':'MC uncertain'):'Does not meet';return stats}
const fmt=(n,d=1)=>finite(n)?n.toFixed(Math.max(d,num('digits'))):'—';
function decisionSummary(r,s){
 const a=summary(r,s),c=s.c.criteria,issues=[]
 if(s.c.planning==='practical')return a
 const add=(target,criterion,state,value=null,limit=null,interval=null)=>issues.push({target,criterion,state,value,limit,interval})
 const test=(target,name,x,lo,hi,ci=null)=>{
  const limit=[lo,hi]
  if(!finite(x))add(target,name,'Unavailable',null,limit)
  else if(x<lo||x>hi)add(target,name,'Does not meet',x,limit,ci)
  else if(ci&&(ci[0]<lo||ci[1]>hi))add(target,name,'MC uncertain',x,limit,ci)
 }
 const all='Model'
 if(r.done<s.c.reps)add(all,'Completed attempts','Partial',r.done,[s.c.reps,s.c.reps])
 if(s.reference&&!s.reference.eligible)add(all,'Automatic N disabled','Diagnostic only')
 if(!r.done)return {...a,issues}
 test(all,'Convergence (%)',a.conv,c.minConv,100,a.convCI)
 test(all,'Valid solutions (%)',a.valid,c.minValid,100,a.validCI)
 if(inv){
  if(r.tests!==r.valid)add(all,'Usable tests','Unavailable',r.tests,[r.valid,r.valid])
  if(s.c.effect===0)test(all,'Type I error (%)',a.power,0,s.c.maxType1,a.powerCI)
  else test(all,'Power (%)',a.power,c.minPower,100,a.powerCI)
 }else{
  test(all,'Congruence',a.cong,c.minCong,Infinity)
  if(r.congN!==r.valid)add(all,'Congruence count','Unavailable',r.congN,[r.valid,r.valid])
  let powered=0
  r.cells.forEach((v,i)=>{
   const j=s.target[i],t=s.reference.truth[j],name=targetLabel(s.c,j),near=Math.abs(t)<c.nearZero
   if(v.seN!==r.valid)add(name,'Usable SEs','Unavailable',v.seN,[r.valid,r.valid])
   if(!near){
    powered++
    test(name,'Power (%)',v.seN?100*v.pow/v.seN:null,c.minPower,100,wilson(v.pow,v.seN))
   }
   const diff=v.n?Math.abs(v.sum/v.n-t):null
   const err=v.n>1?Math.sqrt(Math.max(0,(v.sq-v.sum*v.sum/v.n)/(v.n-1)))/Math.sqrt(v.n):null
   const scale=x=>near?x:x*100/Math.abs(t)
   test(name,near?'Absolute bias':'Relative bias (%)',diff===null?null:scale(diff),0,near?c.maxAbsBias:c.maxBias,err===null?null:[0,scale(diff+1.96*err)])
   if(v.n===1)add(name,'Bias precision','Unavailable')
   const sd=v.seN>1?Math.sqrt(Math.max(0,(v.seSq-v.seEst*v.seEst/v.seN)/(v.seN-1))):0
   test(name,'SE bias (%)',sd>0?100*Math.abs(v.seSum/v.seN-sd)/sd:null,0,c.maxSE)
   test(name,'Coverage (%)',v.seN?100*v.cov/v.seN:null,c.minCov,c.maxCov,wilson(v.cov,v.seN))
  })
  if(!powered)add(all,'No target eligible for power','Unavailable')
 }
 return {...a,issues}
}
function showDecisions(rows){
 const box=$('decisionDetails'),opened=new Set(Array.from(box.querySelectorAll('details[open]'),e=>e.dataset.n))
 box.replaceChildren()
 const range=x=>x?' ['+x.map(v=>finite(v)?Number(v.toPrecision(5)):'∞').join(', ')+']':''
 for(const r of rows){
  const d=document.createElement('details'),title=document.createElement('summary')
  d.dataset.n=String(r.n);d.open=opened.has(d.dataset.n)
  title.textContent='N = '+r.n+' · '+r.status+' · '+(r.issues.length?r.issues.length+' decision notes':'All checks passed')
  d.append(title)
  for(const x of r.issues){
   const p=document.createElement('p')
   p.textContent=x.target+' · '+x.criterion+' · '+x.state+(finite(x.value)?' · observed '+Number(x.value.toPrecision(5)):'')+(x.limit?' · required'+range(x.limit):'')+(x.interval?' · MC bounds'+range(x.interval):'')
   d.append(p)
  }
  if(r.misses?.some(x=>x.count)){
   const note=document.createElement('p')
   note.textContent='Misses by target · '+r.misses.filter(x=>x.count).map(x=>x.target+' ('+x.count+')').join(', ')
   d.append(note)
  }
  box.append(d)
 }
}
function render(){let rows=session?session.rows.map(r=>decisionSummary(r,session)):[];showDecisions(rows);planTable(rows);let completed=rows.length&&rows.every(r=>r.done===session.c.reps)?rows.filter(r=>r.status==='Meets'):[];$('recommendation').textContent=completed.length?'N = '+completed[0].n:'—';$('recText').textContent=completed.length?'Experimental candidate; confirm with independent replications before use.':session?.reference?.eligible===false?'Diagnostic only · automatic N selection is disabled.':rows.some(r=>r.done)?(rows.some(r=>r.status==='Partial')?'Complete the full grid before selecting N.':'No tested N passed. Expand each N to inspect the criteria.'):'Run the simulation to obtain actual results.';$('resultsTable').querySelector('tbody').innerHTML=rows.map(r=>inv?`<tr><td>${r.n}</td><td>${r.done}</td>${[r.conv,r.valid,r.power,r.global,r.mc].map(x=>`<td>${fmt(x)}</td>`).join('')}<td>${fmt(r.fit[0],3)}</td><td>${fmt(r.fit[1],3)}</td><td>${r.status}</td></tr>`:`<tr><td>${r.n}</td><td>${r.done}</td>${[r.conv,r.valid,r.power,r.bias,r.seBias,r.covMin,r.covMax].map(x=>`<td>${fmt(x)}</td>`).join('')}<td>${fmt(r.cong,3)}</td>${r.fit.map(x=>`<td>${fmt(x,3)}</td>`).join('')}<td>${r.status}</td></tr>`).join('');$('csv').disabled=!rows.some(r=>r.done);$('exportPrecision').disabled=!rows.some(r=>r.done);$('confirmN').disabled=busy||!completed.length;$('referenceInfo').textContent=session?.reference?session.reference.kind+' · '+session.reference.note+(finite(session.reference.gap)?' · maximum calibration difference '+session.reference.gap.toFixed(5):''):'Population reference will be prepared before simulation.';$('referenceValues').innerHTML=session?.reference&&!inv?'<table><thead><tr><th>Parameter</th><th>Input</th><th>Reference</th></tr></thead><tbody>'+session.c.L.flat().concat(session.c.gamma||[]).map((x,i)=>'<tr><td>'+ (i+1)+'</td><td>'+fmt(x,4)+'</td><td>'+fmt(session.reference.truth[i],4)+'</td></tr>').join('')+'</tbody></table>':'';$('precision').innerHTML=rows.length?'<table><thead><tr><th>N</th><th>Convergence 95% MC interval (%)</th><th>Valid 95% MC interval (%)</th><th>Power/rejection 95% MC interval (%)</th><th>Max power MCSE (pp)</th>'+(!inv?'<th>Coverage MC interval envelope (%)</th><th>Max absolute bias</th><th>Max RMSE</th><th>Max bias MCSE</th>':'')+'</tr></thead><tbody>'+rows.map(r=>'<tr><td>'+r.n+'</td>'+[r.convCI,r.validCI,r.powerCI].map(a=>'<td>'+a.map(x=>fmt(x)).join(' – ')+'</td>').join('')+'<td>'+fmt(r.mc)+'</td>'+(!inv?'<td>'+r.coverageCI.map(x=>fmt(x)).join(' – ')+'</td>'+[r.absBias,r.rmse,r.biasMC].map(x=>'<td>'+fmt(x,4)+'</td>').join(''):'')+'</tr>').join('')+'</tbody></table>':'';$('checkpoint').disabled=!session;chart(rows);let done=session?session.rows.reduce((a,r)=>a+r.done,0):0,total=session?session.c.reps*session.rows.length:0,pc=total?100*done/total:0;$('progress').value=pc;$('percent').textContent=pc.toFixed(1)+'%';$('count').textContent=done.toLocaleString('en-US')+' / '+total.toLocaleString('en-US');let elapsed=(session?.elapsed||0)+(busy&&runStart?Date.now()-runStart:0);$('elapsed').textContent=elapsed?duration(elapsed):'—';let speed=busy&&runStart&&done>runDone?(Date.now()-runStart)/(done-runDone):0;$('eta').textContent=speed&&total>done?duration(speed*(total-done)):'—';$('resume').disabled=busy||!session||done===total;$('pause').disabled=!busy;$('start').disabled=busy;$('probe').disabled=busy;$('clear').disabled=busy;refreshWorkspace()}
function duration(ms){let s=Math.round(ms/1000);return `${Math.floor(s/3600)}h ${Math.floor(s%3600/60)}m ${s%60}s`}
function chart(rows){if(!rows.some(r=>r.done)){$('chart').innerHTML='<p class="hint">Charts will appear after the first replications.</p>';return}let x=n=>rows.length===1?325:50+(n-rows[0].n)/Math.max(1,rows.at(-1).n-rows[0].n)*550,y=v=>210-v*1.7;let joint=!inv&&session?.c.planning==='practical';let lines=[[joint?'recovery':'power','#178c78',joint?'Joint recovery':(inv?'Test rejection':'Power')],['valid','#537fbb','Valid solutions'],[session?.c.planning==='practical'?'confirmedPct':'conv','#ad8150','Convergence']];$('chart').innerHTML=`<div class="legend">${lines.map(a=>`<span style="color:${a[1]}">● ${a[2]}</span>`).join('')}</div><svg viewBox="0 0 650 250" role="img" aria-label="Metrics by sample size">${[0,25,50,75,100].map(v=>`<line x1="50" y1="${y(v)}" x2="600" y2="${y(v)}" stroke="currentColor" opacity=".12"/><text x="42" y="${y(v)+4}" fill="currentColor" text-anchor="end" font-size="11">${v}%</text>`).join('')}${lines.map(([k,col])=>{let rs=rows.filter(r=>finite(r[k]));return `<polyline fill="none" stroke="${col}" stroke-width="2" points="${rs.map(r=>`${x(r.n)},${y(r[k])}`).join(' ')}"/>${rs.map(r=>`<circle cx="${x(r.n)}" cy="${y(r[k])}" r="3.5" fill="${col}"/>`).join('')}`}).join('')}${rows.filter((r,i)=>i%Math.ceil(rows.length/8)===0||i===rows.length-1).map(r=>`<text x="${x(r.n)}" y="230" fill="currentColor" font-size="11" text-anchor="middle">${r.n}</text>`).join('')}</svg>`}
function save(){persist()}
function lock(b){document.querySelectorAll('#work #duplicate,#preset,#undo,#readonly,#model input,#matrices textarea,#matrices button,#model select,#model button,#matrices input,#matrices select,#design input,#design select,#design button,#criteria input,#criteria select,#importConfig,#repo,#webrVersion,#lockfile').forEach(el=>el.disabled=b||el.dataset.phi!==undefined&&(el.dataset.phi.split(',')[0]===el.dataset.phi.split(',')[1]||val('modelType')==='besem'||hier))}
import {mount,options,splitBatch,prepare,closeExtras} from './performance.js'
mount()
async function run(resume=false){if(busy||readOnly)return;const pool=[],token=job(),clean=$('cleanRun').checked;let failed=false;try{const perf=options();if(!resume){if(session?.rows.some(r=>r.done)&&!confirm('Replace the existing session?'))return;const c=config();if(session?.rows.some(r=>r.done))project.id=crypto.randomUUID();session=fresh(c);if($("raw").checked)session.raw=c.sizes.map(()=>[]);history.replaceState(null,"","?project="+project.id+"#run")}else if(!session)return;busy=true;paused=false;active=token;announce(true);if(clean)release();lock(true);$('stage').textContent='Preparing engine';render();let w=await token.wait(init(token));await token.wait(checkMode(w,session.c));
const guard=$('lockfile').files[0]
if(guard){
 const old=(await token.wait(readFile(guard))).s
 if(old.engineHash!==engineHash||old.packageInfo!==packageInfo)throw Error('Required environment differs or is missing. Check the runtime, packages and engine.')
 log('Required environment matched the selected project.')
}
if(session.rows.some(r=>r.done)&&(session.engineHash!==engineHash||session.packageInfo!==packageInfo))throw Error('Package versions changed; start a new session to avoid mixing results.');session.packageInfo=packageInfo;session.environmentConfig=environmentConfig;session.engineHash=engineHash;$('stage').textContent='Calibrating population reference';render();await token.wait(w.evalRVoid('config <- configure('+JSON.stringify(JSON.stringify(session.c))+')'));let ref=JSON.parse(await token.wait(w.evalRString("jsonlite::toJSON(config$reference_info,auto_unbox=TRUE,na='null',digits=NA)")));if(session.rows.some(r=>r.done)){if(JSON.stringify(session.reference)!==JSON.stringify(ref))throw Error('Population reference changed; cannot resume.');}else setReference(session,ref);save();render();
pool.push(w)
let batches=0
if(perf.mode!=='standard'){
 const count=Math.min(perf.workers,session.c.batch,Math.max(...session.rows.map(r=>session.c.reps-r.done)))
 if(count>1)$('stage').textContent='Preparing parallel R instances'
 await token.wait(prepare(pool,count,environmentConfig,engineSource,session.c,()=>paused||token.stopped,m=>{if(!token.stopped)log(m)}))
 if(!paused)log('Performance · '+perf.mode+' · R instances '+pool.length+' · break '+perf.delay+' ms · refresh every '+perf.refresh+' batches')
}
runStart=Date.now();runDone=session.rows.reduce((s,r)=>s+r.done,0);if(perf.refresh===1)clock=setInterval(render,1000);for(let row of session.rows){while(row.done<session.c.reps&&!paused){$('stage').textContent='Simulating '+(inv?'Total N':'N')+' = '+row.n;let last=Math.min(row.done+session.c.batch,session.c.reps);let data
if(pool.length===1){
 let raw=await token.wait(w.evalRString(`run_batch(${row.n},${row.done+1},${last})`));data=JSON.parse(raw)
}else{
 try{data=await token.wait(splitBatch(pool,row.n,row.done+1,last))}
 catch(err){
  token.check();await closeExtras(pool);token.check()
  log('Parallel batch discarded · retrying on one instance · '+err.message)
  data=await token.wait(splitBatch(pool,row.n,row.done+1,last))
 }
}
if(!Array.isArray(data)||data.length!==last-row.done)throw Error('Unexpected response from R engine');for(let x of data){record(row,x,session);if(session.raw)session.raw[session.rows.indexOf(row)].push(x)}save();if(++batches%perf.refresh===0||row.done===session.c.reps||paused)render();if(data.some(x=>String(x.message||'').includes('Incompatible parameters() format')))throw Error('The API returned an incompatible format. Simulation stopped; check the packages.');await token.wait(new Promise(r=>setTimeout(r,paused?0:perf.delay)));}if(paused)break}$('stage').textContent=paused?'Paused · session saved':'Simulation completed';if(!paused&&alerts)try{new Notification('ESEMpower completed',{body:val('pname')})}catch{log('Notification unavailable')}log(paused?'Pause completed.':'Simulation completed.');}catch(e){
 failed=true
 $('stage').textContent=token.stopped?'Stopped · completed batches retained':'Execution interrupted'
 log(token.stopped?'Stopped. No unfinished batch was added.':e.message)
}finally{
 if(active===token){
 active=null;clearInterval(clock);$('stopRun').disabled=true;$('pause').disabled=true
 if(runStart&&session)session.elapsed+=Date.now()-runStart
 runStart=0
 if(pool.length>1)await closeExtras(pool)
 if(token.loading&&token.loading!==runtime&&token.stopped)try{await token.loading.close()}catch{}
 if(clean||failed)release()
 else if(runtime)try{await runtime.evalRVoid("if (exists('config',envir=.GlobalEnv,inherits=FALSE)) rm(config,envir=.GlobalEnv); invisible(gc())")}catch{release()}
 announce(false)
 if(session)await persist()
 busy=false;lock(false);render()
 }else render()
}}
function download(name,content,type='text/plain'){let a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function exportConfig(){try{download('esempower-config.json',JSON.stringify(config(),null,2),'application/json')}catch(e){alert(e.message)}}
async function exportR(asText=false){try{let executed=!!session?.rows.some(r=>r.done),c=executed?session.c:config(),code=loadedNative===!!c.ordinalEngine?engineSource:'';if(!code){let response=await fetch(enginePath(!!c.ordinalEngine),{cache:'no-cache'});if(!response.ok)throw Error('Engine download failed: HTTP '+response.status);code=await response.text();}if(/^\s*</.test(code))throw Error('Invalid R engine response');let hash=await hashText(code);if(executed&&session.engineHash!==hash)throw Error('Engine source changed since execution; export the JSON session instead.');let meta=executed?session.packageInfo:'Unexecuted configuration';const script=`# ESEMpower 0.12.0 | ${executed?'Executed experiment configuration':'Current unexecuted configuration'}\n# Environment: ${String(meta).replace(/[\r\n]/g,' ')}\n# Engine SHA256: ${hash}\n# Native R will recompute the reference; compare with the exported JSON checkpoint.\n${code}\nconfig <- configure(${JSON.stringify(JSON.stringify(c))})\nresults <- lapply(config$sizes, function(n) list(n=n,replications=lapply(seq_len(config$reps),function(r)replicate_one(config,n,r))))\nsaveRDS(list(configJSON=${JSON.stringify(JSON.stringify(c))},engineHash="${hash}",configuration=jsonlite::fromJSON(${JSON.stringify(JSON.stringify(c))}),environment=package_versions(),reference=config$reference_info,results=results),'esempower-results.rds')\njsonlite::write_json(list(configJSON=${JSON.stringify(JSON.stringify(c))},engineHash="${hash}",configuration=jsonlite::fromJSON(${JSON.stringify(JSON.stringify(c))}),environment=package_versions(),reference=config$reference_info,results=results),'esempower-results.json',auto_unbox=TRUE,na='null',digits=NA)\n`;if(asText===true)return script;download('esempower-simulation.R',script)}catch(e){if(asText===true)throw e;alert(e.message)}}
function exportPrecision(){if(!session)return;let results=session.rows.map(r=>decisionSummary(r,session)),q=session.c.L[0].length,parameters=inv?[]:session.rows.flatMap(r=>r.cells.map((v,i)=>{let j=session.target[i],truth=session.reference.truth[j],mean=v.n?v.sum/v.n:null;return {N:r.n,index:j+1,item:j<session.c.L.length*q?'x'+(Math.floor(j/q)+1):'F'+(j-session.c.L.length*q+1),factor:j<session.c.L.length*q?(session.c.model==='besem'?(j%q===0?'G':'F'+(j%q)):'F'+(j%q+1)):'H',truth,replications:v.n,mean,bias:mean===null?null:mean-truth,rmse:v.n?Math.sqrt(Math.max(0,v.sq/v.n-2*truth*v.sum/v.n+truth*truth)):null,overallDetection:r.done&&Math.abs(truth)>=session.c.criteria.nearZero?v.pow/r.done:null,power:Math.abs(truth)>=session.c.criteria.nearZero&&v.seN?v.pow/v.seN:null,power_interval_pct:Math.abs(truth)>=session.c.criteria.nearZero?wilson(v.pow,v.seN):null,coverage:v.seN?v.cov/v.seN:null,coverage_interval_pct:wilson(v.cov,v.seN),usableSE:v.seN};}));download('esempower-precision.json',JSON.stringify({configuration:session.c,reference:session.reference,environment:session.packageInfo,results,parameters,diagnostics:session.rows.map(r=>({N:r.n,counts:r.errors,ordinal:r.ordinal?{...r.ordinal,recovery:Object.entries(r.ordinal.recovery).map(([parameter,v])=>({parameter,truth:v.truth,n:v.n,bias:v.error/v.n,rmse:Math.sqrt(v.squared/v.n),usableSE:v.seN,coverage:v.seN?v.covered/v.seN:null}))}:null}))},null,2),'application/json')}
function confirmCandidate(){if(!session||busy||readOnly)return;let candidate=session.rows.map(r=>summary(r,session)).find(r=>r.status==='Meets');if(!candidate)return;if(!confirm('Export your completed session first. Start a new independent run at the candidate N and the next lower tested N, with at least 1,000 replications?'))return;download('esempower-original-session.json',JSON.stringify(session),'application/json');let c=structuredClone(session.c),i=c.sizes.indexOf(candidate.n);c.sizes=c.sizes.slice(Math.max(0,i-1),i+1);c.seed=((c.seed-1+1073741823)%2147483646)+1;c.reps=Math.max(1000,c.reps);project.parent=project.id;project.id=crypto.randomUUID();$("pname").value+=" · confirmation";session=null;applyConfig(c);run();}
function csv(){if(!session)return;const env=()=> '"'+String((session.c.ordinalEngine?'Native bifactory · ':'')+(session.packageInfo||'not recorded')).replace(/"/g,'""')+'"';let r=session.rows.map(x=>summary(x,session));if(session.c.planning==='practical'&&!inv){
 download('esempower-practical.csv',['N,attempts,confirmed_pct,valid_pct,assessed,recovered,joint_pct,overall_pct,MAE,Wilson_low,Wilson_high,status,planning,seed,schedule',...r.map(x=>[x.n,x.done,x.confirmedPct,x.valid,x.assessed,x.recovered,x.recovery,x.overallRecovery,x.mae,...x.recoveryCI,x.status,session.c.planning,session.c.seed,session.c.seedScheme].join(','))].join('\n'),'text/csv');return}
 if(inv){download('esempower-invariance.csv',['N_total,R,convergence_pct,valid_pct,confirmed_attempt_pct,conditional_rejection_pct,overall_rejection_pct,mcse_pp,delta_cfi,delta_rmsea,status,planning,R_environment',...r.map(x=>[x.n,x.done,x.conv,x.valid,x.confirmedPct,x.power,x.global,x.mc,x.fit[0],x.fit[1],x.status,session.c.planning||"inferential"].map(v=>v??'').concat(env()).join(','))].join('\n'),'text/csv');return}download('esempower-results.csv',['N,replications,convergence_pct,valid_pct,min_power_pct,min_overall_detection_pct,max_bias_pct,max_se_bias_pct,max_absolute_bias,max_rmse,max_bias_mcse,max_power_mcse_pp,min_coverage_pct,max_coverage_pct,congruence,cfi,tli,rmsea,srmr,status,R_environment',...r.map(x=>[x.n,x.done,x.conv,x.valid,x.power,x.global,x.bias,x.seBias,x.absBias,x.rmse,x.biasMC,x.mc,x.covMin,x.covMax,x.cong,...x.fit,x.status].map(v=>v??'').concat(env()).join(','))].join('\n'),'text/csv;charset=utf-8')}
function page(){let name=location.hash.slice(1)||'calculator';if(!['calculator','guide','method'].includes(name))name='calculator';for(let el of document.querySelectorAll('.page'))el.hidden=el.id!==name;for(let el of document.querySelectorAll('[data-tab]'))el.classList.toggle('active',el.dataset.tab===name)}
$('loadings').addEventListener('input',e=>{let a=e.target;if(a.dataset.l){let [i,j]=a.dataset.l.split(',').map(Number);L[i][j]=a.value===''?NaN:Number(a.value);matrixCheck()}else if(a.dataset.domain){primary[+a.dataset.domain]=+a.value;renderMatrices();if(hier)drawTargets()}});$('correlations').addEventListener('input',e=>{let a=e.target;if(!a.dataset.phi)return;let [i,j]=a.dataset.phi.split(',').map(Number),v=a.value===''?NaN:Number(a.value);Phi[i][j]=Phi[j][i]=v;let other=document.querySelector(`[data-phi="${j},${i}"]`);if(other!==a)other.value=a.value;matrixCheck()});$('modelType').onchange=()=>{dependencies();generate()};$('k').onchange=generate;$('type').onchange=()=>{dependencies();if(runtime)$('runtime').textContent='Indicator type changed · retest compatibility';};$('rotation').onchange=()=>{if(runtime)$('runtime').textContent='Rotation changed · retest compatibility';};$('webrVersion').onchange=$('repo').onchange=async()=>{if(runtime){let w=runtime;runtime=null;packageInfo='';try{await w.close()}catch{}$('runtime').textContent='Repository changed · retest engine';}};$('generate').onclick=generate;for(let id of ['sizes','reps'])$(id).oninput=workload;$('quick').onclick=()=>{$('reps').value=100;workload()};$('full').onclick=()=>{$('reps').value=1000;workload()};$('start').onclick=()=>run();$('resume').onclick=()=>run(true);$('pause').onclick=()=>{paused=true;$('stage').textContent='Pause requested; finishing batch…';$('pause').disabled=true};$('clear').onclick=()=>{if(confirm('Start a new draft? The saved project stays in My projects.')){project=wrap(fresh(config()));session=null;undo=[];last=design();$('log').textContent='';history.replaceState(null,'',location.pathname);$('stage').textContent='Waiting to start';render()}};$('probe').onclick=async()=>{if(busy)return;busy=true;lock(true);render();try{const w=await init();await checkMode(w,{model:mode,type:val('type'),rotation:val('rotation')})}catch{}finally{busy=false;lock(false);render()}};$('exportConfig').onclick=exportConfig;$('exportR').onclick=exportR;$('confirmN').onclick=confirmCandidate;$('exportPrecision').onclick=exportPrecision;$('csv').onclick=csv;$('checkpoint').onclick=()=>download('esempower-session.json',JSON.stringify(session),'application/json');$('importConfig').onclick=()=>$('file').click();$('theme').onclick=()=>{document.body.classList.toggle('dark');try{localStorage.setItem('esempower-theme',document.body.classList.contains('dark')?'dark':'light')}catch{}};window.addEventListener('hashchange',page);dependencies();generate();showPlan();try{if(localStorage.getItem('esempower-theme')==='dark')document.body.classList.add('dark'); }catch{};page();
import {wrap,validate,store,readFile} from './projects.js?v=0120en'
import {reportFiles} from './reports.js?v=0120en'
let project=wrap(fresh(config())),alerts=false,readOnly=false,undo=[],last,saveTimer
const query=new URLSearchParams(location.search)
const status=m=>$('saved').textContent=m
const fields=['items','primary','cross','rho','general']
const design=()=>({c:config(),inputs:Object.fromEntries(fields.map(id=>[id,val(id)]))})
function applyDesign(x){
 applyConfig(x.c)
 for(const id of fields)if(x.inputs?.[id]!=null)$(id).value=x.inputs[id]
}
function snapshot(){
 const s=session||fresh(config())
 return {...project,release:'0.12.0',rawRequested:$('raw').checked,name:val('pname').trim()||mode+' study',author:val('author'),notes:val('notes'),digits:val('digits'),inputs:design().inputs,updated:Date.now(),s,summary:s.rows.map(r=>decisionSummary(r,s)),log:$('log').textContent}
}
async function persist(){
 if(readOnly)return
 try{
 const p=snapshot()
 await store('put',p)
 status('Saved on this device · '+new Date(p.updated).toLocaleTimeString('en-US'))
 }catch(e){status('Not saved · '+e.message+' · Download a copy.')}
}
function explainLimits(){
 $('limits').textContent=val('type')==='ordinal'?(inv?'Ordinal invariance uses a bordered rotation adjustment. The nested test is sensitive to identification. Conditional ordinal decision.':hier?'For ordinal hierarchical models, check threshold assumptions and inspect parameter covariance diagnostics.':nativeSelected()?(mode==='esem'?'Native bifactory · esem_ordered with theta scaling and package rotation defaults. Conditional ordinal decision.':'Native bifactory · besem_ordered with orthogonal target rotation. Conditional ordinal decision.'):'WLSMV uses a jointly rotated lavaan EFA block. The reference uses the model-implied latent correlation matrix. Verify coverage and SEs independently.'):''
}
$('type').addEventListener('change',explainLimits)
function ordinalReport(){
 const d=$('ordReport')
 d.hidden=session?.c.type!=='ordinal'
 if(d.hidden)return
 const ref=session.reference
 d.replaceChildren()
 const h=document.createElement('h3')
 h.textContent='Ordinal diagnostics'
 d.append(h)
 const info=document.createElement('p')
 const form=x=>finite(x)?x.toExponential(3):'unavailable'
 info.textContent=!session.packageInfo?.includes('ESEMpower 0.12.0')?'Earlier engine. Inspect the original release for estimation details.':inv?'Bordered rotation inference · Treat adjusted p-values as exploratory. Results can be sensitive to identification.':hier?'Anchored model · Check convergence, parameter covariance and recovery of higher-order loadings.':ref?.covarianceError!=null?'Two rotations · maximum loading gap '+form(ref.gap)+' · correlation error '+form(ref.covarianceError)+' · stationarity residual '+form(ref.rotationResidual):'No matrix diagnostics for this reference.'
 d.append(info)
 for(const r of session.rows){
  const line=document.createElement('p')
  line.textContent='N '+r.n+' · '+r.valid+' admissible of '+r.done+' attempts · '+(r.done-r.known)+' without confirmed status (includes inferred)'
  const a=r.ordinal
  if(a){
   const g=summary(r,session).global
   line.textContent+=' · inferred convergence '+a.inferred+' · empty category attempts '+a.empty+' · attempts with a category count under 5 '+a.rare
   if(a.cells)line.textContent+=' · empty pair cells '+a.zeroCells+' / '+a.cells
   if(finite(g)&&!inv)line.textContent+=' · minimum overall detection '+fmt(g)+'%'
   if(finite(a.weightRcond))line.textContent+=' · lowest weight matrix reciprocal condition '+form(a.weightRcond)
   if(finite(a.maxAbsPoly))line.textContent+=' · peak |polychoric r| '+fmt(a.maxAbsPoly,4)+' · lowest eigenvalue '+form(a.minEigen)
   if(Object.keys(a.failures).length)line.textContent+=' · '+Object.entries(a.failures).map(([k,n])=>k+' '+n).join(', ')
  }
  d.append(line)
  if(a?.recovery && Object.keys(a.recovery).length){
   const details=document.createElement('details'),label=document.createElement('summary')
   label.textContent='Threshold and factor correlation recovery · N = '+r.n
   details.append(label)
   const wrap=document.createElement('div');wrap.className='matrixwrap'
   const table=document.createElement('table');wrap.append(table)
   const row=vals=>{const tr=table.insertRow();for(const value of vals)tr.insertCell().textContent=value}
   row(['Parameter','Reference','Usable','Bias','RMSE','Usable SE','Coverage (%)'])
   for(const [name,v] of Object.entries(a.recovery))row([name,fmt(v.truth,4),v.n,fmt(v.error/v.n,4),fmt(Math.sqrt(v.squared/v.n),4),v.seN,v.seN?fmt(100*v.covered/v.seN):'—'])
   details.append(wrap);d.append(details)
  }
  if(session.raw&&!inv&&!hier){
    const samples=session.raw[session.rows.indexOf(r)]
    let peak=null,unknown=0
    for(const x of samples)if(x.valid){
      if(finite(x.rotationResidual))peak=Math.max(peak||0,x.rotationResidual)
      if(x.rotationFlag!==true)unknown++
    }
    if(finite(peak))line.textContent+=' · maximum sample stationarity residual '+form(peak)+' · valid fits without explicit rotation flag '+unknown
  }
  for(const [msg,n] of Object.entries(r.errors).slice(0,6)){
   const note=document.createElement('div');note.className='hint';note.textContent=n+' × '+msg;d.append(note)
  }
 }
}
function refreshWorkspace(){
 $('stopRun').disabled=!active||active.stopped
 $('cleanRun').disabled=busy||readOnly
 $('resetR').disabled=busy
 $('auditSessions').disabled=busy
 $('measure').disabled=busy
 if(busy&&(!active||paused))$('pause').disabled=true
 for(const control of document.querySelectorAll('#perfPanel select'))control.disabled=busy||readOnly
 ordinalReport()
 explainLimits()
 const has=session?.rows.some(r=>r.done)
 $('raw').disabled=busy||readOnly||!!has
 for(let id of ['word','pdf','bundle','excel','native'])$(id).disabled=busy||!has
 $('reportText').textContent=has?description():'Results will appear after the first completed batch.'
 for(const input of document.querySelectorAll('#model input,#matrices textarea,#matrices button,#matrices input,#model select,#matrices select,#model button,#design input,#design select,#design button,#criteria input,#criteria select'))if(has||readOnly)input.disabled=true
 for(const id of ['pname','author','notes','readonly','preset','duplicate','undo','importConfig'])$(id).disabled=busy||(readOnly&&!['readonly','duplicate'].includes(id))
 $('undo').disabled||=!!has||!undo.length
 if(readOnly||has)$('start').disabled=true
 if(!readOnly&&!busy){$('repo').disabled=false;$('webrVersion').disabled=false}
 if(readOnly)for(let id of ['resume','clear','confirmN','probe','repo','webrVersion'])$(id).disabled=true
 if(session&&!session.c.planning){
  $('planStatus').textContent='Archived results · original seed schedule and rules retained. Duplicate to start a Spaced study.'
  for(const id of ['resume','confirmN','exportR','bundle'])$(id).disabled=true
 }
 $('readonly').textContent=readOnly?'Leave read-only mode':'Read only'
 $('clear').textContent='Start a new draft'
}
function description(){
 const c=session.c,done=session.rows.reduce((a,r)=>a+r.done,0),total=c.reps*c.sizes.length
 return (done===total?'Complete':'Partial')+' · '+done+' of '+total+' attempts. '+mode.toUpperCase()+' with '+c.k+' domains, '+c.L.length+' '+c.type+' indicators, '+(c.ordinalEngine?'Native bifactory · ':'')+c.estimator+', '+c.rotation+' and '+c.dist+' innovations. Seed '+c.seed+' ('+(c.seedScheme||'legacy')+')'+'. '+(inv?'N is total across both groups. ':'')+'Experimental screening only. Duplicate the design to change parameters.'
}
function toggle(value){
 readOnly=value;lock(value||busy);render()
}
function restore(p,view=false){
 validate(p)
 if(p.s.c.model!==mode)throw Error('Open this file from Home to select the correct laboratory.')
 applyDesign({c:p.s.c,inputs:p.inputs})
 const c=config()
 if(JSON.stringify(c.sizes)!==JSON.stringify(p.s.c.sizes)||c.reps!==p.s.c.reps||!val('estimator')||!val('rotation')||!val('dist')||!val('focus'))throw Error('Unsupported settings.')
 if(p.s.rows.some(r=>r.done)){
 const temp=fresh(c);setReference(temp,p.s.reference)
 if(!p.s.c.planning){delete c.planning;if(!p.s.c.seedScheme)delete c.seedScheme}
 if(JSON.stringify(temp.target)!==JSON.stringify(p.s.target))throw Error('Target mismatch.')
 }
 project=p
 session=p.s.rows.some(r=>r.done)?p.s:null
 if(session){session.c=c;session.elapsed=Number(session.elapsed)||0}
 $('raw').checked=!!(session?.raw||(!session&&p.rawRequested))
 if(session?.environmentConfig){
 const env=session.environmentConfig
 $('webrVersion').value=env.release
 $('repo').value=''
 if(env.repo!=='default repository')status('Re-enter the trusted repository from the original run before resuming.')
 }
 $('pname').value=p.name;$('author').value=p.author||'';$('notes').value=p.notes||'';$('digits').value=p.digits||'1';$('log').textContent=p.log||''
 $('stage').textContent=session?session.rows.every(r=>r.done===c.reps)?'Completed · saved results':'Paused · saved results':'Draft'
 undo=[];last=design();toggle(view)
 status((view?'Read only · local copy':'Ready · files stay on your device')+(session?.environmentConfig?.repo&&session.environmentConfig.repo!=='default repository'?' · Re-enter the trusted repository before resuming.':''))
}
$('pname').value=project.name
$('readonly').onclick=()=>toggle(!readOnly)
$('digits').onchange=()=>{render();if(!readOnly)persist()}
$('view').onclick=()=>{const guided=document.body.classList.toggle('guided');$('view').textContent=guided?'Advanced view':'Guided view'}
$('preset').onclick=()=>window.open(location.pathname+'?example=1','_blank','noopener')
$('notify').onclick=async()=>{alerts='Notification' in window&&await Notification.requestPermission()==='granted';status(alerts?'Notifications enabled for this page':'Notifications unavailable or declined')}
$('duplicate').onclick=()=>{
 const d=design();let id=project.id
 project=wrap(fresh(d.c));project.parent=id;session=null;$('pname').value+=' · copy';$('log').textContent='';$('stage').textContent='Draft'
 history.replaceState(null,'','?project='+project.id+'#model');undo=[];toggle(false);persist();$('model').scrollIntoView()
}
$('undo').onclick=()=>{if(undo.length){applyDesign(undo.pop());last=design();render();persist()}}
function changed(e){
 if(readOnly||busy||!e.target.closest('#model,#matrices,#criteria,#design,#work'))return
 clearTimeout(saveTimer)
 saveTimer=setTimeout(()=>{
 if(readOnly||busy)return
 try{
 const d=design()
 if(!session&&last&&JSON.stringify(last)!==JSON.stringify(d)){undo.push(last);if(undo.length>20)undo.shift()}
 if(!session||!session.rows.some(r=>r.done)){last=d;session=null}
 $('undo').disabled=!undo.length||!!session
 persist()
 }catch(e){status('Draft incomplete · '+e.message)}
 },350)
}
document.addEventListener('input',changed)
document.addEventListener('change',e=>{if(!busy&&!readOnly&&e.target.closest('#work,#design,#criteria,#matrices,#model')){changed(e)}})
window.addEventListener('pagehide',()=>{if(saveTimer&&!readOnly&&!busy)persist()})
$('generate').addEventListener('click',changed)
$('quick').addEventListener('click',changed);$('full').addEventListener('click',changed)
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{
 if(f.size>128*1024*1024)throw Error('File exceeds 128 MiB.')
 const raw=JSON.parse(await f.text())
 const p=raw.model?wrap(fresh(raw)):await readFile(f)
 if(p.s.c.model!==mode)throw Error('Use Home → Open project for another lab.')
 let old;try{old=snapshot()}catch{}
 try{restore(p)}catch(err){if(old)restore(old);throw err}
 await persist();history.replaceState(null,'','?project='+p.id+(session?'#results':'#model'));if(session)$('results').scrollIntoView()
 }catch(e){alert(e.message)}finally{$('file').value=''}
}
function filename(){return (val('pname').trim().replace(/[^a-z0-9_-]+/gi,'-')||'study').slice(0,80)}
$('backup').onclick=$('saveProject').onclick=()=>{try{download(filename()+'.esempower',JSON.stringify(snapshot()),'application/json');persist()}catch(e){status(e.message)}}
for(const id of ['word','excel','pdf','bundle'])$(id).onclick=async()=>{
 try{
 const p=snapshot(),rows=[...(p.s.c.planning==='practical'&&!inv?$('joint').querySelector('table'):$('resultsTable')).rows].map(r=>[...r.cells].map(td=>td.textContent))
 await reportFiles(id,p,rows,description(),filename(),download,exportR)
 }catch(e){alert(e.message)}
}
$('native').onchange=async e=>{
 try{
 const j=JSON.parse(await e.target.files[0].text()),c=session.c
 if(j.configJSON!==JSON.stringify(c)||j.engineHash!==session.engineHash)throw Error('Design or engine mismatch. Use the R script from this project.')
 const t=fresh(c);setReference(t,j.reference)
 if(j.results.length!==t.rows.length)throw Error('Incomplete N grid.')
 let out=['Native environment: '+j.environment,'Maximum reference difference: '+Math.max(...j.reference.truth.map((x,i)=>Math.abs(x-session.reference.truth[i])))]
 t.rows.forEach((r,i)=>{
 const a=session.rows[i],b=j.results[i]
 if(b.n!==a.n||b.replications.length<a.done)throw Error('Incomplete native results.')
 for(const x of b.replications.slice(0,a.done))record(r,x,t)
 const u=summary(a,session),v=summary(r,t)
 out.push('N '+a.n+' · '+a.done+' attempts · web / native')
 for(const k of ['recovery','overallRecovery','mae','conv','valid','power','bias','seBias','covMin','covMax','cong','global','rmse'])if(finite(u[k])||finite(v[k]))out.push(k+'   '+fmt(u[k],6)+' / '+fmt(v[k],6))
 for(const [z,k] of ['CFI','TLI','RMSEA','SRMR'].entries())if(finite(u.fit[z])||finite(v.fit[z]))out.push((inv?['ΔCFI','ΔRMSEA'][z]:k)+'   '+fmt(u.fit[z],8)+' / '+fmt(v.fit[z],8))
 if(session.raw){
  let mismatches=0,missing=0,peak={}
  session.raw[i].forEach((web,index)=>{
   const native=b.replications[index]
   if(web.valid!==native.valid||web.conv!==native.conv)mismatches++
   if(!web.valid||!native.valid)return
   for(const key of ['est','se','fit','pvalue']){
    const x=array(web[key]),y=array(native[key])
    for(let k=0;k<Math.max(x.length,y.length);k++){
     if(finite(x[k])!==finite(y[k]))missing++
     else if(finite(x[k]))peak[key]=Math.max(peak[key]||0,Math.abs(x[k]-y[k]))
    }
   }
  })
  out.push('Attempt status disagreements '+mismatches+' · numeric availability disagreements '+missing)
  for(const [key,v] of Object.entries(peak))out.push('Maximum absolute difference · '+key+'   '+v.toExponential(5))
 }
 out.push('Screen   '+u.status+' / '+v.status)
 })
 $('diff').textContent=out.join('\n')
 }catch(err){$('diff').textContent=err.message}
}
for(const [id,hint] of Object.entries({seed:'Reuse this integer to regenerate the same random streams in a matching environment.',batch:'Smaller batches pause sooner. They do not change replication seeds.',starts:'Independent rotation starts where supported.',minPower:'Minimum conditional power across eligible targets, in percent.',nearZero:'Below this magnitude, relative bias and power are excluded.',cross:'Loading on factors outside the assigned domain. Generate matrices to apply.',alpha:'Two-sided significance level as a probability.',sizes:'Enter comma-separated integers. Invariance uses the total sample.'})){
 const a=$(id);a.title=hint;a.closest('label')?.insertAdjacentHTML('beforeend','<small class="help">'+hint+'</small>')
}
try{
 if(query.has('project')){
 const p=await store('get',query.get('project'));if(!p)throw Error('Local project unavailable. Import a downloaded copy.')
 restore(p,!!p.s.rows.some(r=>r.done)&&!query.has('edit'))
 if(session)requestAnimationFrame(()=>$('results').scrollIntoView())
 }else{
 if(query.has('refine')){
 const draft=JSON.parse(sessionStorage.getItem('refine6'))
 if(!draft||draft.model!==mode)throw Error('Reopen the follow-up design from Validation.')
 applyConfig(draft);$('raw').checked=true;$('pname').value='Follow-up · '+mode;status('New grid loaded · review before running')
 }
 if(query.has('benchmark')){
 const c=await (await fetch('benchmarks/'+mode+'.json')).json()
 if(query.get('benchmark')==='continuous'){c.type='continuous';c.estimator='MLR'}
 if(inv&&query.has('null'))c.effect=0
 if(query.has('seed2'))c.seed=8731
 applyConfig(c);$('raw').checked=true;$('pname').value='Benchmark '+mode+' '+c.type+' '+c.seed+(inv?' effect '+c.effect:'')
 status('Pilot design loaded · 10 attempts per N · review before running')
 }
 if(query.has('example')){$('sizes').value='300, 500';$('reps').value='10';$('pname').value='Pilot · '+mode;workload()}
 last=design();render()
 }
}catch(e){status(e.message);render()}
window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue=''}})
