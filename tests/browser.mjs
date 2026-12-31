import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {cases} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","worker.mjs","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/arrowpar/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 await Promise.all([1280,390,320].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(30000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    const [dl]=await Promise.all([page.waitForEvent("download"),get("json").click()])
    await dl.saveAs(file)
    assert.deepEqual(JSON.parse(readFileSync(file)).input,expected)
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
  }
  const ready=async(state="idle")=>page.locator('#apply[data-state="'+state+'"]').waitFor()
  const choose=async i=>{await get("scenario").selectOption(String(i));await ready()}
  const mod=await import("../engine.mjs")
  const checkCSV=async (input,switches)=>{
    const [dl]=await Promise.all([page.waitForEvent("download"),get("csv").click()])
    assert.equal(readFileSync(await dl.path(),"utf8"),mod.csv(input,switches))
  }
  await page.goto(url,{waitUntil:"networkidle"})
  await ready()
  assert.equal(await page.locator("html").getAttribute("lang"),"en")
  await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
  await shot("demo")
  await page.locator("summary").first().press("Enter")
  assert.match(await get("frontier").innerText(),/7, 8/)
  await audit()
  const first=cases[0].input
  await download("demo",first)
  await get("nominal").click()
  assert.equal(await get("rms").innerText(),"2.647")
  await get("miss").selectOption("8")
  assert(await get("unmixedReplay").isVisible())
  assert.equal(await get("rms").innerText(),"4.531")
  await get("robust").click()
  await get("miss").selectOption("7")
  await get("table").selectOption("2")
  const missed=mod.inspect(first,[7,8],{round:7,table:2})
  assert.equal(await get("rms").innerText(),missed.rms.toFixed(3))
  assert.equal(await get("round").inputValue(),"7")
  await page.locator("summary").last().click()
  assert.equal(await get("roundSheet").locator("tbody tr").nth(1).locator("td").last().innerText(),"Normal")
  await page.locator('#matrix button[tabindex="0"]').press("ArrowRight")
  assert.equal(await get("pairB").inputValue(),"13")
  assert.equal(+await get("total").innerText(),missed.matrix[0][12])
  await get("pairA").selectOption("13")
  assert.equal(await get("pairB").inputValue(),"14")
  await checkCSV(first,[7,8])
  await get("plain").click()
  assert(await get("unmixed").isVisible())
  await get("rule").click()
  await checkCSV(first,[9])
  for(const i of [1,2,3,4]){
    await choose(i)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await download("case"+i,cases[i].input)
  }
  await choose(0)
  await get("lang").click()
  assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN")
  await page.evaluate(()=>scrollTo(0,0))
  await shot("zh");await audit()
  const pin=page.locator('#pins button[data-round="1"]')
  await pin.press("Space")
  assert(await get("stale").isVisible())
  await get("budget").fill("0")
  await get("apply").click();await ready("invalid")
  assert(await get("error").isVisible())
  assert.match(await get("error").innerText(),/上限/)
  await get("budget").fill("2")
  await get("apply").click();await ready()
  await download("pinned",{...first,budget:2,on:[1]})
  await pin.press("Enter")
  assert.equal(await pin.getAttribute("data-pin"),"off")
  await get("apply").click();await ready()
  await download("blocked",{...first,budget:2,off:[1]})
  await get("scenario").selectOption("4")
  await choose(2)
  assert.equal(await get("tables").inputValue(),"12")
  await page.reload({waitUntil:"networkidle"})
  await ready()
  assert.equal(await get("scenario").inputValue(),"0")
  // Fetch through the same browser connection as the site. The separate
  // Node API client can lack the browser's network route on hosted systems.
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }))
} finally {await browser.close();server?.close()}
