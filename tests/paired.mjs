// node tests/paired.mjs /path/to/pairs > checks.json
// Each directory contains browser.esempower and esempower-results.json.
import fs from 'node:fs'
import path from 'node:path'
import {analyze} from '../audit.mjs'
import {createHash} from 'node:crypto'
const engine=native=>createHash('sha256').update(fs.readFileSync(native?'R/native-ordinal.R':'R/engine.R')).digest('hex')
const root=process.argv[2]
const results=[]
for(const folder of fs.readdirSync(root).sort()){
 const dir=path.join(root,folder)
 if(!fs.statSync(dir).isDirectory())continue
 const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'))
 const {s}=read('browser.esempower')
 if(s.engineHash!==engine(s.c.ordinalEngine)||s.rows.some(r=>r.done!==s.c.reps))throw Error('Different release or incomplete run in '+folder)
 const report=analyze(s,read('esempower-results.json'))
 if(report.groups.some(g=>g.comparison.statusDifferences||g.comparison.availabilityDifferences||!g.stats.valid))process.exitCode=1
 results.push({folder,...report})
}
if(!results.length)throw Error('No pairs found')
console.log(JSON.stringify(results,null,2))
