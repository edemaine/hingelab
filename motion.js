// Synchronous motion in a frame attached to the edge being tested.
// Relative positions are sums of vectors multiplied by exp(-ikθ).
function MotionCheck(g) {
  const {sub}=g
  const tol=1e-10
  // Write tan(θ/2) = v/u for linear u,v on [0,1]. Multiply by
  // (u²+v²)^degree to obtain real polynomials on a bounded interval.
  const tables=new Map()
  function powers(degree,divisor) {
    const key=degree+'/'+divisor
    if (tables.has(key)) return tables.get(key)
    const out=[]
    const du=divisor===1 ? -1 : 0
    const dv=divisor===1 ? 1 : Math.tan(Math.PI/(2*divisor))
    for (let k=-degree;k<=degree;k++) {
      let coefs=[[1,0]]
      for (let j=0;j<2*degree;j++) {
        const sign=j<degree+k ? -dv : dv
        const next=Array.from({length:coefs.length+1},()=>[0,0])
        coefs.forEach(([r,i],m)=>{
          next[m][0]+=r
          next[m][1]+=i
          next[m+1][0]+=du*r-sign*i
          next[m+1][1]+=du*i+sign*r
        })
        coefs=next
      }
      out.push(coefs)
    }
    tables.set(key,out)
    return out
  }
  // Custom triangles may have incommensurable turns. Expand the
  // complex exponential over eighths of the motion (phase span < π/2).
  // The order-18 Taylor remainder per exponential is below 5e-14.
  function series(rate,step) {
    const w=-Math.PI*rate/8
    const c=[[Math.cos(w*step),Math.sin(w*step)]]
    for (let j=1;j<=18;j++) {
      const [x,y]=c[j-1]
      c.push([-y*w/j,x*w/j])
    }
    return c
  }
  function polynomial(h,table,i,j,a,b,p) {
    const v=sub(b,a),c=Array(table[i][i].length).fill(0)
    function term(k,[x,y]) {
      table[i][k].forEach(([r,s],m)=>{
        c[m]+=v[0]*(r*y+s*x)-v[1]*(r*x-s*y)
      })
    }
    term(i,sub(h[i],a))
    const d=Math.sign(j-i)
    for (let k=i;k!==j;k+=d) term(Math.min(k,k+d),sub(h[k+d],h[k]))
    term(j,sub(p,h[j]))
    return c
  }
  function value(p,x) {
    let y=0
    for (let i=p.length-1;i>=0;i--) y=y*x+p[i]
    return y
  }
  // Subdivide at derivative roots to bracket each sign change. Keep near
  // multiple roots too. All computations here are floating point.
  function roots(p) {
    let n=p.length-1
    while (n>0 && Math.abs(p[n])<1e-12) n--
    if (n===0) return []
    if (n===1) {
      const x=-p[0]/p[1]
      return x>0 && x<1 ? [x] : []
    }
    const critical=roots(p.slice(1,n+1).map((a,i)=>a*(i+1)))
    const result=[]
    let l=0
    for (const r of [...critical,1]) {
      let a=l,b=r
      const va=value(p,a),vb=value(p,b)
      if (va*vb<0) {
        for (let step=0;step<42;step++) {
          const m=(a+b)/2
          if (value(p,m)*va>0) a=m
          else b=m
        }
        result.push((a+b)/2)
      }
      if (r<1 && Math.abs(vb)<tol) result.push(r)
      l=r
    }
    return result
  }
  function check(net,open) {
    const {ids,rates,divisor}=g.schedule(net,open)
    const pieces=ids.map(i=>g.triangulate(net.pieces[i]))
    if (pieces.some(t=>!t)) return {unknown:true}
    if (net.angles) {
      for (let step=0;step<8;step++) {
        const table=rates.map(i=>rates.map(j=>series(j-i,step)))
        const r=interval(net,ids,pieces,table,x=>(step+x)/8)
        if (!r.clear) return r
      }
      return {clear:true}
    }
    const degree=rates.at(-1),coefficients=powers(degree,divisor)
    const table=rates.map(i=>rates.map(j=>coefficients[degree+j-i]))
    const time=x=>divisor===1 ? 2*Math.atan2(x,1-x)/Math.PI :
      2*divisor*Math.atan(x*Math.tan(Math.PI/(2*divisor)))/Math.PI
    return interval(net,ids,pieces,table,time)
  }
  function interval(net,ids,triangles,table,time) {
    const h=ids.map(i=>net.hinges[i])
    const cache=new Map()
    const index=new Map(net.pieces.flat().map((p,i)=>[p,i]))
    function test(i,j,a,b,p) {
      const key=[i,j,index.get(a),index.get(b),index.get(p)].join('/')
      if (!cache.has(key)) {
        const poly=polynomial(h,table,i,j,a,b,p)
        cache.set(key,{poly,events:roots(poly)})
      }
      return cache.get(key)
    }
    function axes(i,j,A,B) {
      return A.map((a,k)=>B.map(p=>test(i,j,a,A[(k+1)%3],p)))
    }
    for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) {
      for (const a of triangles[i]) for (const b of triangles[j]) {
        const tests=axes(i,j,a,b).concat(axes(j,i,b,a))
        const events=[0,1,...tests.flat(1).flatMap(test=>test.events)].sort((a,b)=>a-b)
        for (let k=1;k<events.length;k++) {
          const x=(events[k]+events[k-1])/2
          // Separating axis test. Every edge must have at least one
          // vertex of the other triangle strictly on its interior side.
          if (tests.every(axis=>axis.some(test=>value(test.poly,x)>tol))) {
            return {at:time(x),pieces:[ids[i],ids[j]]}
          }
        }
      }
    }
    return {clear:true}
  }
  return {check}
}
if (typeof module!=='undefined') module.exports=MotionCheck
