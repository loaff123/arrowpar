import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {plan,inspect,explain,csv} from "../engine.mjs"
import {cases} from "../cases.mjs"

const example=cases[0].input
// Numerical checkpoints from Moore, table 1, for full odd movements.
// The reference prints four places. Keep the last-digit differences.
const published=[
  [5,2.4845,1.6178],[7,3.4896,1.0491],[9,4.4922,1.1647],[11,5.4938,1.8748],
  [13,6.4948,2.7609],[15,7.4955,3.7014],[17,8.4961,4.6647],[19,9.4965,5.6397],
  [21,10.4969,6.6214],[23,11.4972,7.6075],[25,12.4974,8.5965]
]
const checks=published.map(([t,plain,one])=>{
  const data={tables:t,rounds:t,budget:1,on:[],off:[]}
  const result=plan(data)
  const observed=[result.plain.nominalRms,result.rule.nominalRms]
  assert.equal(result.frontier[1].nominal.ties,t)
  const errors=observed.map((x,i)=>x-[plain,one][i])
  return {t,plain,one,observed,errors}
})
const maxError=Math.max(...checks.flatMap(c=>c.errors.map(Math.abs)))
assert(maxError<=0.0001,"Maximum reference error "+maxError)

let layouts=0, sets=0
for(let t=3;t<=25;t++)for(let r=3;r<=t-1+t%2;r++){
  const config={tables:t,rounds:r,budget:1,on:[],off:[]}
  const movement=inspect(config,[r])
  const played=Array.from({length:2*t},()=>new Set())
  const opponents=new Set(),plays=new Int32Array(t)
  for(const row of movement.rounds){
    assert.equal(new Set(row.flatMap(c=>[c.ns,c.ew])).size,2*t)
    assert.equal(new Set(row.map(c=>c.set)).size,t)
    for(const c of row){
      plays[c.set-1]++
      assert.equal(c.switched,c.round===r)
      opponents.add([Math.min(c.ns,c.ew),Math.max(c.ns,c.ew)].join("-"))
      for(const p of [c.ns,c.ew])played[p-1].add(c.set)
    }
  }
  assert.equal(opponents.size,t*r)
  assert(played.every(a=>a.size===r)&&plays.every(x=>x===r))
  const details=explain(config,[r],null,1,t+1)
  assert.equal(details.filter(x=>x.kind==="head").length,1)
  sets+=t;layouts++
}
const critical=plan({tables:9,rounds:6,budget:2,on:[5],off:[]}).robust
assert.deepEqual(critical.switches,[4,5])
assert.equal(critical.score,1494)
assert.equal(Math.max(...critical.misses.map(m=>m.room)),1458)
assert.equal(critical.worst,1498)
const rows=csv(example,[7,8]).trim().split("\r\n").slice(1)
assert.equal(rows.length,99)
assert.equal(rows.filter(line=>line.endsWith("SWITCH")).length,22)
assert.equal(rows[66],"7,1,7,1,17,17,1,SWITCH")
const invalid=[{tables:2},{tables:26},{rounds:1},{rounds:12},{tables:8,rounds:8},{budget:5},
 {budget:1.1},{on:[1,1]},{on:[0]},{off:[10]},{on:[1,2,3,4]},{on:[1],off:[1]},{off:""},{rounds:NaN},{label:null}]
for(const item of invalid)assert.throws(()=>plan({...example,...item}))
for(const miss of [{round:1,table:1},{round:7,table:12},{round:7},{round:7,table:-1}]){
  assert.throws(()=>inspect(example,[7],miss))
}
assert.throws(()=>explain(example,[7],null,1,1))
assert.throws(()=>inspect(example,[1,1]))
function cli(mode,input){
  const output=spawnSync(process.execPath,["cli.mjs",mode],{encoding:"utf8",input})
  assert.equal(output.signal,null)
  return output
}
const result=plan(example), text=JSON.stringify(result)
assert.equal(cli("--verify",text).status,0)
const faults=[
  text.replace('"tables":11','"tables":11.0000000000000001'),
  text.replace('"budget":3','"budget":3,"bu\\u0064get":3'),
  text.replace('"input":','"input":null,"input":'),
  text.replace('"count":130','"count":129')
]
for(const mutate of [p=>p.robust.worst++,p=>p.nominal.ties--,p=>p.rule.misses[0].table++,
  p=>p.robust.switches.pop(),p=>p.plain.nominalRms+=0.00001,p=>p.frontier.reverse()]){
  const broken=structuredClone(result);mutate(broken);faults.push(JSON.stringify(broken))
}
for(const bad of faults)assert.equal(cli("--verify",bad).status,1)
const event={input:example,switches:[7,8],miss:{round:8,table:3}}
const detail=JSON.parse(cli("--audit",JSON.stringify(event)).stdout)
assert.equal(detail.score,result.robust.misses[1].table)
assert.equal(cli("--csv",JSON.stringify(example)).stdout,csv(example,result.robust.switches))
console.log(JSON.stringify({layouts,sets,invalid:invalid.length,corruptions:faults.length,critical,maxError,checks},null,2))
