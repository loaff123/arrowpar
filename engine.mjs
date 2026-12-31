// All public table, pair, board-set and round IDs start at 1.
const seq=n=>Array.from({length:n},(_,i)=>i)
function requireValue(ok,why){if(!ok)throw Error(why)}
function keys(obj,names){
  requireValue(obj && typeof obj==="object" && !Array.isArray(obj) &&
    Object.keys(obj).length===names.length && names.every(k=>Object.hasOwn(obj,k)),"Unexpected fields")
}
const integer=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b
function list(a,r){
  requireValue(Array.isArray(a)&&a.length<=r&&new Set(a).size===a.length&&
    Array.from(a).every(i=>integer(i,1,r)),"Check round numbers and duplicates")
  return a.slice().sort((x,y)=>x-y)
}
function validate(input){
  keys(input,["tables","rounds","budget","on","off"])
  const {tables:t,rounds:r,budget}=input
  requireValue(integer(t,3,25),"Use 3 to 25 tables")
  requireValue(integer(r,3,t-1+t%2),"Too few or too many rounds")
  requireValue(integer(budget,0,Math.min(4,r)),"Invalid switch budget")
  const on=list(input.on,r),off=list(input.off,r)
  requireValue(!on.some(x=>off.includes(x)),"Conflicting pins")
  requireValue(on.length<=budget,"Required switches exceed budget")
  return {tables:t,rounds:r,budget,on,off}
}
const skip=(t,i)=>Number(t%2===0&&i>=t/2)
const rms=(t,r,score)=>Math.sqrt(Math.max(0,score/(t*(2*t-1))-(r*(r-1)/(2*t-1))**2))

// A literal traveller reconstruction for an applied schedule. Also used to
// inspect references that need not obey the search pins (e.g. no switches).
export function inspect(input,switches,miss=null){
  const {tables:t,rounds:r}=validate(input)
  const turns=list(switches,r)
  requireValue(turns.length<=4,"At most four switches")
  if(miss!==null){
    keys(miss,["round","table"])
    requireValue(turns.includes(miss.round)&&integer(miss.table,0,t),"Invalid missed switch")
  }
  const sets=seq(t).map(()=>[])
  const rounds=seq(r).map(i=>seq(t).map(j=>{
    const round=i+1,table=j+1,set=(i+j)%t+1
    const moving=t+1+(j-i-skip(t,i)+t)%t
    const switched=turns.includes(round)&&!(miss?.round===round&&(!miss.table||miss.table===table))
    const cell={round,table,set,ns:switched?moving:table,ew:switched?table:moving,switched}
    sets[set-1].push(cell)
    return cell
  }))
  const matrix=seq(2*t).map(()=>Array(2*t).fill(0))
  function add(a,b,x){matrix[a-1][b-1]+=x;matrix[b-1][a-1]+=x}
  for(const set of sets)for(let j=0;j<r;j++){
    const p=set[j]
    add(p.ns,p.ew,r-1)
    for(let i=0;i<j;i++){
      const q=set[i]
      add(p.ns,q.ns,1);add(p.ew,q.ew,1)
      add(p.ns,q.ew,-1);add(p.ew,q.ns,-1)
    }
  }
  let score=0
  for(let i=0;i<2*t;i++){
    requireValue(matrix[i][i]===0&&matrix[i].reduce((x,y)=>x+y,0)===r*(r-1),"Comparison total mismatch")
    for(let j=0;j<i;j++)score+=matrix[i][j]**2
  }
  return {matrix,mean:r*(r-1)/(2*t-1),rms:rms(t,r,score),score,rounds}
}

export function explain(input,switches,miss,a,b){
  const {rounds,matrix}=inspect(input,switches,miss)
  const {tables:t,rounds:r}=input
  requireValue(integer(a,1,2*t)&&integer(b,1,2*t)&&a!==b,"Choose different pairs")
  const cells=rounds.flat()
  const details=seq(t).map(i=>{
    const set=i+1
    const find=p=>cells.find(c=>c.set===set&&(c.ns===p||c.ew===p))
    const x=find(a), y=find(b)
    if(!x||!y)return {set,value:0,kind:"absent"}
    if(x===y)return {set,value:r-1,kind:"head"}
    if((x.ns===a)===(y.ns===b))return {set,value:1,kind:"same"}
    return {set,value:-1,kind:"opposite"}
  })
  requireValue(details.reduce((s,x)=>s+x.value,0)===matrix[a-1][b-1],"Traveller mismatch")
  return details
}

export function csv(input,switches){
  const rows=inspect(input,switches).rounds.flat().map(c=>
    [c.round,c.table,c.set,c.table,Math.max(c.ns,c.ew),c.ns,c.ew,c.switched?"SWITCH":"NORMAL"].join(","))
  return ["round,table,set,stationary,moving,scored_ns,scored_ew,arrow",...rows,""].join("\r\n")
}

// All board sets are translations of set 1. One bin represents a whole
// orbit of unordered pairs. Within one field use the smaller cyclic lag.
// Across the two fields keep the signed offset (moving minus stationary).
function evaluator(t,r){
  const size=3*t, base=new Int32Array(size), weights=new Int32Array(size).fill(t)
  if(t%2===0)weights[t/2]=weights[t+t/2]=t/2
  const lag=(a,b)=>Math.min(Math.abs(a-b),t-Math.abs(a-b))
  const cross=(a,b)=>2*t+(b-a+t)%t
  const S=seq(r).map(i=>(t-i)%t), M=seq(r).map(i=>(2*t-2*i-skip(t,i))%t)
  const factors=[],byRound=seq(r).map(()=>[])
  for(let i=0;i<r;i++){
    base[cross(S[i],M[i])]+=r-1
    for(let j=0;j<i;j++){
      const f={bits:(1<<i)|(1<<j),a:lag(S[i],S[j]),b:t+lag(M[i],M[j]),
        c:cross(S[i],M[j]),d:cross(S[j],M[i])}
      factors.push(f);byRound[i].push(f);byRound[j].push(f)
    }
  }
  // In a half-turn orbit the translation by T/2 repeats the same pair.
  return mask=>{
    // Each live evaluator owns its histogram. A forced switch can cause a
    // nested evaluation of a room omission missing from the legal pool.
    const bins=base.slice()
    for(const f of factors){
      const bits=mask&f.bits, s=bits===0||bits===f.bits?1:-1
      bins[f.a]+=s;bins[f.b]+=s;bins[f.c]-=s;bins[f.d]-=s
    }
    if(t%2===0){bins[t/2]*=2;bins[t+t/2]*=2}
    let score=0
    for(let k=0;k<size;k++)score+=weights[k]*bins[k]**2
    // A single table omission reverses four distinct comparisons for each
    // other result on its set. Each entry changes from x to x - 2*sign.
    function single(i){
      let total=score
      for(const f of byRound[i]){
        const s=(mask&f.bits)===f.bits?1:-1
        total+=16-4*s*(bins[f.a]+bins[f.b]-bins[f.c]-bins[f.d])
      }
      return total
    }
    return {score,single}
  }
}

function leader(pool,robust){
  const primary=robust?"worst":"score",secondary=robust?"score":"worst"
  let best,ties=0
  for(const p of pool){
    const cmp=best?p[primary]-best[primary]||p[secondary]-best[secondary]||
      p.switches.length-best.switches.length:-1
    if(cmp<=0){
      // Candidates of each size arrive in ascending lexicographic order.
      best=p;ties=cmp===0?ties+1:1
    }
  }
  return {...best,ties}
}
export function plan(raw){
  const input=validate(raw)
  const {tables:t,rounds:r,on,off,budget}=input
  const compute=evaluator(t,r),cache=new Map()
  function evaluate(switches){
    const mask=switches.reduce((s,i)=>s|(1<<(i-1)),0)
    const {score,single}=compute(mask)
    cache.set(mask,score)
    let worst=score
    const misses=switches.map(round=>{
      const omitted=mask^(1<<(round-1))
      const table=single(round-1)
      let room=cache.get(omitted)
      if(room===undefined){room=compute(omitted).score;cache.set(omitted,room)}
      worst=Math.max(worst,room,table)
      return {round,room,table,roomRms:rms(t,r,room),tableRms:rms(t,r,table)}
    })
    return {switches,score,worst,nominalRms:rms(t,r,score),worstRms:rms(t,r,worst),misses}
  }
  const free=seq(r).map(i=>i+1).filter(x=>!on.includes(x)&&!off.includes(x))
  const groups=[],all=[],extra=[]
  for(let k=on.length;k<=Math.min(budget,on.length+free.length);k++){
    const pool=[]
    function choose(start,left){
      if(!left){
        const candidate=evaluate([...on,...extra].sort((x,y)=>x-y))
        pool.push(candidate);all.push(candidate)
        return
      }
      for(let j=start;j<=free.length-left;j++){
        extra.push(free[j]);choose(j+1,left-1);extra.pop()
      }
    }
    choose(0,k-on.length)
    groups.push({k,count:pool.length,nominal:leader(pool,false),robust:leader(pool,true),last:pool.at(-1)})
  }
  const target=Math.max(on.length,Math.min(groups.at(-1).k,Math.round(r/8)))
  const rule=groups[target-on.length].last
  const result={input,count:all.length,nominal:leader(all,false),robust:leader(all,true),rule,
    plain:evaluate([]),frontier:groups.map(({last,...rest})=>rest)}
  for(const p of [result.nominal,result.robust,rule,result.plain]){
    requireValue(inspect(input,p.switches).score===p.score,"Compressed score mismatch")
  }
  return result
}
