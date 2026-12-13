// Everything here also runs in a worker and in the Node test suite.
function Geometry() {
  const add = (a,b) => [a[0]+b[0], a[1]+b[1]]
  const sub = (a,b) => [a[0]-b[0], a[1]-b[1]]
  const mul = (a,s) => [a[0]*s, a[1]*s]
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]
  const norm = a => Math.sqrt(dot(a,a))
  const rotate = ([x,y],t) => [x*Math.cos(t)-y*Math.sin(t), x*Math.sin(t)+y*Math.cos(t)]
  const square = [[0,0],[1,0],[1,1],[0,1]]
  const orient = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  function area(p) {
    let sum = 0
    for (let i=2;i<p.length;i++) sum += orient(p[0],p[i-1],p[i])
    return sum/2
  }

  // Test a straight-line graph, using object identity for shared vertices.
  // Reject contacts, backtracking at a common vertex, and proper crossings.
  const eps = 1e-9
  function conflict(a,b,c,d) {
    if (a===c || a===d || b===c || b===d) {
      if (b===c || b===d) [a,b]=[b,a]
      if (a===d) d=c
      return Math.abs(orient(a,b,d))<eps && dot(sub(b,a),sub(d,a))>0
    }
    if (Math.max(a[0],b[0])+eps<Math.min(c[0],d[0]) ||
        Math.max(c[0],d[0])+eps<Math.min(a[0],b[0]) ||
        Math.max(a[1],b[1])+eps<Math.min(c[1],d[1]) ||
        Math.max(c[1],d[1])+eps<Math.min(a[1],b[1])) return false
    function separates(x,y,u,v) {
      const s=orient(x,y,u), t=orient(x,y,v)
      return (s>eps && t>eps) || (s< -eps && t< -eps)
    }
    return !separates(a,b,c,d) && !separates(c,d,a,b)
  }
  function embedded(edges) {
    // Detailed cut trees have hundreds of short segments. Sweep in x to
    // avoid testing every pair on every coordinate descent step.
    if (edges.length>80) {
      const sorted=edges.map(([a,b])=>({a,b,min:Math.min(a[0],b[0]),max:Math.max(a[0],b[0])}))
      sorted.sort((e,f)=>e.min-f.min)
      for (let i=0;i<sorted.length;i++) {
        const {a,b,max}=sorted[i]
        if (norm(sub(a,b))<1e-5) return false
        for (let j=i+1;j<sorted.length && sorted[j].min<=max+eps;j++)
          if (conflict(a,b,sorted[j].a,sorted[j].b)) return false
      }
      return true
    }
    for (let i=0;i<edges.length;i++) {
      const [a,b]=edges[i]
      if (norm(sub(a,b))<1e-5) return false
      for (let j=0;j<i;j++) if (conflict(a,b,edges[j][0],edges[j][1])) return false
    }
    return true
  }
  const loop = polygon => polygon.map((p,i)=>[p,polygon[(i+1)%polygon.length]])
  const simple = polygon => polygon.length>=3 && embedded(loop(polygon))
  function triangulate(poly,keepFlat=false) {
    const tol=1e-10
    const p=poly.slice(),triangles=[]
    while (p.length>3) {
      const n=p.length
      let ear=false
      for (let i=0;i<n;i++) {
        const a=p[(i+n-1)%n],b=p[i],c=p[(i+1)%n]
        const area=orient(a,b,c)
        if (area< -tol || keepFlat && area<=tol) continue
        if (area>tol) {
          if (p.some(q=>q!==a && q!==b && q!==c &&
              orient(a,b,q)>=-tol && orient(b,c,q)>=-tol && orient(c,a,q)>=-tol)) continue
          triangles.push([a,b,c])
        }
        p.splice(i,1)
        ear=true
        break
      }
      if (!ear) return null
    }
    if (orient(...p)>tol) triangles.push(p)
    return triangles
  }

  function normalized(p) {
    const c=mul(p.reduce(add),1/p.length)
    const s=Math.sqrt(2/Math.abs(area(p)))
    const q=p.map(v=>mul(sub(v,c),s))
    return area(q)>0 ? q : q.reverse()
  }

  const tiles=TileDomains({add,sub,mul,rotate,simple,area})
  const tileGroup=(model,net)=>tiles.group(model,net,basis)
  const frame=model=>model?.family ? tiles.triangle(model.family,model.reversed,model.angles) : square
  // Reflect in a side of the actual triangle. Chart B also reverses y,
  // making the composition a rotation of each rigid piece.
  function reflect(p,i,H) {
    const a=H[i],v=sub(H[(i+1)%3],a),d=sub(p,a)
    return add(a,sub(mul(v,2*dot(d,v)/dot(v,v)),d))
  }

  // Use positively indexed coordinates in both charts. B's physical basis
  // is (u,-v), so this reflection in coordinates is a rigid turn in the plane.
  function transfer(p,i,H=square) {
    if (H.length===3) return reflect(p,i,H)
    const h=H[i], s=i%2 ? -1 : 1
    return [h[0]+s*(p[0]-h[0]), h[1]-s*(p[1]-h[1])]
  }
  // A tree is stored in the chart where it is INTERNAL. Numeric seeds
  // use offsets from straight arms. Explicit trees allow independent
  // polylines for each arm and the spine.
  function tree(params,split,H=square) {
    const next=i=>(i+1)%H.length
    const a=params.arms ? params.spine[0] : params.slice(0,2)
    const b=params.arms ? params.spine.at(-1) : params.slice(2,4)
    const hubs=[ [a,a,a,a], [a,a,b,b], [a,b,b,a] ][split]
    const spine=params.arms ? params.spine : split ? [a,b] : [a]
    const edges=[]
    function connect(path) {
      for (let j=1;j<path.length;j++) edges.push([path[j-1],path[j]])
    }
    connect(spine)
    const arms=H.map((h,i)=>{
      const arm=params.arms ? [h,...params.arms[i]] : [h]
      const count=params.arms ? 0 : (params.length-4)/8
      for (let k=0;k<count;k++) {
        const j=4+2*(i*count+k), t=(k+1)/(count+1)
        arm.push(add(add(mul(h,1-t),mul(hubs[i],t)),[params[j],params[j+1]]))
      }
      arm.push(hubs[i])
      connect(arm)
      return arm
    })
    const paths=arms.map((arm,i)=>{
      const back=arms[next(i)].slice().reverse()
      if (hubs[i]===hubs[next(i)]) return arm.concat(back.slice(1))
      const middle=spine.slice(1,-1)
      return arm.concat(hubs[i]===a ? middle : middle.reverse(),back)
    })
    const rim=paths.map((path,i)=>path.slice(1,-1).map(p=>transfer(p,i,H)))
    return {edges,paths,rim,arms,spine,outline: H.flatMap((h,i)=>[h,...rim[i]])}
  }
  function chart(outside,inside,H) {
    const outline=outside.outline
    if (!embedded(loop(outline).concat(inside.edges))) return null
    const pieces=H.map((h,i)=>[h,...outside.rim[i],...inside.paths[i].slice(1).reverse()])
    if (pieces.some(p=>area(p)<0.025)) return null
    return {pieces,outline,hinges:H,edges:inside.edges}
  }
  function construct(model) {
    if (model.tiles) {
      const nets=model.tiles.map(t=>tiles.domain(model,t))
      return nets.every(Boolean) ? nets : null
    }
    const H=frame(model)
    // Keep each Y within one sheet so unfolding needs only three flaps.
    if (H.length===3 && model.trees.some(t=>t.spine.concat(...t.arms).some(p=>
      H.some((a,i)=>orient(a,H[(i+1)%3],p)<1e-6)))) return null
    const [a,b]=model.trees.map((p,i)=>tree(p,model.splits[i],H))
    const A=chart(a,b,H)
    if (!A) return null
    const B=chart(b,a,H)
    return B && [A,B]
  }
  function basis(model) {
    if (model.family) return [[1,0],[0,1]]
    const w=Math.exp(model.logWidth)
    return [[w,0],[model.shear,1/w]]
  }
  function develop(charts,model) {
    if (model.tiles) return charts
    const [u,v]=basis(model)
    return charts.map(({pieces,outline,hinges,edges},side)=>{
      const map=([x,y])=>add(mul(u,x),mul(v,side ? -y : y))
      return {pieces:pieces.map(p=>p.map(map)),outline:outline.map(map),angles:model.angles,
        hinges:hinges.map(map),edges:edges.map(e=>e.map(map))}
    })
  }
  function reduced(model) {
    let [a,b]=model.family==='p1' ? tileGroup(model).periods : basis(model)
    for (;;) {
      if (dot(a,a)>dot(b,b)) [a,b]=[b,a]
      const m=dot(b,a)/dot(a,a)
      if (Math.abs(m)<=0.5+1e-12) return [a,m<0 ? mul(b,-1) : b]
      b=sub(b,mul(a,Math.round(m)))
    }
  }
  function surface(model) {
    if (model.family) return tiles.names[model.family]
    const [a,b]=reduced(model)
    return Math.abs(dot(a,b))<1e-10 ? 'Rectangle envelope' : 'Tetramonohedron'
  }
  // Dudeney: FG = q along the base, E = (d,-1/q), |FE| = sqrt(2).
  // The two junctions are perpendicular projections onto FE.
  function dudeney() {
    const q=Math.sqrt(2/Math.sqrt(3)), d=Math.sqrt(2-1/(q*q)), t=q*d/2
    return {logWidth:Math.log(q),shear:q-d,splits:[2,0],
      trees:[[1-t,1-t,t,t],[1.5-d/q,0,0,0]]}
  }
  function seed(i,j) {
    const hubs=[[.5,.5,0,0],[.5,.29,.5,.71],[.29,.5,.71,.5]]
    return {logWidth:0,shear:0,splits:[i,j],trees:[hubs[i].slice(),hubs[j].slice()]}
  }
  // Swap the roles of the nets while preserving the orientation of each
  // physical silhouette. Reversing hinge order interchanges the two axes.
  function swap(m) {
    const [u,v]=basis(m), w=norm(v)
    return {logWidth:Math.log(w),shear:-dot(u,v)/w,
      splits:m.splits.slice().reverse().map(s=>s ? 3-s : 0),
      trees:m.trees.slice().reverse().map(([x,y,z,w])=>[y,x,w,z])}
  }

  // For doubled triangles a hinge at angle α turns through 2π-2α.
  // The five hinged tile-makers have integral rates in units of π/divisor.
  function schedule(net,open) {
    const H=net.hinges,n=H.length
    const ids=H.map((_,i)=>(open+i)%n)
    const divisor=net.angles || n===4 ? 1 : Math.abs(Math.abs(H[2][1])-H[1][0])<eps ? 2 : 3
    let turns=0
    const rates=ids.map((i,j)=>{
      if (j) {
        const p=sub(H[(i+n-1)%n],H[i]),q=sub(H[(i+1)%n],H[i])
        const angle=Math.atan2(Math.abs(p[0]*q[1]-p[1]*q[0]),dot(p,q))
        const rate=2*divisor*(1-angle/Math.PI)
        turns+=n===4 ? 1 : net.angles ? rate : Math.round(rate)
      }
      return turns
    })
    return {ids,rates,divisor}
  }
  function motion(net,t,open=0) {
    const pieces=[], joints=[net.hinges[open]]
    const {ids,rates,divisor}=schedule(net,open)
    for (const [j,i] of ids.entries()) {
      const map=p=>add(joints[j],rotate(sub(p,net.hinges[i]),-rates[j]*Math.PI*t/divisor))
      pieces[i]=net.pieces[i].map(map)
      joints.push(map(net.hinges[(i+1)%ids.length]))
    }
    return {pieces,joints}
  }
  return {add,sub,mul,dot,norm,rotate,area,normalized,simple,triangulate,tree,transfer,construct,basis,
    develop,reduced,surface,dudeney,seed,swap,motion,schedule,tiles,tileGroup,frame}
}
if (typeof module!=='undefined') {
  var TileDomains=require('./tiles.js')
  module.exports=Geometry
}
