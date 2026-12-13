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
    for (let i=0;i<paths.length;i++) {
      const a=paths[i],b=paths.at(i-1),arm=[]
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
    if (arms.length===3) {
      if (hubs.every(p=>close(p,hubs[0])) && paths.every(p=>p.length===1))
        return {arms,spine:[hubs[0]]}
      return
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
    const out=[]
    for (const h of parallelograms(candidates)) {
      const t=recover(poly,h,side)
      if (t) out.push(t)
    }
    return out
  }

  function* parallelograms(candidates) {
    const buckets=new Map()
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
            yield h.slice()
            h.push(h.shift())
          }
        }
      }
      const key=x+','+y
      if (!buckets.has(key)) buckets.set(key,[])
      buckets.get(key).push([i,k])
    }
  }

  // In a fundamental polygon the four path endpoints span the whole
  // tile area. Read offsets in that frame, then regenerate and verify the
  // complete outline, including glide and half-turn identifications.
  function domains(poly,family) {
    const n=poly.length,out=[]
    for (const h of parallelograms(poly.map((p,index)=>({p,index})))) {
      const [a,b,c,d]=h
      const u=sub(b.p,a.p),v=sub(d.p,a.p),w=norm(u)
      if (Math.abs(cross(u,v)-2)>1e-7) continue
      const s=dot(u,v)/(w*w)
      function offsets(start,end,half=false) {
        const len=(end.index-start.index+n)%n
        const points=Array.from({length:len+1},(_,j)=>poly[(start.index+j)%n])
        if (end===a) points.reverse()
        const count=half ? Math.floor(len/2) : len-1
        const delta=mul(sub(points.at(-1),points[0]),(half?.5:1)/(count+1))
        return points.slice(1,count+1).map((p,j)=>{
          const error=sub(sub(p,points[0]),mul(delta,j+1))
          return [dot(error,u)/(w*w),cross(u,error)/2]
        })
      }
      const paths=[offsets(a,b),offsets(d,a,family==='pgg')]
      if (family==='pgg') paths.push(offsets(b,c,true))
      const tile={paths,offset:family==='p1'?0:s}
      const metric={family,logWidth:Math.log(w),shear:family==='p1'?s:0}
      const net=g.tiles.domain(metric,tile)
      if (net && align(net.outline,poly)) out.push({tile,metric})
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
  // The acute vertices of the base triangle are visible corners of the
  // outline. Their positions determine the third hinge, which can sit
  // inside a straight segment when its cone angle is π.
  function triangle(input,side,H) {
    const poly=side ? input.map(([x,y])=>[x,-y]).reverse() : input
    const n=poly.length,out=[],edge=sub(H[2],H[1])
    for (let i=0;i<n;i++) for (let j=0;j<n;j++) {
      const v=sub(poly[j],poly[i])
      if (Math.abs(norm(v)-norm(edge))>1e-7) continue
      const angle=Math.atan2(cross(v,edge),dot(v,edge))
      const ps=poly.map(p=>add(H[1],g.rotate(sub(p,poly[i]),angle)))
      let k=-1
      for (let a=j;a<(i<j?i+n:i);a++) {
        const p=ps[a%n],q=ps[(a+1)%n]
        if (close(p,H[0])) { k=a; break }
        if (!close(q,H[0]) && dot(p,q)<0 && Math.abs(cross(p,q))<1e-7*norm(sub(q,p))) { k=a+.5; break }
      }
      if (k<0) continue
      const indices=[k%n,i,j]
      const paths=indices.map((start,r)=>{
        let end=indices[(r+1)%3]
        if (end<=start) end+=n
        const path=[H[r]]
        for (let a=Math.floor(start)+1;a<end;a++) path.push(g.transfer(ps[a%n],r,H))
        return path.concat([H[(r+1)%3]])
      })
      const tree=peel(paths)
      if (tree) out.push(tree)
    }
    return out
  }
  return {infer,align,corners,partner,triangle,domains}
}
if (typeof module!=='undefined') module.exports=Recognize
