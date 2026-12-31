import {openSync,readSync,closeSync} from "node:fs"
import {plan,inspect,csv} from "./engine.mjs"
import {cases} from "./cases.mjs"

function read(path){
  const fd=path?openSync(path,"r"):0, chunks=[]
  try{
    let bytes=0
    for(;;){
      const chunk=Buffer.alloc(65536)
      const n=readSync(fd,chunk)
      if(!n)break
      if((bytes+=n)>2*1024*1024)throw Error("Input exceeds 2 MiB")
      chunks.push(chunk.subarray(0,n))
    }
    const text=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks))
    const value=JSON.parse(text,(key,x,context)=>{
      if(typeof x==="number"&&(!Number.isFinite(x)||
        (!key.endsWith("Rms")&&!/^-?\d+$/.test(context.source))))throw Error("Expected finite RMS or plain integer")
      return x
    })
    // The schema has no string values. Scan quoted keys after syntax
    // validation, decoding escapes before checking each object's names.
    const stack=[]
    for(const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)){
      if(token==="{")stack.push(new Set())
      else if(token==="}")stack.pop()
      else if(stack.length){
        const name=JSON.parse(token),keys=stack.at(-1)
        if(keys.has(name))throw Error("Duplicate key or repeated string")
        keys.add(name)
      }
    }
    return value
  }finally{if(path)closeSync(fd)}
}

function same(a,b,k){
  if(a===b)return true
  if(typeof a==="number"&&typeof b==="number")return k.endsWith("Rms")&&Math.abs(a-b)<1e-12
  return a&&b&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&
    Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(key=>Object.hasOwn(b,key)&&same(a[key],b[key],key))
}
try{
  const [op,file,...extra]=process.argv.slice(2)
  if(extra.length||file&&!["--verify","--csv","--audit"].includes(op))throw Error("Use [input.json | --csv input.json | --audit event.json | --verify report.json]")
  if(op==="--batch"){
    const data=read()
    if(!Array.isArray(data)||data.length>1000)throw Error("Use up to 1000 test rows")
    console.log(JSON.stringify(data.map(({input,switches,miss})=>({result:plan(input),detail:inspect(input,switches,miss)}))))
  }else if(op==="--audit"){
    const event=read(file)
    if(Object.keys(event).sort().join()!=="input,miss,switches")throw Error("Use input, switches and miss")
    console.log(JSON.stringify(inspect(event.input,event.switches,event.miss),null,2))
  }else if(op==="--verify"){
    const report=read(file)
    if(!same(report,plan(report.input),""))throw Error("Report differs from replay")
    console.log("Verified")
  }else if(op==="--csv"){
    const input=read(file)
    process.stdout.write(csv(input,plan(input).robust.switches))
  }else console.log(JSON.stringify(plan(op?read(op):cases[0].input),null,2))
}catch(e){
  console.error(e.message);process.exitCode=1
}
