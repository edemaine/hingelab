'use strict'
const $=id=>document.getElementById(id)
const g=Geometry(), solver=Solver(g)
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
  ...Examples(g)
]
const preset=name=>({name,poly:presets[name]})
let shapes=[preset('Square'),preset('Triangle')], count=2
let mode='pair',side=0,zoom=1,pan=[0,0],result,nets,worker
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
  $('singleNote').hidden=count===2
  $('priority').hidden=count===1
  $('inputs').innerHTML=shapes.slice(0,count).map(({name,poly},i)=>`
    <div class="input">
      <button class="choose" aria-label="Choose shape ${letters[i]}">${thumb(poly)}<span><small>Shape ${letters[i]}</small>${name}</span>${icon('down')}</button>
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
const bendLimits=[0,1,2,3,4,5,6,7,8,12,16,24,32,48]
function options() {
  return {polygons:shapes.slice(0,count).map(s=>s.poly),weight:1-$('weight').value/100,
    bends:bendLimits[$('bends').value]??null,family:$('family').value,clear:$('clear').checked}
}
function showProgress(progress) {
  const busy=progress!=null
  const label=busy ? `Optimizing… ${Math.round(progress*100)}%` :
    'Optimize shapes'
  $('manual').hidden=busy || mode!=='pair'
  $('adopt').hidden=busy || !result.manual || result.adopted
  $('solve').disabled=busy
  $('solve').querySelector('span').textContent=label
  $('optimizing').hidden=!busy
  $('optimizing').textContent=busy ? label : ''
  $('stage').setAttribute('aria-busy',busy)
}
function finish(r) {
  if (r.method==='previous' && result.targets.length===count &&
      result.targets.every((t,i)=>t===shapes[i])) {
    r.source=result.source
    r.checks=result.checks
  }
  result=r
  result.targets=shapes.slice(0,count)
  nets=g.develop(g.construct(r.model),r.model)
  unfoldings=null
  result.checks??=[0,1,2,3].map(i=>motionCheck.check(nets[0],i))
  $('open').value=Math.max(0,result.checks.findIndex(r=>r.clear))
  motionStatus()
  info()
  showProgress(null)
  $('credit').hidden=!r.source
  $('message').textContent=r.tries ? `${r.tries.toLocaleString()} candidates tested · ${pct(r.loss)} RMS error` : ''
  if (r.method==='previous') $('message').textContent='Current design retained · '+pct(r.loss)+' RMS error'
  if (r.method==='refined') $('message').textContent='Current design refined · '+pct(r.loss)+' RMS error'
  if (r.method==='boundary') $('message').textContent='Cuts recovered from outlines · '+pct(r.loss)+' RMS error'
  if (r.manual) $('message').textContent=`Manual edit · ${pct(r.loss)} RMS error · ${r.checks.filter(c=>c.clear).length} clear openings`
  draw()
}
const workerURL=URL.createObjectURL(new Blob([
  [Geometry,MotionCheck,Recognize,Solver].map(fn=>fn.toString()).join('\n'),
  '\nonmessage=e=>postMessage(Solver(Geometry()).solve(e.data,p=>postMessage(p)))'
],{type:'text/javascript'}))
function search() {
  worker?.terminate()
  resetEdits()
  const opt=options()
  opt.previous=result.model
  $('credit').hidden=true
  showProgress(0)
  $('message').textContent='Searching for a compatible pair…'
  worker=new Worker(workerURL)
  worker.onmessage=({data})=>{
    if (typeof data==='number') showProgress(data)
    else { worker.terminate(); finish(data) }
  }
  worker.onerror=()=>{ worker.terminate(); finish(solver.solve(opt)) }
  worker.postMessage(opt)
}
group('count',v=>{ count=+v; changed() })
$('bends').oninput=()=>{
  const n=bendLimits[$('bends').value]
  $('bendCount').value=n==null?'Auto':n===0?'Straight':n===1?'1 bend':`Up to ${n}`
  $('bends').setAttribute('aria-valuetext',$('bendCount').value)
}
$('bends').onchange=changed
$('family').onchange=changed
$('clear').onchange=changed
$('weight').oninput=()=>{
  const w=+$('weight').value
  $('balance').textContent=w===50?'Equal':w<50?`${100-w}% A`:`${w}% B`
}
$('weight').onchange=changed
$('solve').onclick=search
function loadExample({names,fit}) {
  worker?.terminate()
  resetEdits()
  shapes=names.map(preset)
  count=2
  select('count',2)
  $('bends').value=-1
  $('bends').oninput()
  $('family').value='auto'
  $('clear').checked=false
  $('weight').value=50
  $('weight').oninput()
  inputs()
  $('credit').hidden=!fit.source
  if (fit.source) {
    const link=$('credit').querySelector('a')
    link.href=fit.source.url
    link.textContent=fit.source.label+' ↗'
  }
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
    if (angles) fit.source={label:source,url}
    example.fit=fit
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
    const art=pair.map((n,i)=>{
      const turn=p=>rotate(p,fit.fits[i].angle)
      const map=centerMap(n.outline.map(turn),114,92)
      return `<svg viewBox="-60 -50 120 100" aria-hidden="true">${pieces(n.pieces.map(poly=>poly.map(p=>map(turn(p)))),.8)}</svg>`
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
    textAt([x+16,y],title,size,ink,650)+'</g>'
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
    return {orient,target,box,angle:f.angle,center:mul(n.hinges[2],.5)}
  })
  if (editingCuts) registration=views
  const maxH=Math.max(...views.map(v=>v.box.h))
  const extra=editingCuts ? 60 : 26
  const scale=zoom*Math.min(Math.max(70,h-(mobile?194:242)-extra)/maxH,...views.map(v=>s*w/v.box.w))
  const cy=(h-(mobile?36:46)+extra)/2
  const pos=i=>w*(i?.737:.263)
  const y=cy+maxH*scale/2+(mobile?30:43)
  let html=''
  const maps=[]
  displayNets.forEach((n,i)=>{
    const {orient,target,box,center}=views[i]
    const place=p=>add([pos(i),cy],mul(sub(p,box.c),scale))
    const offset=sub(center,mul(n.hinges[2],.5))
    const map=p=>place(orient(add(p,offset)))
    maps.push(map)
    const ps=n.pieces.map(p=>p.map(map)),hs=n.hinges.map(map)
    html+=pieces(ps,mobile?1.6:2.1)
    const fit=fitResult.fits[i]
    if ($('showTarget').checked && fit?.mse>1e-9)
      html+=polygon(target.map(place),'none',1.6,'stroke-dasharray="5 5" opacity=".73" pointer-events="none"')
    if ($('showFrame').checked || gesture?.point.kind==='hinge')
      html+=polygon(hs,'none',1.6,'stroke-dasharray="6 4" pointer-events="none"')
    if ($('showJoints').checked) html+=hs.map(q=>joint(q,mobile?4.5:6.7)).join('')
    html+=numbers(ps)
    html+=caption(i,pos(i),y,mobile)
    const detail=fitResult.source ? n.outline.length+' vertices' : fit ? pct(fit.mse)+' error' : 'Unconstrained'
    html+='<g class="detail">'+textAt([pos(i),y+24],detail,mobile?12:14,'#62737b',450)+'</g>'
  })
  html+=`<g class="exchange" transform="translate(${w/2} ${cy}) scale(${mobile?.74:1})" stroke="#6c7b80" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-14 -5H14l-6-6M14 5H-14l6 6"/></g>`
  if (editingCuts) html+=editHandles(fitResult.model,maps,scale)
  return html
}
function motionView(w,h) {
  const t=$('time').value/1000, open=+$('open').value
  const {pieces:ps,joints}=g.motion(nets[0],t,open)
  const a=alignment(0).angle,b=alignment(1).angle
  const mid=1.5*Math.PI, d=b-a-open*Math.PI-mid
  const angle=a+t*(mid+Math.atan2(Math.sin(d),Math.cos(d)))
  const rot=p=>rotate(p,angle)
  const box=bounds(ps.flat().map(rot))
  const scale=zoom*Math.min(.83*w/box.w,Math.max(80,h-248)/box.h,Math.max(80,h-248)/2.25,w/2.65)
  const map=p=>add([w/2,h/2-49],mul(sub(rot(p),box.c),scale))
  const shown=ps.map(p=>p.map(map))
  let html=pieces(shown)+numbers(shown)
  if ($('showJoints').checked) {
    joints.forEach((q,j)=>{
      const [x,y]=map(q)
      html+=joint([x,y],10)+`<circle cx="${x}" cy="${y}" r="7" fill="white"/>`+textAt([x,y+4],(open+j)%4+1,11)
    })
  }
  return html
}
let unfoldings,orbit=[0,0],direction=1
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
        return other>=0 && faces[other].normal[2]*face.normal[2]<0 ? 'outline' : edge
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
      const {visible,hidden}=unfold.cutTraces(faces,t===0)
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
function tiling(w,h) {
  const n=nets[side],angle=alignment(side).angle
  const scale=Math.min(w,h)*zoom/6.3
  const map=p=>mul(rotate(p,angle),scale)
  const [u,v]=g.basis(result.model).map(p=>mul(map(p),2))
  const origin=add([w/2,h/2],pan)
  const corners=[[0,0],[w,0],[w,h],[0,h]].map(c=>sub(c,origin))
  const det=u[0]*v[1]-u[1]*v[0]
  const ij=([x,y])=>[(v[1]*x-v[0]*y)/det,(u[0]*y-u[1]*x)/det]
  const pts=n.outline.map(map)
  const limits=corners.flatMap(c=>pts.flatMap(p=>[ij(add(c,p)),ij(sub(c,p))]))
  const box=bounds(limits)
  const cuts=$('seams').checked
  const rimWidth=Math.min(4,Math.max(1.8,scale*.028))
  let html=''
  for (let i=Math.floor(box.c[0]-box.w/2);i<=Math.ceil(box.c[0]+box.w/2);i++) {
    for (let j=Math.floor(box.c[1]-box.h/2);j<=Math.ceil(box.c[1]+box.h/2);j++) {
      const p=add([w/2,h/2],add(mul(u,i),mul(v,j)))
      for (const sign of [1,-1]) {
        const tile=q=>add(p,mul(q,sign))
        const outline=pts.map(tile)
        const bb=bounds(outline),[x,y]=add(bb.c,pan)
        if (x+bb.w/2<0 || x-bb.w/2>w || y+bb.h/2<0 || y-bb.h/2>h) continue
        if (cuts) html+=pieces(n.pieces.map(poly=>poly.map(q=>tile(map(q)))),0)
        html+=polygon(outline,cuts?'none':sign>0?'#7ccfbe':'#ffe0a0',rimWidth,'pointer-events="none"')
      }
    }
  }
  return html
}
function info() {
  const m=result.model, name=g.surface(m)
  const [u,v]=g.reduced(m)
  $('data').innerHTML=icon(name==='Tetramonohedron'?'surface':'envelope')+name+
    '<span>4 pieces · 4 hinges</span>'+icon('up')
  const measurements=[
    result.source ? ['Outlines','Polygonal reconstruction'] : ['Combined RMS error',pct(result.loss)],
    ['Clear openings',result.checks.filter(r=>r.clear).length+' of 4'],
    ['Tile area','2'],
    ['Reduced basis lengths',norm(u).toFixed(4)+' × '+norm(v).toFixed(4)],
    ['Basis angle',(Math.acos(g.dot(u,v)/norm(u)/norm(v))*180/Math.PI).toFixed(3)+'°'],
    ['Piece areas',nets[0].pieces.map(p=>g.area(p).toFixed(3)).join(', ')]
  ]
  $('metrics').innerHTML='<b>'+name+'</b>'+measurements.map(([k,v])=>`<div class="row">${k}<span>${v}</span></div>`).join('')+'<p>Both nets tile by half-turns and translations. The basis shown spans the lattice of half-turn centers.</p>'
  const save=document.createElement('button')
  save.innerHTML=icon('download')+'Coordinates (JSON)'
  save.onclick=()=>download('design.json','application/json',JSON.stringify({
    ...result,nets,basis:g.basis(m),surface:name
  },null,2))
  $('metrics').append(save)
}
function draw() {
  if (!nets) return
  const w=$('stage').clientWidth,h=$('stage').clientHeight
  const svg=$('drawing')
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`)
  svg.setAttribute('aria-label',`${result.targets[0].name} to ${result.targets[1]?.name || 'generated partner'} · ${mode}`)
  const diagram=({pair,hinging:motionView,unfold:unfoldingView,tiling})[mode](w,h)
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
function setMode(v) {
  stop()
  toggleEdits(false)
  mode=v
  $('manual').hidden=mode!=='pair' || $('solve').disabled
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
  $('showFrame').disabled=$('showTarget').disabled=mode!=='pair'
  $('showJoints').disabled=mode==='tiling'
  $('showLabels').disabled=mode==='tiling' || unfolding
  home()
  if (unfolding && !matchMedia('(prefers-reduced-motion: reduce)').matches) togglePlay(1200)
}
function home() { zoom=1; pan=[0,0]; orbit=[0,0]; registration=null; draw() }
group('modes',setMode)
group('which',v=>{ side=+v; home() })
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
const defaultHint='Drag a point or click an edge to bend it'
function editHint(text=defaultHint,warning=false) {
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
$('tweak').onclick=()=>{ toggleEdits(true); draw() }
$('done').onclick=()=>{ toggleEdits(false); draw() }

function editHandles(model,maps,scale) {
  const expanded=manual.expand(model)
  const {points,edges}=manual.controls(expanded)
  handles={expanded,scale,points,edges}
  edges.forEach(edge=>{
    edge.p=maps[edge.side](edge.p)
    edge.b=maps[edge.side](edge.b)
  })
  const dense=points.length>90
  const circles=points.map(item=>{
    const [x,y]=item.p=maps[item.side](item.p)
    const hinge=item.kind==='hinge',hub=item.kind==='junction'
    const active=item.key===selected?.key
    const r=hinge?6:hub?5:dense?2.35:3.8
    return `<circle class="${active?'linked':''}" data-key="${item.key}" data-kind="${item.kind}"
      cx="${x}" cy="${y}" r="${r}" fill="${hub?'var(--accent)':'white'}"
      stroke="${hub?'var(--on-accent)':ink}" stroke-width="${dense&&!hinge?1.2:1.8}"/>`+
      (hinge?`<circle cx="${x}" cy="${y}" r="2.2" fill="${ink}"/>`:'')
  })
  return '<g class="handles">'+circles.join('')+'</g>'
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
  for (const el of $('drawing').querySelectorAll('[data-key]'))
    el.classList.toggle('linked',el.dataset.key===(hit?.key || selected?.key))
}
function previewEdit(model) {
  const charts=model && g.construct(model)
  if (!charts) return null
  const {refs,weight}=gesture
  return {nets:g.develop(charts,model),fit:solver.evaluate(model,charts,refs,weight,true)}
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
  const point=adding ? {...hit,kind:'bend',key:[hit.tree,hit.branch,hit.index].join('-')} : hit
  const {polygons,weight}=options()
  selected=point
  gesture={point,model,scale,id:e.pointerId,start:[e.clientX,e.clientY],angle:registration[hit.side].angle,
    refs:solver.targets(polygons),weight,adding,delta:[0,0]}
  if (adding) gesture.preview=previewEdit(model)
  editHint(point.kind==='hinge'?'Reshape both nets · Shift locks shear':'Linked points move together')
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
  editHint(preview?'Linked points move together':'At the limit of a valid dissection',!preview)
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
  if (!model) return editHint('Removing this bend would cross a cut',true)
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
  } else if (mode==='pair') {
    const i=e.target.dataset.piece
    for (const p of $('drawing').querySelectorAll('.part'))
      p.classList.toggle('dim',i!=null && p.dataset.piece!==i)
  }
}
$('stage').onlostpointercapture=()=>{ dragging=null }
$('stage').onpointerleave=()=>document.querySelectorAll('.dim').forEach(p=>p.classList.remove('dim'))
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
