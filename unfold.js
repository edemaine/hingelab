// Unfold a p2 net along the edges of its actual convex realization.
// The two nets use the SAME physical plane coordinates and lattice.
function Unfold(g) {
  const eps=1e-9
  const add=(a,b)=>a.map((x,i)=>x+b[i])
  const sub=(a,b)=>a.map((x,i)=>x-b[i])
  const mul=(a,s)=>a.map(x=>x*s)
  const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0)
  const unit=a=>mul(a,1/Math.sqrt(dot(a,a)))
  const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
  const det=([x,y],[u,v])=>x*v-y*u
  const planar=([x,y])=>[x,y,0]
  const mean=ps=>mul(ps.reduce(add),1/ps.length)
  const spin=(axis,t)=>[Math.cos(t/2),...mul(axis,Math.sin(t/2))]
  function rotate([w,...v],p) {
    return add(p,mul(cross(v,add(mul(p,w),cross(v,p))),2))
  }

  // Interpolate the root's orientation by rotating about a single axis.
  // Use the largest diagonal entry of the quaternion outer product to
  // avoid cancellation near a half-turn.
  function orientation([a,d,h],[b,e,i],[c,f,j]) {
    const rows=[
      [1+a+e+j,i-f,c-h,d-b],
      [i-f,1+a-e-j,d+b,h+c],
      [c-h,d+b,1-a+e-j,f+i],
      [d-b,h+c,f+i,1-a-e+j]
    ]
    let k=0
    for (let i=1;i<4;i++) if (rows[i][i]>rows[k][k]) k=i
    const q=unit(rows[k])
    return q[0]<0 ? mul(q,-1) : q
  }

  // All lattice vertices are on the rim or outside the net. Thus lattice
  // lines cut each piece into panels by noncrossing chords. A nonconvex
  // piece can have several disconnected panels on the same face.
  function split(poly,coords,envelope) {
    const levels=p=>{
      const [x,y]=coords(p)
      return envelope ? [x,y] : [x,y,x+y]
    }
    const ps=[], lines=new Map()
    poly.forEach((a,i)=>{
      const b=poly[(i+1)%poly.length], u=levels(a),v=levels(b)
      const stops=[0]
      u.forEach((x,j)=>{
        const y=v[j]
        for (let k=Math.ceil(Math.min(x,y)+eps);k<Math.max(x,y)-eps;k++)
          stops.push((k-x)/(y-x))
      })
      stops.sort((s,t)=>s-t)
      for (const t of stops) {
        const p=t===0 ? a : add(a,mul(sub(b,a),t))
        if (ps.length && g.norm(sub(p,ps.at(-1)))<eps) continue
        ps.push(p)
        levels(p).forEach((x,j)=>{
          const k=Math.round(x)
          if (Math.abs(x-k)>eps) return
          const key=j+':'+k
          if (!lines.has(key)) lines.set(key,[])
          lines.get(key).push(p)
        })
      }
    })
    // Boundary segments coincident with lattice lines are not chords.
    function inside(p) {
      let odd=false
      for (let i=0;i<poly.length;i++) {
        const a=poly[i],b=poly[(i+1)%poly.length],v=sub(b,a),s=sub(p,a)
        if (Math.abs(det(v,s))<eps*g.norm(v) && dot(s,sub(p,b))<=0) return false
        if ((a[1]>p[1])!==(b[1]>p[1]) && p[0]<a[0]+v[0]*s[1]/v[1]) odd=!odd
      }
      return odd
    }
    const panels=[ps]
    for (const line of lines.values()) {
      if (line.length<2) continue
      const dir=sub(line[1],line[0])
      line.sort((a,b)=>dot(sub(a,b),dir))
      for (let i=1;i<line.length;i++) {
        const a=line[i-1],b=line[i]
        if (!inside(mean([a,b]))) continue
        const panel=panels.find(p=>p.includes(a)&&p.includes(b))
        let l=panel.indexOf(a),r=panel.indexOf(b)
        if (l>r) [l,r]=[r,l]
        if (r>l+1 && r-l<panel.length-1) {
          panels.push(panel.slice(l,r+1))
          panel.splice(l+1,r-l-1)
        }
      }
    }
    return panels
  }

  function build(model,net) {
    let [a,b]=g.reduced(model)
    if (det(a,b)<0) [a,b]=[b,a]
    const D=det(a,b)
    const coords=p=>[det(p,b)/D,det(a,p)/D]
    const envelope=g.surface(model)==='Rectangle envelope'
    const ab=envelope ? 0 : dot(a,b)
    const X=Math.sqrt(dot(a,a)-ab)/2,Y=Math.sqrt(dot(b,b)-ab)/2,Z=Math.sqrt(ab)/2
    // Lattice points with the same two parities represent the same vertex.
    // The three squared edge lengths are |a|², |b|², and |b-a|².
    const vertex=(i,j)=>[i%2?-X:X,j%2?-Y:Y,(i+j)%2?Z:-Z]
    function frame(ps) {
      const [x,y]=coords(mean(ps)),i=Math.floor(x),j=Math.floor(y)
      const upper=!envelope && x+y>i+j+1
      const r=upper?i+1:i,s=upper?j+1:j,d=upper?-1:1
      const origin=vertex(r,s),p=add(mul(a,r),mul(b,s))
      const u=mul(sub(vertex(r+d,s),origin),d)
      const v=mul(sub(vertex(r,s+d),origin),d)
      const map=q=>{
        const [h,k]=coords(sub(q,p))
        return add(origin,add(mul(u,h),mul(v,k)))
      }
      const ex=unit(sub(map([1,0]),map([0,0]))),ey=unit(sub(map([0,1]),map([0,0])))
      return {ex,ey,normal:unit(cross(ex,ey)),map}
    }
    const panels=net.pieces.flatMap((poly,piece)=>
      split(g.area(poly)>0 ? poly : poly.slice().reverse(),coords,envelope)
        .map(ps=>({piece,ps,...frame(ps),neighbors:[],edges:ps.map(()=>'cut')})))
    const pointKey=p=>p.map(x=>Math.round(x*1e8)).join(',')
    const waiting=new Map()
    for (const panel of panels) panel.ps.forEach((p,i)=>{
      const q=panel.ps[(i+1)%panel.ps.length]
      const key=[pointKey(p),pointKey(q)].sort().join('/')
      const match=waiting.get(key)
      if (!match) { waiting.set(key,{panel,i}); return }
      const other=match.panel
      const cosine=dot(panel.normal,other.normal)
      const angle=cosine>1-1e-13 ? 0 : Math.acos(Math.max(-1,cosine))
      panel.edges[i]=other.edges[match.i]=panel.piece===other.piece?'fold':'seam'
      // Orient each axis with the child to its left in the planar net.
      panel.neighbors.push({child:other,p:q,q:p,angle,edge:i})
      other.neighbors.push({child:panel,p,q,angle,edge:match.i})
      waiting.delete(key)
    })
    const root=panels.reduce((a,b)=>g.area(a.ps)>g.area(b.ps)?a:b)
    const order=[root],seen=new Set(order)
    for (const parent of order) for (const {child,p,q,angle} of parent.neighbors) {
      if (seen.has(child)) continue
      seen.add(child)
      child.link={parent,p,q,angle}
      order.push(child)
    }
    if (order.length!==panels.length) throw Error('Disconnected crease graph')
    // A shared fold is a silhouette edge when only one side faces us.
    const adjacent=order.map(panel=>panel.edges.map((edge,i)=>edge==='fold'
      ? order.indexOf(panel.neighbors.find(n=>n.edge===i).child) : -1))
    const anchor=mean(root.ps)
    const jointPanels=net.hinges.map(h=>panels.find(panel=>panel.ps.some(p=>g.norm(sub(p,h))<eps)))
    // Use the target's rotation as our flat frame. At zero the maps for
    // both nets are in the very same 3D coordinates, including handedness.
    function pose(t,angle=0) {
      const c=Math.cos(angle),s=Math.sin(angle)
      const u=add(mul(root.ex,c),mul(root.ey,-s))
      const v=add(mul(root.ex,s),mul(root.ey,c))
      const [w,...axis]=orientation(u,v,root.normal)
      const length=Math.sqrt(dot(axis,axis))
      const rot=length<1e-12 ? [1,0,0,0] : spin(mul(axis,1/length),2*(1-t)*Math.atan2(length,w))
      const center=mul(root.map(anchor),1-t)
      const maps=new Map()
      const faces=order.map(panel=>{
        let map
        if (panel===root) {
          map=p=>add(center,rotate(rot,planar(g.rotate(sub(p,anchor),angle))))
        } else {
          const {p,q,parent,angle}=panel.link,prev=maps.get(parent)
          if (!angle) map=prev
          else {
            const a=prev(p),axis=unit(sub(prev(q),a)),r=spin(axis,(t-1)*angle)
            const ex=rotate(r,sub(prev([1,0]),prev([0,0])))
            const ey=rotate(r,sub(prev([0,1]),prev([0,0])))
            map=([x,y])=>add(a,add(mul(ex,x-p[0]),mul(ey,y-p[1])))
          }
        }
        maps.set(panel,map)
        const normal=cross(sub(map([1,0]),map([0,0])),sub(map([0,1]),map([0,0])))
        return {piece:panel.piece,edges:panel.edges,ps:panel.ps.map(map),normal}
      })
      return {faces,joints:net.hinges.map((h,i)=>maps.get(jointPanels[i])(h))}
    }
    return {pose,panels:order,adjacent}
  }

  // Painter's order for orthographic projection, looking down the z axis.
  // Split straddling panels at the partition plane, preserving the stroke
  // of each original edge. Artificial edges have no stroke.
  function clip(face,dist,sign) {
    const ps=[],edges=[]
    face.ps.forEach((a,i)=>{
      const j=(i+1)%face.ps.length,b=face.ps[j]
      const u=sign*dist[i],v=sign*dist[j]
      if (u>=0) {
        ps.push(a)
        edges.push(v<0 && u===0 ? null : face.edges[i])
      }
      if (u*v<0) {
        ps.push(add(a,mul(sub(b,a),u/(u-v))))
        edges.push(u<0 ? face.edges[i] : null)
      }
    })
    return {...face,ps,edges}
  }
  function paintOrder(faces) {
    if (faces.length<2) return faces
    const {normal,ps}=faces[0]
    const dir=normal[2]<0 ? mul(normal,-1) : normal
    const back=[],front=[],same=[]
    for (const face of faces) {
      const dist=face.ps.map(p=>{
        const d=dot(dir,sub(p,ps[0]))
        return Math.abs(d)<eps ? 0 : d
      })
      const lo=Math.min(...dist),hi=Math.max(...dist)
      if (lo===0 && hi===0) same.push(face)
      else if (lo>=0) front.push(face)
      else if (hi<=0) back.push(face)
      else {
        back.push(clip(face,dist,-1))
        front.push(clip(face,dist,1))
      }
    }
    // The two layers of a closed envelope occupy the same plane.
    same.sort((a,b)=>a.normal[2]-b.normal[2])
    return [...paintOrder(back),...same,...paintOrder(front)]
  }
  // Intersect the projected line p + t*d with a possibly nonconvex panel.
  // Keep only intervals where the panel is closer to the camera than the cut.
  function covered(p,d,{ps,normal},ranges) {
    const nz=normal[2]
    if (Math.abs(nz)<eps) return
    const depth=dot(normal,sub(ps[0],p))/nz
    const slope=dot(normal,d)/nz
    if (Math.max(depth,depth-slope)<=eps) return
    const lo=slope<0 ? Math.max(0,depth/slope) : 0
    const hi=slope>0 ? Math.min(1,depth/slope) : 1
    const hits=[]
    let a=sub(ps.at(-1),p),u=det(d,a)
    for (const q of ps) {
      const b=sub(q,p),v=det(d,b)
      if ((u>0)!==(v>0)) hits.push(det(a,b)/(v-u))
      a=b
      u=v
    }
    hits.sort((x,y)=>x-y)
    for (let i=0;i<hits.length;i+=2) {
      const start=Math.max(lo,hits[i]),end=Math.min(hi,hits[i+1])
      if (end>start+eps) ranges.push([start,end])
    }
  }

  function cutTraces(faces,folded) {
    const visible=[],hidden=[]
    for (const face of faces) face.edges.forEach((edge,i)=>{
      if (edge!=='cut') return
      const p=face.ps[i],q=face.ps[(i+1)%face.ps.length]
      // At closure the surface is convex. Facing also distinguishes the
      // two coincident sheets of an envelope, where depth alone cannot.
      if (folded) {
        const paths=face.normal[2]<-eps ? hidden : visible
        paths.push([p,q])
        return
      }
      const d=sub(q,p),ranges=[]
      for (const other of faces) if (other!==face) covered(p,d,other,ranges)
      const at=t=>add(p,mul(d,t))
      let cursor=0
      for (const [start,end] of ranges.sort((a,b)=>a[0]-b[0])) {
        if (end<=cursor+eps) continue
        if (start>cursor+eps) visible.push([at(cursor),at(start)])
        hidden.push([at(Math.max(cursor,start)),at(end)])
        cursor=end
      }
      if (cursor<1-eps) visible.push([at(cursor),q])
    })
    return {visible,hidden}
  }
  return {build,spin,rotate,paintOrder,cutTraces}
}
if (typeof module!=='undefined') module.exports=Unfold
