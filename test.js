const test=require('node:test')
const assert=require('node:assert/strict')
const g=require('./geometry.js')()
const solver=require('./solver.js')(g)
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
  for (let i=0;i<4;i++) {
    // Piece i should coincide exactly after translating its first hinge
    // and optionally turning 180 degrees. No reflections.
    const p=A.pieces[i], q=B.pieces[i]
    assert.equal(p.length,q.length)
    p.forEach((v,j)=>{
      const turn=mul(sub(v,p[0]),i%2 ? -1 : 1)
      near(norm(sub(add(q[0],turn),q[(q.length-j)%q.length])),0)
    })
  }
  for (let open=0;open<4;open++) {
    for (const t of [0,.333,.75,1]) {
      const {joints,pieces}=g.motion(A,t,open)
      if (t===0 || t===1) near(norm(sub(joints[0],joints[4])),0)
      for (let j=0;j<4;j++) {
        const i=(open+j)%4
        near(area(pieces[i]),area(A.pieces[i]))
        for (const v of joints.slice(j,j+2)) near(Math.min(...pieces[i].map(p=>norm(sub(p,v)))),0)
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
  assert.ok(verify(straight).every((n,i)=>n.edges.length===(straight.splits[1-i]?5:4)))
  assert.equal(g.surface(solve({family:'envelope'})),'Rectangle envelope')
  const [a]=verify(solve({clear:true}))
  assert.ok([0,1,2,3].some(i=>motion.check(a,i).clear))
})
test('screened fitting retains a usable opening for each family',()=>{
  for (const family of ['auto','envelope','tetra']) {
    const {model}=solver.solve({polygons:[fish,triangle],family,clear:true})
    const [A]=verify(model)
    if (family!=='auto') assert.equal(g.surface(model),family==='tetra'?'Tetramonohedron':'Rectangle envelope')
    assert.ok([0,1,2,3].some(i=>motion.check(A,i).clear))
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
