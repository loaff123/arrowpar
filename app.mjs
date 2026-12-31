import {inspect,explain,csv} from './engine.mjs'
import {cases} from './cases.mjs'

const $=id=>document.getElementById(id)
const range=n=>Array.from({length:n},(_,i)=>i+1)
const pad=x=>String(x).padStart(2,'0')
const fmt=x=>x.toFixed(3)
const sign=x=>x>0?'+'+x:String(x)
const names=['robust','nominal','rule','plain']
const words={
  stale:['Unapplied edits. Downloads still use the setup shown here.','修改尚未应用。下载内容仍按此处显示的场次设置生成。'],
  mode:['Duplicate bridge · Pairs','复式桥牌 · 双人赛'],
  title:['Plan a Mitchell movement','米切尔移位规划'],
  intro:['Choose when to switch the arrows. See what changes if one table or the whole room misses a call.','安排每轮换向，比较单桌或全场漏换一次对均衡度的影响。'],
  choose:['Example session','示例场次'],config:['Session setup','场次设置'],
  tables:['Full tables','整桌数'],rounds:['Rounds','轮数'],budget:['Max calls','换向上限'],
  pin:['Round constraints','指定轮次'],
  pinHelp:['Tap a round to cycle through three options. A call switches every table for that round.','点选轮次循环切换三种状态。每次通知全场在该轮换向。'],
  free:['○ Free','○ 自由'],on:['+ Must switch','+ 必须换向'],off:['× Keep normal','× 保持原向'],
  apply:['Find plans','计算方案'],pending:['Edits pending. Results still show the last applied setup.','有未应用的修改，仍显示上次计算结果。'],
  csv:['↓ Planned CSV','↓ 计划移位表 CSV'],json:['↓ Download analysis JSON','↓ 下载分析 JSON'],
  plan:['Strategy','策略'],switched:['Switch in','换向轮次'],clean:['As planned','正常执行'],worst:['Worst','最差情况'],
  measure:['Lower RMS imbalance is better. The worst case includes correct play and one missed switch, at a single table or across the room.','均方根失衡度越小越好。最差情况涵盖正常执行、单桌或全场漏换一次。'],
  exact:['Calls','次数'],
  frontier:['Compare by number of calls','按换向次数比较'],
  robust:['Robust','稳健优先'],nominal:['Planned','正常优先'],rule:['⅛ rule','八分之一'],plain:['No calls','不换向'],
  audit:['Replay the movement','复盘移位'],
  auditHelp:['Try one omission in the selected plan. Both downloads keep the original instructions.','在当前方案中模拟一次漏换。下载内容保持原计划。'],
  miss:['Missed round','漏换轮次'],table:['Where','漏换范围'],rms:['RMS now','现失衡度'],
  heat:['Matchpoint comparisons','比赛分比较值'],
  heatHelp:['Select a cell or use arrow keys to compare two pairs. The values measure exposure, not points won.','点选方格或用方向键比较两对选手。数值反映彼此竞争程度，不能用来判定胜负。'],
  lower:['Below','低于'],higher:['Above','高于'],compare:['Inside one comparison','逐组对照'],
  a:['Pair A','甲对'],b:['Pair B','乙对'],total:['Total','合计'],
  set:['Set','牌组'],relation:['Relation','关系'],value:['Weight','权重'],
  head:['Direct opponents','直接对手'],same:['Same direction','同向'],opposite:['Opposite, other table','异桌反向'],absent:['Not both present','未共同打过'],
  movement:['Show table assignments','查看各桌移位表'],
  movementHelp:['This preview includes the replayed omission. NS and EW are the directions used for scoring.','预览包含本次模拟的漏换。南北、东西指计分方向。'],
  round:['Round','轮次'],desk:['Table','桌号'],ns:['NS','南北'],ew:['EW','东西'],arrow:['Arrow','牌套'],
  scope:['For equal-sized board sets and full tables. Arrow switches exchange scoring directions without changing the movement. Scores follow Moore’s comparison model. Check club rules before use. Calculated locally.','适用于牌组大小相等、无缺桌的场次。换向只交换计分方向，移位规则不变。采用 Moore 比较模型，使用前请核实俱乐部规则。仅在当前设备计算。']
}
let zh=false, current=0, result, strategy='robust', pins=[], active, replay=null
const t=(en,cn)=>zh?cn:en
const w=k=>t(...words[k])
const session=()=>result.input
const selected=()=>result[strategy]
const opts=(element,list,value)=>{
  element.replaceChildren(...list.map(([n,s])=>new Option(s,String(n))))
  element.value=String(value)
}
const table=(headers,rows)=>'<table><thead><tr>'+headers.map(k=>'<th scope="col">'+w(k)+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>i?'<td>'+x+'</td>':'<th scope="row">'+x+'</th>').join('')+'</tr>').join('')+'</tbody></table>'
const numbers=()=>['tables','rounds','budget'].map(id=>$(id).valueAsNumber)
function bounds(){
  const [n,r]=numbers()
  const valid=Number.isInteger(n)&&n>=3&&n<=25
  const max=valid?n-1+n%2:25
  const cap=Number.isInteger(r)&&r===3?3:4
  $('rounds').max=max
  $('budget').max=cap
  $('bounds').textContent=t('3–25 tables · 3–'+max+' rounds · 0–'+cap+' calls.','3–25 桌 · 3–'+max+' 轮 · 0–'+cap+' 次换向。')+
   (valid&&n%2===0&&r>n/2?t(' Moving pairs skip a table after round '+n/2+'.',' 流动对在第 '+n/2+' 轮后多跳一桌。'):'')
}
function pinButton(btn,n){
  const state=pins[n]||'free'
  btn.dataset.pin=state
  btn.setAttribute('aria-label',w('round')+' '+n+' · '+w(state))
}
function renderPins(){
  const r=$('rounds').valueAsNumber
  const count=Number.isInteger(r)&&r>=3&&r<=25?r:0
  $('pins').replaceChildren(...range(count).map(n=>{
    const b=document.createElement('button')
    b.type='button';b.textContent=pad(n);b.dataset.round=n
    pinButton(b,n)
    b.onclick=()=>{
      pins[n]={free:'on',on:'off',off:'free'}[b.dataset.pin]
      pinButton(b,n);pending()
    }
    return b
  }))
}
function pending(){
  $('error').hidden=true
  $('pending').hidden=$('stale').hidden=false
}
for(const id of ['tables','rounds','budget'])$(id).oninput=()=>{
  pending();bounds()
  if(id==='rounds')renderPins()
}
function message(error){
  const [n]=numbers()
  const reasons={
    'Use 3 to 25 tables':t('Use 3–25 full tables.','整桌数须为 3 至 25。'),
    'Too few or too many rounds':t('Use 3–'+(n-1+n%2)+' rounds.','轮数须为 3 至 '+(n-1+n%2)+'。'),
    'Invalid switch budget':t('Check the maximum number of calls.','请检查换向上限。'),
    'Required switches exceed budget':t('More rounds are pinned on than the allowed calls.','指定的换向次数超过上限。')
  }
  return reasons[error]||error
}
const worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'})
let request=0, choice=0
function busy(state){
  $('apply').dataset.state=state
  const running=state==='busy'
  for(const element of document.querySelectorAll('form input,form button,#lang,#json,#csv'))element.disabled=running
  $('apply').textContent=running?t('Checking plans…','正在计算…'):w('apply')
}
function load(input,index){
  choice=index
  $('error').hidden=true
  busy('busy')
  worker.postMessage({id:++request,input})
}
worker.onmessage=({data})=>{
  if(data.id!==request)return
  busy(data.error?'invalid':'idle')
  if(data.error){
    $('error').dataset.reason=data.error
    $('error').textContent=message(data.error)
    $('error').hidden=false
    $('scenario').value=String(current)
    return
  }
  accept(data.result,choice)
  for(const panel of document.querySelectorAll('.results,.audit'))panel.inert=false
}
worker.onerror=()=>{
  busy('invalid')
  $('error').dataset.reason='Worker unavailable. Serve this site over HTTP.'
  $('error').textContent=t($('error').dataset.reason,'计算线程不可用，请通过 HTTP 服务打开本站。')
  $('error').hidden=false
}
function accept(next,index){
  current=index;result=next;strategy='robust'
  const c=session()
  for(const k of ['tables','rounds','budget'])$(k).value=c[k]
  pins=[]
  for(const k of ['on','off'])for(const n of c[k])pins[n]=k
  $('pending').hidden=$('stale').hidden=$('error').hidden=true
  render(true)
}
document.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const [tables,rounds,budget]=numbers()
  const pinList=state=>pins.flatMap((x,i)=>x===state&&i<=rounds?[i]:[])
  load({tables,rounds,budget,on:pinList('on'),off:pinList('off')},-1)
}
$('scenario').onchange=e=>{
  const i=Number(e.target.value)
  if(i>=0)load(cases[i].input,i)
  else if(result)load(result.input,-1)
}
$('lang').onclick=()=>{if(result){zh=!zh;render(false)}}
function render(reset){
  document.documentElement.lang=zh?'zh-CN':'en'
  document.title=t('ArrowPar · Mitchell movements','ArrowPar · 米切尔移位')
  $('lang').textContent=t('简体中文','English');$('lang').lang=t('zh-CN','en')
  for(const el of document.querySelectorAll('[data-k]'))el.textContent=w(el.dataset.k)
  if(!$('error').hidden)$('error').textContent=message($('error').dataset.reason)
  const examples=cases.map((c,i)=>[i,t(c.en,c.zh)])
  if(current<0)examples.push([-1,t('Custom session','自定义场次')])
  opts($('scenario'),examples,current)
  bounds();renderPins()
  const f=result.frontier
  $('frontier').innerHTML=table(['exact','plan','clean','worst'],f.flatMap(row=>['nominal','robust'].map(k=>
    [row.k,w(k)+"<br>"+(row[k].switches.join(", ")||"—"),fmt(row[k].nominalRms),fmt(row[k].worstRms)])))
  choose(reset)
}
for(const name of names)$(name).onclick=()=>{strategy=name;choose(true)}
function choose(reset){
  const c=session(), p=selected()
  $('session').textContent=t(c.tables+' tables · '+c.rounds+' rounds',c.tables+' 桌 · '+c.rounds+' 轮')
  $('resultTitle').textContent=t('Switch rounds','换向轮次')
  $('calls').innerHTML=range(c.rounds).map(n=>{
    const on=p.switches.includes(n)
    return '<span class="'+(on?'switch':'')+'">'+pad(n)+'<small aria-hidden="true">'+(on?'↔':'·')+'</small></span>'
  }).join('')
  const rounds=p.switches.join(', ')
  const summary=p.switches.length?t('Switch in '+rounds,'第 '+rounds+' 轮换向'):t('Keep normal throughout','全程保持原向')
  $('count').textContent=summary+t(' · '+result.count+' legal plans',' · 共 '+result.count+' 种可行方案')
  $('unmixed').hidden=p.switches.length>0&&p.switches.length<c.rounds
  $('unmixed').textContent=t('Fixed directions. Use this as a two-winner reference, not a combined ranking.','计分方向固定。仅供双冠军赛对照，不能据此合并排名。')+
    (strategy==='plain'?t(' This CSV ignores required switches.',' 该 CSV 忽略强制换向。'):'')
  for(const key of names){
    const x=result[key]
    $(key).setAttribute('aria-pressed',key===strategy)
    $(key).innerHTML=[w(key),x.switches.join(', ')||'—',fmt(x.nominalRms),fmt(x.worstRms)].map(s=>'<span>'+s+'</span>').join('')
    $(key).setAttribute('aria-label',[w(key),w('switched')+' '+(x.switches.join(', ')||'—'),w('clean')+' '+fmt(x.nominalRms),w('worst')+' '+fmt(x.worstRms)].join('. '))
  }
  $('focusPlan').textContent={
    robust:t('Minimizes worst imbalance.','优先降低最差情况的失衡度。'),
    nominal:t('Minimizes imbalance with all calls followed.','优先降低正常执行时的失衡度。'),
    rule:t('One eighth of rounds, rounded and fitted to the constraints. Optional calls are placed last.','总轮数的八分之一，四舍五入并按约束调整，优先安排在末轮。'),
    plain:t('Reference only. Ignores required switches.','仅供对照，忽略强制换向要求。')
  }[strategy]+(p.ties?t(p.ties===1?' This optimum is unique.':' '+p.ties+' plans tie for best.',p.ties===1?' 最优方案唯一。':' 同等最优方案共 '+p.ties+' 种。'):'')
  if(reset)replay=null
  opts($('miss'),[[0,t('None','无')],...p.switches.map(n=>[n,String(n)])],replay?.round||0)
  $('miss').disabled=p.switches.length===0
  opts($('table'),[[0,t('All tables','全场')],...range(c.tables).map(n=>[n,w('desk')+' '+n])],replay?.table||0)
  const pairs=range(2*c.tables).map(n=>[n,String(n)])
  opts($('pairA'),pairs,reset?1:$('pairA').value)
  opts($('pairB'),pairs,reset?c.tables+1:$('pairB').value)
  opts($('round'),range(c.rounds).map(n=>[n,String(n)]),reset?p.switches[0]||1:$('round').value)
  $('groups').textContent=t('Stationary 1–'+c.tables+' · Moving '+(c.tables+1)+'–'+2*c.tables,'固定对 1–'+c.tables+' · 流动对 '+(c.tables+1)+'–'+2*c.tables)
  $('formula').textContent=t('On a shared set, direct opponents count +'+(c.rounds-1)+'. At other tables, the same direction counts +1 and opposite directions −1.','每组牌中，直接对手计 +'+(c.rounds-1)+'。异桌同向计 +1，异桌反向计 −1。')
  audit()
}
function incident(){
  const round=Number($('miss').value)
  replay=round?{round,table:Number($('table').value)}:null
  if(round)$('round').value=round
  audit()
}
$('miss').onchange=incident
$('table').onchange=incident
function audit(){
  active=inspect(session(),selected().switches,replay)
  const count=selected().switches.length
  const missed=replay?.table===0
  const fixed=missed?(count===1):(!replay&&(count===0||count===session().rounds))
  $('unmixedReplay').hidden=!fixed
  $('unmixedReplay').textContent=t('Directions remain separate in this replay. Treat it as a two-winner reference.','本次复盘中两个方向没有混合，仅供双冠军赛对照。')
  $('table').disabled=!replay
  $('rms').textContent=fmt(active.rms)
  $('mean').textContent=t('Mean ','均值 ')+fmt(active.mean)
  const {matrix,mean}=active
  const ids=range(matrix.length)
  const scale=Math.max(1,...matrix.flatMap((row,i)=>row.map((x,j)=>i===j?0:Math.abs(x-mean))))
  const fill=x=>{
    const f=Math.abs(x-mean)/scale
    return 'hsl('+(x<mean?'12 79% '+(96-23*f):'160 42% '+(96-38*f))+'%)'
  }
  const split=n=>n===session().tables+1
  const th=n=>'<th scope="col" class="'+(split(n)?'cut':'')+'">'+n+'</th>'
  const cell=(a,b)=>{
    const x=matrix[a-1][b-1]
    return '<td class="'+(split(b)?'cut':'')+'">'+(a===b?'<span class="blank">·</span>':
      '<button tabindex="-1" data-a="'+a+'" data-b="'+b+'" aria-label="'+w('a')+' '+a+', '+w('b')+' '+b+', '+w('total')+' '+x+'" style="background:'+fill(x)+'">'+x+'</button>')+'</td>'
  }
  $('matrix').innerHTML='<table aria-labelledby="matrixTitle" style="min-width:'+((matrix.length+1)*25)+'px"><thead><tr><th scope="col">#</th>'+ids.map(th).join('')+
    '</tr></thead><tbody>'+ids.map(a=>'<tr class="'+(split(a)?'divider':'')+'"><th scope="row">'+a+'</th>'+ids.map(b=>cell(a,b)).join('')+'</tr>').join('')+'</tbody></table>'
  detail()
  sheet()
}
function getCell(a,b){return $('matrix').querySelector('[data-a="'+a+'"][data-b="'+b+'"]')}
function detail(){
  const a=Number($('pairA').value),b=Number($('pairB').value)
  const rows=explain(session(),selected().switches,replay,a,b)
  $('total').textContent=String(active.matrix[a-1][b-1])
  $('detail').innerHTML=table(['set','relation','value'],rows.map(r=>[r.set,w(r.kind),sign(r.value)]))
  const last=$('matrix').querySelector('[aria-pressed=true]')
  if(last){last.tabIndex=-1;last.removeAttribute('aria-pressed')}
  const next=getCell(a,b)
  next.tabIndex=0;next.setAttribute('aria-pressed','true')
  const board=$('matrix'), box=board.getBoundingClientRect(), pos=next.getBoundingClientRect()
  if(pos.left<box.left+25||pos.right>box.right-4)board.scrollLeft+=pos.left-box.left-box.width/2
  if(pos.top<box.top+25||pos.bottom>box.bottom-4)board.scrollTop+=pos.top-box.top-box.height/2
}
for(const id of ['pairA','pairB'])$(id).onchange=()=>{
  const other=$(id==='pairA'?'pairB':'pairA')
  if($(id).value===other.value)other.value=String(Number(other.value)%active.matrix.length+1)
  detail()
}
$('matrix').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  $('pairA').value=b.dataset.a;$('pairB').value=b.dataset.b;detail()
}
$('matrix').onkeydown=e=>{
  const delta={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key]
  if(!delta||!e.target.matches('button'))return
  e.preventDefault()
  let a=Number(e.target.dataset.a),b=Number(e.target.dataset.b)
  do{a+=delta[0];b+=delta[1]}while(a===b)
  const next=getCell(a,b)
  if(next){next.click();next.focus({preventScroll:true})}
}
function sheet(){
  const rows=active.rounds[Number($('round').value)-1]
  $('roundSheet').innerHTML=table(['desk','set','ns','ew','arrow'],rows.map(c=>[c.table,c.set,c.ns,c.ew,c.switched?t('Switch','换向'):t('Normal','原向')]))
}
$('round').onchange=sheet
function download(suffix,type,text){
  const url=URL.createObjectURL(new Blob([text],{type}))
  const a=document.createElement('a')
  a.href=url;a.download='arrowpar-'+suffix;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
$('csv').onclick=()=>download(strategy+'.csv','text/csv;charset=utf-8',csv(session(),selected().switches))
$('json').onclick=()=>download('analysis.json','application/json',JSON.stringify(result,null,2)+'\n')
for(const el of document.querySelectorAll('[data-k]'))el.textContent=w(el.dataset.k)
for(const panel of document.querySelectorAll('.results,.audit'))panel.inert=true
opts($('scenario'),cases.map((c,i)=>[i,c.en]),0)
load(cases[0].input,0)
