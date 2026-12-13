// Recover cut trees from boundary coordinates alone. No gallery data or
// correspondence between the starting vertices of the two inputs is needed.
function Recognize(g) {
  const {add,sub,mul,norm,dot}=g
  const cross=([x,y],[u,v])=>x*v-y*u
  const close=(a,b)=>norm(sub(a,b))<1e-7
  function corners(poly) {
    return poly.filter((p,i)=>{
      const a=sub(p,poly.at(i-1)),b=sub(poly[(i+1)%poly.length],p)
      return dot(a,b)<0 || Math.abs(cross(a,b))>1e-8*norm(a)*norm(b)
    })
  }

  // Verify every corner, including features between the optimizer's samples.
  // Use corresponding corners as the origins for the two display transforms.
  function align(poly,target) {
    const p=corners(poly),n=p.length
    if (n<3 || n!==target.length) return
    const v=sub(target[1],target[0])
    for (let i=0;i<n;i++) {
      const u=sub(p[(i+1)%n],p[i])
      if (Math.abs(norm(u)-norm(v))>1e-7) continue
      const angle=Math.atan2(cross(u,v),dot(u,v))
      if (target.every((q,j)=>close(sub(q,target[0]),g.rotate(sub(p[(i+j)%n],p[i]),angle))))
        return {angle,center:p[i],targetCenter:target[0],mse:0,matched:true}
    }
  }

  // Map the four rim arcs back to the chart where the tree is internal.
  // At hinge i the outgoing path and the reversed incoming path coincide
  // up to the junction. A straight continuation may hide that junction
  // inside an edge on one of the paths.
  function recover(poly,h,side) {
    const o=h[0].p,u=sub(h[1].p,o),v=sub(h[3].p,o),det=cross(u,v)
    if (Math.abs(det-(side?-1:1))>1e-7) return
    const map=(p,i)=>{
      const d=sub(p,o)
      return g.transfer([cross(d,v)/det,cross(u,d)/det],i)
    }
    const paths=h.map(({p,index},i)=>{
      const next=h[(i+1)%4],arc=[map(p,i)]
      let end=next.index
      if (end<=index) end+=poly.length
      for (let j=Math.floor(index)+1;j<end;j++) arc.push(map(poly[j%poly.length],i))
      arc.push(map(next.p,i))
      return arc
    })
    const cut=peel(paths)
    if (cut) return {...cut,logWidth:Math.log(norm(u)),shear:(side?-1:1)*dot(u,v)/norm(u)}
  }

  function peel(paths) {
    const arms=[],hubs=[]
    for (let i=0;i<4;i++) {
      const a=paths[i],b=paths[(i+3)%4],arm=[]
      while (a.length>1 && b.length>1) {
        const p=a[1],q=b.at(-2)
        if (close(p,q)) {
          arm.push(p)
          a.shift()
          b.pop()
        } else {
          const r=sub(p,a[0]),s=sub(q,a[0])
          if (dot(r,s)>0 && Math.abs(cross(r,s))<1e-8*norm(r)*norm(s)) {
            const hub=norm(r)<norm(s) ? p : q
            arm.push(hub)
            if (hub===p) a.shift()
            else b.pop()
            a[0]=b[b.length-1]=hub
          }
          break
        }
      }
      if (!arm.length) return
      hubs.push(arm.pop())
      arms.push(arm)
    }
    // After removing the four half-turn pairs, either nothing remains
    // (a star), or the opposite paths must trace one spine in reverse.
    const split=close(hubs[0],hubs[1]) ? (close(hubs[0],hubs[2]) ? 0 : 1) : 2
    const spine=split ? paths[split===1?1:0] : [hubs[0]]
    if (split && spine.length<2) return
    const tree={arms,spine}
    const expected=g.tree(tree,split).paths
    for (let i=0;i<4;i++) {
      const middle=expected[i].slice(arms[i].length+1,-arms[(i+1)%4].length-1)
      if (middle.length!==paths[i].length || !middle.every((p,j)=>close(p,paths[i][j]))) return
    }
    return {tree,split}
  }

  function infer(input,side) {
    const rim=side ? input.slice().reverse() : input
    const poly=corners(rim)
    if (poly.length<3) return []
    // Try each edge midpoint and any straight-through vertices on the
    // edge. Remove the other subdivisions before comparing paired paths.
    const candidates=[]
    let cursor=rim.indexOf(poly[0])
    for (const [i,p] of poly.entries()) {
      const q=poly[(i+1)%poly.length],length=norm(sub(q,p))
      const mid=mul(add(p,q),.5)
      candidates.push({p:mid,index:i+.5})
      cursor=(cursor+1)%rim.length
      while (rim[cursor]!==q) {
        const v=rim[cursor]
        if (!close(v,mid)) candidates.push({p:v,index:i+norm(sub(v,p))/length})
        cursor=(cursor+1)%rim.length
      }
    }
    candidates.sort((a,b)=>a.index-b.index)
    const buckets=new Map(),out=[]
    // Opposite hinge pairs have the same midpoint. Hash the diagonal
    // sums and check adjacent bins to tolerate rounded coordinates.
    for (let k=2;k<candidates.length;k++) for (let i=0;i<k-1;i++) {
      const [x,y]=add(candidates[i].p,candidates[k].p).map(z=>Math.round(z*1e6))
      for (let dx=-1;dx<=1;dx++) for (let dy=-1;dy<=1;dy++) {
        const pairs=buckets.get((x+dx)+','+(y+dy))
        if (!pairs) continue
        for (const [a,b] of pairs) {
          if (a>=i || b<=i) continue
          const h=[a,i,b,k].map(j=>candidates[j])
          if (!close(add(h[0].p,h[2].p),add(h[1].p,h[3].p))) continue
          for (let r=0;r<4;r++) {
            const t=recover(poly,h,side)
            if (t) out.push(t)
            h.push(h.shift())
          }
        }
      }
      const key=x+','+y
      if (!buckets.has(key)) buckets.set(key,[])
      buckets.get(key).push([i,k])
    }
    return out
  }
  // For a single nonconvex target, straight arms may not fit inside it.
  // Route a partner tree through triangle centers and shared edge midpoints.
  // The dual of a triangulated disk without interior vertices is a tree.
  function partner({tree,split}) {
    const {outline,arms}=g.tree(tree,split)
    if (!g.simple(outline)) return
    const faces=g.triangulate(outline,true)
    if (!faces || faces.length!==outline.length-2) return
    const graph=new Map(),edges=new Map()
    function join(a,b) {
      for (const [p,q] of [[a,b],[b,a]]) {
        if (!graph.has(p)) graph.set(p,[])
        graph.get(p).push(q)
      }
    }
    for (const face of faces) {
      const center=mul(face.reduce(add),1/3)
      face.forEach((p,j)=>{
        const q=face[(j+1)%3],other=edges.get(q)?.get(p)
        if (other) {
          const mid=mul(add(p,q),.5)
          join(center,mid)
          join(mid,other)
        }
        if (!edges.has(p)) edges.set(p,new Map())
        edges.get(p).set(q,center)
      })
    }
    const hinges=arms.map(a=>a[0])
    for (const h of hinges) {
      const next=outline[(outline.indexOf(h)+1)%outline.length]
      const center=edges.get(h)?.get(next)
      if (!center) return
      join(h,center)
    }
    function path(p,end,prev) {
      if (p===end) return [p]
      for (const q of graph.get(p)) if (q!==prev) {
        const rest=path(q,end,p)
        if (rest) return [p,...rest]
      }
    }
    return peel(hinges.map((h,i)=>path(h,hinges[(i+1)%4])))
  }
  return {infer,align,corners,partner}
}
if (typeof module!=='undefined') module.exports=Recognize
