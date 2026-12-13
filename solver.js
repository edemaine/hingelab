function Solver(g) {
  const {norm,sub,mul,dot}=g
  const recognize=Recognize(g)
  const N=64
  // Sample the boundary at equal arclength. Keep the unit tangents for
  // continuous phase refinement, including on short edges.
  function sampler(poly) {
    const edges=[], starts=[]
    let length=0
    for (let i=0;i<poly.length;i++) {
      const e=sub(poly[(i+1)%poly.length],poly[i]), l=norm(e)
      edges.push(mul(e,1/l))
      starts.push(length)
      length+=l
    }
    const x=new Float64Array(N), y=new Float64Array(N)
    const dx=new Float64Array(N), dy=new Float64Array(N)
    function sample(offset) {
      offset=((offset%length)+length)%length
      let k=0,cx=0,cy=0,wrapped=false
      for (let i=0;i<N;i++) {
        let s=offset+i*length/N
        if (s>=length) {
          s-=length
          if (!wrapped) { k=0; wrapped=true }
        }
        while (starts[k+1]<=s) k++
        const t=s-starts[k]
        dx[i]=edges[k][0]
        dy[i]=edges[k][1]
        cx+=x[i]=poly[k][0]+t*dx[i]
        cy+=y[i]=poly[k][1]+t*dy[i]
      }
      cx/=N
      cy/=N
      for (let i=0;i<N;i++) { x[i]-=cx; y[i]-=cy }
      return {x,y,dx,dy,center:[cx,cy]}
    }
    return {sample,length}
  }

  // Eliminate translations and rotation by planar Procrustes. Start with
  // the best cyclic shift, then refine the phase with a tangent step after
  // projecting away infinitesimal rotation and translation.
  function fit(poly,target,precise=false) {
    if (precise) {
      const match=recognize.align(poly,target.corners)
      if (match) return match
    }
    const {sample,length}=sampler(poly)
    const {x:X,y:Y}=target
    let {x,y}=sample(0), best=-1,index=0
    for (let j=0;j<N;j++) {
      let a=0,b=0
      for (let i=0;i<N;i++) {
        const k=(i+j)%N
        a+=x[k]*X[i]+y[k]*Y[i]
        b+=x[k]*Y[i]-y[k]*X[i]
      }
      if (a*a+b*b>best) { best=a*a+b*b; index=j }
    }
    let offset=length*index/N
    const iterations=precise ? 12 : 3
    for (let n=0;n<=iterations;n++) {
      const {dx,dy,center}=sample(offset)
      let a=0,b=0,xx=0,spin=0,mx=0,my=0
      for (let i=0;i<N;i++) {
        a+=x[i]*X[i]+y[i]*Y[i]
        b+=x[i]*Y[i]-y[i]*X[i]
        xx+=x[i]**2+y[i]**2
        spin+=x[i]*dy[i]-y[i]*dx[i]
        mx+=dx[i]; my+=dy[i]
      }
      const r=Math.hypot(a,b)||1, c=a/r, s=b/r
      let error=0,grad=0
      for (let i=0;i<N;i++) {
        const ex=x[i]-c*X[i]-s*Y[i],ey=y[i]+s*X[i]-c*Y[i]
        error+=ex*ex+ey*ey
        grad+=ex*dx[i]+ey*dy[i]
      }
      const factor=N-(mx*mx+my*my)/N-spin*spin/xx
      const step=grad/Math.max(factor,.01)
      if (n===iterations || Math.abs(step)<1e-11)
        return {mse:error/(2*N),angle:Math.atan2(b,a),center,targetCenter:target.center}
      offset-=Math.max(-length/N,Math.min(length/N,step))
    }
  }
  function targets(polygons) {
    return polygons.map(p=>{
      const poly=g.normalized(p)
      return {...sampler(poly).sample(0),poly,corners:recognize.corners(poly)}
    })
  }
  function evaluate(model,charts,refs,weight,precise=false) {
    const nets=g.develop(charts,model)
    const fits=refs.map((ref,i)=>fit(i ? nets[i].outline.slice().reverse() : nets[i].outline,ref,precise))
    const loss=fits.length===1 ? fits[0].mse : fits[0].mse*weight+fits[1].mse*(1-weight)
    return {model,loss,fits}
  }
  // In a convex quadrilateral, the midpoint parallelogram spans the
  // half-diagonals. The two division ratios specify the opposite star.
  function quadrilateral(poly,side) {
    if (poly?.length!==4) return []
    const q=g.normalized(poly)
    if (side) q.reverse()
    const choices=[]
    const cross=([x,y],[s,t])=>x*t-y*s
    for (let i=0;i<2;i++) {
      const [a,b,c,d]=q
      const u=mul(sub(b,d),.5), v=mul(sub(c,a),.5), w=norm(u)
      const z=mul(sub(a,d),.5)
      const x=cross(z,v)/cross(u,v), y=cross(z,u)/cross(u,v)
      if (x>0 && x<1 && y>0 && y<1) choices.push({
        logWidth:Math.log(w), shear:(side?-1:1)*dot(u,v)/w, hub:[x,y,0,0]
      })
      q.push(q.shift())
    }
    return choices
  }
  // Subdivide each edge independently, preserving every existing corner.
  // Split the longest segment first on a path that already has bends.
  function expand(m,n) {
    function divide(path) {
      if (path.length===1) return path
      if (path.length===2) {
        const [a,b]=path
        return [a,...Array.from({length:n},(_,j)=>g.add(a,mul(sub(b,a),(j+1)/(n+1)))),b]
      }
      while (path.length<n+2) {
        let k=1
        for (let j=2;j<path.length;j++)
          if (norm(sub(path[j],path[j-1]))>norm(sub(path[k],path[k-1]))) k=j
        path.splice(k,0,mul(g.add(path[k-1],path[k]),.5))
      }
      return path
    }
    return {...m,trees:m.trees.map((t,i)=>{
      const {arms,spine}=g.tree(t,m.splits[i])
      return {arms:arms.map(path=>divide(path).slice(1,-1)),spine:divide(spine.slice())}
    })}
  }

  function solve({polygons,bends=null,weight=.5,family='auto',previous,clear=false},progress=()=>{}) {
    const refs=targets(polygons)
    const screen=clear && MotionCheck(g)
    const limit=bends??Infinity, fresh=bends??2
    let tries=0,best
    const withinLimit=m=>m.trees.every(t=>t.arms ?
      t.arms.every(a=>a.length<=limit) && t.spine.length<=limit+2 : t.length<=4+8*limit)
    const allowed=m=>family==='auto' || (g.surface(m)==='Rectangle envelope')===(family==='envelope')
    function consider(m,method='search') {
      if (!withinLimit(m) || !allowed(m)) return
      tries++
      const charts=g.construct(m)
      if (!charts) return
      const r=evaluate(m,charts,refs,weight,true)
      if (best && r.loss>=best.loss) return
      if (screen) {
        const a=g.develop(charts,m)[0]
        if (![0,1,2,3].some(i=>screen.check(a,i).clear)) return
      }
      best={...r,method}
    }
    const matched=()=>best?.fits.every(f=>f.matched)
    const done=()=>{ progress(1); return {...best,tries} }
    if (previous && withinLimit(previous)) {
      consider(previous,'previous')
      if (matched()) return done()
    }

    // Try compatible markings of independently reconstructed outlines.
    // One target leaves the second tree free, so try simple partners first.
    const [left,right]=refs.map((ref,i)=>recognize.infer(ref.poly,i))
    for (const a of left) {
      const tryPair=b=>{
        const model={logWidth:a.logWidth,shear:a.shear,
          splits:[a.split,b.split],trees:[a.tree,b.tree]}
        consider(model,'boundary')
      }
      if (right) {
        for (const b of right) {
          if (Math.abs(a.logWidth-b.logWidth)>1e-6 || Math.abs(a.shear-b.shear)>1e-6) continue
          tryPair(b)
          if (matched()) return done()
        }
      } else {
        for (let split=0;split<3;split++) {
          tryPair({split,tree:g.seed(0,split).trees[1]})
          if (matched()) return done()
        }
        const partner=recognize.partner(a)
        if (partner) tryPair(partner)
        if (matched()) return done()
      }
    }
    progress(.05)

    function score(m,charts) {
      tries++
      if (Math.abs(m.logWidth)>.85 || Math.abs(m.shear)>2) return Infinity
      if (!allowed(m)) return Infinity
      charts=charts || g.construct(m)
      return charts ? evaluate(m,charts,refs,weight).loss : Infinity
    }
    function optimize(start,steps,report) {
      const model=structuredClone(start)
      let charts=g.construct(model),loss=score(model,charts)
      if (!charts || loss<1e-17) return {model,loss}
      const vars=[[model,'logWidth']]
      if (family!=='envelope') vars.push([model,'shear'])
      refs.forEach((_,i)=>{
        const tree=model.trees[i]
        if (tree.arms) {
          for (const p of tree.spine.concat(...tree.arms)) vars.push([p,0],[p,1])
        } else {
          tree.forEach((_,k)=>{
            if (k<2 || k>=4 || model.splits[i]) vars.push([tree,k])
          })
        }
      })
      let completed=0
      for (const step of steps) {
        for (const [obj,key] of vars) {
          if (report && ++completed%32===0) report(completed/(vars.length*steps.length))
          const old=obj[key]
          let value=old
          for (const d of [-step,step]) {
            obj[key]=old+d
            const test=score(model,obj===model ? charts : null)
            if (test<loss-1e-16) { loss=test; value=obj[key] }
          }
          obj[key]=value
          if (value!==old && obj!==model) charts=g.construct(model)
        }
        if (loss<1e-17) break
      }
      return {model,loss}
    }

    // Keep the incumbent unmodified. Give detailed designs a separate
    // refinement pass so they cannot be dropped by the coarse ranking.
    if (previous && withinLimit(previous) && allowed(previous)) {
      const m=expand(previous,0)
      const count=m.trees.reduce((n,t)=>n+t.spine.length+t.arms.flat().length,0)
      const steps=count>80 ? [.006,.001,.0002] : [.04,.015,.005,.002,.0005,.0001]
      const r=optimize(m,steps,t=>progress(.05+.15*t))
      consider(r.model,'refined')
    }
    progress(.2)
    const starts=[g.dudeney(),g.swap(g.dudeney())]
    for (let a=0;a<3;a++) for (let b=0;b<3;b++) starts.push(g.seed(a,b))
    const qa=quadrilateral(polygons[0],0),qb=quadrilateral(polygons[1],1)
    for (const a of qa.length ? qa : [null]) for (const b of qb.length ? qb : [null]) {
      for (const basis of [a,b]) if (basis) {
        const m=g.seed(0,0)
        m.logWidth=basis.logWidth
        m.shear=basis.shear
        if (a) m.trees[0]=a.hub
        if (b) m.trees[1]=b.hub
        if (Math.abs(m.logWidth)<=.85 && Math.abs(m.shear)<=2 && g.construct(m)) starts.push(m)
      }
    }
    const pool=[]
    for (const m of starts) {
      if (family==='envelope') m.shear=0
      if (family==='tetra' && g.surface(m)!=='Tetramonohedron') m.shear=.12
      pool.push(optimize(m,[.18,.12,.08,.05,.03,.02,.01]))
      progress(.2+.25*pool.length/starts.length)
    }
    pool.sort((a,b)=>a.loss-b.loss)
    const finalists=pool.slice(0,4)
    if (screen) {
      const fallback=g.seed(0,0)
      if (family==='tetra') fallback.shear=.12
      consider(fallback)
      consider(starts[0])
      consider(starts[1])
    }
    // Refine several inexpensive candidates before spending more work on
    // very dense cuts. The simple seed has the same subdivision for blending.
    const n=Math.min(fresh,8)
    let leader
    const span=fresh>n ? .35 : .55
    finalists.forEach(({model},i)=>{
      const start=n ? expand(model,n) : model
      const r=optimize(start,[.085,.055,.04,.03,.025,.02,.015,.01,.01,.007,.005,.003,.002,.001,.0005,.0002,.0001],
        t=>progress(.45+span*(i+t)/finalists.length))
      const m=r.model
      if (!leader || r.loss<leader.loss) leader=r
      consider(m)
      if (screen && best?.model!==m) {
        const seed=g.seed(...m.splits)
        if (family==='tetra') seed.shear=.12
        const base=n ? expand(seed,n) : seed
        for (const t of [.95,.85,.7,.55,.4,.25,.1,0]) {
          const blend=(x,y)=>t*x+(1-t)*y
          const mix=(p,q)=>p.map((x,j)=>Array.isArray(x) ? mix(x,q[j]) : blend(x,q[j]))
          consider({splits:m.splits,logWidth:t*m.logWidth,shear:blend(m.shear,base.shear),
            trees:m.trees.map((p,k)=>{
              const q=base.trees[k]
              return n ? {arms:mix(p.arms,q.arms),spine:mix(p.spine,q.spine)} : mix(p,q)
            })})
        }
      }
      progress(.45+span*(i+1)/finalists.length)
    })
    if (fresh>n) {
      const m=expand(leader.model,fresh)
      consider(optimize(m,[.004,.001,.0002],t=>progress(.8+.2*t)).model)
    }
    return done()
  }
  return {solve,evaluate,targets}
}
if (typeof module!=='undefined') {
  var Recognize=require('./recognize.js')
  var MotionCheck=require('./motion.js')
  module.exports=Solver
}
