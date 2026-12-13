// Edit absolute chart coordinates, so moving a junction leaves bends fixed.
// A handle names one vertex, even when it occurs on several pieces.
function Manual(g) {
  const {add,sub,mul}=g
  function expand(model) {
    if (model.family) return structuredClone(model)
    return {...model,trees:model.trees.map((params,i)=>{
      const {arms,spine}=g.tree(params,model.splits[i])
      return {arms:arms.map(a=>a.slice(1,-1)),spine}
    })}
  }
  // Keep the optimizer's offset representation when the edited tree fits it.
  function pack(model) {
    if (model.family) return model
    return {...model,trees:model.trees.map((tree,i)=>{
      const n=tree.arms[0].length
      if (tree.spine.length!==(model.splits[i]?2:1) || !tree.arms.every(a=>a.length===n) || n>8)
        return tree
      const params=[...tree.spine[0],...(tree.spine[1] || [0,0])]
      for (const arm of g.tree(tree,model.splits[i]).arms) {
        arm.slice(1,-1).forEach((p,j)=>{
          const t=(j+1)/(n+1)
          params.push(...sub(p,add(mul(arm[0],1-t),mul(arm.at(-1),t))))
        })
      }
      return params
    })}
  }
  // Occurrences carry the rim's piece index when viewed in the other chart.
  // Edge indices always follow the internal path, even on a reversed rim.
  function controls(model) {
    if (model.tiles) return tileControls(model)
    const points=[],edges=[]
    const [u,v]=g.basis(model),H=g.frame(model)
    for (const [tree,params] of model.trees.entries()) {
      const {arms,spine,paths}=g.tree(params,model.splits[tree],H)
      const vertices=new Map(),segments=new Map()
      function occurrence(item,piece) {
        const side=piece==null ? 1-tree : tree
        const map=p=>{
          const [x,y]=piece==null ? p : g.transfer(p,piece,H)
          return add(mul(u,x),mul(v,side ? -y : y))
        }
        if (item.b) edges.push({...item,side,piece,p:map(item.p),b:map(item.b)})
        else points.push({...item,side,piece,p:map(item.p)})
      }
      for (const [k,path] of [...arms,spine].entries()) {
        const branch=path===spine ? 4 : k
        path.forEach((p,j)=>{
          const index=branch===4 ? j : j-1
          if (branch===4 || j>0 && j<path.length-1) {
            const kind=branch===4 && (j===0 || j===path.length-1) ? 'junction' : 'bend'
            const item={tree,branch,index,p,kind,key:[tree,branch,index].join('-')}
            vertices.set(p,item)
            occurrence(item)
          }
          if (j+1<path.length) {
            const b=path[j+1],edge={tree,branch,index:index+1,p,b,kind:'edge'}
            if (!segments.has(p)) segments.set(p,new Map())
            segments.get(p).set(b,edge)
            occurrence(edge)
          }
        })
      }
      paths.forEach((path,i)=>path.forEach((p,j)=>{
        if (vertices.has(p)) occurrence(vertices.get(p),i)
        if (j) {
          const a=path[j-1]
          occurrence(segments.get(a)?.get(p) || segments.get(p).get(a),i)
        }
      }))
      if (H.length===4) arms.forEach(([p],index)=>occurrence({kind:'hinge',index,p,key:'h'+index}))
    }
    return {points,edges}
  }

  function tileControls(model) {
    const points=[],edges=[]
    model.tiles.forEach((tile,side)=>{
      const net=g.tiles.domain(model,tile)
      const [bottom,,top]=net.paths
      const corners=[bottom[0],bottom.at(-1),top.at(-1),top[0]]
      corners.forEach((p,index)=>points.push({kind:'corner',side,index,p,key:'corner'+index}))
      g.tiles.pairs(net,model.family).forEach(([first,mate,sign],branch)=>{
        for (const path of [first,mate]) {
          for (let index=0;index<path.length-1;index++) {
            const item={side,branch,index,key:[side,branch,index].join('-'),
              sign:path===first?[1,1]:sign}
            edges.push({...item,kind:'edge',p:path[index],b:path[index+1]})
            if (index<path.length-2) points.push({...item,kind:'bend',p:path[index+1]})
          }
        }
      })
    })
    return {points,edges}
  }

  // The optimizer stores offsets from equally spaced points on the
  // chord. Recompute them after a splice to keep existing bends still.
  function spliceTile(model,{side,branch,index},t) {
    const copy=structuredClone(model),tile=copy.tiles[side]
    const net=g.tiles.domain(model,tile)
    const [path]=g.tiles.pairs(net,model.family)[branch]
    if (t==null) path.splice(index+1,1)
    else path.splice(index+1,0,add(mul(path[index],1-t),mul(path[index+1],t)))
    const w=Math.exp(model.logWidth),step=mul(sub(path.at(-1),path[0]),1/(path.length-1))
    tile.paths[branch]=path.slice(1,-1).map((p,j)=>{
      const [x,y]=sub(sub(p,path[0]),mul(step,j+1))
      return [x/w,y*w/2]
    })
    return g.construct(copy) ? copy : null
  }

  function moveTile(model,{kind,side,index,branch,sign},dx,dy,lock) {
    const copy=structuredClone(model),w=Math.exp(model.logWidth)
    if (kind==='bend') {
      const p=copy.tiles[side].paths[branch][index]
      p[0]+=sign[0]*dx/w
      p[1]+=sign[1]*dy*w/2
      return copy
    }
    // In the centered frame a corner is (w(sx + sy*s)/2, sy/w).
    // Width is shared. Only the torus also shares the horizontal shear.
    const sx=index===1 || index===2 ? 1 : -1,sy=index>=2 ? 1 : -1
    const height=2/w+2*sy*dy
    if (height<=0) return null
    const width=2/height
    copy.logWidth=Math.log(width)
    if (Math.abs(copy.logWidth-Math.log(2)/2)>1.2) return null
    if (!lock) {
      const torus=model.family==='p1'
      const s=torus ? model.shear : model.tiles[side].offset
      const shift=(w*s+sy*(2*dx-sx*(width-w)))/width
      if (Math.abs(shift)>2) return null
      if (torus) copy.shear=shift
      else copy.tiles[side].offset=shift
    }
    return copy
  }

  function branchOf(model,{tree,branch}) {
    const t=model.trees[tree]
    return branch===4 ? t.spine : t.arms[branch]
  }
  function insert(model,edge,t) {
    if (model.tiles) return spliceTile(model,edge,t)
    const copy=structuredClone(model)
    const {tree,branch,index}=edge
    const path=branch===4 ? copy.trees[tree].spine :
      g.tree(copy.trees[tree],copy.splits[tree],g.frame(copy)).arms[branch]
    const j=branch===4 ? index-1 : index
    const p=add(mul(path[j],1-t),mul(path[j+1],t))
    branchOf(copy,edge).splice(index,0,p)
    return copy
  }
  function remove(model,point) {
    if (point.kind!=='bend') return null
    if (model.tiles) return spliceTile(model,point)
    const copy=structuredClone(model)
    branchOf(copy,point).splice(point.index,1)
    return g.construct(copy) ? copy : null
  }

  // Delta is in the displayed net's physical basis before view rotation.
  function move(model,point,[dx,dy],lockShear=false) {
    if (model.tiles) return moveTile(model,point,dx,dy,lockShear)
    const w=Math.exp(model.logWidth), s=model.shear
    if (point.kind==='hinge') {
      // Keep both parallelogram centers and unit determinant fixed. The
      // diagonal through the selected corner changes by twice the drag.
      const sx=point.index===1 || point.index===2 ? 1 : -1
      const sy=(point.index>=2 ? 1 : -1)*(point.side ? -1 : 1)
      const height=1/w+2*sy*dy
      if (height<=0 || Math.abs(Math.log(height))>.85) return null
      const shear=lockShear ? s : s+sy*(2*dx-sx*(1/height-w))
      // The traced seahorse has more shear than the optimizer's seeds.
      if (Math.abs(shear)>2) return null
      return {...model,logWidth:-Math.log(height),shear}
    }
    let delta
    if (model.family) {
      delta=[dx,point.side ? -dy : dy]
      if (point.piece!=null) {
        const reflect=p=>g.transfer(p,point.piece,g.frame(model))
        delta=sub(reflect(delta),reflect([0,0]))
      }
    } else {
      const y=dy*w,x=(dx-s*y)/w
      delta=[x,point.side ? -y : y]
    }
    if (!model.family && point.piece!=null) {
      const sign=point.piece%2 ? -1 : 1
      delta=[sign*delta[0],-sign*delta[1]]
    }
    const copy=structuredClone(model)
    const path=branchOf(copy,point)
    path[point.index]=add(path[point.index],delta)
    return copy
  }
  return {expand,pack,controls,insert,remove,move}
}
if (typeof module!=='undefined') module.exports=Manual
