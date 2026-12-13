'use strict'
const $=id=>document.getElementById(id)
const g=Geometry(), solver=Solver(g)
const designs=DesignFiles(g,solver)
const motionCheck=MotionCheck(g)
const unfold=Unfold(g)
const manual=Manual(g)
const {add,sub,mul,norm,rotate}=g
const icons={
  moon:'M20.9 13.4A9 9 0 0 1 10.6 3.1 9 9 0 1 0 20.9 13.4Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  help:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20 M9 9a3 3 0 1 1 4 2.8Q12 12 12 14 M12 17v.1',
  reset:'M3 4v6h6 M4 9a9 9 0 1 1 1 9',
  download:'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',
  folder:'M3 18V5h7l2 3h9v3M3 19l3-8h16l-3 8Z',
  save:'M4 3h12l5 5v13H3V3Z M8 3v6h8V3 M7 21v-8h10v8',
  pair:'M3 3h18v18H3z M3 13l8-5 10 5M11 8l2-5M11 8l3 13',
  play:'M6 3l14 9-14 9z',pause:'M8 4v16M16 4v16',
  reverse:'M3 8h18l-5-5M21 16H3l5 5',
  tiles:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  view:'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M14 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  pencil:'M4 15 16 3q1-1 2 0l3 3q1 1 0 2L9 20l-6 1z M14 5l5 5',
  surface:'M12 2 2 18l13 4 7-7z M12 2l3 20M2 18l20-3',
  envelope:'M2 5h20v14H2zM2 5l10 8L22 5',
  spark:'M10 5q1 8 8 9-7 1-8 8-1-7-8-8 7-1 8-9z M18 2v6m-3-3h6',
  fit:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
  down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',plus:'M4 12h16M12 4v16',minus:'M4 12h16',close:'M5 5l14 14M5 19 19 5'
}
function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
function setTheme(theme) {
  document.documentElement.dataset.theme=theme
  const dark=theme==='dark',button=$('theme')
  button.innerHTML=icon(dark?'sun':'moon')
  button.title=dark?'Switch to light mode':'Switch to dark mode'
  button.setAttribute('aria-label',button.title)
}
setTheme(document.documentElement.dataset.theme)
systemDark.addEventListener('change',e=>{
  if (!themeChoice) setTheme(e.matches?'dark':'light')
})
$('theme').onclick=()=>{
  themeChoice=document.documentElement.dataset.theme==='dark'?'light':'dark'
  setTheme(themeChoice)
  try { localStorage.setItem('hingelab.theme',themeChoice) } catch {}
}
const regular=(n,r=1)=>Array.from({length:n},(_,i)=>rotate([0,-r],i*2*Math.PI/n))
const presets={
  Square:[[0,0],[1,0],[1,1],[0,1]],
  Triangle:regular(3),
  Rectangle:[[0,0],[1.6,0],[1.6,1],[0,1]],
  Pentagon:regular(5), Hexagon:regular(6), Octagon:regular(8), Circle:regular(64),
  Kite:[[0,-1],[.82,-.2],[0,1.5],[-.82,-.2]],
  House:[[0,0],[1,-.8],[2,0],[2,1.5],[0,1.5]],
  Arrow:[[0,0],[1.3,0],[1.3,-.55],[2.45,.5],[1.3,1.55],[1.3,1],[0,1]],
  'Fish sketch':[[0,0],[.85,.57],[1.8,.04],[2.75,.38],[3,.82],[2.45,1.36],[1.63,1.49],[.85,1],[0,1.57],[.23,.78]],
  Star:regular(10).map((p,i)=>mul(p,i%2?.48:1))
}
const ink='#1b303b',colors=['#ff8068','#ffc653','#49bfad','#989cf1']
const letters=['A','B']
const examples=[
  {names:['Square','Triangle'],model:g.dudeney(),
    source:'Henry E. Dudeney · “Puzzles and prizes,” Weekly Dispatch (1902)',
    title:'Diagram in Akiyama, Demaine & Langerman, Fig. 1',
    url:'https://arxiv.org/pdf/1803.01172#page=1'},
  ...Examples(g),...SurfaceExamples(g)
]
const preset=name=>({name,poly:presets[name]})
const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
let shapes=[preset('Square'),preset('Triangle')], count=2
let mode='pair',side=0,zoom=1,pan=[0,0],result,nets,worker
let beforeLift
let editingCuts=false,registration,handles,gesture,selected
const past=[],future=[]
const pct=x=> (Math.sqrt(x)*100).toFixed(2)+'%'
const bounds=p=>{
  const xs=p.map(v=>v[0]),ys=p.map(v=>v[1])
  const l=Math.min(...xs),t=Math.min(...ys),r=Math.max(...xs),b=Math.max(...ys)
  return {w:r-l,h:b-t,c:[(l+r)/2,(t+b)/2]}
}
function centerMap(poly,w,h) {
  const box=bounds(poly), s=Math.min(w/box.w,h/box.h)
  return p=>mul(sub(p,box.c),s)
}
function thumb(poly) {
  const map=centerMap(poly,24,24)
  return `<svg class="thumb" viewBox="-15 -15 30 30"><polygon points="${poly.map(map).join(' ')}" stroke-width="1.5" stroke-linejoin="round"/></svg>`
}
function select(id,value) {
  for (const b of $(id).children) b.classList.toggle('active',b.dataset.value==value)
}
function group(id,action) {
  $(id).onclick=e=>{
    const b=e.target.closest('button')
    if (!b) return
    select(id,b.dataset.value)
    action(b.dataset.value)
  }
}
function closeMenus() {
  document.querySelectorAll('.menu').forEach(m=>m.remove())
}
function inputs() {
  settings()
  $('singleNote').hidden=count===2
  $('priority').hidden=count===1
  $('inputs').innerHTML=shapes.slice(0,count).map(({name,poly},i)=>`
    <div class="input">
      <button class="choose" aria-label="Choose shape ${letters[i]}">${thumb(poly)}<span><small>Shape ${letters[i]}</small>${escapeText(name)}</span>${icon('down')}</button>
      <button class="icon" title="Draw or edit shape ${letters[i]}" aria-label="Edit shape ${letters[i]}">${icon('pencil')}</button>
    </div>`).join('')
  document.querySelectorAll('.input').forEach((el,i)=>{
    el.querySelector('.icon').onclick=()=>edit(i)
    el.querySelector('.choose').onclick=()=>{
      const wasOpen=el.querySelector('.menu')
      closeMenus()
      if (wasOpen) return
      const menu=document.createElement('div')
      menu.className='menu pop'
      for (const [name,poly] of Object.entries(presets)) {
        const b=document.createElement('button')
        b.innerHTML=thumb(poly)+name
        b.onclick=()=>{ shapes[i]=preset(name); changed() }
        menu.append(b)
      }
      el.append(menu)
    }
  })
}
function changed() {
  inputs()
  setMode('pair')
  search()
}
const {bendLimits}=designs
function searchSettings() {
  const family=$('family').value
  return {family,weight:1-$('weight').value/100,
    angles:family==='custom' ? [+$('angleA').value,+$('angleB').value] : undefined,
    bends:bendLimits[$('bends').value]??null,clear:!$('clear').disabled && $('clear').checked}
}
function options(config=searchSettings()) {
  return {...config,polygons:shapes.slice(0,count).map(s=>s.poly)}
}
function showProgress(progress) {
  const busy=progress!=null
  const label=busy ? `Optimizing… ${Math.round(progress*100)}%` :
    'Optimize shapes'
  $('lift').hidden=busy || (!beforeLift && result.model.family!=='pgg')
  $('lift').textContent=beforeLift?'Return to projective plane':'Try double cover'
  $('liftNote').hidden=$('lift').hidden
  $('liftNote').textContent=beforeLift?'Each outline contains two copies of the original tile, one flipped.':
    'Join each tile to its glide reflection and test the two larger outlines for an exact hinged dissection.'
  $('adopt').hidden=busy || !result.manual || result.adopted
  $('saveDesign').disabled=$('solve').disabled=busy
  surfaceControls()
  $('solve').querySelector('span').textContent=label
  $('optimizing').hidden=!busy
  $('optimizing').textContent=busy ? label : ''
  $('stage').setAttribute('aria-busy',busy)
}
function finish(r) {
  if (!r.model) {
    showProgress(null)
    $('message').textContent='No compatible design found. Showing the previous result.'
    return
  }
  if (r.method==='previous' && result.targets.length===count &&
      result.targets.every((t,i)=>t===shapes[i])) {
    r.source=result.source
    r.checks=result.checks
  }
  result=r
  result.targets=shapes.slice(0,count)
  result.inactiveTarget=count===1 ? shapes[1] : undefined
  result.search??=searchSettings()
  nets=g.develop(g.construct(r.model),r.model)
  unfoldings=overlayCopies=null
  const flat=!!r.model.tiles
  result.checks??=nets[0].hinges.map((_,i)=>motionCheck.check(nets[0],i))
  $('open').innerHTML=result.checks.map((_,i)=>`<option value="${i}">Open hinge ${i+1}</option>`).join('')
  $('pairLabel').textContent=flat?'Tiles':'Dissection'
  $('frameLabel').textContent=nets[0].hinges.length===3?'Hinge triangle':'Hinge parallelogram'
  $('seamLabel').textContent=flat?'Show overlay':'Show cuts'
  const modes=flat ? ['pair','overlay','unfold','tiling'] : ['pair','hinging','unfold']
  if (!flat && r.model.family!=='custom') modes.push('tiling')
  for (const b of $('modes').children) b.hidden=!modes.includes(b.dataset.value)
  if (!modes.includes(mode)) setMode('pair')
  $('open').value=Math.max(0,result.checks.findIndex(r=>r.clear))
  if (!flat) motionStatus()
  info()
  showProgress(null)
  $('credit').hidden=!r.source
  if (r.source) {
    const link=$('credit').querySelector('a')
    link.href=r.source.url
    link.textContent=r.source.label+' ↗'
  }
  $('message').textContent=r.tries ? `${r.tries.toLocaleString()} candidates tested · ${pct(r.loss)} RMS error` : ''
  if (r.method==='previous') $('message').textContent='Current design retained · '+pct(r.loss)+' RMS error'
  if (r.method==='refined') $('message').textContent='Current design refined · '+pct(r.loss)+' RMS error'
  if (r.method==='boundary') $('message').textContent=(flat?'Edge pairs':'Cuts')+' recovered from outlines · '+pct(r.loss)+' RMS error'
  if (r.manual) $('message').textContent=`Manual edit · ${pct(r.loss)} RMS error`+
    (flat?'':` · ${r.checks.filter(c=>c.clear).length} clear openings`)
  draw()
}
const workerURL=URL.createObjectURL(new Blob([
  [TileDomains,Geometry,MotionCheck,Recognize,Solver].map(fn=>fn.toString()).join('\n'),
  `
  onmessage=({data})=>{
    const g=Geometry(),solver=Solver(g)
    const result=data.lift ? solver.lift(data.lift) : solver.solve(data,p=>postMessage(p*.95))
    const fit=data.lift ? result?.fit : result
    if (fit?.model && !fit.model.tiles && fit.method!=='previous') {
      const [net]=g.develop(g.construct(fit.model),fit.model)
      const motion=MotionCheck(g)
      fit.checks=net.hinges.map((_,i)=>motion.check(net,i))
    }
    postMessage(result)
  }`
],{type:'text/javascript'}))
function search() {
  beforeLift=null
  worker?.terminate()
  resetEdits()
  // Keep the settings of this run even if a slider moves before it finishes.
  const config=searchSettings(),opt=options(config)
  if (opt.family==='custom' && !validAngles()) {
    showProgress(null)
    $('solve').disabled=true
    $('message').textContent='Set both angles to at least 1° and their sum to at most 179°.'
    return
  }
  opt.previous=result.model
  $('credit').hidden=true
  showProgress(0)
  $('message').textContent='Searching for a compatible pair…'
  runWorker(opt,r=>finish({...r,search:config}))
}
function runWorker(opt,complete) {
  const task=worker=new Worker(workerURL)
  task.onmessage=({data})=>{
    if (task!==worker) return
    if (typeof data==='number') showProgress(data)
    else { task.terminate(); complete(data) }
  }
  task.onerror=()=>{
    if (task!==worker) return
    task.terminate()
    complete(opt.lift ? solver.lift(opt.lift) : solver.solve(opt))
  }
  task.postMessage(opt)
}
group('count',v=>{ count=+v; changed() })
$('bends').oninput=()=>{
  const n=bendLimits[$('bends').value]
  $('bendCount').value=n==null?'Auto':n===0?'Straight':n===1?'1 bend':`Up to ${n}`
  $('bends').setAttribute('aria-valuetext',$('bendCount').value)
}
$('bends').onchange=changed
function validAngles() {
  const a=+$('angleA').value,b=+$('angleB').value
  return a>=1 && b>=1 && a+b<=179
}
function settings() {
  const family=$('family').value,flat=g.tiles.flat.includes(family)
  $('clear').disabled=flat
  const custom=family==='custom'
  $('angles').hidden=!custom
  $('angleC').value=validAngles()?+(180-Number($('angleA').value)-Number($('angleB').value)).toFixed(4)+'°':'—'
  const note=$('familyNote')
  note.hidden=!custom && family!=='all' && !flat && !g.tiles.triangles.includes(family)
  note.textContent=custom?'Enter angles in degrees, at least 1° each. Custom triangles have no guaranteed tiling.':
    flat?'Experimental tile pair. Overlay shows corresponding regions, without hinges.':
    family==='all' ? ($('clear').checked?'Clear motion restricts the search to hinged designs.':'Includes experimental tile pairs without hinges.') :
    'Two copies of the triangle form one surface with three hinges.'
}
for (const id of ['angleA','angleB']) {
  $(id).oninput=settings
  $(id).onchange=changed
}
$('family').onchange=changed
$('clear').onchange=changed
$('weight').oninput=()=>{
  const w=+$('weight').value
  $('balance').textContent=w===50?'Equal':w<50?`${100-w}% A`:`${w}% B`
}
$('weight').onchange=changed
$('solve').onclick=search
function loadExample({names,fit}) {
  beforeLift=null
  worker?.terminate()
  resetEdits()
  shapes=names.map(preset)
  count=2
  select('count',2)
  $('bends').value=-1
  $('bends').oninput()
  $('family').value=fit.model.family || 'auto'
  $('clear').checked=false
  $('weight').value=50
  $('weight').oninput()
  inputs()
  setMode('pair')
  finish({...fit})
}
$('reset').onclick=()=>loadExample(examples[0])
$('examples').onclick=()=>$('gallery').showModal()

function setupGallery() {
  for (const example of examples) {
    const {model,names,angles,source,url,title}=example
    const charts=g.construct(model)
    const pair=g.develop(charts,model)
    if (angles) pair.forEach((n,i)=>{
      presets[names[i]]=n.outline.map(p=>rotate(p,angles[i]))
    })
    const fit=solver.evaluate(model,charts,solver.targets(names.map(n=>presets[n])),.5,true)
    if (angles && !example.original) fit.source={label:source,url}
    example.fit=fit
    if (!example.original) {
      const heading=document.createElement('dt')
      heading.textContent=names.join(' ↔ ')
      const citation=document.createElement('dd')
      const link=document.createElement('a')
      link.href=url
      link.target='_blank'
      link.rel='noopener'
      link.textContent=title+' ↗'
      citation.append(source,link)
      $('sources').append(heading,citation)
    }
    const art=pair.map((n,i)=>{
      const turn=p=>rotate(p,fit.fits[i].angle)
      const map=centerMap(n.outline.map(turn),114,92)
      return `<svg viewBox="-60 -50 120 100" aria-hidden="true">${model.tiles ? polygon(n.outline.map(p=>map(turn(p))),colors[i+1],1.5) : pieces(n.pieces.map(poly=>poly.map(p=>map(turn(p)))),.8)}</svg>`
    })
    const button=document.createElement('button')
    button.className='outline'
    button.innerHTML=`<span>${art.join('')}</span>${names.join(' ↔ ')}<small>${g.surface(model)}</small>`
    button.onclick=()=>{ $('gallery').close(); loadExample(example) }
    $('pairs').append(button)
  }
}

const points=p=>p.map(([x,y])=>x.toFixed(4)+','+y.toFixed(4)).join(' ')
const polygon=(poly,color,width=2,attr='')=>`<polygon points="${points(poly)}" fill="${color}" stroke="${ink}" stroke-width="${width}" stroke-linejoin="round" ${attr}/>`
const joint=([x,y],r=6)=>`<g transform="translate(${x} ${y})"><circle r="${r}" fill="white" stroke="${ink}" stroke-width="2"/><circle r="${r*.35}" fill="${ink}"/></g>`
const textAt=([x,y],str,size=14,fill=ink,weight=550)=>`<text x="${x}" y="${y}" font-family="Segoe UI, Arial, sans-serif" font-weight="${weight}" fill="${fill}" font-size="${size}" text-anchor="middle">${str}</text>`
function pieces(p,stroke=2) {
  return p.map((poly,i)=>polygon(poly,colors[i],stroke,`class="part" data-piece="${i}"`)).join('')
}
function numbers(ps) {
  if (!$('showLabels').checked) return ''
  return ps.map((p,i)=>{
    const c=mul(p.reduce(add),1/p.length)
    return textAt(add(c,[0,5]),i+1,15,ink,650)
  }).join('')
}
function alignment(i) {
  return result.fits[i] || {center:bounds(nets[i].outline).c,angle:0}
}
function caption(i,x,y,mobile) {
  const title=result.targets[i]?.name || 'Partner'
  const size=mobile?15:18, offset=title.length*size*.255+11
  return `<g class="caption"><g transform="translate(${x-offset} ${y-6})"><rect x="-12" y="-12" rx="6" width="24" height="24" fill="${ink}"/>${textAt([0,5],letters[i],14,'white',650)}</g>`+
    textAt([x+16,y],escapeText(title),size,ink,650)+'</g>'
}
function frameCenter(net) {
  return net.paths ? mul(add(net.paths[0][0],net.paths[2].at(-1)),.5) : mul(net.hinges[2],.5)
}
function pair(w,h) {
  const mobile=w<550, s=mobile? .385:.361
  const displayNets=gesture?.preview?.nets || nets
  const fitResult=gesture?.preview?.fit || result
  const views=registration || nets.map((n,i)=>{
    const f=alignment(i)
    const orient=p=>rotate(sub(p,f.center),f.angle)
    const target=result.fits[i] ? g.normalized(result.targets[i].poly).map(p=>sub(p,f.targetCenter)) : []
    const box=bounds(n.outline.map(orient).concat(target))
    return {orient,target,box,angle:f.angle,center:frameCenter(n)}
  })
  if (editingCuts) registration=views
  const maxH=Math.max(...views.map(v=>v.box.h))
  const flat=!!result.model.tiles
  const extra=editingCuts || flat ? 60 : 26
  const scale=zoom*Math.min(Math.max(70,h-(mobile?194:242)-extra)/maxH,...views.map(v=>s*w/v.box.w))
  const cy=(h-(mobile?36:46)+extra)/2
  const pos=i=>w*(i?.737:.263)
  const y=cy+maxH*scale/2+(mobile?30:43)
  let html=''
  const maps=[]
  displayNets.forEach((n,i)=>{
    const {orient,target,box,center}=views[i]
    const place=p=>add([pos(i),cy],mul(sub(p,box.c),scale))
    const offset=sub(center,frameCenter(n))
    const map=p=>place(orient(add(p,offset)))
    maps.push(map)
    const ps=n.pieces.map(p=>p.map(map)),hs=n.hinges.map(map)
    if (flat) html+=mode==='overlay' ? overlay(i,map,'pair'+i,displayNets,fitResult.model) : tileDiagram(n,map,i,mobile)
    else html+=pieces(ps,mobile?1.6:2.1)
    const fit=fitResult.fits[i]
    if ($('showTarget').checked && fit?.mse>1e-9)
      html+=polygon(target.map(place),'none',1.6,'stroke-dasharray="5 5" opacity=".73" pointer-events="none"')
    if (!flat && ($('showFrame').checked || gesture?.point.kind==='hinge'))
      html+=polygon(hs,'none',1.6,'stroke-dasharray="6 4" pointer-events="none"')
    if ($('showJoints').checked) html+=hs.map(q=>joint(q,mobile?4.5:6.7)).join('')
    if (!flat) html+=numbers(ps)
    html+=caption(i,pos(i),y,mobile)
    const detail=fitResult.source ? n.outline.length+' vertices' : fit ? pct(fit.mse)+' error' : 'Unconstrained'
    html+='<g class="detail">'+textAt([pos(i),y+24],detail,mobile?12:14,'#62737b',450)+'</g>'
  })
  if (!flat) html+=`<g class="exchange" transform="translate(${w/2} ${cy}) scale(${mobile?.74:1})" stroke="#6c7b80" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-14 -5H14l-6-6M14 5H-14l6 6"/></g>`
  if (editingCuts) html+=editHandles(fitResult.model,maps,scale)
  return html
}
function motionView(w) {
  const t=$('time').value/1000, open=+$('open').value
  const {pieces:ps,joints}=g.motion(nets[0],t,open)
  const a=alignment(0).angle,b=alignment(1).angle
  // A triangle's B frame mirrors y. The first edge fixes the rotation
  // of the entire chain at the far endpoint.
  const n=nets[0].hinges.length
  const edge=sub(nets[0].hinges[(open+1)%n],nets[0].hinges[open])
  const twist=n===3 ? -2*Math.atan2(edge[1],edge[0]) : open*Math.PI
  const mid=1.5*Math.PI, d=b-a+twist-mid
  const angle=a+t*(mid+Math.atan2(Math.sin(d),Math.cos(d)))
  const rot=p=>rotate(p,angle)
  const box=bounds(ps.flat().map(rot))
  const toolbar=$('modes').parentElement
  const top=toolbar.offsetTop+toolbar.offsetHeight+18,bottom=$('motionPanel').offsetTop-18
  const avail=Math.max(60,bottom-top)
  const scale=zoom*Math.min(.83*w/box.w,avail/box.h,avail/2.25,w/2.65)
  const map=p=>add([w/2,(top+bottom)/2],mul(sub(rot(p),box.c),scale))
  const shown=ps.map(p=>p.map(map))
  let html=pieces(shown)+numbers(shown)
  if ($('showJoints').checked) {
    joints.forEach((q,j)=>{
      const [x,y]=map(q)
      html+=joint([x,y],10)+`<circle cx="${x}" cy="${y}" r="7" fill="white"/>`+textAt([x,y+4],(open+j)%n+1,11)
    })
  }
  return html
}
let overlayCopies,unfoldings,orbit=[0,0],direction=1
function unfoldingView(w,h) {
  unfoldings??=nets.map(n=>unfold.build(result.model,n))
  const t=$('time').value/1000, mobile=w<550
  const roll=unfold.spin([0,0,1],-.48*(1-t))
  const pitch=unfold.spin([1,0,0],.99*(1-t)-orbit[1])
  const yaw=unfold.spin([0,1,0],orbit[0])
  const camera=p=>unfold.rotate(yaw,unfold.rotate(pitch,unfold.rotate(roll,p)))
  const views=unfoldings.map((surface,i)=>{
    const pose=surface.pose(t,alignment(i).angle)
    const faces=pose.faces.map(face=>({...face,normal:camera(face.normal),ps:face.ps.map(camera)}))
    faces.forEach((face,j)=>{
      face.edges=face.edges.map((edge,k)=>{
        const other=surface.adjacent[j][k]
        return edge && other>=0 && faces[other].normal[2]*face.normal[2]<0 ? 'outline' : edge
      })
    })
    return {faces,joints:pose.joints.map(camera),box:bounds(faces.flatMap(f=>f.ps))}
  })
  const top=mobile?67:94, labelY=$('motionPanel').offsetTop-(mobile?20:26)
  const bottom=labelY-(mobile?27:36)
  const avail=Math.max(70,bottom-top), cy=top+avail/2
  const scale=zoom*Math.min(...views.map(({box})=>Math.min(w*.405/box.w,avail/box.h)))
  return views.map(({faces,joints,box},i)=>{
    const x=w*(i?.735:.265)
    const project=p=>add([x,cy],mul(sub(p,box.c),scale))
    let html=''
    for (const {ps,normal,piece,edges} of unfold.paintOrder(faces)) {
      const poly=ps.map(project)
      const [nx,ny,nz]=normal
      // A two-sided paper surface with a softer, lighter reverse.
      const light=Math.min(1.08,.44+.56*Math.abs(nz-.69*nx-.19*ny))
      const fill=colors[piece].slice(1).match(/../g).map(hex=>{
        const v=parseInt(hex,16)
        return Math.min(255,Math.round(light*(nz<0 ? v*.68+80 : v)))
      })
      const color=`rgb(${fill.join(',')})`
      html+=`<polygon points="${points(poly)}" fill="${color}" stroke="${color}" stroke-width=".65" stroke-linejoin="round"/>`
      edges.forEach((edge,j)=>{
        if (!edge || (edge==='fold' && !$('showFolds').checked)) return
        const width=(mobile?.8:1)*({cut:2.3,seam:1.55,fold:1.15,outline:1.7})[edge]
        const style=edge==='fold'?'stroke-dasharray="5 4" opacity=".8"':''
        html+=`<path d="M${poly[j]}L${poly[(j+1)%poly.length]}" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" ${style}/>`
      })
    }
    if (t<.13 && $('showCuts').checked) {
      const {visible,hidden}=unfold.cutTraces(faces,t===0 && !result.model.tiles)
      // Keep the dot spacing through bends. At closure both banks trace
      // the same cut in opposite directions, so draw each segment once.
      const seen=new Set()
      let back='',last
      for (const pair of hidden) {
        const [a,b]=pair.map(p=>project(p).map(x=>x.toFixed(4)).join(','))
        const key=a<b ? a+' '+b : b+' '+a
        if (seen.has(key)) continue
        seen.add(key)
        if (last!==a) back+='M'+a
        back+='L'+b
        last=b
      }
      const front=visible.map(([a,b])=>`M${project(a)}L${project(b)}`).join('')
      html+=`<g opacity="${Math.min(1,(.13-t)*10)}" stroke-linecap="round" fill="none">`
      if (back) html+=`<g stroke-dasharray="0 ${mobile?4.5:6}" opacity=".82"><path d="${back}" stroke="${ink}" stroke-width="${mobile?3:4}"/><path d="${back}" stroke="#d1d5db" stroke-width="${mobile?1.5:2}"/></g>`
      if (front) html+=`<path d="${front}" stroke="${ink}" stroke-width="${mobile?4:5.5}"/><path d="${front}" stroke="white" stroke-width="${mobile?1.8:2.6}"/>`
      html+='</g>'
    }
    if ($('showJoints').checked) for (const p of joints) {
      if (!faces.some(f=>occludes(f,p))) html+=joint(project(p),mobile?4:6)
    }
    return html+caption(i,x,labelY,mobile)
  }).join('')
}

// Test the projected hinge against the planes of covering panels.
function occludes({ps,normal:[a,b,c]},[x,y,z]) {
  if (Math.abs(c)<1e-9) return false
  const [u,v,w]=ps[0]
  if (w-(a*(x-u)+b*(y-v))/c<=z+1e-7) return false
  let inside=false
  ps.forEach(([r,s],i)=>{
    const [m,n]=ps[(i+1)%ps.length]
    if ((s>y)!==(n>y) && x<r+(m-r)*(y-s)/(n-s)) inside=!inside
  })
  return inside
}
// Show the side identifications directly on a fundamental polygon.
function tileDiagram(net,map,side,mobile) {
  let html=polygon(net.outline.map(map),side?'#ffe0a0':'#7ccfbe',2)
  function arrow(path,color) {
    const ps=path.map(map)
    const edges=ps.slice(1).map((p,i)=>sub(p,ps[i]))
    const lengths=edges.map(norm)
    let d=lengths.reduce((a,b)=>a+b)*.5,i=0
    while (i<lengths.length-1 && d>lengths[i]) d-=lengths[i++]
    const [x,y]=add(ps[i],mul(edges[i],d/lengths[i]))
    const angle=Math.atan2(edges[i][1],edges[i][0])*180/Math.PI
    html+=`<polyline points="${points(ps)}" stroke="${color}" fill="none" stroke-width="${mobile?2:3}" stroke-linejoin="round"/>
      <path d="M7 0L-5 6L-5 -6Z" fill="${color}" stroke="white" stroke-width="1.5" transform="translate(${x} ${y}) rotate(${angle}) scale(${mobile?.74:1})"/>`
  }
  g.tiles.pairs(net,result.model.family).forEach(([first,mate],i)=>{
    const color=i===0?'#6431c3':i===1 && net.cones.length?'#ad344f':'#125276'
    arrow(first,color)
    arrow(mate,color)
  })
  return html+net.cones.map(p=>joint(map(p),mobile?4:6)).join('')
}

// Matching clips give the exact overlay without triangulating either tile.
// A single isometry can account for several disconnected regions.
function overlay(side,map,id,displayNets,model) {
  const [a,b]=displayNets
  if (overlayCopies?.nets!==displayNets) overlayCopies={nets:displayNets,
    copies:g.tiles.copiesIn(g.tileGroup(model,b),b.outline,a.outline)}
  const rim=displayNets[side].outline.map(map)
  const palette=['#51bfad','#ffae6b','#9e9df3','#ffda74','#ee8799','#77beea','#b8d977']
  const hatch=`<pattern id="${id}flip" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="${ink}" stroke-width="2" opacity=".44"/></pattern>`
  let html=`<defs>${hatch}<clipPath id="${id}clip"><polygon points="${points(rim)}"/></clipPath></defs><g clip-path="url(#${id}clip)">`
  overlayCopies.copies.forEach(({map:forward,inverse,flipped,i,j,k})=>{
    const ps=(side?a.outline:b.outline).map(side?inverse:forward).map(map)
    const color=((i+3*j+2*k)%palette.length+palette.length)%palette.length
    html+=polygon(ps,palette[color],1.7,`class="part" data-piece="${i}:${j}:${k}"`)
    if (flipped) html+=polygon(ps,`url(#${id}flip)`,0,'pointer-events="none"')
  })
  return html+'</g>'+polygon(rim,'none',2.4,'pointer-events="none"')
}
function tiling(w,h) {
  const displayNets=gesture?.preview?.nets || nets
  const model=gesture?.preview?.fit.model || result.model
  const n=displayNets[side]
  const angle=registration?.[side].angle ?? alignment(side).angle
  const base=model.tiles ? frameCenter(n) : [0,0]
  let scale=Math.min(w,h)*zoom/6.3
  let center=[w/2,h/2]
  if (editingCuts) {
    // Keep the selected fundamental polygon centered between the two
    // toolbars, with a fixed scale and orientation throughout each edit.
    registration??=nets.map((net,i)=>{
      const angle=alignment(i).angle
      const box=bounds(net.outline.map(p=>rotate(sub(p,frameCenter(net)),angle)))
      return {angle,box}
    })
    const {box}=registration[side]
    const top=$('manual').offsetTop+$('manual').offsetHeight
    const bottom=$('tilePanel').offsetTop
    center=[w/2,(top+bottom)/2]
    scale=zoom*Math.min(.6*w/box.w,.78*(bottom-top)/box.h)
  }
  const origin=add(center,pan)
  const corners=[[0,0],[w,0],[w,h],[0,h]].map(c=>add(base,rotate(mul(sub(c,origin),1/scale),-angle)))
  const place=p=>add(center,mul(rotate(sub(p,base),angle),scale))
  const group=g.tileGroup(model,n)
  const copies=g.tiles.copiesIn(group,n.outline,corners)
  const cuts=$('seams').checked,flat=!!model.tiles
  const rimWidth=Math.min(4,Math.max(1.8,scale*.028))
  const fills=['#7ccfbe','#ffe0a0','#a9baf7','#ffad9b','#b3dd93','#d0abed']
  let html=cuts && flat ? `<defs><g id="patch">${overlay(side,p=>mul(p,scale),'tile',displayNets,model)}</g></defs>` : ''
  for (const {map:copy,columns:[a,b],i,j,k} of copies) {
    const map=p=>place(copy(p))
    const outline=n.outline.map(map)
    const bb=bounds(outline),[x,y]=add(bb.c,pan)
    if (x+bb.w/2<0 || x-bb.w/2>w || y+bb.h/2<0 || y-bb.h/2>h) continue
    if (cuts && flat) {
      const matrix=[...rotate(a,angle),...rotate(b,angle),...map([0,0])]
      html+=`<use href="#patch" transform="matrix(${matrix.join(' ')})"/>`
    } else if (cuts) html+=pieces(n.pieces.map(poly=>poly.map(map)),0)
    const color=group.copies.length===1 ? Math.abs(i+j)%2 : k
    html+=polygon(outline,cuts?'none':fills[color],rimWidth,'pointer-events="none"')
  }
  if (editingCuts) {
    const rim=n.outline.map(place)
    html+='<g class="handles">'+polygon(rim,'none',rimWidth+3,'style="stroke:white"')+
      polygon(rim,'none',rimWidth,'style="stroke:var(--accent)"')+
      n.cones.map(p=>joint(place(p))).join('')+'</g>'
    html+=editHandles(model,[place,place],scale)
  }
  return html
}
function info() {
  const m=result.model,name=g.surface(m),n=nets[0].hinges.length
  const periods=g.tileGroup(m,nets[0])?.periods
  const symmetry=periods ? m.family||'p2' : undefined
  const description={
    p1:'Translations pair opposite edges. Both tiles use the same period lattice.',
    pg:'A translation pairs the sides. A glide reflection pairs the other edges.',
    pgg:'The two rings are cone points of angle 180°. Half-turns and glide reflections generate the tiling.',
    p2:'Half-turns around the four hinges generate the tiling.',
    p3:'The three triangle corners generate 120° rotations.',
    p4:'The triangle corners generate 90° and 180° rotations.',
    p6:'The triangle corners generate 60°, 120° and 180° rotations.'
  }
  $('data').innerHTML=icon(m.tiles?'tiles':name==='Tetramonohedron'?'surface':'envelope')+name+
    '<span>'+(n?`${n} pieces · ${n} hinges`:'Tile pair · '+symmetry)+'</span>'+icon('up')
  const measurements=[
    result.source ? ['Outlines','Polygonal reconstruction'] : ['Combined RMS error',pct(result.loss)],
    [n?'Net area':'Tile area','2']
  ]
  if (periods) {
    const [u,v]=periods
    measurements.push(['Tiling group',symmetry],
      ['Period lengths',norm(u).toFixed(4)+' × '+norm(v).toFixed(4)],
      ['Period angle',(Math.acos(g.dot(u,v)/norm(u)/norm(v))*180/Math.PI).toFixed(3)+'°'])
  } else {
    const [a,b]=m.angles
    measurements.push(['Triangle angles',[a,b,+(180-a-b).toFixed(6)].join('°, ')+'°'])
  }
  if (n) measurements.push(['Clear openings',result.checks.filter(r=>r.clear).length+' of '+n],
    ['Piece areas',nets[0].pieces.map(p=>g.area(p).toFixed(3)).join(', ')])
  $('metrics').innerHTML='<b>'+name+'</b>'+measurements.map(([k,v])=>`<div class="row">${k}<span>${v}</span></div>`).join('')+'<p>'+(description[symmetry]||'Custom triangle · tiling unverified')+'</p>'
  const save=document.createElement('button')
  save.innerHTML=icon('download')+'Coordinates (JSON)'
  save.onclick=()=>saveDesign({
    ...result,nets,basis:m.family?undefined:g.basis(m),surface:name,symmetry,periods,
    overlay:m.tiles?g.tiles.copiesIn(g.tileGroup(m,nets[1]),nets[1].outline,nets[0].outline):undefined
  })
  $('metrics').append(save)
}
function draw() {
  if (!nets) return
  const w=$('stage').clientWidth,h=$('stage').clientHeight
  const svg=$('drawing')
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`)
  svg.setAttribute('aria-label',`${result.targets[0].name} to ${result.targets[1]?.name || 'generated partner'} · ${mode}`)
  const diagram=({pair,overlay:pair,hinging:motionView,unfold:unfoldingView,tiling})[mode](w,h)
  svg.innerHTML=`<g transform="translate(${pan.join(' ')})">${diagram}</g>`
  $('scale').textContent=Math.round(100*zoom)+'%'
}

let playing=false,frame
function stop() {
  playing=false
  cancelAnimationFrame(frame)
  $('play').innerHTML=icon('play')
  $('play').setAttribute('aria-label','Play')
}
function togglePlay(delay=0) {
  if (playing) return stop()
  playing=true
  $('play').innerHTML=icon('pause')
  $('play').setAttribute('aria-label','Pause')
  if (mode==='hinging' && +$('time').value===1000) $('time').value=0
  const initial=+$('time').value
  if (initial===0) direction=1
  if (initial===1000) direction=-1
  const start=performance.now()+delay
  function tick(now) {
    if (now<start) { frame=requestAnimationFrame(tick); return }
    const elapsed=now-start
    $('time').value=initial+direction*elapsed/(mode==='unfold'?6:4)
    draw()
    if (+$('time').value===(direction===1?1000:0)) stop()
    else frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
}
function surfaceControls() {
  const flat=!!result?.model.tiles
  $('manual').hidden=$('solve').disabled || mode!=='pair' && !(flat && ['overlay','tiling'].includes(mode))
  $('unfoldHint').textContent=flat ? 'Layers overlap · Drag to rotate · Dashes mark folds' :
    'Drag to rotate · Dots mark hidden cuts · Dashes mark folds'
  $('showFrame').disabled=flat || mode!=='pair'
  $('showTarget').disabled=mode!=='pair' && mode!=='overlay'
  $('showJoints').disabled=flat || mode==='tiling'
  $('showLabels').disabled=flat || mode==='tiling' || mode==='unfold'
  $('editLabel').textContent=flat?'Edit tiles':'Edit dissection'
  $('tileHint').hidden=!flat || editingCuts || mode==='tiling'
  $('tileHint').textContent=mode==='overlay' ?
    (result?.model.family==='p1'?'Hover to match translated regions':'Hover to match regions · Stripes mark flips') :
    (result?.model.family==='pgg'?'Match arrows · Rings mark cone points':'Matching arrows show how the edges join')
}
function setMode(v,keepEditing=false) {
  stop()
  toggleEdits(keepEditing)
  mode=v
  direction=1
  const unfolding=mode==='unfold'
  select('modes',mode)
  $('motionPanel').hidden=mode!=='hinging' && !unfolding
  $('open').hidden=$('check').hidden=unfolding
  $('reverse').hidden=$('unfoldHint').hidden=$('foldOption').hidden=!unfolding
  $('from').textContent=unfolding?'Folded':'A'
  $('to').textContent=unfolding?'Flat':'B'
  $('time').setAttribute('aria-label',unfolding?'Unfolding position':'Hinging position')
  $('tilePanel').hidden=mode!=='tiling'
  $('time').value=0
  surfaceControls()
  home()
  if (unfolding && !matchMedia('(prefers-reduced-motion: reduce)').matches) togglePlay(1200)
}
function home() { zoom=1; pan=[0,0]; orbit=[0,0]; registration=null; draw() }
group('modes',v=>setMode(v,editingCuts && !!result.model.tiles && v!=='unfold'))
group('which',v=>{ side=+v; selected=null; editButtons(); home() })
$('play').onclick=()=>togglePlay()
$('reverse').onclick=()=>{ stop(); direction*=-1; togglePlay() }
$('time').oninput=()=>{ stop(); direction=1; draw() }
function motionStatus() {
  const r=result.checks[+$('open').value]
  const label=$('check')
  label.textContent=r.clear ? 'No overlap detected · Numerical motion check' :
    r.unknown ? 'Could not check this path' : 'Overlap detected · '
  label.style.color=r.clear?'var(--accent)':'var(--warning)'
  if (r.at!=null) {
    const jump=document.createElement('button')
    jump.textContent='Inspect at '+(100*r.at).toFixed(1)+'%'
    jump.onclick=()=>{ stop(); $('time').value=r.at*1000; draw() }
    label.append(jump)
  }
}
$('open').onchange=()=>{ motionStatus(); draw() }
$('seams').onchange=draw
$('options').onchange=()=>{
  $('stage').style.backgroundImage=$('showGrid').checked?'':'none'
  draw()
}
$('home').onclick=$('scale').onclick=home
function magnify(factor) {
  zoom=Math.min(5,Math.max(.4,zoom*factor))
  draw()
}
$('less').onclick=()=>magnify(.8)
$('more').onclick=()=>magnify(1.25)
// Manual edits keep the initial registration until Done, including the
// original targets. Both views use one candidate model on every move.
function editHint(text,warning=false) {
  text??=result?.model.tiles ? 'Drag corners or bends · Click an edge to split' :
    'Drag a point or click an edge to bend it'
  $('editHint').textContent=text
  $('editHint').classList.toggle('warning',warning)
}
function editButtons() {
  $('back').disabled=!past.length
  $('forward').disabled=!future.length
  $('removeBend').disabled=selected?.kind!=='bend'
}
function snapshot() {
  return {result,shapes:shapes.slice(),count}
}
function useTargets(next,n) {
  shapes=next
  count=n
  select('count',count)
  inputs()
  registration=null
}
function restoreDesign(saved,view={}) {
  resetEdits()
  const {search,targets,inactiveTarget}=saved
  $('family').value=search.family
  $('bends').value=bendLimits.indexOf(search.bends)
  $('weight').value=Math.round(100*(1-search.weight))
  $('clear').checked=search.clear
  if (search.family==='custom') {
    $('angleA').value=search.angles[0]
    $('angleB').value=search.angles[1]
  }
  $('weight').oninput()
  $('bends').oninput()
  useTargets(targets.length===1 ? [targets[0],inactiveTarget || preset('Triangle')] : targets.slice(),targets.length)
  setMode('pair')
  finish(saved)
  if (view.side===0 || view.side===1) {
    side=view.side
    select('which',side)
  }
  if (Number.isInteger(view.open) && result.checks[view.open]) {
    $('open').value=view.open
    motionStatus()
  }
  if (view.mode!=='pair' && [...$('modes').children].some(b=>!b.hidden && b.dataset.value===view.mode)) {
    setMode(view.mode)
    stop()
  }
  if (Number.isFinite(view.time)) $('time').value=view.time
  draw()
}
$('lift').onclick=()=>{
  if (beforeLift) {
    const saved=beforeLift
    beforeLift=null
    restoreDesign(saved)
    return
  }
  showProgress(0)
  $('optimizing').textContent='Checking double cover…'
  runWorker({lift:result.model},finishLift)
}
function finishLift(lifted) {
  if (!lifted) {
    showProgress(null)
    $('liftNote').textContent='No exact noncrossing pair found for this double cover. Try Spool ↔ Bow in Examples.'
    return
  }
  beforeLift=result
  resetEdits()
  $('family').value='envelope'
  $('bends').value=-1
  $('bends').oninput()
  $('clear').checked=false
  useTargets(lifted.polygons.map((poly,i)=>({name:'Lift '+letters[i],poly})),2)
  setMode('pair')
  finish(lifted.fit)
}
$('adopt').onclick=()=>{
  if (gesture) return
  past.push(snapshot())
  future.length=0
  useTargets(nets.map((net,i)=>({
    name:'Custom',poly:net.outline.map(p=>rotate(p,registration?.[i].angle ?? alignment(i).angle))
  })),2)
  const {model,checks}=result
  const {polygons,weight}=options()
  const fit=solver.evaluate(model,g.construct(model),solver.targets(polygons),weight,true)
  finish({...fit,checks,manual:true,adopted:true})
  editButtons()
}
function toggleEdits(on) {
  gesture=selected=registration=null
  editingCuts=on
  surfaceControls()
  $('tweak').hidden=on
  $('tools').hidden=!on
  delete $('stage').dataset.action
  editHint()
  editButtons()
}
function resetEdits() {
  past.length=future.length=0
  toggleEdits(false)
  draw()
}
$('tweak').onclick=()=>{
  toggleEdits(true)
  if (mode==='tiling') home()
  else draw()
}
$('done').onclick=()=>{ toggleEdits(false); draw() }

function editHandles(model,maps,scale) {
  const expanded=manual.expand(model)
  let {points,edges}=manual.controls(expanded)
  if (mode==='tiling') {
    points=points.filter(p=>p.side===side)
    edges=edges.filter(e=>e.side===side)
  }
  handles={expanded,scale,points,edges}
  edges.forEach(edge=>{
    edge.p=maps[edge.side](edge.p)
    edge.b=maps[edge.side](edge.b)
  })
  const dense=points.length>90
  const circles=points.map(item=>{
    const [x,y]=item.p=maps[item.side](item.p)
    const hinge=item.kind==='hinge',hub=item.kind==='junction' || item.kind==='corner'
    const active=item.key===selected?.key
    const r=hinge?6:hub?5:dense?2.35:3.8
    return `<circle class="${active?'linked':''}" data-key="${item.key}" data-kind="${item.kind}"
      cx="${x}" cy="${y}" r="${r}" fill="${hub?'var(--accent)':'white'}"
      stroke="${hub?'var(--on-accent)':ink}" stroke-width="${dense&&!hinge?1.2:1.8}"/>`+
      (hinge?`<circle cx="${x}" cy="${y}" r="2.2" fill="${ink}"/>`:'')
  })
  const segments=model.tiles ? edges.map(e=>
    `<path data-key="edge-${e.key}" d="M${e.p}L${e.b}" stroke-width="4" stroke-linecap="round"/>`
  ).join('') : ''
  return '<g class="handles">'+segments+circles.join('')+'</g>'
}
function hitEdit(e) {
  const box=$('drawing').getBoundingClientRect()
  const cursor=sub([e.clientX-box.left,e.clientY-box.top],pan)
  const touch=e.pointerType==='touch'
  let hit,limit=touch?15:9
  for (const point of handles.points) {
    const d=norm(sub(cursor,point.p))
    if (d<limit) { limit=d; hit=point }
  }
  if (hit) return hit
  limit=touch?10:5
  for (const edge of handles.edges) {
    const v=sub(edge.b,edge.p),u=sub(cursor,edge.p)
    const t=g.dot(u,v)/g.dot(v,v)
    if (t<=0 || t>=1) continue
    const d=norm(sub(u,mul(v,t)))
    if (d<limit) { limit=d; hit={...edge,t} }
  }
  return hit
}
function hoverEdit(e) {
  const hit=hitEdit(e)
  $('stage').dataset.action=hit?.kind==='edge'?'edge':hit?'point':''
  const key=hit?.kind==='edge' && hit.key ? 'edge-'+hit.key : hit?.key || selected?.key
  for (const el of $('drawing').querySelectorAll('[data-key]'))
    el.classList.toggle('linked',el.dataset.key===key)
}
function previewEdit(model) {
  const charts=model && g.construct(model)
  if (!charts) return null
  const {refs,weight}=gesture
  return {nets:g.develop(charts,model),fit:solver.evaluate(model,charts,refs,weight,true)}
}
function dragHint(point) {
  if (point.kind==='hinge') return 'Reshape both nets · Shift locks shear'
  if (point.kind==='corner') return result.model.family==='p1' ?
    'Reshape tiles · Shift locks shear' : 'Reshape tiles · Shift locks offset'
  return 'Linked points move together'
}
function startEdit(e) {
  const hit=hitEdit(e)
  selected=null
  editButtons()
  editHint()
  if (!hit) { draw(); return false }
  const {expanded,scale}=handles
  const adding=hit.kind==='edge'
  const model=adding ? manual.insert(expanded,hit,hit.t) : expanded
  if (!model) { editHint('Choose a point farther from the endpoint',true); return true }
  const point=adding ? {...hit,kind:'bend',key:hit.key??[hit.tree,hit.branch,hit.index].join('-')} : hit
  const {polygons,weight}=options()
  selected=point
  gesture={point,model,scale,id:e.pointerId,start:[e.clientX,e.clientY],angle:registration[hit.side].angle,
    refs:solver.targets(polygons),weight,adding,delta:[0,0]}
  if (adding) gesture.preview=previewEdit(model)
  editHint(dragHint(point))
  $('stage').setPointerCapture(e.pointerId)
  e.preventDefault()
  draw()
  return true
}
function moveEdit(e) {
  const {model,point,start,angle,scale,delta}=gesture
  const d=mul(rotate(sub([e.clientX,e.clientY],start),-angle),1/scale)
  const attempt=v=>previewEdit(manual.move(model,point,v,e.shiftKey))
  let preview=attempt(d)
  editHint(preview ? dragHint(point) :
    model.tiles?'At the limit of a simple tile':'At the limit of a valid dissection',!preview)
  if (preview) gesture.delta=d
  else {
    // Stop near the constraint even when a fast drag skipped over it.
    let lo=delta,hi=d
    for (let j=0;j<9 && norm(sub(lo,hi))*scale>.4;j++) {
      const mid=mul(add(lo,hi),.5),test=attempt(mid)
      if (test) { lo=mid; preview=test }
      else hi=mid
    }
    gesture.delta=lo
  }
  if (preview) {
    gesture.preview=preview
    draw()
  }
}
function commitEdit(model) {
  const {polygons,weight}=options()
  const packed=manual.pack(model)
  const fit=solver.evaluate(packed,g.construct(packed),solver.targets(polygons),weight,true)
  past.push(snapshot())
  future.length=0
  finish({...fit,manual:true})
  editButtons()
}
function endEdit(cancel=false) {
  if (!gesture) return
  const {id,adding,preview,delta}=gesture
  gesture=null
  if ($('stage').hasPointerCapture(id)) $('stage').releasePointerCapture(id)
  if (cancel) selected=null
  if (!cancel && preview && (adding || norm(delta)>1e-10)) commitEdit(preview.fit.model)
  else draw()
  editHint()
  editButtons()
}
window.addEventListener('pointermove',e=>{
  if (gesture?.id!==e.pointerId) return
  if (!(e.buttons&1)) endEdit()
  else moveEdit(e)
})
window.addEventListener('pointerup',e=>{
  if (gesture?.id===e.pointerId) endEdit()
})
window.addEventListener('pointercancel',e=>{
  if (gesture?.id===e.pointerId) endEdit(true)
})
window.addEventListener('blur',()=>endEdit(true))
function historyEdit(from,to) {
  if (gesture || !from.length) return
  selected=null
  to.push(snapshot())
  const last=from.pop()
  if (last.count!==count || last.shapes.some((s,i)=>s!==shapes[i])) useTargets(last.shapes,last.count)
  finish(last.result)
  editHint()
  editButtons()
}
$('back').onclick=()=>historyEdit(past,future)
$('forward').onclick=()=>historyEdit(future,past)
$('removeBend').onclick=()=>{
  if (gesture || !selected) return
  const model=manual.remove(handles.expanded,selected)
  if (!model) return editHint(result.model.tiles?'Removing this bend would cross an edge':'Removing this bend would cross a cut',true)
  selected=null
  commitEdit(model)
  editHint()
}
document.addEventListener('keydown',e=>{
  if (!editingCuts || document.querySelector('dialog[open]') || e.target.matches('input,select,textarea')) return
  const key=e.key.toLowerCase()
  if (key==='escape') {
    if (gesture) endEdit(true)
    else $('done').click()
  } else if ((e.ctrlKey || e.metaKey) && (key==='z' || key==='y')) {
    e.preventDefault()
    $(e.shiftKey || key==='y'?'forward':'back').click()
  } else if (key==='delete' || key==='backspace') {
    e.preventDefault()
    $('removeBend').click()
  }
})

let dragging
$('stage').onpointerdown=e=>{
  if (e.button!==0 || gesture || dragging) return
  if (editingCuts && startEdit(e)) return
  if (mode==='unfold') stop()
  dragging=sub([e.clientX,e.clientY],mode==='unfold'?mul(orbit,140):pan)
  $('stage').setPointerCapture(e.pointerId)
}
$('stage').onpointermove=e=>{
  if (dragging) {
    const delta=sub([e.clientX,e.clientY],dragging)
    if (mode==='unfold') orbit=mul(delta,1/140)
    else pan=delta
    draw()
  } else if (editingCuts) {
    if (!gesture) hoverEdit(e)
  } else if (mode==='pair' || mode==='overlay') {
    const i=e.target.dataset.piece
    for (const p of $('drawing').querySelectorAll('.part'))
      p.classList.toggle('dim',i!=null && p.dataset.piece!==i)
  }
}
$('stage').onlostpointercapture=()=>{ dragging=null }
$('stage').onpointerleave=()=>{
  $('drawing').querySelectorAll('.dim').forEach(p=>p.classList.remove('dim'))
  if (editingCuts && !gesture) for (const el of $('drawing').querySelectorAll('[data-key]'))
    el.classList.toggle('linked',el.dataset.key===selected?.key)
}
for (const [name,button] of [['options','view'],['metrics','data']]) {
  const toggle=open=>{
    $(name).hidden=!open
    $(button).setAttribute('aria-expanded',open)
  }
  $(button).onclick=()=>toggle($(name).hidden)
  document.addEventListener('click',e=>{
    if (!$(name).contains(e.target) && !$(button).contains(e.target)) toggle(false)
  })
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') { toggle(false); closeMenus() } })
}
document.addEventListener('click',e=>{ if(!e.target.closest('.input')) closeMenus() })
function showGuide(credits) {
  $('guide').showModal()
  if (credits) {
    $('credits').focus({preventScroll:true})
    $('credits').scrollIntoView({block:'start'})
  } else $('guide').scrollTop=0
}
$('help').onclick=()=>showGuide(false)
$('showCredits').onclick=()=>showGuide(true)
function saveDesign(coordinates) {
  const view={mode,side,open:+$('open').value,time:+$('time').value}
  const file={...coordinates,...designs.write(result,beforeLift,view)}
  const name=coordinates ? 'design' : result.targets.map(t=>t.name).join('-').toLowerCase()
    .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
  download((name || 'design')+'.json','application/json',JSON.stringify(file,null,2))
}
let fileNotice
function fileMessage(message,warning=false) {
  const el=$('fileStatus')
  clearTimeout(fileNotice)
  el.querySelector('span').textContent=message
  el.classList.toggle('warning',warning)
  el.hidden=false
  if (!warning) fileNotice=setTimeout(()=>el.hidden=true,5000)
}
$('fileStatus').querySelector('button').onclick=()=>$('fileStatus').hidden=true
$('saveDesign').onclick=()=>saveDesign()
$('loadDesign').onclick=()=>$('designFile').click()
$('designFile').onchange=async()=>{
  const file=$('designFile').files[0]
  if (!file) return
  $('designFile').value=''
  let saved
  try {
    const data=JSON.parse(await file.text())
    saved=designs.read(data)
    // Only restore links from the built-in bibliography.
    saved.result.source=examples.find(e=>e.fit.source && e.fit.source.url===data.source?.url)?.fit.source
  } catch (error) {
    const reason=error.constructor===Error ? error.message : 'Choose a valid HingeLab JSON file.'
    fileMessage('Could not load design. '+reason,true)
    return
  }
  worker?.terminate()
  worker=null
  beforeLift=saved.beforeLift
  restoreDesign(saved.result,saved.view || {})
  fileMessage(saved.legacy ? 'Loaded geometry and targets. This older file lacked search settings, so defaults were used.' :
    'Loaded design and search settings.')
}
$('export').onclick=()=>{
  const svg=$('drawing').cloneNode(true)
  svg.querySelectorAll('.handles').forEach(el=>el.remove())
  svg.setAttribute('width',$('stage').clientWidth)
  svg.setAttribute('height',$('stage').clientHeight)
  download(mode+'.svg','image/svg+xml',svg.outerHTML)
}
function download(file,type,content) {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([content],{type}))
  link.download='hingelab-'+file
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}

// Polygon editor. Use an independent view transform so typed coordinates
// are preserved when a vertex is moved.
const editor=$('editor')
let vertices,editing,historyStack,vertexDrag,openPath,transform
function edit(i) {
  editing=i
  vertices=structuredClone(shapes[i].poly)
  historyStack=[]
  openPath=false
  remap()
  display()
  $('edit').showModal()
}
function remap() {
  if (vertices.length<2) { transform={c:[200,160],s:1}; return }
  const {w,h,c}=bounds(vertices)
  transform={c,s:Math.min(340/w,260/h)||1}
  if (!Number.isFinite(transform.s)) transform.s=1
}
const mapVertex=p=>add([200,160],mul(sub(p,transform.c),transform.s))
const unmapVertex=p=>add(transform.c,mul(sub(p,[200,160]),1/transform.s))
function save() {
  historyStack.push({vertices:structuredClone(vertices),openPath,transform})
}
function display(typed=false) {
  const ps=vertices.map(mapVertex)
  $('letter').textContent=letters[editing]
  $('hint').textContent=openPath?'Click to add corners. Click the first point to close, or use the shape directly.':'Drag a vertex, click an edge to split it, or right-click a vertex to remove it.'
  $('undo').disabled=!historyStack.length
  if (!typed) $('coords').value=vertices.map(p=>p.map(v=>+v.toPrecision(10)).join(', ')).join('\n')
  // Keep the element under the pointer alive throughout the drag.
  if (editor.childElementCount!==ps.length+1) {
    editor.innerHTML=`<polyline stroke-width="2"/>`+
      ps.map((_,i)=>`<circle data-index="${i}" r="${ps.length>30?3:5}" stroke="${ink}" stroke-width="1.6"/>`).join('')
  }
  const line=editor.firstElementChild
  line.setAttribute('points',points(openPath || !ps.length ? ps : ps.concat([ps[0]])))
  line.setAttribute('fill',openPath?'none':'var(--accent-soft)')
  ps.forEach(([x,y],i)=>{
    const handle=editor.children[i+1]
    handle.setAttribute('cx',x)
    handle.setAttribute('cy',y)
    handle.setAttribute('fill',!i&&openPath?'var(--accent)':'white')
  })
  let error=''
  if (vertices.length>300) error='Use at most 300 vertices.'
  else if (vertices.length<3) error='Add at least three vertices.'
  else if (!g.simple(ps) || Math.abs(g.area(ps))<1) error='Use a simple polygon with no crossings or repeated points.'
  $('error').textContent=error
  $('apply').disabled=!!error
}
function position(e) {
  const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(editor.getScreenCTM().inverse())
  return [x,y]
}
const constrain=([x,y])=>[Math.min(394,Math.max(6,x)),Math.min(314,Math.max(6,y))]
$('newShape').onclick=()=>{ save(); vertices=[]; openPath=true; remap(); display() }
$('undo').onclick=()=>{ ({vertices,openPath,transform}=historyStack.pop()); display() }
editor.onpointerdown=e=>{
  if (e.button!==0 || vertexDrag) return
  e.preventDefault()
  const start=position(e),p=constrain(start),ps=vertices.map(mapVertex)
  // Prefer the nearest vertex to a nearby edge, in screen pixels.
  let radius=(e.pointerType==='touch'?18:10)/editor.getScreenCTM().a
  let index=-1
  ps.forEach((q,i)=>{
    const d=norm(sub(start,q))
    if (d<radius) { radius=d; index=i }
  })
  if (index>=0) {
    save()
    if (openPath && index===0 && vertices.length>=3) { openPath=false; display(); return }
  } else if (openPath) {
    save()
    index=vertices.length
    vertices.push(unmapVertex(p))
  } else {
    const i=ps.findIndex((a,j)=>{
      const b=ps[(j+1)%ps.length],v=sub(b,a)
      const t=g.dot(sub(p,a),v)/g.dot(v,v)
      return t>0 && t<1 && norm(sub(p,add(a,mul(v,t))))<10
    })
    if (i<0) return
    save()
    index=i+1
    vertices.splice(index,0,unmapVertex(p))
  }
  vertexDrag={id:e.pointerId,index,offset:sub(mapVertex(vertices[index]),start)}
  editor.setPointerCapture(e.pointerId)
  display()
}
// Capture can be lost while the button is still held. Continue listening
// on the window until the initiating pointer is released or cancelled.
function endVertexDrag() {
  if (!vertexDrag) return
  const {id}=vertexDrag
  vertexDrag=null
  if (editor.hasPointerCapture(id)) editor.releasePointerCapture(id)
}
window.addEventListener('pointermove',e=>{
  if (vertexDrag?.id!==e.pointerId) return
  if (!(e.buttons&1)) return endVertexDrag()
  const {index,offset}=vertexDrag
  vertices[index]=unmapVertex(constrain(add(position(e),offset)))
  display()
})
for (const type of ['pointerup','pointercancel']) window.addEventListener(type,e=>{
  if (vertexDrag?.id===e.pointerId) endVertexDrag()
})
window.addEventListener('blur',endVertexDrag)
$('edit').addEventListener('close',endVertexDrag)
editor.oncontextmenu=e=>{
  e.preventDefault()
  if (vertexDrag) return
  if (e.target.dataset.index!=null) {
    save()
    vertices.splice(+e.target.dataset.index,1)
    display()
  }
}
$('coords').oninput=()=>{
  const raw=$('coords').value.trim().split(/\n/).map(row=>row.trim().split(/[,\s]+/).map(Number))
  if (!raw.every(p=>p.length===2 && p.every(x=>Number.isFinite(x)&&Math.abs(x)<1e12))) {
    $('error').textContent='Enter two finite numbers on each line.'
    $('apply').disabled=true
    return
  }
  save()
  vertices=raw
  openPath=false
  remap()
  display(true)
}
$('apply').onclick=()=>{
  shapes[editing]={name:'Custom',poly:vertices}
  $('edit').close()
  changed()
}
new ResizeObserver(draw).observe($('stage'))
setupGallery()
$('reset').click()
