'use strict';
(() => {
 const wrap=document.querySelector('#industries');
 const tabs=wrap.querySelector('.industry-tabs');
 const choices=[...tabs.querySelectorAll('button')];
 const panels=[...wrap.querySelectorAll('[data-sector]')];
 const stage=wrap.querySelector('#industry-stage');
 const canvas=wrap.querySelector('#industry-canvas');
 const fallback=wrap.querySelector('#industry-fallback');
 const rotate=wrap.querySelector('.industry-spin');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const models=window.WaseedModels;
 let viewer,key='construction',active=0,widgetReady=false;
 function select(i,animate){
  active=i;
  key=choices[i].dataset.industry;
  choices.forEach((b,j)=>{const current=i===j;b.setAttribute('aria-selected',String(current));b.tabIndex=current?0:-1;panels[j].hidden=!current;});
  if(!viewer)fallback.src='visuals/'+key+'.svg';
  else viewer.set(key,animate);
  if(animate&&!reduced.matches){
   panels[i].animate([{opacity:.5,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:285,easing:'cubic-bezier(.25,1,.35,1)'});
   stage.animate([{opacity:.64},{opacity:1}],{duration:370,easing:'ease-out'});
  }
 }
 tabs.setAttribute('role','tablist');
 choices.forEach((b,i)=>{
  b.setAttribute('role','tab');
  panels[i].setAttribute('role','tabpanel');
  panels[i].setAttribute('aria-labelledby',b.id);
  b.addEventListener('click',()=>{if(i!==active)select(i,true);});
  b.addEventListener('keydown',e=>{
   let n;
   const rtl=document.documentElement.dir==='rtl';
   if(e.key==='Home')n=0;
   else if(e.key==='End')n=choices.length-1;
   else if(e.key===(rtl?'ArrowLeft':'ArrowRight')||e.key==='ArrowDown')n=(i+1)%choices.length;
   else if(e.key===(rtl?'ArrowRight':'ArrowLeft')||e.key==='ArrowUp')n=(i+choices.length-1)%choices.length;
   else return;
   e.preventDefault();select(n,true);choices[n].focus();
  });
 });
 tabs.hidden=false; select(0,false);
 function showFallback(){
  viewer?.stop();viewer=null;canvas.hidden=true;rotate.hidden=true;fallback.src='visuals/'+key+'.svg';fallback.hidden=false;stage.dataset.renderer='static';
  if(!models)return;
  try{
   viewer=createProjected();
   viewer.set(key);
   fallback.hidden=true;rotate.hidden=false;stage.dataset.renderer='projected';
  }catch{viewer=null;}
 }
 canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();showFallback();});
 function init(){
  if(widgetReady)return;widgetReady=true;
  try{
   viewer=createRenderer(canvas);
   viewer.set(key,false);
   canvas.hidden=false;fallback.hidden=true;rotate.hidden=false;
   viewer.draw();stage.dataset.renderer='webgl';
  }catch{showFallback();}
 }
 if('IntersectionObserver'in window){
  const watcher=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){watcher.disconnect();init();}},{rootMargin:'180px'});
  watcher.observe(stage);
 } else init();

 rotate.querySelector('#industry-left').addEventListener('click',()=>viewer?.rotate(-.39));
 rotate.querySelector('#industry-right').addEventListener('click',()=>viewer?.rotate(.39));
 let pointer=null;
 canvas.addEventListener('pointerdown',e=>{if(!viewer||!e.isPrimary||e.button!==0)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,drag:false};});
 canvas.addEventListener('pointermove',e=>{
  if(!pointer||pointer.id!==e.pointerId||!viewer)return;
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
  if(!pointer.drag){
   if(Math.abs(dx)<6||Math.abs(dy)>Math.abs(dx))return;
   pointer.drag=true;canvas.setPointerCapture(e.pointerId);
  }
  viewer.drag(-dx*.009);pointer.x=e.clientX;
 });
 for(const name of ['pointercancel','pointerup','lostpointercapture','pointerleave'])canvas.addEventListener(name,e=>{if(pointer?.id===e.pointerId&&(name!=='pointerleave'||!pointer.drag))pointer=null;});

 function createProjected(){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 720 470');svg.setAttribute('aria-hidden','true');
  svg.classList.add('industry-vector');stage.insertBefore(svg,stage.querySelector('figcaption'));
  let yaw=models.initial,geometry=[];
  function draw(){
   const values=geometry.map(f=>({c:f.c,v:f.v.map(v=>models.project(v,yaw))}));
   values.sort((a,b)=>a.v.reduce((s,v)=>s+v[3],0)-b.v.reduce((s,v)=>s+v[3],0));
   const frag=document.createDocumentFragment();
   for(const f of values){
    const poly=document.createElementNS(ns,'polygon');
    const fill='rgb('+f.c.map(Math.round).join(',')+')';
    poly.setAttribute('fill',fill);poly.setAttribute('stroke',fill);poly.setAttribute('stroke-width','.65');
    poly.setAttribute('points',f.v.map(v=>[(v[0]+1)*360,(1-v[1])*235].map(x=>x.toFixed(1)).join(',')).join(' '));frag.append(poly);
   }
   svg.replaceChildren(frag);
  }
  return {set(key){geometry=models.create(key);yaw=models.initial;draw();},rotate(a){yaw=Math.max(-1.05,Math.min(2.2,yaw+a));draw();},stop(){svg.remove();}};
 }
 function createRenderer(canvas){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,preserveDrawingBuffer:false});
  if(!gl||!models)throw new Error('WebGL unavailable');
  const vp='attribute vec3 a_position;attribute vec3 a_color;uniform float u_yaw,u_aspect,u_scale;varying mediump vec3 v_color;void main(){float sy=sin(u_yaw);float cy=cos(u_yaw);vec3 p=a_position;float y=p.y-0.54;float nearz=sy*p.x+cy*p.z;float xv=cy*p.x-sy*p.z;float yv=0.810963*y-0.585097*nearz;float zv=0.810963*nearz+0.585097*y;float persp=1.0-zv*0.041;gl_Position=vec4(xv*u_scale,yv*u_scale*u_aspect,-zv*.125,persp);v_color=a_color;}';
  const fp='precision mediump float;varying mediump vec3 v_color;void main(){gl_FragColor=vec4(v_color,1.0);}';
  function shader(type,src){
   const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));
   return sh;
  }
  const program=gl.createProgram();
  const v=shader(gl.VERTEX_SHADER,vp),f=shader(gl.FRAGMENT_SHADER,fp);
  gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  gl.deleteShader(v);gl.deleteShader(f);gl.useProgram(program);
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  const pos=gl.getAttribLocation(program,'a_position'),clr=gl.getAttribLocation(program,'a_color');
  gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(clr);
  gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(clr,3,gl.FLOAT,false,24,12);
  const uYaw=gl.getUniformLocation(program,'u_yaw'),uAspect=gl.getUniformLocation(program,'u_aspect');
  gl.uniform1f(gl.getUniformLocation(program,'u_scale'),models.scale);
  gl.clearColor(0,0,0,0);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  let yaw=models.initial, target=yaw, frame=0, size=0, stopped=false;
  function draw(){
   if(stopped)return;
   const bounds=canvas.getBoundingClientRect();
   if(bounds.width<1||bounds.height<1)return;
   const ratio=Math.min(devicePixelRatio||1,1.75,1150/bounds.width);
   const w=Math.round(bounds.width*ratio),h=Math.round(bounds.height*ratio);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform1f(uYaw,yaw);gl.uniform1f(uAspect,w/h);
   gl.drawArrays(gl.TRIANGLES,0,size);
  }
  function tick(){
   frame=0;
   if(stopped)return;
   if(Math.abs(target-yaw)<.009)yaw=target;
   else{yaw+=(target-yaw)*.19;frame=requestAnimationFrame(tick);}
   draw();
  }
  function animate(){
   if(reduced.matches){cancelAnimationFrame(frame);frame=0;yaw=target;draw();}
   else if(!frame)frame=requestAnimationFrame(tick);
  }
  function set(key, motion){
   const geometry=models.create(key),vtx=new Float32Array(geometry.length*36);
   let index=0;
   for(const face of geometry)for(const i of [0,1,2,0,2,3]){
    for(const q of face.v[i])vtx[index++]=q;
    for(const c of face.c)vtx[index++]=c/255;
   }
   gl.bufferData(gl.ARRAY_BUFFER,vtx,gl.STATIC_DRAW);size=vtx.length/6;
   target=models.initial;
   if(motion&&!reduced.matches){yaw=target-.19;animate();}
   else{cancelAnimationFrame(frame);frame=0;yaw=target;draw();}
  }
  const observer=new ResizeObserver(draw);observer.observe(canvas);
  function turn(a){target=Math.max(-1.05,Math.min(2.2,target+a));animate();}
  function drag(a){cancelAnimationFrame(frame);frame=0;target=Math.max(-1.05,Math.min(2.2,yaw+a));yaw=target;draw();}
  return {set,draw,rotate:turn,drag,stop(){stopped=true;cancelAnimationFrame(frame);observer.disconnect();}};
 }
})();
