const test=require('node:test')
const assert=require('node:assert/strict')
const g=require('./geometry.js')()
const solver=require('./solver.js')(g)
const designs=require('./design.js')(g,solver)
const motion=require('./motion.js')(g)
const unfold=require('./unfold.js')(g)
const manual=require('./manual.js')(g)
const square=[[0,0],[1,0],[1,1],[0,1]]
const triangle=[[0,0],[1,0],[.5,-Math.sqrt(3)/2]]
const fish=[[0,0],[.85,.57],[1.8,.04],[2.75,.38],[3,.82],[2.45,1.36],[1.63,1.49],[.85,1],[0,1.57],[.23,.78]]
const {sub,add,mul,norm,area}=g
function near(a,b) { assert.ok(Math.abs(a-b)<1e-8, a+' != '+b) }
function verify(model) {
  const charts=g.construct(model)
  assert.ok(charts)
  const [A,B]=g.develop(charts,model)
  for (const n of [A,B]) {
    near(Math.abs(area(n.outline)),2)
    near(n.pieces.reduce((s,p)=>s+Math.abs(area(p)),0),2)
    assert.ok(g.simple(n.outline))
    assert.ok(n.pieces.every(g.simple))
  }
  const count=A.hinges.length
  const direction=v=>Math.atan2(v[1],v[0])
  for (let open=0;open<count;open++) {
    for (const t of [0,.333,.75,1]) {
      const {joints,pieces}=g.motion(A,t,open)
      if (t===0 || t===1) near(norm(sub(joints[0],joints[count])),0)
      // A single rigid placement of the entire chain must agree with B
      // at closure. Check every vertex, including bends, without a flip.
      const angle=direction(sub(B.hinges[(open+1)%count],B.hinges[open]))-
        direction(sub(joints[1],joints[0]))
      for (let j=0;j<count;j++) {
        const i=(open+j)%count
        near(area(pieces[i]),area(A.pieces[i]))
        for (const v of joints.slice(j,j+2)) near(Math.min(...pieces[i].map(p=>norm(sub(p,v)))),0)
        if (t===1) {
          const q=B.pieces[i]
          assert.equal(pieces[i].length,q.length)
          pieces[i].forEach((v,k)=>{
            const p=add(B.hinges[open],g.rotate(sub(v,joints[0]),angle))
            near(norm(sub(p,q[(q.length-k)%q.length])),0)
          })
        }
      }
    }
  }
  return [A,B]
}
test('all nine pairs of tree topologies and their rigid motions',()=>{
  for (let i=0;i<3;i++) for (let j=0;j<3;j++) verify(g.seed(i,j))
})
test('reject self-intersection, backtracking and an exterior hub',()=>{
  assert.ok(!g.simple([[0,0],[1,1],[1,0],[0,1]]))
  assert.ok(!g.simple([[0,0],[1,0],[.5,0],[0,1]]))
  const bad=g.seed(0,0)
  bad.trees[0][0]=2
  assert.equal(g.construct(bad),null)
})
test('Dudeney works in both orders up to rigid alignment and scaling',()=>{
  for (const polygons of [[square,triangle],[triangle.map(p=>add([3,5],g.rotate(mul(p,7),.31))),square]]) {
    const result=solver.solve({polygons})
    assert.ok(result.loss<1e-18)
    assert.equal(g.surface(result.model),'Tetramonohedron')
    verify(result.model)
  }
})
test('motion test distinguishes openings, with independent edge witnesses',()=>{
  const [a]=verify(g.dudeney())
  for (const i of [0,1]) assert.ok(motion.check(a,i).clear)
  for (const i of [2,3]) {
    const {at,pieces:[j,k]}=motion.check(a,i)
    const ps=g.motion(a,at,i).pieces
    const p=ps[j],q=ps[k]
    assert.ok(p.some((a,r)=>q.some((b,s)=>{
      const c=p[(r+1)%p.length],d=q[(s+1)%q.length]
      return area([a,c,b])*area([a,c,d])<0 && area([b,d,a])*area([b,d,c])<0
    })))
  }
})
test('single convex quadrilateral and an exact two-quadrilateral pair',()=>{
  const quad=[[0,0],[1,0],[1.5,1],[-.1,.8]]
  const model=g.seed(0,0)
  model.shear=.26
  model.trees=[[.24,.57,0,0],[.64,.71,0,0]]
  const pair=verify(model).map(n=>n.outline.filter((_,i)=>i%2))
  for (const polygons of [[quad],pair]) {
    const result=solver.solve({polygons})
    assert.ok(result.loss<1e-18)
    verify(result.model)
  }
})
// Independent odd-even point test, counting copies in a patch of the p2 group.
function covers(poly,[x,y]) {
  let odd=false
  for (let i=0;i<poly.length;i++) {
    const [a,b]=poly[i],[c,d]=poly[(i+1)%poly.length]
    if ((b>y)!==(d>y) && x<a+(c-a)*(y-b)/(d-b)) odd=!odd
  }
  return odd
}
function verifyTiling(model) {
  const [u,v]=g.basis(model)
  for (const n of verify(model)) {
    for (let k=1;k<=120;k++) {
      const p=add(mul(u,2*(k*Math.sqrt(2)%1)),mul(v,2*(k*Math.sqrt(3)%1)))
      let count=0
      for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) {
        const q=sub(p,add(mul(u,2*i),mul(v,2*j)))
        count+=covers(n.outline,q)+covers(n.outline,mul(q,-1))
      }
      assert.equal(count,1)
    }
  }
}
test('both surface families, nonconvex targets, bends, and tiling coverage',()=>{
  verifyTiling(g.dudeney())
  for (const family of ['envelope','tetra']) {
    const opt={polygons:[fish,triangle],family,bends:family==='tetra'?2:1}
    const r=solver.solve(opt)
    assert.equal(g.surface(r.model),family==='tetra'?'Tetramonohedron':'Rectangle envelope')
    assert.ok(r.loss<.015)
    verifyTiling(r.model)
    const refined=solver.solve({...opt,previous:r.model})
    assert.ok(refined.loss<=r.loss)
  }
})
test('a larger bend budget refines the arms and spine',()=>{
  const bends=12
  const {model}=solver.solve({polygons:[fish],bends})
  const [A,B]=verify(model)
  verifyUnfolding(model)
  for (const [i,net] of [A,B].entries()) {
    const spine=model.splits[1-i] ? 1 : 0
    assert.equal(net.edges.length,(4+spine)*(bends+1))
  }
})

function verifyUnfolding(model) {
  const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]))
  const nets=g.develop(g.construct(model),model)
  const folded=nets.map((net,i)=>{
    const {panels,pose}=unfold.build(model,net)
    const angle=i?-1.7:.42
    const p0=pose(0,angle),p1=pose(1,angle)
    const faces=new Map(panels.map((p,k)=>[p,k]))
    const frames=[p0,pose(.23,angle),pose(.6,angle),p1]
    for (const [piece,poly] of net.pieces.entries()) {
      near(panels.filter(p=>p.piece===piece).reduce((s,p)=>s+area(p.ps),0),Math.abs(area(poly)))
    }
    for (const [k,panel] of panels.entries()) {
      const polygon=panel.ps
      polygon.forEach((point,j)=>{
        near(distance(p0.faces[k].ps[j],panel.map(point)),0)
        const flat=p1.faces[k].ps[j]
        near(flat[2],0)
        near(distance(sub(flat,p1.joints[0]),g.rotate(point,angle)),0)
        for (const {faces} of frames) {
          const ps=faces[k].ps
          for (let l=0;l<j;l++) near(distance(ps[j],ps[l]),distance(point,polygon[l]))
        }
      })
      // Check all shared edges, including those outside the spanning tree.
      for (const {child,edge} of panel.neighbors) {
        const reverse=child.neighbors.find(n=>n.child===panel &&
          distance(n.p,panel.ps[edge])<1e-8)
        for (const frame of frames) {
          const a=frame.faces[k].ps,b=frame.faces[faces.get(child)].ps
          near(distance(a[edge],b[(reverse.edge+1)%b.length]),0)
          near(distance(a[(edge+1)%a.length],b[reverse.edge]),0)
        }
      }
    }
    return p0
  })
  for (const [i,p] of folded[0].joints.entries()) {
    near(distance(p,folded[1].joints[i]),0)
    for (let j=0;j<i;j++) {
      if (nets[0].hinges.length===3) {
        near(distance(p,folded[0].joints[j]),norm(sub(nets[0].hinges[i],nets[0].hinges[j])))
        continue
      }
      // The length on the solid is the shortest displacement modulo 2L.
      const [a,b]=g.reduced(model)
      const v=sub(nets[0].hinges[i],nets[0].hinges[j])
      const x=Math.round(2*area([[0,0],v,b]))%2
      const y=Math.round(2*area([[0,0],a,v]))%2
      near(distance(p,folded[0].joints[j]),norm(x&&y ? sub(a,b) : x ? a : b))
    }
  }
}
test('rigid panels unfold from one solid into both oriented nets',()=>{
  for (const model of [g.dudeney(),g.swap(g.dudeney()),g.seed(0,0),g.seed(2,1),
    {...g.seed(1,2),logWidth:-.56,shear:-1.02}]) verifyUnfolding(model)
})
test('turning a closed envelope over exchanges visible and hidden cuts',()=>{
  const {model}=require('./examples.js')(g)[0]
  const nets=g.develop(g.construct(model),model)
  const flip=unfold.spin([1,0,0],Math.PI)
  for (const net of nets) {
    const {faces}=unfold.build(model,net).pose(0)
    const reverse=faces.map(f=>({...f,normal:unfold.rotate(flip,f.normal),
      ps:f.ps.map(p=>unfold.rotate(flip,p))}))
    const front=unfold.cutTraces(faces,true),back=unfold.cutTraces(reverse,true)
    assert.equal(front.visible.length+front.hidden.length,net.outline.length)
    assert.equal(front.visible.length,back.hidden.length)
    assert.equal(front.hidden.length,back.visible.length)
    assert.equal(front.visible.length*front.hidden.length,0)
  }
})
test('trace only the occluded portions of a cut as an unfolding opens',()=>{
  const cut={ps:[[0,0,0],[10,0,0],[0,-1,0]],normal:[0,0,-1],edges:['cut',null,null]}
  // The projected panel covers [1,4] and [6,9] but dips behind at x=8.
  const cover={ps:[[1,-1],[4,-1],[4,1],[6,1],[6,-1],[9,-1],[9,2],[1,2]]
    .map(([x,y])=>[x,y,8-x]),normal:[1,0,1],edges:[]}
  const {visible,hidden}=unfold.cutTraces([cut,cover],false)
  const spans=segments=>segments.map(([a,b])=>[a[0],b[0]])
  assert.deepEqual(spans(visible),[[0,1],[4,6],[8,10]])
  assert.deepEqual(spans(hidden),[[1,4],[6,8]])
})
test('animal reconstructions close, tile and unfold from the same surface',()=>{
  const examples=require('./examples.js')(g)
  assert.equal(examples.length,3)
  for (const {names,model,angles} of examples) {
    assert.equal(g.surface(model),names[0]==='Lobster'?'Rectangle envelope':'Tetramonohedron')
    verifyTiling(model)
    verifyUnfolding(model)
    const charts=g.construct(model)
    const polygons=g.develop(charts,model).map((n,i)=>n.outline.map(p=>g.rotate(p,angles[i])))
    const fit=solver.evaluate(model,charts,solver.targets(polygons),.5,true)
    assert.ok(fit.loss<1e-18)
    const refit=solver.solve({polygons,previous:model})
    assert.equal(refit.method,'previous')
    assert.deepEqual(refit.model,model)
    assert.equal(refit.loss,0)
    verify(refit.model)
  }
})
// Remove all straight-through vertices, including hinge markings, and
// give each target an independent pose, scale, winding and starting point.
function unmarked(model) {
  return g.develop(g.construct(model),model).map(({outline},i)=>{
    const p=outline.filter((v,j)=>Math.abs(area([outline.at(j-1),v,outline[(j+1)%outline.length]]))>1e-10)
    if (i) p.reverse()
    return p.slice(3).concat(p.slice(0,3)).map(q=>add([7,-4],g.rotate(mul(q,i?5:.3),i?1.2:-.7)))
  })
}
test('infer hinges and trees from the animal outlines alone in both orders',()=>{
  for (const {model} of require('./examples.js')(g)) {
    const pair=unmarked(model)
    for (const polygons of [pair,pair.slice().reverse()]) {
      const r=solver.solve({polygons})
      assert.equal(r.method,'boundary')
      assert.ok(r.fits.every(f=>f.matched))
      assert.equal(r.loss,0)
      verifyTiling(r.model)
      verifyUnfolding(r.model)
    }
  }
})
test('recover a new design with unequal arms, a bent spine and large shear',()=>{
  const model=manual.expand({...g.seed(1,2),logWidth:.1,shear:1.65})
  model.trees[0].arms[0].push([.24,.16])
  model.trees[0].spine.splice(1,0,[.48,.5])
  model.trees[1].arms[0].push([.16,.26])
  // Add unrelated subdivisions on each side of the half-turn pairs.
  const polygons=unmarked(model).map(poly=>poly.flatMap((p,i)=>
    [p,add(mul(p,.8),mul(poly[(i+1)%poly.length],.2))]))
  const r=solver.solve({polygons,bends:1})
  assert.equal(r.method,'boundary')
  assert.equal(r.loss,0)
  verifyTiling(r.model)
  verifyUnfolding(r.model)
})
test('route a partner tree inside a single seahorse',()=>{
  const {model}=require('./examples.js')(g)[1]
  const r=solver.solve({polygons:[unmarked(model)[0]]})
  assert.equal(r.method,'boundary')
  assert.equal(r.loss,0)
  verifyTiling(r.model)
  verifyUnfolding(r.model)
})
test('refine detailed cuts after a target edit without changing the original',()=>{
  const {model}=require('./examples.js')(g)[1]
  const copy=structuredClone(model)
  const charts=g.construct(model)
  const polygons=g.develop(charts,model).map(n=>n.outline)
  polygons[0][5][1]+=.01
  const before=solver.evaluate(model,charts,solver.targets(polygons),.5,true)
  const r=solver.solve({polygons,previous:model})
  assert.equal(r.method,'refined')
  assert.ok(r.loss<before.loss)
  assert.deepEqual(model,copy)
  verify(r.model)
})
test('a previous or recognized design must satisfy new constraints',()=>{
  const {model}=require('./examples.js')(g)[1]
  const polygons=unmarked(model)
  const solve=options=>solver.solve({polygons,previous:model,...options}).model
  const straight=solve({bends:0})
  assert.ok(verify(straight).every((n,i)=>n.edges.length===n.hinges.length+(straight.splits[1-i]?1:0)))
  assert.equal(g.surface(solve({family:'envelope'})),'Rectangle envelope')
  const [a]=verify(solve({clear:true}))
  assert.ok(a.hinges.some((_,i)=>motion.check(a,i).clear))
})
test('screened fitting retains a usable opening for each family',()=>{
  for (const family of ['auto','envelope','tetra']) {
    const {model}=solver.solve({polygons:[fish,triangle],family,clear:true})
    const [A]=verify(model)
    if (family!=='auto') assert.equal(g.surface(model),family==='tetra'?'Tetramonohedron':'Rectangle envelope')
    assert.ok(A.hinges.some((_,i)=>motion.check(A,i).clear))
  }
})

test('dragging either a cut or its rim copy updates the same shared point',()=>{
  for (const source of [g.dudeney(),g.seed(1,2),...require('./examples.js')(g).map(e=>e.model)]) {
    const model=manual.expand(source)
    const before=manual.controls(model)
    const delta=[.001,-.002]
    for (const side of [0,1]) for (const outer of [false,true]) {
      const point=before.points.find(q=>q.side===side && (q.piece!=null)===outer && q.kind==='junction')
      const edited=manual.move(model,point,delta)
      const after=manual.controls(edited)
      const linked=before.points.filter(q=>q.key===point.key)
      assert.equal(new Set(linked.map(q=>q.side)).size,2)
      before.points.forEach((q,i)=>{
        const d=sub(after.points[i].p,q.p)
        near(norm(d),q.key===point.key ? norm(delta) : 0)
        if (q===point) near(norm(sub(d,delta)),0)
      })
      verify(manual.pack(edited))
    }
    for (const hinge of before.points.filter(q=>q.kind==='hinge')) {
      const edited=manual.move(model,hinge,delta)
      const centered=m=>{
        const net=g.develop(g.construct(m),m)[hinge.side]
        return sub(net.hinges[hinge.index],mul(net.hinges[2],.5))
      }
      near(norm(sub(sub(centered(edited),centered(model)),delta)),0)
      assert.equal(manual.move(model,hinge,delta,true).shear,model.shear)
    }
    assert.deepEqual(manual.expand(source),model)
  }
})
test('arm and spine bends can be added from either view and removed again',()=>{
  const base=g.dudeney(),model=manual.expand(base)
  for (const edge of manual.controls(model).edges) {
    const split=manual.insert(model,edge,.35)
    const copies=manual.controls(split).points.filter(p=>p.kind==='bend')
    assert.equal(copies.length,3)
    const point=copies.find(p=>p.side===edge.side && p.piece===edge.piece)
    near(norm(sub(point.p,add(mul(edge.p,.65),mul(edge.b,.35)))),0)
    const edited=manual.move(split,point,[.004,-.003])
    const packed=manual.pack(edited)
    verifyTiling(packed)
    verifyUnfolding(packed)
    assert.deepEqual(manual.remove(edited,point),model)
  }
  const hub=manual.controls(model).points.find(p=>p.kind==='junction')
  assert.equal(manual.remove(model,hub),null)
  assert.equal(g.construct(manual.move(model,hub,[5,-4])),null)
})

function verifyGroup(model,net) {
  const group=g.tileGroup(model,net)
  const [u,v]=group.periods
  near(Math.abs(area([[0,0],u,v])),group.copies.length)
  const copies=g.tiles.copiesIn(group,net.outline,[[0,0],u,add(u,v),v])
  const tiles=copies.map(f=>net.outline.map(f.map))
  for (const f of copies) {
    const p=[.17,-.31]
    near(norm(sub(f.inverse(f.map(p)),p)),0)
    near(area(net.outline.map(f.map)),(f.flipped?-1:1)*area(net.outline))
  }
  for (let k=1;k<=200;k++) {
    const p=add(mul(u,k*Math.sqrt(2)%1),mul(v,k*Math.sqrt(3)%1))
    assert.equal(tiles.filter(poly=>covers(poly,p)).length,1)
  }
}

const surfaces=require('./examples.js').surfaces(g)
test('saved designs recover editable geometry, targets and the original search scope',()=>{
  const models=[g.dudeney(),...require('./examples.js')(g).map(e=>e.model),
    ...surfaces.map(e=>e.model),g.tiles.seed('custom',false,[37.5,98])]
  for (const model of models) {
    const custom=model.family==='custom'
    const search={family:custom?'custom':'all',angles:model.angles,weight:.75,
      bends:custom?0:null,clear:custom}
    const targets=unmarked(model).map((poly,i)=>({name:'Shape '+i,poly}))
    const original={model,search,targets,manual:true}
    const view={mode:'unfold',time:451,side:1,open:0}
    const file=JSON.stringify(designs.write(original,null,view))
    const saved=designs.read(JSON.parse(file))
    assert.equal(saved.legacy,false)
    assert.deepEqual(saved.result.targets,targets)
    assert.deepEqual(saved.view,view)
    assert.deepEqual(g.construct(saved.result.model),g.construct(model))
    assert.equal(saved.result.loss,0)
    assert.equal(JSON.stringify(designs.write(saved.result,null,saved.view)),file)
  }
})
test('saved edits preserve a single target, its inactive partner and a double cover',()=>{
  const search={family:'auto',weight:.25,bends:12,clear:true}
  const expanded=manual.expand(g.dudeney())
  const model=manual.insert(expanded,manual.controls(expanded).edges[0],.4)
  const one={model,search,manual:true,targets:[{name:'Square',poly:square}],
    inactiveTarget:{name:'Custom',poly:fish}}
  const {result}=designs.read(JSON.parse(JSON.stringify(designs.write(one))))
  assert.deepEqual(result.model,model)
  assert.deepEqual(result.search,search)
  assert.equal(result.fits.length,1)
  assert.deepEqual(result.inactiveTarget,one.inactiveTarget)

  const original=surfaces.find(e=>e.model.family==='pgg').model
  const {fit,polygons}=solver.lift(original)
  const targets=polys=>polys.map(poly=>({name:'Custom',poly}))
  const base={model:original,targets:targets(unmarked(original)),search:{...search,family:'pgg',clear:false}}
  const cover={...fit,targets:targets(polygons),search:{...search,family:'envelope'}}
  const loaded=designs.read(JSON.parse(JSON.stringify(designs.write(cover,base))))
  assert.deepEqual(loaded.beforeLift.model,original)
  assert.deepEqual(loaded.beforeLift.search,base.search)
  assert.deepEqual(loaded.result.model,fit.model)
})
test('load legacy coordinates, rebuild derived data and reject invalid designs',()=>{
  const legacy={model:g.dudeney(),targets:[{name:'Custom',poly:fish}],
    checks:[{clear:true}],fits:[],loss:0}
  const {result,legacy:old}=designs.read(legacy)
  assert.ok(old && result.loss>0 && result.fits.length===1)
  assert.equal(result.checks,undefined)
  assert.deepEqual(result.search,{family:'auto',bends:null,weight:.5,clear:false,angles:undefined})
  const file=designs.write(result)
  for (const fields of [{version:2},{model:{}},{targets:[]},{targets:[{name:'Bad',poly:[[0,1]]}]},
    {search:{...result.search,bends:13}},{search:{...result.search,weight:NaN}},
    {model:{...legacy.model,splits:[0,8]}},{model:{...legacy.model,logWidth:Infinity}},
    {model:{...legacy.model,trees:[[0,0,0,0],[0,0,0,0]]}}])
    assert.throws(()=>designs.read({...file,...fields}))
})
test('all six additional tile-makers cover the plane and recover their outlines in either order',()=>{
  assert.equal(surfaces.length,6)
  for (const {model} of surfaces) {
    const pair=unmarked(model)
    for (const polygons of [pair,pair.slice().reverse()]) {
      const r=solver.solve({polygons,family:model.family})
      assert.equal(r.method,'boundary',model.family)
      assert.equal(r.loss,0)
      const nets=g.develop(g.construct(r.model),r.model)
      for (const net of nets) verifyGroup(r.model,net)
      if (!model.tiles) {
        verify(r.model)
        verifyUnfolding(r.model)
      }
    }
  }
})
test('triangle edits keep the three copies of a bend linked and unfold rigidly',()=>{
  for (const {model} of surfaces.filter(x=>!x.model.tiles)) {
    for (const side of [0,1]) {
      const edge=manual.controls(model).edges.find(e=>e.side===side && e.piece!=null)
      const changed=manual.insert(model,edge,.5)
      const points=manual.controls(changed).points
      const bend=points.find(p=>p.key===[edge.tree,edge.branch,edge.index].join('-') && p.piece===edge.piece)
      assert.equal(points.filter(p=>p.key===bend.key).length,3)
      const delta=[.001,-.001],moved=manual.move(changed,bend,delta)
      const q=manual.controls(moved).points[points.indexOf(bend)]
      near(norm(sub(sub(q.p,bend.p),delta)),0)
      verify(moved)
      verifyUnfolding(moved)
      assert.deepEqual(manual.remove(moved,bend),model)
    }
  }
})
test('unequal triangle turns have a verifiable collision witness and a clear alternative',()=>{
  const model=g.tiles.seed('p6')
  model.trees[0].spine[0]=[.185,.843]
  model.trees[1].spine[0]=[.465,.393]
  const [a]=verify(model)
  const {at,pieces:[j,k]}=motion.check(a,0)
  const {pieces}=g.motion(a,at,0)
  const p=pieces[j],q=pieces[k]
  assert.ok(p.some((a,r)=>q.some((b,s)=>{
    const c=p[(r+1)%p.length],d=q[(s+1)%q.length]
    return area([a,c,b])*area([a,c,d])<0 && area([b,d,a])*area([b,d,c])<0
  })))
  assert.ok(motion.check(a,1).clear)
})
test('paired tiles have inverse overlap maps, with flips only for nonorientable surfaces',()=>{
  for (const {model} of surfaces.filter(x=>x.model.tiles)) {
    const [a,b]=g.construct(model)
    const group=g.tileGroup(model,b)
    const patches=g.tiles.copiesIn(group,b.outline,a.outline)
    const regions=patches.map(f=>b.outline.map(f.map))
    let flipped=false
    for (let i=1;i<500;i++) {
      const p=[3*(i*Math.sqrt(2)%1)-.7,3*(i*Math.sqrt(3)%1)-.7]
      if (!covers(a.outline,p)) continue
      const matches=patches.filter((_,k)=>covers(regions[k],p))
      assert.equal(matches.length,1)
      assert.ok(covers(b.outline,matches[0].inverse(p)))
      flipped ||= matches[0].flipped
    }
    assert.equal(flipped,model.family!=='p1')
  }
})
test('tile unfoldings keep panels rigid and joined, and close every boundary pairing',()=>{
  const models=surfaces.filter(x=>x.model.tiles).map(x=>x.model)
  for (const family of g.tiles.flat) models.push(g.tiles.seed(family))
  for (const shear of [-1.37,.5,1.81]) models.push({...g.tiles.seed('p1'),logWidth:1,shear})
  const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
  for (const model of models) for (const [side,net] of g.construct(model).entries()) {
    const {panels,pose}=unfold.build(model,net),angle=side?-.8:.4
    near(panels.reduce((a,p)=>a+area(p.ps),0),2)
    for (const t of [0,.21,1/3,.45,.5,.6,2/3,.83,1]) {
      const {faces}=pose(t,angle),points=new Map()
      panels.forEach(({ps},i)=>ps.forEach((p,j)=>{
        const q=faces[i].ps[j]
        if (t===1) near(dist(q,[...g.rotate(p,angle),0]),0)
        for (let k=0;k<j;k++) near(dist(q,faces[i].ps[k]),dist(p,ps[k]))
        const key=p.map(x=>Math.round(x*1e8)).join(',')
        if (points.has(key)) near(dist(q,points.get(key)),0)
        points.set(key,q)
      }))
    }
    // Sample inside each cut segment, as a single rim edge can cross
    // several creases. Interpolate on the actual rendered panels.
    const {faces}=pose(0,angle)
    const cuts=[]
    panels.forEach(({ps,edges},i)=>edges.forEach((e,j)=>{
      if (e!=='cut') return
      const k=(j+1)%ps.length
      cuts.push([ps[j],ps[k],faces[i].ps[j],faces[i].ps[k]])
    }))
    near(cuts.reduce((s,[p,q])=>s+dist(p,q),0),
      net.outline.reduce((s,p,i,ps)=>s+dist(p,ps[(i+1)%ps.length]),0))
    function folded(p) {
      for (const [a,b,u,v] of cuts) {
        const d=sub(b,a),t=g.dot(sub(p,a),d)/g.dot(d,d)
        if (t>=-1e-8 && t<=1+1e-8 && dist(p,add(a,mul(d,t)))<1e-8)
          return u.map((x,i)=>x+t*(v[i]-x))
      }
      assert.fail('missing boundary point '+p)
    }
    for (const [first,mate] of g.tiles.pairs(net,model.family)) {
      for (let j=1;j<first.length;j++) for (const t of [0,.23,.66,1]) {
        const at=path=>folded(add(mul(path[j-1],1-t),mul(path[j],t)))
        near(dist(at(first),at(mate)),0)
      }
    }
  }
})
test('fresh fits, straight limits, shared metrics and clear motion in the new families',()=>{
  for (const family of [...g.tiles.triangles,...g.tiles.flat]) {
    const opts={family,polygons:[fish,triangle],bends:1,clear:g.tiles.triangles.includes(family)}
    const r=solver.solve(opts)
    assert.equal(r.model.family,family)
    const nets=g.develop(g.construct(r.model),r.model)
    assert.ok(r.loss<.06)
    nets.forEach(n=>verifyGroup(r.model,n))
    if (!r.model.tiles) {
      const [a]=verify(r.model)
      assert.ok(a.hinges.some((_,i)=>motion.check(a,i).clear))
    }
    const restricted=solver.solve({...opts,bends:0,previous:r.model}).model
    if (restricted.tiles) assert.ok(restricted.tiles.every(t=>t.paths.every(p=>!p.length)))
    else assert.ok(restricted.trees.every(t=>t.arms.every(p=>!p.length)))
  }
})
test('custom triangle angles close and unfold without assuming a tiling',()=>{
  for (const angles of [[38.5,79.4],[125,23]]) {
    const m=g.tiles.seed('custom',false,angles)
    const [net]=verify(m)
    verifyUnfolding(m)
    assert.equal(g.tileGroup(m,net),null)
    const r=solver.solve({family:'custom',angles,polygons:[fish,triangle],clear:true})
    const [a]=verify(r.model)
    assert.ok(a.hinges.some((_,i)=>motion.check(a,i).clear))
    verifyUnfolding(r.model)
  }
  // Cross-check the numerical expansion against the rational angle test.
  const m=g.tiles.seed('p6')
  m.trees[0].spine[0]=[.185,.843]
  m.trees[1].spine[0]=[.465,.393]
  const [net]=verify(m)
  for (let i=0;i<3;i++) {
    const a=motion.check(net,i),b=motion.check({...net,angles:[90,30]},i)
    assert.equal(!!a.clear,!!b.clear)
  }
})
test('an orientation double cover yields an exact hinged envelope for Spool and Bow',()=>{
  const model=surfaces.find(e=>e.model.family==='pgg').model
  const {polygons,fit}=solver.lift(model)
  assert.equal(fit.loss,0)
  assert.equal(g.surface(fit.model),'Rectangle envelope')
  for (const p of polygons) near(area(p),4)
  const [a]=verify(fit.model)
  verifyUnfolding(fit.model)
  assert.ok(a.hinges.some((_,i)=>motion.check(a,i).clear))
  verifyTiling(fit.model)
  const rectangular={...model,logWidth:.52}
  assert.ok(g.construct(rectangular))
  assert.equal(solver.lift(rectangular),null)
})
test('all tile-makers can select a projective pair while clear motion requires hinges',()=>{
  const model=surfaces.find(e=>e.model.family==='pgg').model
  const polygons=unmarked(model)
  const all=solver.solve({family:'all',polygons,bends:1})
  assert.equal(all.model.family,'pgg')
  assert.equal(all.loss,0)
  const hinged=solver.solve({family:'all',polygons,bends:0,clear:true,previous:all.model})
  const [a]=verify(hinged.model)
  assert.ok(a.hinges.some((_,i)=>motion.check(a,i).clear))
})

// Check both occurrences of every path, including reversed glide copies
// and the two half-turn pairs that meet at projective cone points.
test('tile bends track their mates and splicing leaves all other vertices fixed',()=>{
  const delta=[.003,-.002]
  for (const {model} of surfaces.filter(x=>x.model.tiles)) {
    const original=structuredClone(model)
    const {points,edges}=manual.controls(model)
    for (const point of points.filter(p=>p.kind==='bend')) {
      const moved=manual.move(model,point,delta)
      const after=manual.controls(moved).points
      assert.equal(points.filter(p=>p.key===point.key).length,2)
      points.forEach((p,i)=>{
        const d=sub(after[i].p,p.p)
        if (p.key!==point.key) return near(norm(d),0)
        const sign=p.branch===0 && model.family!=='p1' ? [-1,1] :
          p.branch!==0 && model.family==='pgg' ? [-1,-1] : [1,1]
        const shift=p===point ? delta : delta.map((v,k)=>v*sign[k])
        near(norm(sub(d,shift)),0)
      })
      verifyGroup(moved,g.construct(moved)[point.side])
    }
    for (const edge of edges) {
      const split=manual.insert(model,edge,.32)
      const controls=manual.controls(split).points
      assert.equal(controls.length,points.length+2)
      for (const p of points)
        assert.ok(controls.some(q=>q.side===p.side && norm(sub(q.p,p.p))<1e-8))
      const newBends=controls.filter(q=>q.key===edge.key)
      assert.equal(newBends.length,2)
      const q=newBends.find(p=>norm(sub(p.p,add(mul(edge.p,.68),mul(edge.b,.32))))<1e-8)
      assert.ok(q)
      const dragged=manual.move(split,{...edge,kind:'bend'},delta)
      const shifted=manual.controls(dragged).points[controls.indexOf(q)]
      near(norm(sub(sub(shifted.p,q.p),delta)),0)
      const restored=manual.remove(dragged,newBends.find(p=>p!==q))
      manual.controls(restored).points.forEach((p,i)=>near(norm(sub(p.p,points[i].p)),0))
    }
    assert.deepEqual(model,original)
  }
})

test('corner edits keep both domains centered on a common area-preserving metric',()=>{
  const delta=[.016,-.012]
  const centered=(m,point)=>{
    const p=manual.controls(m).points.find(q=>q.side===point.side && q.key===point.key)
    const {paths}=g.construct(m)[point.side]
    return sub(p.p,mul(add(paths[0][0],paths[2].at(-1)),.5))
  }
  for (const {model} of surfaces.filter(x=>x.model.tiles)) {
    const corners=manual.controls(model).points.filter(p=>p.kind==='corner')
    assert.equal(corners.length,8)
    for (const point of corners) {
      const moved=manual.move(model,point,delta)
      near(norm(sub(sub(centered(moved,point),centered(model,point)),delta)),0)
      assert.notEqual(moved.logWidth,model.logWidth)
      if (model.family==='p1') assert.notEqual(moved.shear,model.shear)
      else {
        assert.notEqual(moved.tiles[point.side].offset,model.tiles[point.side].offset)
        assert.equal(moved.tiles[1-point.side].offset,model.tiles[1-point.side].offset)
      }
      const locked=manual.move(model,point,delta,true)
      assert.equal(locked.shear,model.shear)
      assert.deepEqual(locked.tiles,model.tiles)
      g.construct(moved).forEach((net,i)=>{
        near(area(net.outline),2)
        assert.notDeepEqual(net.outline,g.construct(model)[i].outline)
        verifyGroup(moved,net)
      })
      assert.equal(manual.remove(model,point),null)
      assert.equal(manual.move(model,point,[0,100]),null)
    }
  }
})
