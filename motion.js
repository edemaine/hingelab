// Collision screening for a synchronous half-turn of each of three joints.
// Work in a frame attached to the edge being tested. Relative positions
// are sums of vectors multiplied by z^k, |k| <= 3, z = exp(-i theta).
function MotionCheck(g) {
  const {sub}=g
  const cross=(a,b)=>a[0]*b[1]-a[1]*b[0]
  const turn=(a,b,c)=>cross(sub(b,a),sub(c,a))
  const tol=1e-10
  function triangulate(poly) {
    const p=poly.slice(),triangles=[]
    while (p.length>3) {
      const n=p.length
      let ear=false
      for (let i=0;i<n;i++) {
        const a=p[(i+n-1)%n],b=p[i],c=p[(i+1)%n]
        const area=turn(a,b,c)
        if (area< -tol) continue
        if (area>tol) {
          if (p.some(q=>q!==a && q!==b && q!==c &&
              turn(a,b,q)>=-tol && turn(b,c,q)>=-tol && turn(c,a,q)>=-tol)) continue
          triangles.push([a,b,c])
        }
        p.splice(i,1)
        ear=true
        break
      }
      if (!ear) return null
    }
    if (turn(...p)>tol) triangles.push(p)
    return triangles
  }

  // x = tan(theta/2)/(1+tan(theta/2)). With D=(1-x)^2+x^2,
  // D^3 z^k = (1-x-ix)^(3+k) (1-x+ix)^(3-k).
  const powers=[]
  for (let k=-3;k<=3;k++) {
    let coefs=[[1,0]]
    for (let j=0;j<6;j++) {
      const sign=j<3+k ? -1 : 1
      const out=Array.from({length:coefs.length+1},()=>[0,0])
      coefs.forEach(([r,i],m)=>{
        out[m][0]+=r
        out[m][1]+=i
        out[m+1][0]+=-r-sign*i
        out[m+1][1]+=-i+sign*r
      })
      coefs=out
    }
    powers.push(coefs)
  }
  function polynomial(h,i,j,a,b,p) {
    const v=sub(b,a), c=Array(7).fill(0)
    function term(k,[x,y]) {
      powers[k+3].forEach(([r,s],m)=>{
        c[m]+=v[0]*(r*y+s*x)-v[1]*(r*x-s*y)
      })
    }
    term(0,sub(h[i],a))
    const d=Math.sign(j-i)
    for (let k=i;k!==j;k+=d) term(Math.min(k,k+d)-i,sub(h[k+d],h[k]))
    term(j-i,sub(p,h[j]))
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
    const ids=Array.from({length:4},(_,i)=>(open+i)%4)
    const h=ids.map(i=>net.hinges[i])
    const triangles=ids.map(i=>triangulate(net.pieces[i]))
    if (triangles.some(t=>!t)) return {unknown:true}
    const cache=new Map()
    const index=new Map(net.pieces.flat().map((p,i)=>[p,i]))
    function test(i,j,a,b,p) {
      const key=[i,j,index.get(a),index.get(b),index.get(p)].join('/')
      if (!cache.has(key)) {
        const poly=polynomial(h,i,j,a,b,p)
        cache.set(key,{poly,events:roots(poly)})
      }
      return cache.get(key)
    }
    function axes(i,j,A,B) {
      return A.map((a,k)=>B.map(p=>test(i,j,a,A[(k+1)%3],p)))
    }
    for (let i=0;i<4;i++) for (let j=i+1;j<4;j++) {
      for (const a of triangles[i]) for (const b of triangles[j]) {
        const tests=axes(i,j,a,b).concat(axes(j,i,b,a))
        const events=[0,1,...tests.flat(1).flatMap(test=>test.events)].sort((a,b)=>a-b)
        for (let k=1;k<events.length;k++) {
          const x=(events[k]+events[k-1])/2
          // Separating axis test. Every edge must have at least one
          // vertex of the other triangle strictly on its interior side.
          if (tests.every(axis=>axis.some(test=>value(test.poly,x)>tol))) {
            return {at:2*Math.atan2(x,1-x)/Math.PI,pieces:[ids[i],ids[j]]}
          }
        }
      }
    }
    return {clear:true}
  }
  return {check}
}
if (typeof module!=='undefined') module.exports=MotionCheck
