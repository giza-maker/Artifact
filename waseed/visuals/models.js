'use strict';
(() => {
const tones={base:'#372923',floor:'#584037',bronze:'#a56443',bright:'#f6b67e',gold:'#f6ce91',glass:'#72928b',cream:'#dfbe9c',dark:'#392d2a',roof:'#804e3b',green:'#779787',walk:'#997761',water:'#749690',coal:'#423334',light:'#f1d1a8'};
const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
const shade=[.58,1,.80,.62,.72,.89];
function rgb(color,m=1){let n=parseInt(color.slice(1),16);return [(n>>16)&255,(n>>8)&255,n&255].map(v=>Math.min(255,v*m));}
function create(key){
 const result=[];
 function box(x,y,z,w,h,d,t,rotation=0){
  const c=Math.cos(rotation),s=Math.sin(rotation),ww=w/2,dd=d/2;
  const corners=[[-ww,0,-dd],[ww,0,-dd],[ww,0,dd],[-ww,0,dd],[-ww,h,-dd],[ww,h,-dd],[ww,h,dd],[-ww,h,dd]].map(([u,v,r])=>[x+u*c+r*s,y+v,z+r*c-u*s]);
  faces.forEach((f,i)=>result.push({v:f.map(j=>corners[j]),c:rgb(tones[t]||t,shade[i])}));
 }
 function glass(x,y,z,w,h,d){box(x,y,z,w,h,d,'glass');}
 const podium=()=>{box(0,-.36,0,8.5,.24,5.5,'base');box(0,-.12,0,8.18,.15,5.18,'floor');
  for(let j=-3;j<=3;j++)box(j,.032,0,.011,.007,4.78,'walk');
  for(let j=-2;j<=2;j++)box(0,.032,j,7.78,.007,.011,'walk');
  for(const x of [-3.75,3.75])for(const z of [-2.25,2.25])box(x,.06,z,.11,.025,.11,'gold');
 };
 podium();
 if(key==='construction'){
  let x=-1.32,z=-.28;
  for(let i=0;i<4;i++){
    const y=.09+i*.55;box(x,y,z,2.54,.12,1.76,'cream');
    for(let a of [-1.09,0,1.09])for(let b of [-.70,.70])box(x+a,y+.1,z+b,.16,.44,.16,'bronze');
    if(i<2){glass(x+.14,y+.13,z-.70,1.47,.37,.08);glass(x-1.08,y+.13,z,.07,.37,1.3);}
  }
  box(x,2.3,z,2.54,.13,1.76,'cream');
  const cx=2.04,cz=-.74;
  box(cx,.06,cz,.76,.18,.73,'dark');box(cx,.24,cz,.25,2.89,.25,'bright');
  for(let i=0;i<8;i++)box(cx,.30+i*.33,cz,.38,.058,.38,'light',.12);
  box(cx-.86,3.12,cz,3.35,.14,.24,'bright');box(cx+.24,3.29,cz,.72,.18,.28,'bronze');
  box(cx-2.14,2.27,cz,.035,.87,.035,'cream');box(cx-2.14,2.23,cz,.2,.1,.19,'gold');box(1.72,.09,1.25,1.45,.15,.8,'roof');
  for(let i=0;i<3;i++)box(1.24+i*.45,.25,1.25,.24,.23,.56,'bronze');
 } else if(key==='manufacturing'){
  box(-.9,.06,-.19,3.76,1.22,2.47,'cream');
  for(let i=0;i<4;i++){box(-2.32+i*.92,1.28,-.19,.88,.16,2.57,'roof');glass(-2.32+i*.92,1.44,-.19,.65,.17,1.76);}
  for(let i=0;i<4;i++)glass(-2.26+i*.82,.59,1.057,.53,.42,.035);
  box(.24,.09,1.08,.74,.60,.052,'dark');
  for(const x of [1.51,2.55]){box(x,.09,-.48,.74,1.07,.74,'bronze');box(x,1.16,-.48,.86,.12,.86,'light');box(x,1.28,-.48,.63,.14,.63,'dark');}
  box(2.9,.09,-1.43,.30,2.46,.30,'roof');box(2.9,2.55,-1.43,.38,.16,.38,'light');
  box(1.78,.07,1.28,2.15,.15,.53,'dark');for(let i=0;i<5;i++)box(.96+i*.43,.23,1.28,.28,.27,.36,i%2?'gold':'bronze');
 } else if(key==='tourism'){
  box(-.8,.06,-.55,3.64,.37,1.83,'cream');box(-.78,.43,-.61,3.32,1.59,1.51,'bronze');box(-.78,2.02,-.61,3.64,.16,1.79,'roof');
  for(let j=0;j<2;j++){for(let i=0;i<5;i++)glass(-2.08+i*.65,.68+j*.59,.16,.40,.39,.055);box(-.78,1.11+j*.59,.30,3.43,.08,.32,'cream');}
  glass(-.78,.08,.39,.51,.58,.12);
  box(1.56,.04,1.05,2.50,.10,1.55,'light');box(1.56,.145,1.05,2.22,.024,1.28,'water');
  for(let i=0;i<5;i++)box(1.56,.172,.59+i*.22,1.87,.008,.018,i%2?'green':'cream');
  for(const [x,z] of [[2.73,-1.29],[-3.22,.88],[.61,-1.71]]){
   box(x,.08,z,.45,.12,.43,'roof');box(x,.19,z,.105,1.12,.105,'bronze');
   for(let k=0;k<5;k++){const q=k*Math.PI*2/5;box(x+Math.sin(q)*.25,1.3,z+Math.cos(q)*.25,.11,.068,.61,'green',q);}
  }
 } else {
  box(-.2,.07,-.84,4.4,.13,2.06,'cream');box(-.2,.20,-.84,4.06,1.29,1.83,'cream');
  box(-.2,1.49,-.84,4.3,.16,2.08,'roof');box(-.2,1.65,-.84,4.04,.105,1.88,'bronze');
  for(let i=0;i<6;i++)glass(-1.93+i*.69,.71,.085,.45,.45,.055);
  for(const x of [-2.32,1.9]){box(x,.10,-.28,.66,1.73,.74,'roof');box(x,1.83,-.28,.82,.13,.86,'cream');}
  box(-.20,.24,.28,1.32,.12,.72,'roof');
  for(const x of [-.72,.31])box(x,.13,.57,.13,.28,.13,'cream');
  glass(-.20,.20,.10,.46,.65,.05);
  box(-.2,.07,1.16,1.73,.047,.68,'walk');
  for(const x of [-2.61,2.19]){box(x,.08,1.12,.74,.13,.63,'roof');box(x,.20,1.12,.49,.38,.48,'green');box(x,.58,1.12,.33,.14,.34,'green');}
  box(2.85,.10,-1.05,.07,1.67,.07,'cream');box(3.15,1.45,-1.05,.60,.32,.047,'gold');
 }
 return result;
}
const deg=0.625,scale=0.143;
function project([x,y,z],yaw,aspect=720/470){
 const a=Math.sin(yaw),b=Math.cos(yaw),e=Math.sin(deg),f=Math.cos(deg),yy=y-0.54;
 const xv=b*x-a*z, near=a*x+b*z;
 const yv=f*yy-e*near, zv=f*near+e*yy;
 const perspective=1-zv*.041;
 return [xv*scale/perspective,yv*scale*aspect/perspective,-zv*.125,zv];
}
const api={create,project,deg,scale,initial:.68};
if(typeof module!=='undefined')module.exports=api;
else window.WaseedModels=api;
})();
