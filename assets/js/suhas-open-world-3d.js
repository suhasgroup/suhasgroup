/* SUHAS GROUP WebGL 3D city world — dependency-free, mobile-first */
(function(){
 'use strict';
 const stage=document.getElementById('suhas-open-world');
 if(!stage||stage.querySelector('#suhas-world-3d'))return;
 const canvas=document.createElement('canvas');
 canvas.id='suhas-world-3d';canvas.setAttribute('aria-label','Interactive 3D SUHAS GROUP city');
 Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'1',display:'block',pointerEvents:'none'});
 stage.prepend(canvas);\n stage.querySelectorAll('.world-sky,.world-cloud,.world-terrain,.world-river,.world-road').forEach(el=>el.style.display='none');\n const map=stage.querySelector('.world-map');if(map)map.style.zIndex='2';
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
 if(!gl){canvas.remove();stage.classList.add('world-3d-fallback');return;}
 const vs='attribute vec3 p;attribute vec3 c;uniform mat4 mvp;varying vec3 col;void main(){gl_Position=mvp*vec4(p,1.0);col=c;}';
 const fs='precision mediump float;varying vec3 col;void main(){gl_FragColor=vec4(col,1.0);}';
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 let program;
 try{program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));}catch(e){canvas.remove();stage.classList.add('world-3d-fallback');return;}
 gl.useProgram(program);
 const pos=gl.getAttribLocation(program,'p'),col=gl.getAttribLocation(program,'c'),mvpLoc=gl.getUniformLocation(program,'mvp');
 const verts=[];
 function quad(a,b,c,d,color){[a,b,c,a,c,d].forEach(v=>verts.push(...v,...color));}
 function cube(x,y,z,w,h,d,colors){
  const X=x+w/2,Y=y+h,Z=z+d/2,yy=y;
  quad([x-w/2,yy,z-d/2],[X,yy,z-d/2],[X,Y,z-d/2],[x-w/2,Y,z-d/2],colors[0]);
  quad([X,yy,z-d/2],[X,yy,Z],[X,Y,Z],[X,Y,z-d/2],colors[1]);
  quad([X,yy,Z],[x-w/2,yy,Z],[x-w/2,Y,Z],[X,Y,Z],colors[2]);
  quad([x-w/2,yy,Z],[x-w/2,yy,z-d/2],[x-w/2,Y,z-d/2],[x-w/2,Y,Z],colors[3]);
  quad([x-w/2,Y,z-d/2],[X,Y,z-d/2],[X,Y,Z],[x-w/2,Y,Z],colors[4]);
  quad([x-w/2,yy,Z],[X,yy,Z],[X,yy,z-d/2],[x-w/2,yy,z-d/2],colors[5]);
 }
 const green=[.30,.64,.37],lightGreen=[.42,.75,.42],road=[.20,.28,.34],water=[.10,.55,.76],white=[.86,.92,.97],blue=[.16,.39,.70],gold=[.91,.66,.22];
 cube(0,-.18,0,26,.25,22,[green,green,lightGreen,green,lightGreen,green]);
 cube(0,-.035,1,26,.04,2.4,[road,road,road,road,road,road]);
 cube(-3,-.02,-1,2.1,.05,23,[water,water,water,water,water,water]);
 for(let i=0;i<11;i++){
  const x=-10+(i%6)*4.0,z=-7+Math.floor(i/6)*7;
  const h=1.4+(i%4)*.55,w=1.6+(i%3)*.3;
  const palette=i%4===0?[gold,blue,blue,blue,white,blue]:[blue,[.24,.49,.78],[.18,.36,.62],[.12,.28,.53],white,[.12,.28,.53]];
  cube(x,0,z,w,h,1.8,palette);
  for(let k=0;k<3;k++)cube(x-w*.30+k*w*.30,.32,z+.92,.16,.20,.04,[gold,gold,gold,gold,gold,gold]);
  cube(x, h, z,.35,.35,.35,[gold,gold,gold,gold,gold,gold]);
 }
 for(let i=0;i<18;i++){
  const x=-11+(i%9)*2.7,z=(i%2?7.5:-9.5);
  cube(x,0,z,.34,.7,.34,[.25,.48,.25,.18,.37,.18]);
  cube(x,.6,z,.95,.95,.95,[lightGreen,green,lightGreen,green,lightGreen,green]);
 }
 const data=new Float32Array(verts),buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);
 gl.enableVertexAttribArray(col);gl.vertexAttribPointer(col,3,gl.FLOAT,false,24,12);
 gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.clearColor(.48,.80,.97,1);
 function perspective(fovy,aspect,near,far){const f=1/Math.tan(fovy/2),nf=1/(near-far);return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0];}
 function lookAt(eye,center,up){const sub=(a,b)=>a.map((v,i)=>v-b[i]),norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],z=norm(sub(eye,center)),x=norm(cross(up,z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-x.reduce((s,v,i)=>s+v*eye[i],0),-y.reduce((s,v,i)=>s+v*eye[i],0),-z.reduce((s,v,i)=>s+v*eye[i],0),1];}
 function mul(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
 const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
 function frame(){const w=Math.max(1,stage.clientWidth),h=Math.max(1,stage.clientHeight),dpr=Math.min(devicePixelRatio||1,1.5);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const proj=perspective(.82,canvas.width/canvas.height,.1,100),view=lookAt([17,16,24],[0,0,0],[0,1,0]);gl.uniformMatrix4fv(mvpLoc,false,new Float32Array(mul(proj,view)));gl.drawArrays(gl.TRIANGLES,0,data.length/6);}
 let raf=0,visible=true;function loop(){if(!visible)return;frame();raf=requestAnimationFrame(loop);}loop();
 document.addEventListener('visibilitychange',()=>{visible=!document.hidden;if(visible&&!raf)loop();else if(!visible){cancelAnimationFrame(raf);raf=0;}});
 if('ResizeObserver'in window)new ResizeObserver(frame).observe(stage);else window.addEventListener('resize',frame);
 stage.dataset.webgl3d='ready';
})();