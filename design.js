// Store the editable model and its inputs. Cached alignments, SVG geometry
// and motion checks in a coordinate export are never authoritative.
function DesignFiles(g,solver) {
  const bendLimits=[0,1,2,3,4,5,6,7,8,12,16,24,32,48]
  function record({model,targets,inactiveTarget,search,manual,adopted,source,method,tries}) {
    return {model,targets,inactiveTarget,search,manual:!!manual,adopted:!!adopted,source,method,tries}
  }
  function write(result,beforeLift,view) {
    return {format:'HingeLab',version:1,...record(result),view,
      beforeLift:beforeLift ? record(beforeLift) : undefined}
  }

  function requireValid(ok,message='Invalid HingeLab geometry.') {
    if (!ok) throw new Error(message)
  }
  const array=(a,n)=>Array.isArray(a) && a.length===n
  const number=x=>Number.isFinite(x) && Math.abs(x)<=1e12
  const path=ps=>Array.isArray(ps) && ps.length<=2048 && ps.every(p=>array(p,2) && p.every(number))
  const angles=a=>array(a,2) && a.every(x=>number(x) && x>=1) && a[0]+a[1]<=179
  function target({name,poly}) {
    requireValid(typeof name==='string' && name.length<=80 && path(poly) &&
      poly.length>=3 && Math.abs(g.area(poly))>0 && g.simple(g.normalized(poly)),
      'Invalid target polygon.')
    return {name,poly}
  }

  function geometry(m) {
    const {family,logWidth,shear,tiles,splits,trees}=m
    const flat=g.tiles.flat.includes(family)
    const triangle=family==='custom' || g.tiles.triangles.includes(family)
    requireValid(family===undefined || flat || triangle)
    if (!triangle) requireValid(number(logWidth) && Math.abs(logWidth)<=8 &&
      number(shear) && Math.abs(shear)<=100)
    if (flat) {
      requireValid(array(tiles,2) && tiles.every(t=>number(t.offset) && Math.abs(t.offset)<=2 &&
        array(t.paths,family==='pgg'?3:2) && t.paths.every(path)))
    } else {
      if (triangle) requireValid(typeof m.reversed==='boolean' && (family!=='custom' || angles(m.angles)))
      requireValid(!tiles && array(splits,2) && array(trees,2))
      trees.forEach((t,i)=>{
        const s=splits[i]
        requireValid(triangle ? s===0 : [0,1,2].includes(s))
        if (Array.isArray(t)) {
          requireValid(!triangle && t.length>=4 && t.length<=4100 &&
            (t.length-4)%8===0 && t.every(number))
        } else {
          requireValid(array(t.arms,triangle?3:4) && t.arms.every(path) &&
            path(t.spine) && (s ? t.spine.length>=2 : t.spine.length===1))
        }
      })
    }
    const charts=g.construct(m)
    requireValid(charts && charts.every(n=>Math.abs(g.area(n.outline)-2)<1e-6))
    return charts
  }

  function restore(data,legacy) {
    const {model,targets,inactiveTarget,manual,adopted,method,tries}=data
    requireValid(model && (array(targets,1) || array(targets,2)),'Choose a HingeLab design JSON file.')
    const charts=geometry(model)
    const shapes=targets.map(target)
    const search=legacy ? {family:model.family || 'auto',angles:model.angles,
      weight:.5,bends:null,clear:false} : data.search
    requireValid(search && ['auto','all','envelope','tetra',...Object.keys(g.tiles.names)].includes(search.family) &&
      (search.bends===null || bendLimits.includes(search.bends)) && typeof search.clear==='boolean' &&
      number(search.weight) && search.weight>=.05-1e-10 && search.weight<=.95 &&
      Math.abs(search.weight*20-Math.round(search.weight*20))<1e-8 &&
      (search.family!=='custom' || angles(search.angles)), 'Invalid search settings.')
    const fit=solver.evaluate(model,charts,solver.targets(shapes.map(s=>s.poly)),search.weight,true)
    requireValid(Number.isFinite(fit.loss))
    return {...fit,targets:shapes,search,inactiveTarget:inactiveTarget && target(inactiveTarget),
      manual:manual===true,adopted:adopted===true,
      method:['previous','refined','search','boundary'].includes(method)?method:undefined,
      tries:Number.isSafeInteger(tries)?tries:undefined}
  }

  function read(data) {
    const legacy=data?.format===undefined && data?.version===undefined
    requireValid(legacy || data.format==='HingeLab' && data.version===1,
      'Unsupported design format or version.')
    const result=restore(data,legacy)
    const beforeLift=data.beforeLift && restore(data.beforeLift,false)
    if (beforeLift) requireValid(beforeLift.model.family==='pgg' && !result.model.family)
    return {result,beforeLift,legacy,view:data.view}
  }
  return {write,read,bendLimits}
}
if (typeof module!=='undefined') module.exports=DesignFiles
