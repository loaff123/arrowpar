import assert from "node:assert/strict"
import os from "node:os"
import {plan,inspect} from "../engine.mjs"
import {cases} from "../cases.mjs"

const seed=20261231
let state=seed
const integer=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/2**32*n)}
const median=times=>{const sorted=times.slice().sort((a,b)=>a-b),i=times.length/2;return (sorted[i-1]+sorted[i])/2}
// Literal baseline visits every table. It uses no translation symmetry.
function literal(input){
  const {tables:t,rounds:r,budget}=input
  let best=[Infinity], count=0
  const switches=[]
  function search(first){
    const score=inspect(input,switches).score
    let worst=score
    for(const round of switches)for(let table=0;table<=t;table++){
      worst=Math.max(worst,inspect(input,switches,{round,table}).score)
    }
    const cmp=worst-best[0]||score-best[1]||switches.length-best[2]
    if(cmp<=0)best=[worst,score,switches.length,switches.slice()]
    count++
    if(switches.length<budget)for(let i=first;i<=r;i++){
      switches.push(i); search(i+1); switches.pop()
    }
  }
  search(1)
  return {count,best}
}
function fast(input){
  const {count,robust:p}=plan(input)
  return {count,best:[p.worst,p.score,p.switches.length,p.switches]}
}
const small=[]
for(let t=5;t<=9;t++)for(const r of [t-1+t%2,t-2]){
  small.push({tables:t,rounds:r,budget:2,on:[],off:[]})
}
const times={literal:[],fast:[]}
const order=[literal,fast]
for(const f of order)f(small[0])
for(let j=0;j<4;j++){
  const out={}
  for(const f of order){
    const start=performance.now()
    out[f.name]=small.map(f)
    times[f.name].push(performance.now()-start)
  }
  assert.deepEqual(out.fast,out.literal)
  order.reverse()
}

const test=[]
for(let i=0;i<120;i++){
  const t=5+integer(13),r=4+integer(t-4+t%2)
  const budget=1+integer(3)
  const on=i%4===0?[1+integer(r)]:[],off=i%3===0?[1+integer(r)].filter(x=>!on.includes(x)):[]
  test.push({tables:t,rounds:r,budget,on,off})
}
// Compare to the latest legally possible k rounds, with the identical pins.
function late(x,k){
  const s=x.on.slice()
  for(let i=x.rounds;s.length<k;i--)if(!s.includes(i)&&!x.off.includes(i))s.push(i)
  s.sort((a,b)=>a-b)
  return plan({...x,budget:k,on:s}).nominal
}
const totals={betterWorst:0,sameWorst:0,higherNominal:0,moreCalls:0,equalCountBetter:0,distinctChoices:0}
const results=test.map(input=>{
  const {robust:p,nominal,rule,count}=plan(input)
  const same=late(input,p.switches.length)
  assert(p.worst<=rule.worst&&p.worst<=same.worst)
  assert(nominal.score<=p.score&&nominal.score<=rule.score)
  totals[p.worst<rule.worst?"betterWorst":"sameWorst"]++
  totals.higherNominal+=Number(p.score>rule.score)
  totals.moreCalls+=Number(p.switches.length>rule.switches.length)
  totals.equalCountBetter+=Number(p.worst<same.worst)
  totals.distinctChoices+=Number(p.switches.join()!==nominal.switches.join())
  return [input.tables,input.rounds,input.budget,input.on,input.off,count,p.switches,p.score,p.worst,
    rule.switches,rule.score,rule.worst,same.switches,same.worst,nominal.switches,nominal.score]
})
const large=cases.at(-1).input,ms=[]
for(let i=0;i<12;i++){
  const start=performance.now()
  const result=plan(large)
  ms.push(performance.now()-start)
  assert.equal(result.count,15276)
  for(const p of [result.robust,result.nominal])for(const m of p.misses){
    assert.equal(inspect(large,p.switches,{round:m.round,table:0}).score,m.room)
    assert.equal(inspect(large,p.switches,{round:m.round,table:25}).score,m.table)
  }
}
const p95=Math.max(...ms),peakMiB=process.resourceUsage().maxRSS/1024
console.log(JSON.stringify({node:process.version,cpu:os.cpus()[0].model,platform:os.platform(),seed,
  small,times,totals,stress:{input:large,ms,median:median(ms),p95,peakMiB},
  fields:"tables rounds budget on off count robust score worst rule ruleScore ruleWorst equalCountLate lateWorst nominal nominalScore",results}))
assert(p95<2000&&peakMiB<350)
