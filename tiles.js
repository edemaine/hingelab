// Fundamental domains for the three nonspherical tile-makers, plus the
// translation periods and copy maps for every supported wallpaper group.
function TileDomains({add,sub,mul,rotate,simple,area}) {
  const names={custom:'Custom triangle',p3:'Equilateral triangle',p4:'45°–45°–90° triangle',p6:'30°–60°–90° triangle',
    p1:'Flat torus',pg:'Klein bottle',pgg:'Projective plane'}
  const triangles=['p3','p4','p6'],flat=['p1','pg','pgg']
  function triangle(family,reversed=false,angles) {
    if (family==='custom') {
      const [a,b]=angles.map(x=>1/Math.tan(x*Math.PI/180))
      const w=Math.sqrt(2*(a+b))
      return [[0,0],[w,0],[2*a/w,2/w]]
    }
    let w=Math.sqrt(family==='p3'?4/Math.sqrt(3):family==='p4'?2:2*Math.sqrt(3))
    if (reversed) w=2/w
    return [[0,0],[w,0],[family==='p3'?w/2:0,2/w]]
  }
  function seed(family,reversed=false,angles=[50,70]) {
    if (triangles.includes(family) || family==='custom') {
      const center=mul(triangle(family,reversed,angles).reduce(add),1/3)
      return {family,reversed,angles:family==='custom'?angles:undefined,splits:[0,0],trees:[0,1].map(()=>({arms:[[],[],[]],spine:[center.slice()]}))}
    }
    return {family,logWidth:Math.log(2)/2,shear:0,tiles:[0,1].map(()=>({
      offset:0,paths:family==='pgg'?[[],[],[]]:[[],[]]
    }))}
  }
  // In normalized coordinates pair the lower edge with its translate or
  // glide reflection. For pgg each lateral edge folds onto itself instead
  // of translating to the other side. Each midpoint is a cone of angle π.
  function domain(m,tile) {
    const w=Math.exp(m.logWidth),h=2/w,torus=m.family==='p1',projective=m.family==='pgg'
    const s=torus?m.shear:tile.offset
    const map=([x,y])=>[w*(x-(torus?0:s/2)),h*y]
    const path=(i,a,b)=>[a,...tile.paths[i].map((d,j)=>
      add(add(a,mul(sub(b,a),(j+1)/(tile.paths[i].length+1))),d)),b]
    const bottom=path(0,[0,0],[1,0])
    const top=torus ? bottom.map(p=>add(p,[s,1])) : bottom.map(([x,y])=>[1+s-x,y+1]).reverse()
    function lateral(i,x) {
      if (!projective) return path(i,[x,0],[x+s,1])
      const half=path(i,[x,0],[x+s/2,.5])
      return half.concat(half.slice(0,-1).reverse().map(p=>sub([2*x+s,1],p)))
    }
    const left=lateral(1,0),right=projective?lateral(2,1):left.map(p=>add(p,[1,0]))
    const paths=[bottom,right,top,left].map(ps=>ps.map(map))
    const outline=[paths[0],paths[1],paths[2].slice().reverse(),paths[3].slice().reverse()]
      .flatMap(ps=>ps.slice(0,-1))
    if (!simple(outline) || Math.abs(area(outline)-2)>1e-7) return null
    return {outline,paths,hinges:[],edges:[],pieces:[],cones:projective?
      [paths[3],paths[1]].map(p=>p[(p.length-1)/2]):[]}
  }

  // Orient both copies along the independent path, including the two
  // halves of a projective side. Signs map drags back to that path.
  function pairs({paths:[bottom,right,top,left],cones},family) {
    const glide=family!=='p1'
    const pairs=[[bottom,glide ? top.slice().reverse() : top,glide?[-1,1]:[1,1]]]
    if (!cones.length) pairs.push([left,right,[1,1]])
    else for (const path of [left,right]) {
      const mid=(path.length-1)/2
      pairs.push([path.slice(0,mid+1),path.slice(mid).reverse(),[-1,-1]])
    }
    return pairs
  }

  // One map per coset of the translation subgroup. The origin is common
  // to both domains even when the two gliding edges start at different x.
  function group(model,net,basis) {
    const {family}=model,id=p=>p
    if (family==='custom') return null
    if (model.tiles) {
      const w=Math.exp(model.logWidth),h=2/w
      if (family==='p1') return {periods:[[w,0],[w*model.shear,h]],copies:[id]}
      const glide=([x,y])=>[w-x,y+h]
      if (family==='pg') return {periods:[[w,0],[0,2*h]],copies:[id,glide]}
      const half=([x,y])=>[-x,h-y]
      return {periods:[[2*w,0],[0,2*h]],copies:[id,glide,half,p=>glide(half(p))]}
    }
    if (triangles.includes(family)) {
      const n=Number(family[1]),w=model.reversed ? Math.abs(net.hinges[2][1]) : net.hinges[1][0]
      const center=net.hinges[n===3?0:model.reversed?2:1]
      const periods=n===3 ? [[1.5*w,-2/w],[0,4/w]] :
        n===4 ? [[2*w,0],[0,2*w]] : [[2*w,0],[w,Math.sqrt(3)*w]]
      if (model.reversed) periods.forEach(([x,y],i)=>periods[i]=[-y,x])
      const copies=Array.from({length:n},(_,i)=>p=>add(center,rotate(sub(p,center),2*Math.PI*i/n)))
      return {periods,copies}
    }
    return {periods:basis(model).map(p=>mul(p,2)),copies:[id,p=>mul(p,-1)]}
  }
  // A pgg domain and its glide image meet along one seam. Together
  // they give a candidate domain for the orientation-preserving p2
  // subgroup. Keep the cone markers on both copies of each lateral edge.
  function lift(model) {
    const glide=group(model).copies[1]
    return model.tiles.map(t=>{
      const [bottom,right,,left]=domain(model,t).paths
      return [bottom,right,left.map(glide),bottom.map(glide).map(glide).reverse(),
        right.map(glide).reverse(),left.slice().reverse()].flatMap(path=>path.slice(0,-1))
    })
  }

  // Enumerate the copies whose bounding boxes in period coordinates
  // meet the target. The inverse pairs A ∩ f(B) with f⁻¹(A) ∩ B.
  function copiesIn({periods:[u,v],copies},source,target) {
    const det=u[0]*v[1]-u[1]*v[0]
    const coords=([x,y])=>[(v[1]*x-v[0]*y)/det,(u[0]*y-u[1]*x)/det]
    function extent(poly) {
      const ps=poly.map(coords)
      return [0,1].map(i=>{
        const axis=ps.map(p=>p[i])
        return [Math.min(...axis),Math.max(...axis)]
      })
    }
    const [[x0,x1],[y0,y1]]=extent(target),out=[]
    copies.forEach((copy,k)=>{
      const [[l,r],[b,t]]=extent(source.map(copy))
      const o=copy([0,0]),a=sub(copy([1,0]),o),c=sub(copy([0,1]),o)
      const flipped=a[0]*c[1]-a[1]*c[0]<0
      for (let i=Math.ceil(x0-r);i<=x1-l;i++) for (let j=Math.ceil(y0-t);j<=y1-b;j++) {
        const origin=add(o,add(mul(u,i),mul(v,j)))
        const map=([x,y])=>add(origin,add(mul(a,x),mul(c,y)))
        const inverse=p=>{
          const [x,y]=sub(p,origin)
          return [x*a[0]+y*a[1],x*c[0]+y*c[1]]
        }
        out.push({map,inverse,flipped,i,j,k,origin,columns:[a,c]})
      }
    })
    return out
  }
  return {names,triangles,flat,triangle,seed,domain,pairs,group,copiesIn,lift}
}
if (typeof module!=='undefined') module.exports=TileDomains
