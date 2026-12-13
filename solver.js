function Solver(g) {
  const {norm,sub,mul,dot}=g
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
    return polygons.map(p=>sampler(g.normalized(p)).sample(0))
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
  function solve({polygons,bends=0,weight=.5,family='auto',previous,clear=false},progress=()=>{}) {
    // A traced example can bend along the spine and has no fixed-length
    // parameter vector. Refit its target outlines from the usual seeds.
    if (previous && !previous.trees.every(Array.isArray)) previous=undefined
    const refs=targets(polygons)
    let tries=0
    function score(m,charts) {
      tries++
      if (Math.abs(m.logWidth)>.85 || Math.abs(m.shear)>1.1) return Infinity
      if (family==='tetra' && g.surface(m)!=='Tetramonohedron') return Infinity
      charts=charts || g.construct(m)
      return charts ? evaluate(m,charts,refs,weight).loss : Infinity
    }
    function optimize(start,steps) {
      const model=structuredClone(start)
      let charts=g.construct(model), loss=score(model,charts)
      const vars=[[model,'logWidth']]
      if (family!=='envelope') vars.push([model,'shear'])
      refs.forEach((_,i)=>model.trees[i].forEach((v,k)=>{
        if (k<2 || k>=4 || model.splits[i]) vars.push([model.trees[i],k])
      }))
      for (const step of steps) {
        let improved=false
        for (const [obj,key] of vars) {
          const old=obj[key]
          let value=old
          for (const d of [-step,step]) {
            obj[key]=old+d
            const test=score(model,obj===model ? charts : null)
            if (test<loss-1e-16) { loss=test; value=obj[key]; improved=true }
          }
          obj[key]=value
          if (value!==old && obj!==model) charts=g.construct(model)
        }
        if (!improved && loss<1e-17) break
      }
      return {model,loss}
    }
    const starts=[g.dudeney(),g.swap(g.dudeney())]
    for (let a=0;a<3;a++) for (let b=0;b<3;b++) starts.push(g.seed(a,b))
    const qa=quadrilateral(polygons[0],0), qb=quadrilateral(polygons[1],1)
    for (const a of qa.length ? qa : [null]) for (const b of qb.length ? qb : [null]) {
      for (const basis of [a,b]) if (basis) {
        const m=g.seed(0,0)
        m.logWidth=basis.logWidth
        m.shear=basis.shear
        if (a) m.trees[0]=a.hub
        if (b) m.trees[1]=b.hub
        if (Math.abs(m.logWidth)<=.85 && Math.abs(m.shear)<=1.1 && g.construct(m)) starts.push(m)
      }
    }
    if (previous) starts.push(previous)
    // First search with straight branches, then add independent bend offsets
    // on the best starts. Retain the incumbent on subsequent runs.
    const pool=[]
    for (const m of starts) {
      if (family==='envelope') m.shear=0
      if (family==='tetra' && g.surface(m)!=='Tetramonohedron') m.shear=.12
      pool.push(optimize(m,[.18,.12,.08,.05,.03,.02,.01]))
      progress(pool.length/(starts.length*2))
    }
    pool.sort((a,b)=>a.loss-b.loss)
    const finalists=pool.slice(0,4)
    if (previous) finalists.push({model:previous})
    let best
    const screen=clear && MotionCheck(g)
    function consider(m) {
      const charts=g.construct(m)
      if (!charts || (family==='tetra' && g.surface(m)!=='Tetramonohedron')) return
      const r=evaluate(m,charts,refs,weight,true)
      if (best && r.loss>=best.loss) return
      if (screen) {
        const a=g.develop(charts,m)[0]
        if (![0,1,2,3].some(i=>screen.check(a,i).clear)) return
      }
      best=r
    }
    if (previous) consider(previous)
    if (screen) {
      const fallback=g.seed(0,0)
      if (family==='tetra') fallback.shear=.12
      consider(fallback)
      consider(starts[0])
      consider(starts[1])
    }
    finalists.forEach(({model},i)=>{
      for (const p of model.trees) while (p.length<4+8*bends) p.push(0)
      const {model:m}=optimize(model,[.085,.055,.04,.03,.025,.02,.015,.01,.01,.007,.005,.003,.002,.001,.0005,.0002,.0001])
      consider(m)
      // Back off toward a regular tree pair. Interpolation need not be
      // feasible or monotone in error, so check each candidate afresh.
      if (screen && best?.model!==m) {
        const base=g.seed(...m.splits)
        if (family==='tetra') base.shear=.12
        for (const t of [.95,.85,.7,.55,.4,.25,.1,0]) {
          const blend=(x,y)=>t*x+(1-t)*y
          consider({splits:m.splits,logWidth:t*m.logWidth,shear:blend(m.shear,base.shear),
            trees:m.trees.map((p,k)=>p.map((x,j)=>blend(x,base.trees[k][j]||0)))})
        }
      }
      progress(.5+.5*(i+1)/finalists.length)
    })
    return {...best,tries}
  }
  return {solve,evaluate,targets}
}
if (typeof module!=='undefined') {
  var MotionCheck=require('./motion.js')
  module.exports=Solver
}
