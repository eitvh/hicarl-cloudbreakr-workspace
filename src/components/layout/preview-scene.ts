import * as THREE from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";

function sculpture(index:number) {
  const group = new THREE.Group();
  const material = (color:number,metalness=.22) =>
    new THREE.MeshStandardMaterial({color,metalness,roughness:.34});
  const gold = material(0xffae28,.35);
  const ink = material(0x47454a,.42);
  const pearl = material(0xfff4e0);
  const silver = material(0xbdb9b6,.48);
  const accent = material([0xe99a85,0xc1acd9,0xffad77,0xffc253,0xb7a9da,0xf9bc49][index]);
  const animations: Array<(t:number)=>void> = [];
  function add(geometry:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number,parent=group) {
    const mesh = new THREE.Mesh(geometry,mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  function box(w:number,h:number,d:number,mat:THREE.Material,x:number,y:number,z:number,r=.08,parent=group) {
    return add(new RoundedBoxGeometry(w,h,d,3,r),mat,x,y,z,parent);
  }
  function sphere(r:number,mat:THREE.Material,x:number,y:number,z:number) {
    return add(new THREE.SphereGeometry(r,32,20),mat,x,y,z);
  }
  if(index===0){
    // A floating stack of data layers with a live column chart.
    group.rotation.y=-.78;
    for(let i=0;i<3;i++){
      const plate=box(2.45,.16,1.85,[ink,gold,ink][i],0,-1+i*.24,0);
      animations.push(t=>{plate.position.y=-1+i*.24+.045*Math.sin(t*1.7+i)});
    }
    [.76,1.24,1.02,1.78].forEach((height,i)=>{
      const bar=box(.39,1,.54,[silver,pearl,accent,gold][i],(i-1.5)*.53,0,0,.09);
      animations.push(t=>{
        bar.scale.y=height+.12*Math.sin(t*2+i*1.6);
        bar.position.y=bar.scale.y/2-.42+.045*Math.sin(t*1.7+2);
      });
    });
  }else if(index===1){
    for(const i of [-1,1,0]){
      const x=i*1.09,z=i===0?.4:-.16;
      const head=sphere(i===0?.45:.35,i===0?gold:pearl,x,i===0?.57:.26,z);
      const base=head.position.y;
      animations.push(t=>{head.position.y=base+.06*Math.sin(t*2+i)});
      box(i===0?1.35:1.03,.93,.75,i===0?ink:accent,x,i===0?-.55:-.68,z,.37);
    }
  }else if(index===2){
    box(1.94,2.32,.22,ink,-.24,0,0,.1).rotation.z=.11;
    box(1.65,1.24,.1,accent,-.28,.29,.16).rotation.z=.11;
    sphere(.24,pearl,-.65,.46,.2);
    box(1.06,.09,.08,silver,-.52,-.62,.17).rotation.z=.11;
    const lens=new THREE.Group();
    group.add(lens);
    add(new THREE.TorusGeometry(.62,.095,16,60),gold,0,0,0,lens);
    box(.21,.95,.2,ink,.73,-.73,0,.095,lens).rotation.z=.785;
    animations.push(t=>lens.position.set(.26+.21*Math.sin(t),-.05+.17*Math.cos(t),.62));
  }else if(index===3){
    box(1.93,2.38,.33,ink,-.16,0,0);
    box(1.82,2.27,.14,pearl,-.16,0,.18);
    for(let i=0;i<5;i++){
      box(1.06,.052,.04,silver,-.18,.55-i*.27,.25);
      add(new THREE.TorusGeometry(.12,.04,10,24),gold,-1,.8-i*.4,.14).rotation.x=1.57;
    }
    const pencil=new THREE.Group();
    group.add(pencil);
    pencil.rotation.z=-.46;
    add(new THREE.CylinderGeometry(.125,.125,1.87,8),gold,0,0,0,pencil);
    add(new THREE.ConeGeometry(.125,.38,8),ink,0,-1.12,0,pencil).rotation.z=Math.PI;
    box(.25,.24,.25,accent,0,.94,0,.07,pencil);
    animations.push(t=>pencil.position.set(.72+Math.sin(t)*.18,.16+.08*Math.cos(t*3),.54));
  }else if(index===5){
    // Bevelled key and a floating key ring.
    group.rotation.z=-.71;
    add(new THREE.TorusGeometry(.58,.16,16,56),gold,0,.69,0);
    box(.32,1.67,.27,gold,0,-.68,0);
    box(.63,.24,.27,gold,.21,-1.38,0);
    box(.45,.22,.27,gold,.15,-.93,0);
    const ring=add(new THREE.TorusGeometry(.49,.07,12,40),silver,.36,1.12,.02);
    animations.push(t=>{ring.rotation.y=.96+Math.sin(t)*.3});
  }else if(index===4){
    [ink,accent,pearl].forEach((mat,i)=>{
      const card=box(1.76,2.15,.16,mat,(i-1)*.3,0,(i-1)*.29);
      animations.push(t=>{card.rotation.z=(1-i)*(.26+.08*Math.sin(t))});
    });
    const ribbon=new THREE.Shape();
    ribbon.moveTo(-.37,.8);ribbon.lineTo(.37,.8);ribbon.lineTo(.37,-.58);
    ribbon.lineTo(0,-.28);ribbon.lineTo(-.37,-.58);ribbon.closePath();
    add(new THREE.ExtrudeGeometry(ribbon,{depth:.08,bevelSize:.04,bevelThickness:.04}),gold,.29,.05,.63);
  }
  return {group,animate(t:number){animations.forEach(fn=>fn(t))}};
}

export function createPreview(canvas:HTMLCanvasElement) {
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true});
  if(!context)return null;
  const renderer=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const camera=new THREE.OrthographicCamera(-2,2,2,-2,.1,40);
  camera.position.z=9;
  const scene=new THREE.Scene();
  const pivot=new THREE.Group();
  scene.add(pivot,new THREE.HemisphereLight(0xfffaff,0xffe1bd,1.55));
  const key=new THREE.DirectionalLight(0xfff4df,3.1);
  key.position.set(-3,5,4);
  const rim=new THREE.DirectionalLight(0xffedd2,4);
  rim.position.set(3,2,-2);
  scene.add(key,rim);
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const models=new Map<number,ReturnType<typeof sculpture>>();
  let model:ReturnType<typeof sculpture>|undefined;
  let frame=0,started=0,last=0,x=0,y=0;
  const stage=canvas.parentElement!;
  function draw(now:number){
    frame=0;
    if(!model||document.hidden||!stage.clientWidth)return;
    const still=motion.matches;
    const t=still?0:now/1000;
    const enter=still?0:Math.max(0,1-(now-started)/420)**3;
    pivot.rotation.set(.33+Math.cos(t*.85)*.04+y*.22, .25+Math.sin(t*.78)*.14+x*.35-enter*.65,-.085);
    pivot.position.y=Math.sin(t*1.35)*.09-enter*.24;
    pivot.scale.setScalar(1-enter*.18);
    model.animate(t);
    renderer.render(scene,camera);
    canvas.dataset.ready="true";
    last=now;
    if(!still)frame=requestAnimationFrame(tick);
  }
  function tick(now:number){
    if(now-last<30)frame=requestAnimationFrame(tick);
    else draw(now);
  }
  function refresh(){
    cancelAnimationFrame(frame);
    draw(performance.now());
  }
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,Math.max(1.5,devicePixelRatio)));
    renderer.setSize(w,h,false);
    const unit=1.97/Math.min(w,h);
    camera.left=-w*unit;camera.right=w*unit;
    camera.top=h*unit;camera.bottom=-h*unit;
    camera.updateProjectionMatrix();
    refresh();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(stage);
  function move(e:PointerEvent){
    if(motion.matches)return;
    const rect=stage.getBoundingClientRect();
    x=(e.clientX-rect.left)/rect.width-.5;
    y=(e.clientY-rect.top)/rect.height-.5;
  }
  function reset(){x=y=0}
  stage.addEventListener("pointermove",move);
  stage.addEventListener("pointerleave",reset);
  document.addEventListener("visibilitychange",refresh);
  motion.addEventListener("change",refresh);
  return {
    select(index:number){
      if(model) pivot.remove(model.group);
      model=models.get(index)??sculpture(index);
      models.set(index,model);
      pivot.add(model.group);
      started=performance.now();
      resize();
    },
    dispose(){
      cancelAnimationFrame(frame);
      observer.disconnect();
      stage.removeEventListener("pointermove",move);
      stage.removeEventListener("pointerleave",reset);
      document.removeEventListener("visibilitychange",refresh);
      motion.removeEventListener("change",refresh);
      for(const {group} of models.values())group.traverse(child=>{
        if(child instanceof THREE.Mesh){child.geometry.dispose();child.material.dispose()}
      });
      renderer.dispose();
      delete canvas.dataset.ready;
    }
  };
}
