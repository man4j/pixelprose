'use strict';

const drawFanDance = (() => {
  const view = 576, height = 324, duration = 240;
  const grid = 2/3; // Three source pixels per painted cell in the 1152-wide illustration.
  const tile = 704, advance = 450, footing = 286, followX = 174;
  const clamp = n => Math.max(0, Math.min(1, n));
  const smooth = n => { const u = clamp(n); return u*u*(3-2*u); };
  const lerp = (a,b,u) => a+(b-a)*u;

  // A measured walk with shorter steps before a turn. Normalise its distance
  // to the painted route so the last steps still land at the veranda.
  const pace = [[0,0],[2,21],[14,24],[20,29],[26,33],[36,33],[43,35],
    [52,30],[56,25],[62,21],[68,22],[72,27],[80,26],[88,24],[95,21],
    [100,19],[109,16],[114,14],[118,0],[120,0]];
  const nightWalk=[[123,22],[131,27],[139,26],[148,24],[158,24],[178,24],[188,26],[197,24],
    [203,20],[212,18],[218,22],[225,26],[227,21],[230,0],[231,0],[233,11],[235,12],[238.8,0],[240,0]];
  const length=pace.slice(1).reduce((sum,[end,speed],i)=>
    sum+(end-pace[i][0])*(speed+pace[i][1])/2,0);
  const paceScale=2850/length, stride=23;
  pace.push(...nightWalk);
  // One phrase per chapter, including unbroken double turns at the shrine and veranda.
  const turns=[[8,4.3,1],[29,5.4,-1],[49.5,4.9,1],[64.5,10,-2],[91,4.7,1],[102,9,2],[127,5,1],[149,5.4,-1],[188.5,5,1]];
  const lead=88, handholdGap=37;
  const bridgeStart=4921, bridgeEnd=5339, bridgeMargin=38;
  function danceDelay(t) {
    // She covers less ground during a turn and closes the gap as she steps out.
    return turns.reduce((offset,[start,length])=>{
      const end=start+length, recovery=Math.min(8,(start<120?120:duration)-2-end);
      return offset + Math.min(60,length*8)*(smooth((t-start)/length)-smooth((t-end)/recovery));
    },0);
  }
  function shelter(t) {
    return smooth((t-157)/9)-smooth((t-178)/10);
  }
  const hz = 120;
  const movement = [];
  let routeDistance = 0, leader = 0, previousDistance = 0, camera = 0, segment = 1;
  for (let i=0; i<=duration*hz; i++) {
    const t=i/hz;
    while (t>pace[segment][0]) segment++;
    const [a,v0]=pace[segment-1], [b,v1]=pace[segment];
    const routeSpeed=paceScale*lerp(v0,v1,smooth((t-a)/(b-a)));
    routeDistance += routeSpeed/hz;
    // At the garden he comes to rest while her steps continue along the path.
    const leaderSpeed=routeSpeed*(1-smooth((t-220)/3.8));
    leader += leaderSpeed/hz;
    const routeX=followX+routeDistance+lead;
    // Close the gap before the first plank and ease apart on the far bank.
    const together=phrase(routeX,bridgeStart-205,bridgeStart-12,bridgeEnd+handholdGap+31,bridgeEnd+213);
    const distance=routeDistance+lerp(75*shelter(t)-danceDelay(t),lead-handholdGap,together);
    const speed=(distance-previousDistance)*hz;
    previousDistance=distance;
    camera += (distance-camera)*(-Math.expm1(-1/(hz*.43)));
    movement.push({leader,leaderSpeed,distance,camera,cycle:distance/stride,speed});
  }
  function motion(t) {
    const p=clamp(t/duration)*duration*hz, i=Math.floor(p);
    const a=movement[i], b=movement[Math.min(i+1,movement.length-1)];
    return {leader:lerp(a.leader,b.leader,p-i), leaderSpeed:lerp(a.leaderSpeed,b.leaderSpeed,p-i),
      distance:lerp(a.distance,b.distance,p-i), camera:lerp(a.camera,b.camera,p-i),
      cycle:lerp(a.cycle,b.cycle,p-i), speed:lerp(a.speed,b.speed,p-i)};
  }

  const tau = Math.PI*2;
  const {sin,cos} = Math;

  // Screen-space drawing in whole cells keeps the silhouette and fabric colours
  // intact while the continuous joint coordinates pass between adjacent pixels.
  let moonlight=0;
  const nightColours=Array.from({length:33},()=>new Map());
  function litInk(ink) {
    if(!moonlight || ink[0]!=='#')return ink;
    const shades=nightColours[moonlight];
    if(!shades.has(ink)) {
      const rgb=parseInt(ink.slice(1),16),v=moonlight/32;
      const r=rgb>>16,g=(rgb>>8)&255,b=rgb&255;
      shades.set(ink,`rgb(${Math.round(r*(1-.49*v))} ${Math.round(g*(1-.40*v))} ${Math.round(b*(1-.19*v)+7*v)})`);
    }
    return shades.get(ink);
  }
  function polygon(c,ink,points) {
    c.fillStyle=litInk(ink);
    const ys=points.map(p=>p[1]);
    for(let y=Math.ceil(Math.min(...ys)-.5); y<Math.max(...ys)-.5; y++) {
      const crossings=[];
      for(let i=0,j=points.length-1;i<points.length;j=i++) {
        const [ax,ay]=points[j], [bx,by]=points[i], scan=y+.5;
        if((ay>scan)!==(by>scan)) crossings.push(ax+(bx-ax)*(scan-ay)/(by-ay));
      }
      crossings.sort((a,b)=>a-b);
      for(let i=0;i+1<crossings.length;i+=2) {
        const left=Math.ceil(crossings[i]-.5), right=Math.ceil(crossings[i+1]-.5);
        c.fillRect(left,y,right-left,1);
      }
    }
  }
  function oval(c,ink,x,y,rx,ry) {
    c.fillStyle=litInk(ink);
    for(let row=Math.ceil(y-ry-.5);row<y+ry-.5;row++) {
      const dx=rx*Math.sqrt(Math.max(0,1-((row+.5-y)/ry)**2));
      const left=Math.ceil(x-dx-.5);
      c.fillRect(left,row,Math.ceil(x+dx-.5)-left,1);
    }
  }
  function dot(c,ink,x,y,width=1) {
    c.fillStyle=litInk(ink); c.fillRect(Math.round(x),Math.round(y),width,1);
  }
  function ribbon(c,ink,points,widths) {
    const left=[],right=[];
    points.forEach(([x,y],i)=>{
      const a=points[Math.max(0,i-1)], b=points[Math.min(points.length-1,i+1)];
      const dx=b[0]-a[0],dy=b[1]-a[1], length=Math.hypot(dx,dy)||1;
      const nx=-dy/length*widths[i], ny=dx/length*widths[i];
      left.push([x+nx,y+ny]);right.push([x-nx,y-ny]);
    });
    polygon(c,ink,left.concat(right.reverse()));
  }

  // Heights of the fan and free hand, fan spread and wrist tilt. Slopes shared
  // across neighbouring keys give the hands a continuous velocity at each pose.
  const gestures=[
    [0,6,2,.22,.52],[5,11,0,.60,.83],[10,19,7,.94,.18],[16,8,5,.44,-.45],
    [21,4,0,.16,.95],[26,9,10,.54,.8],[31,6,15,.74,-.45],[37,13,6,.30,.15],
    [42,12,2,.32,.55],[48,18,8,.95,.32],[53,15,12,.76,-.85],[59,8,4,.48,-.4],
    [65,12,7,.72,.68],[70,20,13,1,-.28],[75,15,9,.93,-.9],[80,6,2,.38,.55],
    [85,1,-1,.16,1.12],[91,4,8,.22,.50],[96,10,5,.59,-.60],
    [101,12,4,.72,.48],[106,20,9,1,-.30],[111,16,6,.96,-.85],[116,11,3,.94,-.44],[120,12,3,.98,-.32],
    [125,7,3,.48,.40],[131,15,8,.81,-.3],[139,5,2,.27,.68],[145,10,5,.65,.38],
    [152,17,8,.92,-.35],[160,7,3,.25,.58],[166,1,1,.04,.68],[179,1,1,.04,.68],[191,9,3,.46,.54],[196,17,7,.82,-.4],
    [202,3,7,.17,1.1],[211,4,9,.17,.9],[218,7,5,.48,.6],
    [224,4,3,.22,.85],[228,3,2,.10,.95],[231,2,2,.08,1.4],[234,11,8,.35,-.35],[236.5,17,13,.85,-.35],[240,9,3,.88,-.24]
  ];
  function gesture(t) {
    let i=1;
    while(i<gestures.length-1 && t>gestures[i][0]) i++;
    const a=gestures[i-1],b=gestures[i],p=gestures[Math.max(0,i-2)],q=gestures[Math.min(i+1,gestures.length-1)];
    const dt=b[0]-a[0], u=clamp((t-a[0])/dt), v=1-u;
    return a.slice(1).map((value,k)=>{
      const n=k+1, da=(b[n]-p[n])*dt/(b[0]-p[0]), db=(q[n]-value)*dt/(q[0]-a[0]);
      return v*v*(1+2*u)*value+v*v*u*da + u*u*(3-2*u)*b[n]-u*u*v*db;
    });
  }
  function phrase(t,start,peak,release,end) {
    return smooth((t-start)/(peak-start))-smooth((t-release)/(end-release));
  }
  function orientation(t) {
    const spin=turns.reduce((angle,[start,length,count])=>
      angle+tau*count*smooth((t-start)/length),0);
    const gardenTurn=tau*2*smooth((t-232.7)/6);
    return 1.04 + .14*sin(t*.4) + spin + gardenTurn - .72*phrase(t,24,28,32,36)
      + .8*phrase(t,46,50,54,58) - .80*smooth((t-111)/4);
  }
  function hairStrands(c,t,rootX,rootY,facing,spin,wind) {
    // All locks share the tie. The wave travels towards the tips, with the
    // longer locks trailing the head farther during a turn.
    for(const [index,length,ink] of [[-1,18,'#40354a'],[0,21,'#282338'],[1,16,'#342b40']]) {
      const points=[];
      for(let n=0;n<=6;n++) {
        const u=n/6, tip=u*u;
        const flutter=2.1*sin(1.75*t-3.5*u+.66*index)+1.2*sin(2.5*t-4*u+.93*index);
        const sweep=-spin*(6+.11*length)-wind*(8+5*gust(t));
        points.push([rootX+index*.6+(-3.3*facing-3.4)*u+(sweep+flutter+3.1*index)*tip,
          rootY+length*u-(Math.abs(sweep)*.58+1.1*cos(t*1.6-2*u+index))*tip]);
      }
      ribbon(c,ink,points,[1.15,1.15,1,.9,.72,.56,.43]);
      // Keep the fine ends connected on the pixel grid, even on a diagonal.
      for(let n=4;n<points.length-1;n++) {
        const [ax,ay]=points[n],[bx,by]=points[n+1];
        const steps=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)));
        for(let k=0;k<=steps;k++) dot(c,ink,lerp(ax,bx,k/steps),lerp(ay,by,k/steps));
      }
    }
  }
  function foldingFan(c,x,y,tilt,opening) {
    const ribs=[], radius=9, spread=.16+1.10*clamp(opening);
    for(let i=0;i<=8;i++) {
      const angle=tilt+(i/4-1)*spread;
      ribs.push([x+radius*sin(angle),y-radius*cos(angle)]);
    }
    for(let i=1;i<ribs.length;i++) {
      const a=ribs[i-1],b=ribs[i];
      polygon(c,i%2?'#f4cb83':'#e5ad66',[[x,y],a,b]);
      polygon(c,i%2?'#ae484e':'#d56761',[a,b,[lerp(x,b[0],.78),lerp(y,b[1],.78)],[lerp(x,a[0],.78),lerp(y,a[1],.78)]]);
    }
    for(let i=0;i<=8;i+=2) {
      const [rx,ry]=ribs[i];
      ribbon(c,'#98694e',[[x,y],[lerp(x,rx,.69),lerp(y,ry,.69)]],[.43,.30]);
    }
  }
  function stepOffset(f) {
    const swing=clamp(f*2-1);
    return f<.5 ? .25-f : -.25+.5*(2*smooth(swing)-swing);
  }
  function sag(x) {
    const u=clamp((x-bridgeStart)/(bridgeEnd-bridgeStart));
    return 4*u*(1-u);
  }
  function deckHeight(x) {
    return footing+11*sag(x);
  }

  // Both wrists meet at the same point above the rope, even on the sloping deck.
  function bridgeHands(m) {
    const manX=followX+m.leader+lead, haruX=followX+m.distance;
    const reach=phrase(manX,bridgeStart-36,bridgeStart-4,bridgeEnd+handholdGap+5,bridgeEnd+handholdGap+31);
    if(!reach)return null;
    const x=(manX+haruX)*.5, y=deckHeight(x)-(25+.75*sin(tau*m.cycle))/grid;
    return {reach,manX:(x-manX)*grid,manY:(y-deckHeight(manX)+1.6)*grid,
      haruX:(x-haruX)*grid,haruY:(y-deckHeight(haruX))*grid};
  }

  // Draw both sides of the actual crossing once on the same grid as the road.
  // The farther cable and planks sit behind the walkers; the near rope crosses their waists.
  function bridgePlate(near) {
    const x0=bridgeStart-bridgeMargin, top=228;
    const plate=document.createElement('canvas');
    plate.width=Math.ceil((bridgeEnd-bridgeStart+2*bridgeMargin)*grid);
    plate.height=Math.ceil((height-top)*grid);
    const c=plate.getContext('2d'); c.scale(grid,grid); c.translate(-x0,-top);
    const railY=x=>deckHeight(x)-(near?31:38)+7*sag(x);
    function line(points,ink,width) {
      c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
      c.strokeStyle=ink;c.lineWidth=width;c.stroke();
    }
    function rail(offset,ink,width) {
      const curve=[[bridgeStart-bridgeMargin,footing-4+offset]];
      for(let x=bridgeStart;x<bridgeEnd;x+=5)curve.push([x,railY(x)+offset]);
      curve.push([bridgeEnd,railY(bridgeEnd)+offset],[bridgeEnd+bridgeMargin,footing-4+offset]);
      line(curve,ink,width);
    }
    for(const x of [bridgeStart,bridgeEnd]) {
      const shift=near?2:-3;
      line([[x+shift,footing+8],[x+shift,railY(x)-7]],'#56433b',5.5);
      line([[x+shift-1.6,footing+6],[x+shift-1.6,railY(x)-6]],'#ad8061',1.5);
    }
    if(!near) {
      for(let x=bridgeStart-3,i=0;x<bridgeEnd+3;x+=7,i++) {
        const d=deckHeight(x),shade=['#ba8b64','#ae8162','#ce9e71','#bb916d','#b18565'][i%5];
        c.fillStyle=shade;c.beginPath();c.moveTo(x-1,d-5);c.lineTo(x+5.8,d-5);
        c.lineTo(x+8,d+4);c.lineTo(x+1.4,d+4);c.closePath();c.fill();
        line([[x+1.4,d+5],[x+8,d+5]],'#61483f',3);
        if(i%3===0)line([[x+.6,d-2],[x+4.9,d-2]],'#dfb282',.9);
      }
    }
    for(let x=bridgeStart+9;x<bridgeEnd;x+=19) {
      const d=deckHeight(x);
      line([[x-1,railY(x)],[x+1,d+(near?3:-4)]],near?'#846c54':'#8c826d',near?1.8:1.2);
      if(near)line([[x-1,railY(x)],[x+17,d+2]],'#9c8463',1);
    }
    rail(0,near?'#765a46':'#817360',near?3.3:2.4);
    rail(-1.1,near?'#debc88':'#c6af8a',1);
    return plate;
  }

  // Under the shared sleeve his stride shortens to match hers.
  const sheltered=motion(170);
  const sharedCycle=Math.round(sheltered.leader/27-sheltered.cycle);
  function drawCompanion(c,m,t,grip) {
    const protect=shelter(t);
    const scale=c.canvas.width/(view*grid);
    c.save(); c.setTransform(scale,0,0,scale,Math.round((followX+m.leader+lead-m.camera)*grid*scale),
      Math.round((deckHeight(followX+m.leader+lead)-1.6)*grid*scale));
    const inStep=phrase(t,165,168,177.5,182);
    const length=lerp(27,stride,inStep);
    const phase=lerp(m.leader/27,m.cycle+sharedCycle,inStep);
    const walking=smooth(m.leaderSpeed/12), step=sin(tau*phase)*walking;
    const rise=.8*step*step, waist=-19-rise, shoulder=-33-rise;
    oval(c,'rgba(63,43,52,.24)',0,1,7.3,1.3);
    for(const sign of [-1,1]) {
      const f=(phase+(sign===1 ? .5 : 0))%1;
      const swing=clamp(2*f-1);
      const foot=sign*.9+stepOffset(f)*length*grid*walking;
      const up=3.0*sin(Math.PI*swing)**2*walking;
      ribbon(c,sign<0?'#aaa99d':'#e0dbcc',
        [[sign,-11],[foot*.65+up*.35,-6-up],[foot-1,-1.7-up],[foot+1.9,-1.4-up]],
        [1.9,1.75,1.45,1.15]);
      dot(c,'#534446',foot-2,-up-1,5);
    }
    const hem=-5-rise*.3, sway=step*1.6, arm=step*4.4*(1-.82*protect);
    // The overlap and the pleats follow the legs under the grey kimono.
    polygon(c,'#535965',[[-4.7,waist-1],[4.4,waist],[5.3,-13],[6.4+sway,hem],
      [1+sway,hem+1.5],[-7-sway*.5,hem],[-5.8,-12]]);
    polygon(c,'#85898a',[[-4.5,waist],[3.3,waist],[4.1,-13],[5+sway,hem-.7],
      [-1+sway*.5,hem+.3],[-5.8-sway*.6,hem-1.1]]);
    ribbon(c,'#656b73',[[2,waist+1],[1.3,-12],[-.2+sway*.45,hem]],[.55,.8,.60]);

    const hand=(x,y)=>oval(c,'#d7aa8c',x,y,1.4,1.9);
    hand(3.1-arm,waist+2.7);
    polygon(c,'#999d9c',[[-3.4,shoulder],[1.5,shoulder-1.2],[4.8,shoulder+1.3],
      [4.1,waist+.2],[-4.4,waist+.3],[-5.5,shoulder+4]]);
    polygon(c,'#79808a',[[-4.1,shoulder+.2],[-1.2,shoulder+.7],[-.1,waist-1.2],
      [-4.6,waist+1],[-5.4,shoulder+4]]);
    ribbon(c,'#e1d9c7',[[-1.6,shoulder-.7],[2.5,shoulder+4.7],[3.9,shoulder+1.9]],
      [.85,.9,.55]);
    ribbon(c,'#545d67',[[1.8,shoulder+4.8],[-1.7,waist-1.2]],[.8,.65]);
    polygon(c,'#444650',[[-4.8,waist-1.6],[4.5,waist-2.0],[4.7,waist+1.5],[-4.7,waist+2]]);
    dot(c,'#a49476',-4,waist,8);

    // Lacquered scabbard, guard and wrapped hilt, all attached to the obi.
    const tip=[-16-step*.45,waist+7.7-step*.55], guard=[4.2,waist-1.8];
    ribbon(c,'#443440',[tip,[-9,waist+5.4],[-1,waist+.8],guard],[.75,1.15,1.25,1.15]);
    dot(c,'#bf9c70',tip[0],tip[1],2);
    ribbon(c,'#5d4846',[guard,[9.7,waist-4.9]],[1.15,1.0]);
    ribbon(c,'#c7ab7b',[[3.7,waist-3.8],[5.6,waist-.3]],[.8,.7]);
    dot(c,'#cab490',7.4,waist-4);
    // His near arm swings independently of the sword.
    const elbow=[-3.1+arm*.44,shoulder+8], wrist=[-2.2+arm,waist+2.3];
    if(grip) {
      wrist[0]=lerp(wrist[0],grip.manX-.5,grip.reach);
      wrist[1]=lerp(wrist[1],grip.manY-1.4,grip.reach);
      elbow[0]=lerp(elbow[0],(wrist[0]-4)*.5,grip.reach);
      elbow[1]=lerp(elbow[1],wrist[1]+1,grip.reach);
    }
    hand(wrist[0]+.5,wrist[1]+1.4);
    polygon(c,'#606975',[[-4.5,shoulder+.7],[-1.1,shoulder+1.8],[elbow[0]+1.7,elbow[1]],
      [wrist[0]+1.7,wrist[1]],[wrist[0]-2.3,wrist[1]+.5],
      [elbow[0]-2.7,elbow[1]+2.7],[-5.7,shoulder+5]]);
    ribbon(c,'#979b9d',[[-3.8,shoulder+2],elbow,[wrist[0]-.6,wrist[1]-.6]],[1.7,1.5,1.7]);

    const hy=shoulder-5+protect, hx=.9+.28*step-protect*.9;
    oval(c,'#d3a68c',hx,hy,3.8,4.9);
    polygon(c,'#ebc4a3',[[hx,hy-3.3],[hx+3,hy-2.8],[hx+3.1,hy-.5],[hx+5,hy+.8],
      [hx+3.3,hy+1.3],[hx+3.0,hy+3.7],[hx+.4,hy+4.1],[hx-1.2,hy+1.2]]);
    dot(c,'#49414a',hx+2.4,hy-.5);
    oval(c,'#30313d',hx-.5,hy-3.2,4.1,2.7);
    polygon(c,'#30313d',[[hx-4.3,hy-3.4],[hx-.1,hy-3.7],[hx-1.7,hy-.3],
      [hx-2.6,hy+1.8],[hx-3.8,hy+.7]]);
    oval(c,'#323440',hx-3.3,hy-6,2.55,1.6);
    dot(c,'#6b6771',hx-4.2,hy-6,2);
    c.restore();
  }

  const fanRelease=230.5;
  const fanRestX=followX+motion(fanRelease).distance+8/grid;
  function gardenStone(c,cam,t) {
    const x=fanRestX-cam;
    if(x < -25 || x > view+25)return;
    const scale=c.canvas.width/(view*grid);
    c.save();c.setTransform(scale,0,0,scale,Math.round(x*grid*scale),Math.round(footing*grid*scale));
    oval(c,'rgba(63,43,52,.24)',3,0,14,2);
    polygon(c,'#615955',[[-10,-4],[-7,-9],[-3,-10],[8,-10],[13,-7],[15,-2],[11,0],[-8,0]]);
    polygon(c,'#98897c',[[-9,-5],[-6,-9],[8,-10],[12,-7],[6,-5],[-2,-3]]);
    ribbon(c,'#b3a38b',[[-6,-9],[-1,-10],[7,-10]],[.7,.65,.6]);
    if(t>=fanRelease)foldingFan(c,0,-10,1.53,.1);
    c.restore();
  }

  function drawHaru(c,t,m,grip) {
    const sheltering=shelter(t), touch=smooth((sheltering-.68)/.32);
    const scale=c.canvas.width/(view*grid);
    c.save(); c.setTransform(scale,0,0,scale,Math.round((followX+m.distance-m.camera)*grid*scale),
      Math.round(deckHeight(followX+m.distance)*grid*scale));
    const yaw=orientation(t), trailYaw=orientation(Math.max(0,t-.27));
    const side=cos(yaw),front=sin(yaw), spin=yaw-trailYaw;
    const project=(across,forward)=>across*side+forward*front;
    const ph=m.cycle*tau, walking=smooth(m.speed/12);
    const breathe=.47*sin(t*1.6), bob=.68*(1-cos(2*ph))*.5*walking;
    const placing=phrase(t,227.7,230.1,fanRelease,231.7);
    const bow=4.2*placing+3.0*(smooth((t-112)/2.3)-smooth((t-116)/2.5));
    const reachSilk=phrase(t,20,25,30,36), gather=phrase(t,40,44,48,53);
    const listen=phrase(t,84,89,93,98);
    const hips=sin(ph)*.68*walking, shoulder=hips+sin(t*.68)+bow*.85+reachSilk*1.35+2.25*touch;
    const waist=-17-bob, neck=-29-bob+breathe+bow+.8*listen+1.35*touch;
    const hemSwing=sin(ph-.6)*1.5*walking - spin*4.8-sheltering*(1.6+gust(t));
    oval(c,'rgba(63,43,52,.28)',0,.6,6.6,1.35);
    // Opposite stance phases. The supporting foot retreats by exactly the
    // distance the body covers during its half-cycle and stays on the path.
    for(const sign of [-1,1]) {
      const f=(m.cycle+(sign===1?.5:0))%1, swing=clamp(f*2-1);
      const foot=project(sign*1.9,0)+stepOffset(f)*stride*grid*walking;
      const y=-2.5*sin(Math.PI*swing)**2*walking;
      ribbon(c,'#f8e4c9',[[hips+sign,-8],[foot-1,y-2],[foot+1.6,y-1.1]],[1.2,1.6,1.15]);
      dot(c,'#713c48',foot-2,y-1,5);
    }
    const black='#282338', shine='#4c4158', plum='#762d4c', rose='#b54761', silk='#cc5c6e';
    const headYaw=yaw+.22*sin(t*.72)-spin*.24-.58*reachSilk+.38*listen;
    const hx=shoulder+bow*.70+.48*sin(t*.86)+1.2*touch;
    const facing=sin(headYaw), toward=cos(headYaw), hy=neck-4+.3*bow;
    const hairX=hx-facing*2.7,hairY=hy-1.6;
    const hairLag=yaw-orientation(Math.max(0,t-.52));
    hairStrands(c,t,hairX,hairY,facing,hairLag,sheltering);
    polygon(c,plum,[[hips-4,waist-2],[hips+4.4,waist-1],[5.3,-10],[7.2+hemSwing*.34,-3],
      [3+hemSwing,-2],[-2+hemSwing,-2.1],[-7.8+hemSwing,-3.3],[-5.3,-9.6]]);
    polygon(c,rose,[[hips-2.6,waist-1],[hips+4,waist-1],[4.3,-10],[6.9+hemSwing*.34,-3.7],
      [hemSwing,-3.4],[-5.5+hemSwing,-3.9],[-2.8,-10]]);
    polygon(c,silk,[[hips+.6,waist],[hips+3.3,waist],[3.3,-10],[4.8+hemSwing*.5,-4],[2.5+hemSwing*.65,-4.5]]);
    for(const [x,y] of [[-3,-5],[-1,-6],[2,-9],[3,-11]]) dot(c,'#f4ae91',x+hemSwing*.6,y);
    dot(c,'#f9d1ab',-2+hemSwing*.6,-6);
    dot(c,'#e9958a',3+hemSwing*.3,-10);
    const [fanHeight,freeHeight,opening,tilt]=gesture(t);
    const hands=[-1,1].map(sign=>{
      const h=sign===1?fanHeight:freeHeight;
      const reach=7.6+2.7*sin(t*.64+sign*.8)+.11*h;
      const trail=sign===1 ? -5.2*gather-4.8*listen : 6*reachSilk-4*listen;
      const x=shoulder+project(sign*reach,4.7+sign*2+trail)+1.4*sin(ph)*walking;
      const y=neck+8-h+(sign===1 ? 3.2*gather+3*listen : -2.5*listen);
      if(grip) {
        const free=sign===-1;
        return {sign,x:lerp(x,free ? grip.haruX : -6,grip.reach),
          y:lerp(y,free ? grip.haruY+.4 : -17,grip.reach),
          depth:lerp(-sign*front+.24*cos(yaw),free ? 1 : -1,grip.reach)};
      }
      // The free hand finds his upper sleeve; the closed fan stays at her sash.
      if(sign===1 && placing>0) {
        const stoneX=(fanRestX-followX-m.distance)*grid;
        return {sign,x:lerp(x,stoneX,placing),y:lerp(y,-9,placing),
          depth:lerp(-sign*front+.24*cos(yaw),1,placing)};
      }
      return {sign,x:lerp(x,sign===1 ? 1.6 : 6.7,touch),y:lerp(y,sign===1 ? -19 : -29,touch),
        depth:-sign*front+.24*cos(yaw)};
    }).sort((a,b)=>a.depth-b.depth);
    function sleeve({sign,x,y,depth}) {
      const sx=shoulder+project(sign*3.2,.3),sy=neck+2;
      const ex=lerp(sx,x,.48)-sign*.65, ey=lerp(sy,y,.46)+3;
      const tail=-spin*3+.75*sin(t*1.5+sign);
      const dark=depth<0?'#ad777b':'#c28985', light=depth<0?'#efd7b7':'#ffe6c8';
      polygon(c,dark,[[sx-1,sy],[ex,ey-1],[x,y-1],[x+.6,y+3],[x+tail-1,y+8.8],
        [ex+tail,ey+7.5],[sx-1,sy+4]]);
      polygon(c,light,[[sx,sy-.5],[ex,ey-.8],[x,y-1.6],[x-.4,y+2.5],[x+tail-1.4,y+7.2],
        [ex+tail,ey+5.9],[sx,sy+3]]);
      dot(c,rose,x+tail-2,y+5,2);dot(c,'#d58a8b',ex+.3,ey+3);
      if(sign===1 && t<fanRelease) {
        const held=grip?.reach ?? 0;
        const angle=lerp(tilt+spin*.48,-.68,held);
        foldingFan(c,x,y-1,lerp(angle,1.53,placing),lerp(lerp(opening,.02,held),.1,placing));
      }
      oval(c,'#f4c9af',x,y-.4,1.55,1.3);
    }
    sleeve(hands[0]);
    polygon(c,'#dfb699',[[shoulder-3.1,neck+1],[shoulder+.2,neck-1.5],[shoulder+3.7,neck+1],
      [hips+4,waist],[hips-4.1,waist],[shoulder-4.1,neck+4]]);
    polygon(c,'#fbe1bf',[[shoulder-2.8,neck+1],[shoulder+2.7,neck],[shoulder+3.2,neck+3.5],
      [hips+2.8,waist],[hips-2.3,waist]]);
    ribbon(c,'#b1495b',[[shoulder-2,neck+.5],[shoulder+project(0,2.4),neck+4.9],[shoulder+2.6,neck+1.2]],[.55,.65,.45]);
    polygon(c,'#366463',[[hips-4.1,waist-2.4],[hips+4,waist-2.5],[hips+4,waist+1.8],[hips-4.1,waist+2.3]]);
    dot(c,'#edb75e',hips-4,waist,8);
    const knot=hips+project(0,-4.8);
    oval(c,'#507e75',knot,waist-.4,1.6+2.4*(1-side)/2,2.65);
    dot(c,'#edb75e',knot,waist-1);
    sleeve(hands[1]);

    if(toward<0) {
      c.save();
      c.beginPath(); c.rect(-28,Math.floor(hairY)-2,56,Math.ceil(24*smooth(-toward)));
      c.clip(); hairStrands(c,t,hairX,hairY,facing,hairLag,sheltering); c.restore();
    }
    oval(c,black,hx-facing*.65,hy-1,4.25,5.1);
    const faceWidth=3.45*clamp((toward+.87)/.88);
    if(faceWidth>.35) {
      oval(c,'#f4c7a8',hx+facing*1.8,hy,faceWidth,3.6);
      oval(c,'#ffe1bd',hx+facing*2.15,hy-.1,faceWidth*.83,2.8);
      dot(c,black,hx+facing*2.55,hy-.8);
      dot(c,'#bd646b',hx+facing*2.8,hy+1.5);
    }
    oval(c,black,hx-facing*1.4,hy-3.8,3.85,2.35);
    oval(c,shine,hx-facing*1.8,hy-4.7,2.25,.78);
    const pin=hx-facing*3.25;
    dot(c,'#ae475e',pin-1,hy-3,3);dot(c,'#ee9187',pin,hy-4,2);
    dot(c,'#fbd08b',pin,hy-3);
    c.restore();
  }

  // Positions are fixed in the world. The post, grass and tree pass between
  // the viewer and the dancer while their shadows stay anchored to the verge.
  const closeFactor=1.37;
  const props=[
    [0,4.7,242],[1,24,111],[2,42,116],[1,61,154],
    [2,83,159],[3,99,168],[3,132,147],[1,156,100]
  ].map(([kind,t,size])=>{
    const m=motion(t);
    return {kind,size,x:m.camera*closeFactor+followX+m.distance-m.camera};
  });
  props.push({kind:0,size:244,x:motion(120).camera*closeFactor+534});
  props.push({kind:2,size:94,x:motion(duration).camera*closeFactor+535});
  function foreground(c,textures,shadows,cam,night) {
    for(const [i,{size,x}] of props.entries()) {
      const left=x-cam*closeFactor-size/2;
      if(left>view || left+size<0) continue;
      paint(c,textures[i],left,height+8-size);
      if(night) {c.globalAlpha=night;paint(c,shadows[i],left,height+8-size);c.globalAlpha=1;}
    }
  }

  // Each pose is painted in artwork cells. Turning changes the silhouette;
  // the camera can still translate it a single display pixel at a time.
  const leafPoses=[
    ['....122','..1223.','.1232..','112....'],
    ['...122','..132.','.122..','.1....'],
    ['...2','..2.','.1..'],
    ['..21..','..231.','...221','....11']
  ];
  const petalPoses=[
    ['.23.3.','233332','.23332','..232.','...1..'],
    ['.3.2','.332','.232','..21'],
    ['..3','..2','.2.','.1.'],
    ['23.2.','23332','.2332','..211']
  ];
  function pixelPoses(poses,palette) {
    return poses.map(rows=>{
      const sprite=document.createElement('canvas');
      sprite.width=Math.max(...rows.map(row=>row.length));sprite.height=rows.length;
      const brush=sprite.getContext('2d');
      rows.forEach((row,y)=>{for(let x=0;x<row.length;x++) {
        if(row[x]==='.')continue;
        brush.fillStyle=palette[Number(row[x])-1];brush.fillRect(x,y,1,1);
      }});
      return sprite;
    });
  }
  function foliageSprites() {
    const farLeaf=[['.2','21'],['22'],['1'],['12','.2']];
    const farPetal=[['3.3','.22'],['32','.2'],['2'],['.2','32']];
    return {
      farLeaves:pixelPoses(farLeaf,['#83956c','#adb582','#b8ba89']),
      nearLeaves:pixelPoses(leafPoses,['#66734b','#a1aa61','#d8c878']),
      farPetals:pixelPoses(farPetal,['#c092a2','#dfb5c3','#f0cdd3']),
      nearPetals:pixelPoses(petalPoses,['#b86a88','#ed9fb5','#ffdae0']),
      wetLeaves:pixelPoses(leafPoses,['#535b51','#68745d','#898b72'])
    };
  }
  const tumble=[0,1,2,3,0,3,2,1];
  function paintTumbling(c,frames,x,y,phase) {
    const sprite=frames[tumble[Math.floor(phase)%tumble.length]];
    paint(c,sprite,x-Math.floor(sprite.width/2)/grid,y-Math.floor(sprite.height/2)/grid);
  }

  let seed=91023;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  function driftingParticle() {
    return {x:random()*700,y:random()*395,p:random()*tau,z:random(),flutter:random()};
  }
  const leafParticles=Array.from({length:46},driftingParticle);
  function driftingFoliage(c,sprites,time,cam,near,visibility,bloom) {
    if(visibility<=0)return;
    const flow=near?1.42:.63, parallax=near?1.14:.23;
    function drawGroup(particles,split,frames,petal) {
      for(let i=near?split:0;i<(near?particles.length:split);i++) {
        const p=particles[i], swing=time*(.72+.35*p.flutter)+p.p;
        const drift=petal ? time*(5+4*p.z)+sin(swing)*(11+7*p.z) : time*(9+6*p.z)+sin(swing)*8;
        const fall=petal ? time*(4+2*p.z)+sin(swing*2)*3 : time*(5+4*p.z)+sin(swing*1.35)*5;
        const x=((p.x+drift*flow-cam*parallax)%700+700)%700-55;
        const y=(p.y+fall*flow+395)%395-34;
        if(x< -8 || x>view+8 || y< -8 || y>height+8)continue;
        c.globalAlpha=visibility*(petal ? smooth((bloom-p.flutter)*5+1) : 1);
        if(c.globalAlpha>0)paintTumbling(c,frames,x,y,p.p+time*(petal?2.3+p.z:3.2+p.z));
      }
    }
    c.save();c.imageSmoothingEnabled=false;
    drawGroup(leafParticles,31,near?sprites.nearLeaves:sprites.farLeaves,false);
    drawGroup(petalParticles,18,near?sprites.nearPetals:sprites.farPetals,true);
    c.restore();
  }

  // Sky particles are anchored to the distant layer, independent of RAF timing.
  const stars=Array.from({length:105},()=>({
    x:random()*712,y:3+random()*84,phase:random()*Math.PI*2,
    frequency:.65+random()*1.7,size:random()<.13?1.7:1
  }));
  const meteors=[[137.4,340,19,-1],[147.8,130,12,1],[158.5,499,8,-1],[154.1,239,17,1]];
  const lamps=Array.from({length:44},()=>({x:random()*770,y:210+random()*9,phase:random()*6.28}));
  function nightSky(c,t,skyX,night,lakeside) {
    if(night<=0) return;
    c.save();c.scale(c.canvas.width/view,c.canvas.height/height);
    for(const s of stars) {
      const x=s.x-skyX, shimmer=.57+.43*Math.sin(t*s.frequency+s.phase);
      c.globalAlpha=night*(.23+.72*shimmer);
      c.fillStyle='#ffefd5';c.fillRect(x,s.y,s.size,s.size);
      if(s.size>1.5 && shimmer>.75) {
        c.globalAlpha=night*(shimmer-.75)*1.5;
        c.fillRect(x-1.4,s.y+.5,4.2,.65);c.fillRect(x+.55,s.y-1.5,.65,4.2);
      }
    }
    for(const [at,start,y0,sign] of meteors) {
      const u=(t-at)/.85;
      if(u<=0 || u>=1)continue;
      const x=start+sign*116*u,y=y0+40*u;
      c.globalAlpha=night*Math.sin(Math.PI*u)**.65;
      const tail=Math.min(1,u*7);
      const streak=c.createLinearGradient(x-sign*33*tail,y-11*tail,x,y);
      streak.addColorStop(0,'rgba(188,216,255,0)');streak.addColorStop(1,'#fff0cc');
      c.beginPath();c.moveTo(x-sign*33*tail,y-11*tail);c.lineTo(x,y);
      c.strokeStyle=streak;c.lineWidth=1.5;c.stroke();c.fillStyle='#fff9df';c.fillRect(x-1,y-1,2.4,2);
    }
    for(const l of lamps) {
      const x=l.x-skyX,candle=lakeside*(.82+.18*Math.sin(t*1.6+l.phase));
      c.globalAlpha=night*.86*candle;c.fillStyle='#f9c178';c.fillRect(x,l.y,2,1.3);
      c.globalAlpha=night*.36*candle;c.fillRect(x,l.y+2.6,.9,2.5);
    }
    c.restore();
  }

  const drops=Array.from({length:148},()=>({x:random()*655,y:random()*384,z:random()}));
  const petalParticles=Array.from({length:28},driftingParticle);
  function gust(t) {
    return .66+.22*Math.sin(t*1.14)+.12*Math.sin(t*2.9+.8);
  }
  function squall(c,t,cam,strength,near,wetLeaves) {
    if(!strength)return;
    const wind=gust(t);
    c.save();c.scale(c.canvas.width/view,c.canvas.height/height);
    c.lineCap='round';c.lineWidth=near?1.45:.72;
    c.strokeStyle=near?'#dbdfe0':'#b9c1c5';c.globalAlpha=strength*(near?.54:.32);
    c.beginPath();
    for(let i=near?106:0;i<(near?148:106);i++) {
      const d=drops[i], speed=(near?1.65:1)*(.78+.46*d.z);
      const x=((d.x-170*t*speed+13*Math.cos(t*1.14)-cam*(near?.88:.26))%655+655)%655-30;
      const y=(d.y+118*t*speed)%384-29, len=(near?16:8)*speed;
      c.moveTo(x,y);c.lineTo(x-len*(1+wind*.65),y+len*.72);
    }
    c.stroke();
    if(near) {
      // Dust and leaves follow the wind; splashes break across the wet track.
      for(let i=0;i<14;i++) {
        const d=drops[i], x=((d.x-t*(75+50*d.z)-cam*.8)%640+640)%640-25;
        const y=footing-11-((d.y+17*t)%89)+12*Math.sin(t*2+i);
        c.save();c.resetTransform();c.imageSmoothingEnabled=false;c.globalAlpha=strength*.76;
        paintTumbling(c,wetLeaves,x,y,t*5.2+i);c.restore();
        const age=(t*(1.9+d.z)+d.y)%1;
        const sx=((d.x+60-cam)%640+640)%640-22, sy=footing-11+(i*7%25);
        c.globalAlpha=strength*(1-age)*.55;c.strokeStyle='#cdd1ce';c.lineWidth=.85;
        c.beginPath();c.ellipse(sx,sy,1+age*3.1,.5+age*.75,0,0,tau);c.stroke();
      }
    }
    c.restore();
  }

  function windbreak(c,willow,cam,t,weather) {
    if(!willow)return;
    const left=3480-tile/2-cam*.8;
    if(left>view || left+tile<0)return;
    const scale=c.canvas.width/(view*grid), top=(255-height)*grid;
    for(let row=0;row<willow.height;row+=3) {
      const h=Math.min(3,willow.height-row);
      const sway=-weather*(3.3+4*gust(t-row*.004))*clamp((willow.height-row)/83)**1.5;
      c.drawImage(willow,0,row,willow.width,h,Math.round((left*grid+sway)*scale),
        Math.round((top+row)*scale),willow.width*scale,h*scale);
    }
  }

  // Narrow travelling highlights follow the three painted falls into their pools.
  const cascades=[[371,32,331,158,17],[556,87,499,160,20],[601,199,566,278,18]];
  function runningWater(c,t,offset,amount) {
    if(amount<=0)return;
    c.save();c.scale(c.canvas.width/view,c.canvas.height/height);
    c.translate(-offset,0);
    for(const [x0,y0,x1,y1,w] of cascades) {
      for(let i=0;i<18;i++) {
        const u=(t*(.33+(i%4)*.036)+i*.618034)%1, spread=(Math.sin(i*63.1)*w);
        const x=lerp(x0,x1,u)+spread, y=lerp(y0,y1,u);
        c.globalAlpha=amount*.48*Math.sin(Math.PI*u);
        c.strokeStyle='#edffff';c.lineWidth=.85+(i%3)*.27;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+(x1-x0)*.05,y+(y1-y0)*.05);c.stroke();
      }
      for(let i=0;i<4;i++) {
        const u=(t*.63+i*.25)%1;
        c.globalAlpha=.25*amount*(1-u);c.strokeStyle='#d5feff';c.lineWidth=.8;
        c.beginPath();c.ellipse(x1+(i-1.5)*7,y1+4,2+u*7,.7+u*1.6,0,0,tau);c.stroke();
      }
    }
    c.restore();
  }

  // Filter each illustration onto its world-space pixel grid once. Scrolling
  // then translates whole, unchanged coloured cells by smaller display pixels.
  function sample(image,x,y,w,h,worldWidth=w,worldHeight=h) {
    const out=document.createElement('canvas');
    out.width=Math.round(worldWidth*grid); out.height=Math.round(worldHeight*grid);
    const brush=out.getContext('2d');
    brush.imageSmoothingQuality='high';
    brush.drawImage(image,x,y,w,h,0,0,out.width,out.height);
    return out;
  }
  function paint(c,texture,x,y) {
    const scale=c.canvas.width/(view*grid);
    c.drawImage(texture,Math.round(x*grid*scale),Math.round(y*grid*scale),
      texture.width*scale,texture.height*scale);
  }
  function afterDark(texture,opacity) {
    const out=document.createElement('canvas');out.width=texture.width;out.height=texture.height;
    const c=out.getContext('2d');c.drawImage(texture,0,0);
    c.globalCompositeOperation='source-atop';c.fillStyle=`rgba(5,14,40,${opacity})`;c.fillRect(0,0,out.width,out.height);
    return out;
  }

  // Let the garden enter from the right bank. Only a narrow misty boundary
  // overlaps the gorge; peaks and waterfalls remain distinct on either side.
  function revealGarden(c,scene,offset,progress) {
    if(progress>=1) {paint(c,scene.garden,-offset,0);return;}
    const brush=scene.reveal.getContext('2d');
    brush.clearRect(0,0,scene.reveal.width,scene.reveal.height);
    brush.drawImage(scene.garden,0,0);
    const edge=(offset+lerp(view+62,-62,progress))*grid;
    const mask=brush.createLinearGradient(edge-30,0,edge+30,0);
    mask.addColorStop(0,'transparent');mask.addColorStop(1,'#fff');
    brush.globalCompositeOperation='destination-in';brush.fillStyle=mask;
    brush.fillRect(0,0,scene.reveal.width,scene.reveal.height);brush.globalCompositeOperation='source-over';
    paint(c,scene.reveal,-offset,0);
  }
  let scenery;
  function prepare(images,art,chapterCount) {
    if(scenery?.first===images.get(0) && scenery.loaded===images.size) return scenery;
    const landscape=document.createElement('canvas');
    landscape.width=tile+(images.size-1)*advance; landscape.height=height;
    const brush=landscape.getContext('2d');
    for(let i=0;i<images.size;i++) {
      const width=i===images.size-1 ? tile : advance;
      brush.drawImage(images.get(i),0,height,width,height,i*advance,0,width,height);
    }
    const first=images.get(0),road=art.get('road'),sheet=art.get('ambience');
    const horizon=i=>images.has(i) && sample(images.get(i),0,0,tile,height);
    const ground=sample(road,0,0,road.width,road.height);
    const close=props.map(({kind,size})=>sample(sheet,320*(kind%2),320*Math.floor(kind/2),320,320,size,size));
    const reveal=document.createElement('canvas');reveal.width=Math.round(tile*grid);reveal.height=height*grid;
    scenery={first,loaded:images.size,day:horizon(0),dusk:horizon(5),night:horizon(7),
      clouds:horizon(8),willow:images.has(8) && sample(images.get(8),0,height*2,tile,height),
      predawn:horizon(9),ravine:horizon(10),garden:horizon(11),reveal,deck:bridgePlate(false),rail:bridgePlate(true),
      shore:sample(landscape,0,0,landscape.width,height),
      foliage:foliageSprites(),shoreWidth:landscape.width,road:ground,darkRoad:afterDark(ground,.77),roadY:height-road.height,
      props:close,darkProps:close.map((item,i)=>afterDark(item,props[i].kind===3?.37:.69))};
    return scenery;
  }
  return function draw(c,images,art,time,period,count,after) {
    const t=clamp(time/(period*count))*duration, m=motion(t);
    const scene=prepare(images,art,count), skyX=Math.min(tile-view,12+m.camera*.032);
    const darkness=smooth((t-118)/27), sunrise=smooth((t-184)/22), garden=smooth((t-215)/17);
    const storm=phrase(t,155,164,177,189);
    const night=darkness*(1-sunrise)*(1-storm*.68);
    const ravineX=clamp((m.camera-4061)/1550)*109, gardenX=clamp((m.camera-4871)/950)*106;
    c.save(); c.resetTransform(); c.imageSmoothingEnabled=false;
    paint(c,scene.day,-skyX,0);
    const dusk=smooth((t-60)/50);
    if(dusk && scene.dusk) {
      c.globalAlpha=dusk; paint(c,scene.dusk,-skyX,0); c.globalAlpha=1;
    }
    if(darkness && scene.night) {c.globalAlpha=darkness;paint(c,scene.night,-skyX,0);}
    const foothills=smooth((t-173)/17);
    if(foothills && scene.predawn) {c.globalAlpha=foothills;paint(c,scene.predawn,-ravineX,0);}
    if(sunrise && scene.ravine) {c.globalAlpha=sunrise;paint(c,scene.ravine,-ravineX,0);}
    if(storm && scene.clouds) {
      c.globalAlpha=storm;paint(c,scene.clouds,-(8+clamp((t-154)/35)*112),0);
    }
    c.globalAlpha=1;
    if(garden && scene.garden) revealGarden(c,scene,gardenX,garden);
    nightSky(c,t,skyX,night*(1-smooth((t-155)/7)),1-foothills);
    runningWater(c,t+after,gardenX,smooth((garden-.72)/.28));
    const airborne=1-darkness+garden;
    // More petals near the lakeside cherry trees, the veranda and the garden.
    const bloom=.25+.75*Math.max(1-smooth((t-16)/14),phrase(t,98,115,130,146),garden);
    driftingFoliage(c,scene.foliage,t+after,m.camera,false,airborne,bloom);
    paint(c,scene.shore,-Math.min(m.camera*.8,scene.shoreWidth-view),0);
    windbreak(c,scene.willow,m.camera,t,storm);
    squall(c,t,m.camera,storm,false);
    const bridgeVisible=m.camera+view>bridgeStart-bridgeMargin && m.camera<bridgeEnd+bridgeMargin;
    if(bridgeVisible) paint(c,scene.deck,bridgeStart-bridgeMargin-m.camera,228);
    paint(c,scene.road,-m.camera,scene.roadY);
    if(night) {c.globalAlpha=night;paint(c,scene.darkRoad,-m.camera,scene.roadY);c.globalAlpha=1;}
    moonlight=Math.round(32*night);
    gardenStone(c,m.camera,t);
    const grip=bridgeHands(m);
    drawCompanion(c,m,t,grip);
    drawHaru(c,t,m,grip);
    if(bridgeVisible) paint(c,scene.rail,bridgeStart-bridgeMargin-m.camera,228);
    foreground(c,scene.props,scene.darkProps,m.camera,night);
    driftingFoliage(c,scene.foliage,t+after,m.camera,true,airborne,bloom);
    c.restore();
    if(storm) {
      c.save();c.globalAlpha=storm*.12;
      c.fillStyle='#46515a';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore();
      squall(c,t,m.camera,storm,true,scene.foliage.wetLeaves);
    }
  };
})();
