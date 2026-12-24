// SPDX-License-Identifier: AGPL-3.0-only
const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',pkg=ns+'package/2006/relationships'
const relationships=(type,target)=>'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>'
async function office(word,lines,table){
 const z=new JSZip(),file=word?'word/document.xml':'xl/workbook.xml'
 const mime='application/vnd.openxmlformats-officedocument.'+(word?'wordprocessingml.document':'spreadsheetml.sheet')
 z.file('[Content_Types].xml','<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/'+file+'" ContentType="'+mime+'.main+xml"/>'+(word?'':'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')+'</Types>')
 z.file('_rels/.rels',relationships('officeDocument',file))
 if(word){
 z.file(file,'<w:document xmlns:w="'+ns+'wordprocessingml/2006/main"><w:body>'+lines.map((v,i)=>'<w:p><w:r>'+(i===0?'<w:rPr><w:b/><w:sz w:val="36"/></w:rPr>':'')+'<w:t>'+xml(v)+'</w:t></w:r></w:p>').join('')+'</w:body></w:document>')
 }else{
 z.file(file,'<workbook xmlns="'+ns+'spreadsheetml/2006/main" xmlns:r="'+rel+'"><sheets><sheet name="Simulation" sheetId="1" r:id="rId1"/></sheets></workbook>')
 z.file('xl/_rels/workbook.xml.rels',relationships('worksheet','worksheets/sheet1.xml'))
 z.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ns+'spreadsheetml/2006/main"><cols><col min="1" max="32" width="22" customWidth="1"/></cols><sheetData>'+table.map(row=>'<row>'+row.map(x=>typeof x==='number'?'<c><v>'+x+'</v></c>':'<c t="inlineStr"><is><t>'+xml(x)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>')
 }
 return z.generateAsync({type:'blob',mimeType:mime})
}
export async function reportFiles(id,p,rows,text,name,download,exportR){
 const c=p.s.c
 const lines=[p.name,'Seed '+c.seed+' · '+(c.seedScheme||'historical schedule'),c.type==='ordinal'?'Experimental ordinal result. Confirm independently.':'Experimental result.',c.planning==='practical'?'Practical Recovery · point criteria':'Inferential Accuracy',...(c.planning==='practical'&&c.model!=='invariance'?['Minimum recovery '+c.minRecovery+'%, loading floor '+c.floorLoad+', maximum MAE '+c.maxMAE,...p.summary.map(a=>'N '+a.n+' · joint '+a.recovery+'% · all attempts '+a.overallRecovery+'% · MAE '+a.mae+' · '+a.status)]:[]),p.author,p.notes,text,'ESEMpower 0.12.0 · Experimental · '+new Date(p.updated).toISOString(), 'Estimation and sampling', 'N grid '+c.sizes.join(', ')+'. Replications per N '+c.reps+'. '+(c.model==='invariance'?'Group A fraction '+c.ratio+', '+c.level+' contrast, item '+c.violItem+', effect '+c.effect+'.':'Focus '+c.focus+(c.focus==='custom'?' (one-based reference positions '+c.selected.map(j=>j+1).join(', ')+')':'')+'.'),p.s.reference.note,...(c.type==='ordinal'?[
 'Item proportions '+JSON.stringify(c.itemProbs||c.probs),
 ...p.s.rows.map((r,i)=>'N '+r.n+' · unconfirmed status '+(r.done-r.known)+' · inferred '+(r.ordinal?.inferred??'unrecorded')+' · empty category attempts '+(r.ordinal?.empty??'unrecorded')+' · overall '+(c.model==='invariance'?'rejection':'minimum detection')+' (%) '+(p.summary[i].global??'unavailable'))
 ]:[]),'Recorded settings · only the selected planning rules determine the decision',JSON.stringify(c.criteria),'Results by sample size',...rows.slice(1).map(row=>row.map((x,i)=>rows[0][i]+' '+x).join('   ·   ')),'Diagnostics',...p.s.rows.map(r=>'N '+r.n+' '+JSON.stringify(r.errors)),'Runtime',p.s.packageInfo,'Campos, V. L. M. (2026). ESEMpower (Version 0.12.0) [Computer software].',new URL('index.html',location.href).href]
 if(id==='pdf'){
 const d=document.createElement('article');d.id='printReport';for(const [i,line] of lines.entries()){let a=document.createElement(i?'p':'h1');a.textContent=line;d.append(a)}
 d.append(document.getElementById('chart').cloneNode(true));document.body.append(d);window.print();d.remove();return
 }
 const table=[rows[0],...rows.slice(1).map(r=>r.map(x=>/^-?\d+(\.\d+)?$/.test(x)?Number(x):x)),[],...lines.map(x=>[x])]
 const zip=new JSZip()
 for(const [key,ext] of [['word','docx'],['excel','xlsx']])if(id===key||id==='bundle'){
 const b=await office(key==='word',lines,table)
 if(id===key)return download(name+'.'+ext,b,b.type)
 zip.file(name+'.'+ext,b)
 }
 zip.file(name+'.esempower',JSON.stringify(p))
 zip.file('summary.json',JSON.stringify(p.summary,null,2))
 zip.file('esempower-simulation.R',await exportR(true))
 zip.file('README.txt','Run Rscript esempower-simulation.R in a fresh directory with matching packages. Compare esempower-results.json in the original lab. Partial projects compare the first completed attempts per N. Reruns use the full planned design. Dependencies are not bundled.')
 for(const path of ['LICENSE','AUDIT.md']){const r=await fetch(path);if(!r.ok)throw Error(path+' unavailable');zip.file(path,await r.text())}
 download(name+'.zip',await zip.generateAsync({type:'blob'}),'application/zip')
}
