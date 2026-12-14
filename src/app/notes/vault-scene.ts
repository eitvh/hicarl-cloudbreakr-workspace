import * as T from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";


export function createVaultScene(canvas:HTMLCanvasElement){
  const stage=canvas.parentElement!;
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power"});
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-3,3,3,-3,.1,30);
  camera.position.z=10;
  const stack=new T.Group();
  scene.add(stack);
  const material=(color:number)=>new T.MeshStandardMaterial({color,roughness:.7});
  const paper=material(0xffedcd),edge=material(0xe6c49b),ink=material(0x352d2a);
  const yellow=material(0xffad27),green=material(0x4d988b),coral=material(0xdc6645);
  const trim=material(0xffd373),pink=material(0xff956a);
  function box(parent:T.Group,mat:T.Material,w:number,h:number,d:number,x:number,y:number,z:number,r=.04){
    const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,r),mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  function book(cover:T.Material,mark:T.Material,width:number,depth:number,angle:number,bookmark:number){
    const volume=new T.Group();
    stack.add(volume);
    volume.rotation.y=angle;
    const spine=-width/2+.08;
    box(volume,paper,width-.2,.36,depth-.14,0,0,0,.065);
    for(const sign of [-1,1]){
      box(volume,cover,width,.116,depth,0,sign*.217,0,.056);
      box(volume,edge,width-.37,.014,.014,.03,sign*.06,depth/2-.069,.005);
    }
    box(volume,cover,.32,.55,depth,spine,0,0,.15);
    for(const z of [depth/2-.32,depth/2-.5,.32-depth/2]){
      box(volume,trim,.026,.32,.069,spine-.158,0,z);
    }
    // Cloth bookmark curls over the edge of the pages.
    box(volume,mark,.26,.04,.27,bookmark,.04,depth/2,.017);
    box(volume,mark,.26,.42,.04,bookmark,-.15,depth/2+.12,.016).rotation.x=-.1;
    return volume;
  }
  const books=[book(green,yellow,3.66,2.55,-.18,.92),book(coral,green,3.32,2.44,.18,-.48),book(yellow,coral,3.46,2.28,-.055,.6)];
  const top=books[2];
  box(top,trim,.044,.02,2.22,-1.36,.275,0);
  box(top,paper,1.4,.03,.82,-.12,.28,-.22);
  for(const [i,width] of [.93,.67,.84].entries())box(top,edge,width,.012,.048,-.59+width/2,.3,-.41+i*.19);
  const pencil=new T.Group();
  top.add(pencil);
  pencil.position.set(.16,.39,.54);
  pencil.rotation.y=.26;
  function shaft(mat:T.Material,x:number,length:number,left:number,right=left){
    const part=new T.Mesh(new T.CylinderGeometry(right,left,length,8),mat);
    part.rotation.z=-Math.PI/2;
    part.position.x=x;
    pencil.add(part);
  }
  shaft(ink,0,2.38,.11);
  shaft(trim,1.18,.17,.117);
  shaft(pink,1.36,.22,.11);
  shaft(paper,-1.35,.32,.029,.11);
  shaft(ink,-1.55,.1,0,.035);
  scene.add(new T.HemisphereLight(0xfffaf2,0xffdab7,1.78));
  const sun=new T.DirectionalLight(0xfff4de,2.12);
  sun.position.set(-3,6,4);
  scene.add(sun);
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  let frame=0,last=0,x=0,y=0,active=true,disposed=false;
  const start=performance.now();
  function draw(now:number){
    frame=0;
    if(disposed||!active||document.hidden||!canvas.clientWidth)return;
    const still=motion.matches;
    if(!still&&now-last<32){frame=requestAnimationFrame(draw);return}
    last=now;
    const t=still?0:(now-start)/1000;
    const working=stage.dataset.working==="true";
    stack.rotation.x+=((.5+(still?0:y*.26))-stack.rotation.x)*.16;
    stack.rotation.y+=((-.43+(still?0:x*.45))-stack.rotation.y)*.16;
    books.forEach((volume,i)=>{
      const enter=still?0:Math.min(1,Math.max(0,1-(t-i*.09)/.49))**3;
      const lift=working&&!still ? .06*(1+Math.sin(t*6-i)):0;
      volume.position.y=(i-1)*.56-.12+enter*2.8+lift;
      volume.rotation.z=enter*(i%2?-.24:.24);
    });
    renderer.render(scene,camera);
    canvas.dataset.ready="true";
    if(!still&&(t<1||working||Math.abs(stack.rotation.x-.5-y*.26)>.001||Math.abs(stack.rotation.y+.43-x*.45)>.001))frame=requestAnimationFrame(draw);
  }
  stack.rotation.set(.5,-.43,0);
  function refresh(){
    cancelAnimationFrame(frame);
    last=0;
    frame=requestAnimationFrame(draw);
  }
  function resize(){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
    renderer.setSize(width,height,false);
    const scale=1.91/Math.min(width,height);
    camera.left=-width*scale;camera.right=-camera.left;
    camera.top=height*scale;camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
    refresh();
  }
  function move(event:PointerEvent){
    if(motion.matches||event.pointerType==="touch")return;
    const rect=stage.getBoundingClientRect();
    x=(event.clientX-rect.left)/rect.width-.5;
    y=(event.clientY-rect.top)/rect.height-.5;
    if(!frame)refresh();
  }
  function reset(){x=0;y=0;refresh()}
  const changes=new MutationObserver(refresh);
  changes.observe(stage,{attributes:true,attributeFilter:["data-working"]});
  const observer=new ResizeObserver(resize);
  const visibility=new IntersectionObserver(([entry])=>{active=entry.isIntersecting;refresh()});
  observer.observe(canvas);
  visibility.observe(canvas);
  stage.addEventListener("pointermove",move);
  stage.addEventListener("pointerleave",reset);
  motion.addEventListener("change",refresh);
  document.addEventListener("visibilitychange",refresh);
  resize();
  return ()=>{
    disposed=true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    changes.disconnect();
    visibility.disconnect();
    stage.removeEventListener("pointermove",move);
    stage.removeEventListener("pointerleave",reset);
    motion.removeEventListener("change",refresh);
    document.removeEventListener("visibilitychange",refresh);
    scene.traverse(m=>{if(m instanceof T.Mesh)m.geometry.dispose()});
    for(const mat of [paper,edge,ink,yellow,green,coral,trim,pink])mat.dispose();
    renderer.dispose();
    delete canvas.dataset.ready;
  };
}
