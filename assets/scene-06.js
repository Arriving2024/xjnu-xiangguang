(function(){
"use strict";
const KEY225="xjnu.xiangguang/music/v22.5",VOL225=.65,LEVEL227=10**(6/20),RATE227=24000,N227=2160000;
// Keep audio controls and the original PCM/MP3 bytes separate. Only a
// trusted play/entry gesture, after the core is ready, can start large transfers.
/* 《新师·向光》  下一笔
 * A 32-bar live score. All voices and the acoustic space are synthesized locally.
 * A note is a pitch in the current harmony, not an independent UI sound.
 */
function makeCampusEnsemble(ctx,output){
 const rate=24000,beat=90/128,bar=beat*4,cycle=bar*32;
 const hz=n=>440*Math.pow(2,(n-69)/12);
 const samples=new Map();
 let seed=162637;
 const noise=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2147483648-1};
 const mix=ctx.createGain(),dry=ctx.createGain(),air=ctx.createGain(),tone=ctx.createBiquadFilter();
 tone.type='lowpass';tone.frequency.value=7600;tone.Q.value=.3;
 const cut=ctx.createBiquadFilter();cut.type='highpass';cut.frequency.value=56;cut.Q.value=.59;
 const sat=ctx.createDynamicsCompressor();sat.threshold.value=-15;sat.knee.value=9;sat.ratio.value=3;sat.attack.value=.014;sat.release.value=.21;
 const master=ctx.createGain();master.gain.value=1;
 mix.connect(cut);cut.connect(tone);tone.connect(dry);dry.connect(sat);
 sat.connect(master);master.connect(output);
 const room=ctx.createConvolver();room.normalize=false;
 const ir=ctx.createBuffer(2,Math.round(ctx.sampleRate*1.96),ctx.sampleRate);
 for(let ch=0;ch<2;ch++){
  const data=ir.getChannelData(ch);
  let mem=0;
  for(let i=0;i<data.length;i++){
   const t=i/ctx.sampleRate;
   mem=.59*mem+.41*noise();
   data[i]=.058*mem*Math.min(1,Math.max(0,(t-.029)/.027))*Math.exp(-3.68*t)
  }
  for(const [i,v] of [[.022,.24],[.035,-.16],[.043,.18],[.058,-.11],[.074,.13],[.106,.095]])data[Math.floor((i+ch*.0031)*ctx.sampleRate)]+=v;
 }
 room.buffer=ir;tone.connect(room);room.connect(air);air.gain.value=.32;air.connect(sat);
 // Body modes are rendered once in small pitch zones, then voiced and damped at performance time.
 function mode(a,f,level,life,phase,drift=0){
   if(f>rate*.452)return;
   const w=2*Math.PI*f/rate,d=Math.exp(-1/(life*rate)),k=2*d*Math.cos(w),q=d*d;
   let x=Math.sin(phase)*level,y=Math.sin(phase-w)*level/d;
   const n=Math.min(a.length,Math.ceil(rate*life*8));
   for(let i=0;i<n;i++){a[i]+=x;const b=k*x-q*y;y=x;x=b}
 }
 function sample(n,kind){
   const root=kind==='air'?57+Math.round((n-57)/7)*7:42+Math.round((n-42)/5)*5;
   const id=kind+root;if(samples.has(id))return samples.get(id);
   const linger=kind==='air',wood=kind==='wood',length=linger?5:wood?2.15:4.95;
   const buffer=ctx.createBuffer(1,Math.ceil(rate*length),rate),a=buffer.getChannelData(0),f=hz(root);
   if(linger){
     for(let j=0;j<5;j++){
       const d=f*(1+(j-2)*.0025+.0009*noise());
       for(let h=1;h<9;h++){
         const amp=[0,.15,.111,.075,.048,.016,.020,.012,.006][h];
         mode(a,d*h,amp,6-h*.21,noise()*Math.PI);
       }
     }
   }else if(wood){
     for(let [h,v,s] of [[1,.62,.45],[2.008,.27,.26],[3.02,.14,.15],[4.08,.11,.092],[5.16,.10,.11],[7.01,.085,.059]])mode(a,f*h,v,s,noise()*.5)
     mode(a,484+noise()*13,.105,.066,0);mode(a,887+noise()*16,.065,.05,0);
   }else{
     const bass=root<54,stretch=.00015+.000043*Math.abs(root-57)/5;
     const time=Math.min(1.42,Math.max(.64,1.22-(root-54)*.015));
     const weights=bass?[.59,.46,.32,.18,.135,.12,.068,.035,.036,.020,.015,.014]:[.78,.39,.20,.12,.081,.051,.023,.033,.013,.011,.009,.005];
     let j=0;
     for(const level of weights){
       j++;const d=f*j*Math.sqrt(1+stretch*(j*j-1));
       const tau=time/(1+.34*(j-1)+.055*(j-1)**2);
       mode(a,d,level*.53,tau,noise()*.4);
       mode(a,d*(1+.00072+.00012*noise()),level*.28,tau*1.38,noise()*.44);
       mode(a,d*(1-.00119+.00022*noise()),level*.23,tau*.67,noise()*.41);
       if(j<6)mode(a,d*(1+.0018*j),level*.24,.051+.012/j,.6);
     }
     for(const f0 of [128,213,326,397,628])mode(a,f0,.033,.073,noise()*Math.PI)
   }
   let peak=.0001,mem=0;
   for(let i=0;i<a.length;i++){
     const t=i/rate;let v=a[i];
     if(!linger&&t<.085){const q=noise();v+=.027*(q-.48*mem)*Math.exp(-88*t);mem=q}
     const ramp=Math.min(1,t/(linger?.18:wood?.0038:.0055));
     v*=ramp*(2-ramp)*Math.min(1,(length-t)/.09);
     a[i]=v;peak=Math.max(peak,Math.abs(v))
   }
   const adjust=(linger?.69:.84)/peak;
   for(let i=0;i<a.length;i++)a[i]*=adjust;
   const value={root,buffer};samples.set(id,value);return value
 }
 const lane={};
 for(const [name,v] of Object.entries({ground:.7,hand:.87,sky:.34,water:0,reply:1})){
   let g=ctx.createGain();g.gain.value=v;g.connect(mix);lane[name]=g
 }
 const voices=new Set();
 function strike(track,n,at,len,v,pan=0,kind='felt'){
   if(stopped||voices.size>84&&!ctx.startRendering)return;
   const s=sample(n,kind),src=ctx.createBufferSource(),g=ctx.createGain(),sp=ctx.createStereoPanner?.();
   src.buffer=s.buffer;
   const pitch=2**((n-s.root)/12),when=Math.max(ctx.currentTime+.001,at),end=when+Math.min(len,s.buffer.duration/pitch-.07);
   src.playbackRate.value=pitch;
   const hold=kind==='air',rise=hold?Math.min(.84,len*.38):.006;
   const vol=v*(n<50?.94:n>=76?.79:1);
   g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(vol,when+rise);
   g.gain.setValueAtTime(vol,Math.max(when+rise,end-Math.min(len*.39,hold?.83:.27)));
   g.gain.linearRampToValueAtTime(0,end);
   src.connect(g);if(sp){sp.pan.value=pan;g.connect(sp);sp.connect(lane[track])}else g.connect(lane[track]);
   voices.add(src);src.onended=()=>{voices.delete(src);src.disconnect();g.disconnect();sp?.disconnect()};
   src.start(when);src.stop(end+.013)
 }
 // Four eight-bar sentences share a question and answer. Each row supplies bass, two inner voices, air and reply.
 const harmony=[
 [38,57,62,66,69],[37,52,57,64,69],[35,54,62,66,71],[31,50,59,62,69],
 [42,57,62,69,74],[40,55,59,66,71],[33,52,62,64,69],[33,52,57,61,69],
 [38,57,66,69,76],[42,54,61,64,69],[31,55,59,66,74],[35,54,62,69,78],
 [40,52,59,67,74],[38,57,62,66,69],[31,55,59,62,71],[33,52,61,64,76],
 [35,54,62,66,73],[42,57,61,69,76],[31,55,62,66,71],[38,54,57,64,74],
 [40,55,59,62,71],[42,57,62,66,69],[43,55,59,69,74],[33,52,59,62,76],
 [38,57,62,66,74],[37,52,57,64,69],[35,54,62,69,76],[31,55,62,66,71],
 [40,55,59,64,74],[33,52,61,64,69],[38,54,57,62,69],[38,57,62,64,69]];
 const lines=[
 [[0,66,1.8],[3,69,1.4],[6,76,1.6]],[[1,73,1.4],[5,69,2.6]],
 [[0,71,2.5],[4,66,1.7],[7,62,1.0]],[[1,64,1.6],[4,67,2.5]],
 [[2,69,2.4],[6,66,1.6]],[[0,64,2.4],[5,71,1.65]],
 [[0,69,2.6],[5,62,1.4]],[[2,61,1.7],[6,64,1.6]],
 [[0,66,1.65],[2,69,1.7],[5,76,1.5],[7,78,.96]],[[1,76,2.2],[4,73,1.4],[7,69,1.4]],
 [[0,71,1.65],[4,74,1.4],[6,69,1.7]],[[1,66,2],[5,62,1.6]],
 [[1,64,1.45],[4,67,1.5],[7,71,1.4]],[[0,69,2.1],[5,66,1.8]],
 [[0,62,2.5],[5,59,1.1],[7,62,1.1]],[[2,64,2.6]],
 [[1,62,1.45],[4,66,2.1]],[[0,69,2.7],[6,64,1.2]],
 [[1,62,2.15],[6,59,1.4]],[[2,57,2.5]],
 [[0,59,1.5],[4,64,1.7],[6,67,1.2]],[[2,66,2.4],[7,69,1.2]],
 [[1,71,1.75],[5,67,1.6]],[[0,64,2.4],[6,62,1.2]],
 [[0,66,1.7],[3,69,1.55],[6,76,1.35]],[[0,73,1.6],[4,76,1.25],[6,69,1.55]],
 [[1,71,2],[4,66,1.35],[7,62,1.5]],[[2,67,2.5],[6,69,1.45]],
 [[1,71,1.55],[4,67,1.6],[7,64,1.2]],[[1,61,2.1],[6,64,1.6]],
 [[0,62,3.2],[5,69,2.3]],[[1,64,1.5],[4,62,2.1]]];
 let stopped=false,startTime=0,cursor=0,stage='',lastHit=-8,accepted=0,lastKey='',lastMotion=0,lastUpdate=-1;
 const modes={
  chalk:[.68,.72,.08,0,5100,.24],walk:[.72,.77,.24,.04,7630,.34],
  flight:[.82,.86,.83,.04,9250,.42],cross:[.85,.94,1.05,.18,9400,.43],
  read:[.45,.37,.16,0,3880,.24],water:[.63,.48,.27,.68,7250,.4],
  question:[.48,.42,.26,.035,4380,.28],end:[.64,.7,.50,0,6200,.43],
  sleep:[0,0,0,0,3100,.19]
 };
 function setStage(name,time=ctx.currentTime){
   if(stopped||!modes[name]||stage===name)return;
   stage=name;
   let a=modes[name];
   const at=Math.max(ctx.currentTime,time);
   [lane.ground.gain,lane.hand.gain,lane.sky.gain,lane.water.gain,tone.frequency,air.gain].forEach((p,j)=>{
     p.setTargetAtTime(a[j],at,name==='sleep'?.042:name==='read'?.235:.53)
   });
   lane.reply.gain.setTargetAtTime(name==='sleep'?0:1,at,.055)
 }
 function step(tick,at){
   const m=Math.floor(tick/8)%32,k=tick%8,[bass,h1,h2,h3,h4]=harmony[m],f=.91+.085*Math.cos(m*.87),rare=m%8===7;
   if(k===0){
     strike('ground',bass,at,3.45,.216*f,-.11);
     strike('sky',h1-12,at+.038,bar*1.36,.136,-.28,'air');
     strike('sky',h3,at+.09,bar*1.35,.086,.31,'air');
   }
   if(k===2||k===5&&!rare)strike('ground',k===2?h1:h2,at+(k===2?.017:.009),2.2,.144*f,k===2?-.19:.13);
   if(k===4&&m%3!==2)strike('ground',bass+12,at,2.09,.104,-.14);
   if(k===7&&m%4===1)strike('ground',h1,at+.009,1.15,.085,-.12);
   for(const [i,n,len] of lines[m])if(k===i)strike('hand',n,at+(k%2?.014:.004),len,.207*f*(k===0?1:.86),.095+(n-64)*.008);
   if(k===1&&m%2===1)strike('water',h4,at+.02,1.1,.102,.28,'wood');
   if(k===4&&m%3===0)strike('water',h2+12,at+.047,1.05,.093,-.25,'wood');
   if(k===6&&m%4===1)strike('water',h3,at+.004,1.42,.117,.22,'wood');
 }
 function cue(key,now=ctx.currentTime){
   if(stopped||stage==='sleep'||now-lastHit<(key===lastKey?.42:.17))return false;
   const index=Math.floor(Math.max(0,now-startTime)/bar)%32;
   const [bass,a,b,d,e]=harmony[index];
   const g=b+12,light=Math.min(82,e),warm=Math.min(74,d),right=Math.min(81,a+12);
   const cell=beat/2,nxt=Math.max(.11,cell-(Math.max(0,now-startTime)%cell));
   const scores={
    chalk:[[0,66,.151,'wood'],[cell,69,.105,'felt']],
    gate:[[0,right,.17,'wood'],[nxt,light,.111,'felt']],
    book:[[0,light,.158,'wood'],[nxt,right,.125,'felt']],
    fly:[[0,a,.108,'felt'],[nxt,warm,.122,'felt'],[nxt+cell,light,.087,'wood']],
    bars267a:[[0,a,.124,'wood'],[.245,right,.092,'wood'],[.425,light,.14,'wood'],[.734,warm,.10,'wood']],
    bars267b:[[0,light,.123,'wood'],[.245,b,.094,'wood'],[.425,warm,.127,'wood'],[.734,a,.104,'wood']],
    page:[[0,right,.096,'wood']],zoom:[[0,light,.071,'wood']],
    field:[[0,warm,.139,'wood']],molecular:[[0,g,.126,'wood']],
    lesson:[[0,right,.144,'wood'],[nxt,light,.123,'felt']],
    class:[[0,b,.137,'felt'],[nxt,a+12,.104,'wood']],
    print:[[0,a,.163,'felt'],[nxt,warm,.141,'felt'],[nxt+cell,light,.116,'wood']],
    pick:[[0,right,.104,'wood']],seal:[[0,warm,.106,'wood'],[nxt,light,.081,'felt']]
   };
   const points=scores[key];if(!points)return false;
   accepted++;lastHit=now;lastKey=key;
   for(const [dt,n,v,kind] of points)strike('reply',n,now+dt+.006,kind==='wood'?1.33:2.12,v,.13,kind);
   return true
 }
 function schedule(to){
   if(stopped)return;
   const dt=beat/2,now=ctx.currentTime;
   cursor=Math.max(cursor,Math.ceil((now-startTime-.095)/dt));
   while(startTime+cursor*dt<=to){step(cursor,startTime+cursor*dt);cursor++}
 }
 function init(at,offset=0){startTime=at-offset;cursor=Math.ceil(offset/(beat/2));lastHit=-8}
 function stop(){
   if(stopped)return;stopped=true;
   const now=ctx.currentTime;master.gain.cancelScheduledValues(now);master.gain.setTargetAtTime(0,now,.013);
   for(const v of voices){try{v.stop(now+.08)}catch{}}
   setTimeout(()=>{master.disconnect();mix.disconnect();room.disconnect();samples.clear();voices.clear()},140)
 }
 function proof(){return {stage,cues:accepted,last:lastKey,voices:voices.size,prepared:samples.size}}
 return {cycle,init,setStage,cue,schedule,stop,proof}
}
const musicDir225=new URL(".",document.currentScript.src);
const pcmURL225=new URL("campus-music225-pcm227.bin?r=995468351d58",musicDir225).href;
const mp3URL225=new URL("campus-music225.mp3?r=2ddc19356a41",musicDir225).href;
let enabled=true;try{enabled=localStorage.getItem(KEY225)!=="off"}catch{}
let wanted=false,everRequested=false,started=0,gestureCount=0,fail="",ctx=null,amp=null,analyser=null,media=null,bURL="",ticket=0,pauseTimer=0,fadeTimer=0,lastHost=null;
let buffer=null,bufferPromise=null,node=null,nodeTime=0,nodeOffset=0,offset=0,backend="idle",pending=false,useNative=false,stopAt=0;
const save=()=>{try{localStorage.setItem(KEY225,enabled?"on":"off")}catch{}};
const icon='<path d="M3.5 8h3.1l4-3.6v13.2l-4-3.6H3.5z"/>';
const sound=icon+'<path d="M13.4 8.2a4.3 4.3 0 0 1 0 5.6m2.8-8.3a8.3 8.3 0 0 1 0 11"/>';
const muted='<path d="M3.5 8h3.1l4-3.6v13.2l-4-3.6H3.5z"/><path d="M3 3 19 19"/>';
const btn=document.createElement("button");btn.id="music225";btn.type="button";btn.setAttribute("aria-label","播放背景音乐");btn.title="播放背景音乐";btn.setAttribute("aria-pressed","false");
const visible=n=>!!(n?.isConnected&&!n.hidden&&n.getClientRects().length&&!n.closest("[hidden]"));
const get=id=>document.getElementById(id);
const duration=()=>backend==="adaptive"?90:buffer?.duration||(Number.isFinite(media?.duration)?media.duration:null);
const modulo=(t,n)=>n?((t%n)+n)%n:0;
const bufferPosition=(time=ctx?.currentTime||0)=>node?modulo(nodeOffset+Math.max(0,time-nodeTime),duration()):offset;
const active=()=>!!(enabled&&wanted&&(node&&ctx?.state==="running"||media&&!media.paused&&backend==="media"));
const paused=()=>!node&&(!media||media.paused);
function paint(){const playing=active();const busy=!!(pending&&enabled&&wanted);const state=String(playing||busy?1:0);if(btn.dataset.playing!==state){btn.dataset.playing=state;btn.innerHTML='<svg viewBox="0 0 22 22" aria-hidden="true">'+(state==="1"?sound:muted)+'</svg>';}let label=playing||busy?"静音背景音乐":wanted&&enabled?"恢复背景音乐":"播放背景音乐";btn.title=label;btn.setAttribute("aria-label",fail&&!playing?"播放背景音乐（轻点重试）":label);btn.setAttribute("aria-pressed",String(playing||busy));if(busy)btn.setAttribute("aria-busy","true");else btn.removeAttribute("aria-busy")}
function place(){initArrangement();
 const dialog=[...document.querySelectorAll("dialog[open]:not(#xgContact):not(#xgCoffee):not(#still279)")].reverse().find(visible);let host=null,loc="",anchor=null;
 if(dialog){if(dialog.id==="paper18"&&dialog.querySelector("header")){host=dialog.querySelector("header");loc="paper";anchor=host.querySelector("[data-n18=close]")}else{host=dialog;loc="dialog"}}
 else if(visible(get("northGallery238"))){host=get("northGallery238").querySelector("header");loc="gallery";anchor=host?.querySelector("[data-close]")}
 else if(visible(get("v15nb"))){const head=get("v15nb").querySelector(".nb-head"),close=head?.querySelector(".nb-close");if(head&&close){host=head.querySelector(".nb-music225-group");if(!host){host=document.createElement("span");host.className="nb-music225-group";close.before(host);host.append(close)}loc="notebook";anchor=close}}
 else if(visible(get("v14-epi"))){host=get("v14-epi").querySelector(".ep-top");loc="epilogue";anchor=host?.querySelector(".ep-exit")}
 else if(visible(get("board16"))){host=get("board16");loc="board"}
 else if(visible(get("flightGuide222"))){host=get("flightGuide222");loc="floating"}
 else if(visible(get("capture215-preview"))){host=get("capture215-preview");loc="floating"}
 else if(visible(get("archive15"))){host=get("archive15");loc="floating"}
 else if(visible(get("tools19"))){host=get("tools19");loc="tools";anchor=get("menu19")}
 if(!host){host=document.body;loc="floating"}
 if(btn.parentNode!==host||btn.dataset.location!==loc){btn.dataset.location=loc;host.insertBefore(btn,anchor||null);lastHost=host}
 else if(anchor&&btn.nextElementSibling!==anchor){host.insertBefore(btn,anchor)}
 // Only the music control is exempt after entering an active modal; underlying campus remains inert.
 if(btn.inert){btn.inert=false;delete btn.dataset.boardInert16;delete btn.dataset.flightGuideInert222}
 btn.disabled=!everRequested&&window.V13READY!==true;
}

const failedURLs225=new Set();
async function fetchAudio225(url){
 try{
  const r=await fetch(url,{cache:failedURLs225.has(url)?"reload":"default"});
  if(!r.ok)throw new Error("Audio HTTP "+r.status);
  const bytes=await r.arrayBuffer();failedURLs225.delete(url);return bytes;
 }catch(e){failedURLs225.add(url);const error=new Error("Audio fetch failed",{cause:e});error.audioFetch225=true;throw error}
}
function initGraphGesture(){
 if(ctx)return ctx;
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
 try{ctx=new AC();amp=ctx.createGain();amp.gain.value=0;analyser=ctx.createAnalyser();analyser.fftSize=1024;amp.connect(analyser);analyser.connect(ctx.destination);
  ctx.onstatechange=()=>{paint();};return ctx;
 }catch(e){ctx=null;amp=null;analyser=null;return null}
}
function requestResume(){if(ctx&&ctx.state!=="running")try{return Promise.resolve(ctx.resume())}catch(e){return Promise.reject(e)}return Promise.resolve()}
function loadBuffer(){
 if(buffer)return Promise.resolve(buffer);
 if(bufferPromise)return bufferPromise;
 bufferPromise=(async()=>{
  // Restore the complete user-uploaded 16-bit mono PCM, losslessly. A single
  // AudioBuffer is then looped by Web Audio; no media-element seek at the seam.
  try{if(typeof DecompressionStream!=="function")throw Error("no native deflate");
   const compressed=await fetchAudio225(pcmURL225),stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate"));
   const raw=await new Response(stream).arrayBuffer();if(raw.byteLength!==N227*2)throw Error("PCM length mismatch");
   const dv=new DataView(raw),b=ctx.createBuffer(1,N227,RATE227),ch=b.getChannelData(0);let acc=0;
   for(let i=0;i<N227;i++){acc=(acc+dv.getInt16(i*2,true))&65535;ch[i]=(acc>=32768?acc-65536:acc)/32768*LEVEL227}
   backend="pcm-buffer";buffer=b;return b;
  }catch(e){ // Older browsers can decode the same original MP3 on demand.
   const a=await fetchAudio225(mp3URL225);
   const b=await new Promise((ok,no)=>{try{const x=ctx.decodeAudioData(a,ok,no);if(x&&typeof x.then==="function")x.then(ok,no)}catch(err){no(err)}});
   if(!b||b.duration<89||b.duration>91)throw Error("Invalid audio buffer");
   backend="mp3-buffer";buffer=b;return b;
  }
 })().catch(e=>{bufferPromise=null;throw e});
 return bufferPromise;
}
function makeNative(){
 if(media)return true;
 try{bURL=mp3URL225;media=new Audio();media.id="campusMusic225";media.hidden=true;media.loop=true;media.preload="metadata";media.src=bURL;document.body.append(media);media.addEventListener("playing",paint);media.addEventListener("pause",paint);media.addEventListener("error",()=>{wanted=false;pending=false;fail="音乐暂不可播放";paint()});return true}
 catch(e){fail="音乐暂不可播放";wanted=false;pending=false;paint();return false}
}
function ramp(target,seconds){
 clearInterval(fadeTimer);
 if(backend!=="media"&&ctx&&amp){try{const t=ctx.currentTime,g=amp.gain;g.cancelAndHoldAtTime?g.cancelAndHoldAtTime(t):g.cancelScheduledValues(t);g.linearRampToValueAtTime(target,t+seconds);return}catch{}}
 if(!media)return;try{const from=Number(media.volume),start=performance.now();fadeTimer=setInterval(()=>{const z=Math.min(1,(performance.now()-start)/(seconds*1000));try{media.volume=from+(target-from)*z}catch{}if(z>=1)clearInterval(fadeTimer)},25)}catch{}
}
function failPlay(id){if(id!==ticket)return;pending=false;wanted=false;fail="轻点播放背景音乐";paint()}
function playNativeGesture(id){
 backend="media";pending=false;if(!makeNative())return;
 try{if(media.error){const retry=new URL(mp3URL225);retry.searchParams.set('retry',String(id));media.src=retry.href;media.load()}media.volume=0;if(offset&&media.readyState>=1)media.currentTime=offset;const p=media.play();started++;ramp(VOL225,.65);paint();Promise.resolve(p).catch(()=>failPlay(id))}catch(e){failPlay(id)}
}
function startSource(id){
 if(id!==ticket||!wanted||!enabled||!buffer||ctx.state!=="running")return;
 if(node){ramp(VOL225,.55);pending=false;paint();return}
 const n=ctx.createBufferSource();n.buffer=buffer;n.loop=true;n.loopStart=0;n.loopEnd=buffer.duration;n.connect(amp);node=n;nodeTime=ctx.currentTime;nodeOffset=modulo(offset,buffer.duration);n.onended=()=>{if(node!==n)return;offset=bufferPosition();node=null;if(wanted){wanted=false;fail="轻点播放背景音乐"}paint()};
 try{n.start(0,nodeOffset);started++;pending=false;ramp(VOL225,.65);paint()}catch(e){node=null;pending=false;failPlay(id)}
}
// Follow the live visit. Scene changes fade between parts; ordinary UI is silent.
const mixKey='xjnu.xiangguang/arrangement/v1';
let scoreMode='live',engine=null,audioTimer=0,warmCue='',pastStage='',sceneAt=0,lastFlyTime=-8;
try{if(localStorage.getItem(mixKey)==='piano')scoreMode='piano'}catch{}
const canPlayLive=!!(window.AudioContext||window.webkitAudioContext);
if(!canPlayLive)scoreMode='piano';
const soundChoices=()=>[...document.querySelectorAll('#xgScoreChoice [data-score]')];
function markArrangement(){
 for(const b of soundChoices()){
   b.disabled=!canPlayLive&&b.dataset.score==='live';
   b.setAttribute('aria-pressed',String(scoreMode===b.dataset.score))
 }
 const caption=get('xgScoreCaption');
 if(caption)caption.textContent=scoreMode==='live'?'《下一笔》会随落笔、飞行和翻阅手记变化。':'《校园漫游》以舒缓的钢琴声伴你走过两座校园。'
}
function soundState(){
 if(document.hidden)return 'sleep';
 if(window.boardHold16){
   const board=get('board16');
   if(get('xgContact')?.open||board?.querySelector('.xgDock details[open]'))return 'read';
   return board?.dataset.mode==='start'?'chalk':'end'
 }
 try{return window.campusScoreScene?.()||'walk'}catch{return 'walk'}
}
function musicClock(){
 if(!engine||!ctx||backend!=='adaptive'||!enabled||!wanted||ctx.state!=='running')return;
 const now=ctx.currentTime;
 if(now-sceneAt>.094||!pastStage){
   sceneAt=now;
   const next=soundState();
   if(pastStage!==next){
     engine.setStage(next,now);
     if((next==='cross'||next==='flight'&&pastStage==='walk')&&now-lastFlyTime>6.3){
       engine.cue('fly',now);lastFlyTime=now;
     }
     pastStage=next;
   }
 }
 engine.schedule(now+.38)
}
function startLive(id){
 if(id!==ticket||!wanted||!enabled||!ctx||ctx.state!=='running')return;
 if(node&&backend==='adaptive'){pending=false;ramp(.72,.26);musicClock();paint();return}
 let session=null;
 try{
   session=makeCampusEnsemble(ctx,amp);const at=ctx.currentTime+.032;
   engine=session;backend='adaptive';pastStage='';nodeTime=at;nodeOffset=modulo(offset,session.cycle);
   session.init(at,nodeOffset);
   node={loop:true,stop(){clearInterval(audioTimer);session.stop();if(engine===session)engine=null},disconnect(){}};
   musicClock();if(warmCue){session.cue(warmCue,at+.015);warmCue=''}
   clearInterval(audioTimer);audioTimer=setInterval(musicClock,82);
   started++;pending=false;ramp(.72,.108);paint()
 }catch{
   clearInterval(audioTimer);session?.stop();engine=null;node=null;
   scoreMode='piano';markArrangement();loadOriginal(id)
 }
}
function scoreCue(key){
 if(scoreMode!=='live'||!enabled||!wanted||document.hidden)return;
 if(!engine){if(pending)warmCue=key;return}
 if(ctx?.state!=='running')return;
 try{engine.cue(key)}catch{}
}
window.xgScoreCue=scoreCue;
window.xgScoreState=()=>({mode:scoreMode,playing:active(),...(engine?.proof()||{})});
window.xgScoreStroke=ev=>{
 if(!ev?.isTrusted||!enabled||window.V13READY!==true||scoreMode!=='live')return;
 if(!everRequested)playGesture();
 scoreCue('chalk')
};
window.xgStampSound=id=>{
 if(id==='journey:chalk')return;
 const cues={'kl_gate2008:qigong2002':'gate','wq_library_archive:zhaorengui2024':'book','wq_science_a:fieldnote:field':'field','wq_science_a:fieldnote:molecular':'molecular','wq_science_a:lesson':'lesson','far_classroom:handoff':'class'};
 scoreCue(cues[id]||'seal')
};
window.addEventListener('visibilitychange',()=>{
 if(!engine)return;
 if(document.hidden){engine.setStage('sleep');pastStage='sleep'}
 else{pastStage='';musicClock()}
});
document.addEventListener('click',e=>{
 if(!e.isTrusted)return;
 const b=e.target.closest?.('#xgScoreChoice [data-score]');
 if(!b||b.disabled||window.V13READY!==true)return;
 e.stopPropagation();
 if(b.dataset.score===scoreMode){if(enabled&&!wanted)playGesture();return}
 const alive=enabled;
 ++ticket;clearTimeout(pauseTimer);clearInterval(fadeTimer);warmCue='';
 if(node)stopBuffer(ctx.currentTime);
 if(media){media.pause();try{media.volume=0}catch{}}
 backend='idle';pending=wanted=false;offset=0;fail='';useNative=false;
 scoreMode=b.dataset.score;
 try{localStorage.setItem(mixKey,scoreMode)}catch{}
 markArrangement();paint();
 if(alive)playGesture()
},true);
document.addEventListener('click',e=>{
 if(!e.isTrusted)return;
 const t=e.target;
 if(t.closest?.('#lib18 .l18-dot,.l235-slip,.l18-books button,#history23 .next,.dbPage button,.l18-paper [data-action=prev],#northGallery238 [data-key],#v14-epi .rh237-grid button'))scoreCue('page')
},true);
let musicSetupDone=false;
function initArrangement(){
 if(musicSetupDone||!get('xgScoreChoice'))return;
 musicSetupDone=true;markArrangement();
}
function playGesture(){
 if(window.V13READY!==true)return;
 gestureCount++;everRequested=true;if(!enabled)return;clearTimeout(pauseTimer);const id=++ticket;wanted=true;pending=true;fail="";paint();
 if(useNative||!initGraphGesture()){if(scoreMode==='live'){scoreMode='piano';markArrangement()}useNative=true;playNativeGesture(id);return}
 if(scoreMode==='live'){
   requestResume().then(()=>{if(id!==ticket)return;if(ctx.state==='running')startLive(id);else failPlay(id)}).catch(()=>failPlay(id));
   return
 }
 loadOriginal(id)
}
function loadOriginal(id){
 // Resume in the trusted click. Decoding is one-time and may complete
 // asynchronously; the ticket prevents a delayed start after manual mute.
 const running=requestResume();
 Promise.all([running,loadBuffer()]).then(()=>{
  if(id!==ticket||!wanted||!enabled)return;
  if(ctx.state==="running"){startSource(id)}
  else{pending=false;fail="轻点恢复背景音乐";paint()}
 }).catch(e=>{if(id!==ticket)return;useNative=!e?.audioFetch225;failPlay(id)});
}
function stopBuffer(time){if(node){offset=bufferPosition(time);const n=node;node=null;try{n.onended=null;n.stop();n.disconnect()}catch{}}}
function mute(pref=true){warmCue="";
 if(pref){enabled=false;save()}wanted=false;pending=false;fail="";const id=++ticket;clearTimeout(pauseTimer);
 stopAt=ctx?ctx.currentTime+.34:0;ramp(0,.32);paint();pauseTimer=setTimeout(()=>{if(id!==ticket||wanted)return;
  if(node)stopBuffer(Math.min(ctx.currentTime,stopAt));
  if(media){offset=media.currentTime||0;media.pause();try{media.volume=0}catch{}}
  paint();
 },360)
}
btn.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();if(!e.isTrusted||window.V13READY!==true)return;if(active()||pending&&wanted&&enabled){mute(true)}else{enabled=true;save();playGesture()}});
document.addEventListener("click",e=>{
 if(!e.isTrusted||!enabled||!e.target?.closest||window.V13READY!==true)return;
 const start=e.target.closest('#board16 [data-action="start"],#xgRelay,#pickFree,#pickGuide');
 if(!everRequested&&start){playGesture();if(start.matches('#xgRelay,[data-action=start]'))scoreCue('chalk');return}
 // If a device interrupted its audio session while music was still wanted,
 // the next trusted non-music interaction can resume that same source only.
 if(wanted&&node&&ctx&&ctx.state!=="running"&&!e.target.closest("#music225"))requestResume().catch(()=>{});
},true);
window.addEventListener("pagehide",()=>{if(node){stopBuffer(ctx.currentTime)}if(media){offset=media.currentTime||0;media.pause()}wanted=false;pending=false;++ticket;paint()});
window.addEventListener("pageshow",paint);
paint();place();setInterval(place,130);
window.music225Proof=()=>({enabled,wanted,playing:active(),everRequested,started,userGestures:gestureCount,currentTime:backend==="media"?(media?.currentTime||offset):bufferPosition(),duration:duration(),loop:!!(node?.loop||media?.loop),paused:paused(),context:ctx?.state||null,gain:backend==="media"?media?.volume??null:amp?.gain?.value??null,signal:(()=>{if(!analyser||backend==="media")return null;try{let p=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(p);return Math.sqrt(p.reduce((a,x)=>a+x*x,0)/p.length)}catch{return null}})(),location:btn.dataset.location||null,host:lastHost?.id||lastHost?.className||null,error:fail,backend,ready:!!buffer||!!engine,pending,stored:(()=>{try{return localStorage.getItem(KEY225)}catch{return null}})()});
window.music227Proof=window.music225Proof;
})();