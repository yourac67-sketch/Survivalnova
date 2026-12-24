(() => {
  "use strict";
  const B = window.BABYLON;
  const canvas = document.getElementById("renderCanvas");
  if (!B || !canvas) return;

  const engine = new B.Engine(canvas, true, { preserveDrawingBuffer:false, stencil:true, antialias:true });
  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(0.55,0.76,0.91,1);
  scene.collisionsEnabled = true;
  scene.gravity = new B.Vector3(0,-0.32,0);

  const camera = new B.UniversalCamera("player",new B.Vector3(16,10,16),scene);
  camera.attachControl(canvas,true);
  camera.speed = 0.22;
  camera.angularSensibility = 2600;
  camera.inertia = 0.72;
  camera.applyGravity = true;
  camera.checkCollisions = true;
  camera.ellipsoid = new B.Vector3(0.34,0.9,0.34);
  camera.ellipsoidOffset = new B.Vector3(0,0.9,0);
  camera.minZ = 0.08;
  camera.keysUp=[87,38]; camera.keysDown=[83,40]; camera.keysLeft=[65,37]; camera.keysRight=[68,39];
  camera.keysUpward=[32];

  const hemi = new B.HemisphericLight("sky",new B.Vector3(0,1,0),scene);
  hemi.intensity=0.88;
  const sun = new B.DirectionalLight("sun",new B.Vector3(-0.5,-1,-0.35),scene);
  sun.position=new B.Vector3(30,50,20); sun.intensity=0.9;

  const mats={};
  const colors={grass:"#5b9d51",dirt:"#805638",stone:"#818b91",wood:"#8c5c35",leaves:"#3d8b50",sand:"#d7c27e"};
  Object.entries(colors).forEach(([name,color])=>{const m=new B.StandardMaterial(name,scene);m.diffuseColor=B.Color3.FromHexString(color);m.specularColor=new B.Color3(0.04,0.04,0.04);mats[name]=m;});
  const blocks=new Map();
  const key=(x,y,z)=>x+","+y+","+z;
  const put=(x,y,z,type)=>blocks.set(key(x,y,z),{x,y,z,type});
  const remove=(x,y,z)=>blocks.delete(key(x,y,z));
  const get=(x,y,z)=>blocks.get(key(x,y,z));
  const heightAt=(x,z)=>Math.floor(3+Math.sin(x*0.22)*1.6+Math.cos(z*0.19)*1.4+Math.sin((x+z)*0.12)*1.2);

  function seedWorld(){
    for(let x=0;x<32;x++) for(let z=0;z<32;z++){
      const h=heightAt(x,z);
      for(let y=-3;y<=h;y++) put(x,y,z,y===h?(h<=1?"sand":"grass"):(y>=h-2?"dirt":"stone"));
    }
    const trees=[[5,7],[9,23],[22,8],[26,25],[14,15],[3,27],[28,4]];
    trees.forEach(([x,z])=>{
      const y=heightAt(x,z)+1;
      for(let n=0;n<4;n++)put(x,y+n,z,"wood");
      for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)for(let dy=2;dy<=4;dy++){
        if(Math.abs(dx)+Math.abs(dz)+(dy===4?1:0)<=4 && !get(x+dx,y+dy,z+dz))put(x+dx,y+dy,z+dz,"leaves");
      }
    });
  }

  let terrainMeshes=[];
  function rebuildWorld(){
    terrainMeshes.forEach(m=>m.dispose()); terrainMeshes=[];
    const groups={grass:[],dirt:[],stone:[],wood:[],leaves:[],sand:[]};
    blocks.forEach(b=>{
      const box=B.MeshBuilder.CreateBox("voxel",{size:1},scene);
      box.position.set(b.x,b.y,b.z); box.material=mats[b.type]; box.checkCollisions=true;
      groups[b.type].push(box);
    });
    Object.entries(groups).forEach(([type,list])=>{
      if(!list.length)return;
      const merged=B.Mesh.MergeMeshes(list,true,true,undefined,false,true);
      if(merged){merged.name="world_"+type;merged.material=mats[type];merged.checkCollisions=true;merged.isPickable=true;terrainMeshes.push(merged);}
    });
  }
  seedWorld(); rebuildWorld();

  const groundY=heightAt(16,16);
  camera.position.set(16,groundY+4,16);
  const skybox=B.MeshBuilder.CreateBox("skybox",{size:500},scene);
  const skyMat=new B.StandardMaterial("skyMat",scene);skyMat.backFaceCulling=false;skyMat.disableLighting=true;skyMat.diffuseColor=new B.Color3(0.48,0.72,0.9);skyMat.specularColor=B.Color3.Black();skybox.material=skyMat;skybox.infiniteDistance=true;skybox.isPickable=false;

  const icons={grass:"🟩",dirt:"🟫",stone:"🪨",wood:"🪵",sand:"🟨"};
  const inventory=["grass","dirt","stone","wood","sand"];
  let selected=0,health=100,food=100;
  const hotbar=document.getElementById("hotbar");
  function drawHotbar(){hotbar.innerHTML="";inventory.forEach((type,i)=>{const el=document.createElement("button");el.className="slot"+(i===selected?" active":"");el.innerHTML=(icons[type]||"▣")+"<small>"+(i+1)+"</small>";el.title=type;el.addEventListener("click",()=>{selected=i;drawHotbar();});hotbar.appendChild(el);});}
  drawHotbar();
  window.addEventListener("keydown",e=>{if(e.key>="1"&&e.key<="5"){selected=Number(e.key)-1;drawHotbar();}});
  function showMessage(t){const el=document.getElementById("message");el.textContent=t;el.classList.add("show");clearTimeout(showMessage.timer);showMessage.timer=setTimeout(()=>el.classList.remove("show"),1500);}
  function targetBlock(){
    const ray=camera.getForwardRay(6);
    const hit=scene.pickWithRay(ray,m=>m.name.startsWith("world_"));
    if(!hit||!hit.hit||!hit.pickedPoint||!hit.getNormal())return null;
    const p=hit.pickedPoint,n=hit.getNormal(true);
    return {x:Math.round(p.x-n.x*0.015),y:Math.round(p.y-n.y*0.015),z:Math.round(p.z-n.z*0.015),normal:n};
  }
  function mine(){
    const t=targetBlock();if(!t)return;
    const b=get(t.x,t.y,t.z);if(!b)return;
    if(t.y<=-3){showMessage("ここは掘れません");return;}
    remove(t.x,t.y,t.z);rebuildWorld();showMessage(b.type+" を採掘した");
  }
  function place(){
    const t=targetBlock();if(!t)return;
    const x=t.x+Math.round(t.normal.x),y=t.y+Math.round(t.normal.y),z=t.z+Math.round(t.normal.z);
    if(get(x,y,z))return;
    if(B.Vector3.Distance(new B.Vector3(x,y,z),camera.position)<1.35)return;
    put(x,y,z,inventory[selected]);rebuildWorld();showMessage(inventory[selected]+" を設置した");
  }
  canvas.addEventListener("contextmenu",e=>e.preventDefault());
  canvas.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"){if(e.button===0&&document.pointerLockElement===canvas)mine();if(e.button===2&&document.pointerLockElement===canvas)place();}});
  canvas.addEventListener("click",()=>{if(matchMedia("(pointer:fine)").matches&&!document.pointerLockElement)canvas.requestPointerLock?.();});
  document.addEventListener("pointerlockchange",()=>{document.getElementById("hint").textContent=document.pointerLockElement===canvas?"ESCでマウス操作を解除":"クリックしてゲーム開始";});

  const joystick=document.getElementById("joystick"),stick=joystick.querySelector(".stick");
  let joy={x:0,y:0},joyId=null;
  joystick.addEventListener("pointerdown",e=>{joyId=e.pointerId;joystick.setPointerCapture(joyId);moveJoy(e);});
  joystick.addEventListener("pointermove",e=>{if(e.pointerId===joyId)moveJoy(e);});
  function moveJoy(e){const r=joystick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),len=Math.max(1,Math.hypot(dx,dy)),max=36;joy.x=dx/Math.max(len,max);joy.y=dy/Math.max(len,max);const d=Math.min(max,len);stick.style.left="calc(50% + "+dx/len*d+"px)";stick.style.top="calc(50% + "+dy/len*d+"px)";}
  function endJoy(){joy={x:0,y:0};joyId=null;stick.style.left="50%";stick.style.top="50%";}
  joystick.addEventListener("pointerup",endJoy);joystick.addEventListener("pointercancel",endJoy);
  let lookId=null,lastX=0,lastY=0;
  canvas.addEventListener("pointerdown",e=>{if(e.pointerType!=="mouse"&&e.clientX>innerWidth*0.36){lookId=e.pointerId;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);}});
  canvas.addEventListener("pointermove",e=>{if(e.pointerId!==lookId)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;camera.rotation.y+=dx*0.004;camera.rotation.x+=dy*0.004;camera.rotation.x=Math.max(-1.45,Math.min(1.45,camera.rotation.x));lastX=e.clientX;lastY=e.clientY;});
  const releaseLook=()=>lookId=null;canvas.addEventListener("pointerup",releaseLook);canvas.addEventListener("pointercancel",releaseLook);
  function jump(){if(camera.position.y<heightAt(Math.round(camera.position.x),Math.round(camera.position.z))+2.3)camera.cameraDirection.y=0.16;}
  document.getElementById("jumpBtn").addEventListener("click",jump);
  document.getElementById("mineBtn").addEventListener("click",mine);
  document.getElementById("placeBtn").addEventListener("click",place);

  const map=document.getElementById("mapCanvas"),ctx=map.getContext("2d");
  function drawMap(){ctx.clearRect(0,0,120,120);for(let x=0;x<32;x++)for(let z=0;z<32;z++){const h=heightAt(x,z);ctx.fillStyle=h<=1?"#cbb77a":h>5?"#668b58":"#4e9a61";ctx.fillRect(x*3.75,z*3.75,3.8,3.8);}ctx.fillStyle="#f8fff9";ctx.beginPath();ctx.arc(camera.position.x/32*120,camera.position.z/32*120,3.5,0,Math.PI*2);ctx.fill();}
  let lastMap=0;
  engine.runRenderLoop(()=>{
    const dt=Math.min(engine.getDeltaTime()/16.67,2);
    if(Math.abs(joy.x)+Math.abs(joy.y)>0.05){
      const forward=camera.getDirection(B.Axis.Z),right=camera.getDirection(B.Axis.X);
      forward.y=0;right.y=0;forward.normalize();right.normalize();
      camera.cameraDirection.x+=(-forward.x*joy.y+right.x*joy.x)*0.012*dt;
      camera.cameraDirection.z+=(-forward.z*joy.y+right.z*joy.x)*0.012*dt;
    }
    scene.render();
    document.getElementById("coords").textContent="X: "+Math.floor(camera.position.x)+"　Y: "+Math.floor(camera.position.y)+"　Z: "+Math.floor(camera.position.z);
    if(performance.now()-lastMap>250){drawMap();lastMap=performance.now();}
  });
  window.addEventListener("resize",()=>engine.resize());
  if(engine.getCaps().maxTextureSize<4096)engine.setHardwareScalingLevel(1.3);
})();