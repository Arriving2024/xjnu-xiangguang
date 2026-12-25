(function(){
"use strict";
const KEY225="xjnu.xiangguang/music/v22.5",VOL225=.65,LEVEL227=10**(6/20),RATE227=24000,N227=2160000;
// Keep audio controls and the original PCM/MP3 bytes separate. Only a
// trusted play/entry gesture, after the core is ready, can start large transfers.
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
const duration=()=>buffer?.duration||(Number.isFinite(media?.duration)?media.duration:null);
const modulo=(t,n)=>n?((t%n)+n)%n:0;
const bufferPosition=(time=ctx?.currentTime||0)=>node?modulo(nodeOffset+Math.max(0,time-nodeTime),duration()):offset;
const active=()=>!!(enabled&&wanted&&(node&&ctx?.state==="running"||media&&!media.paused&&backend==="media"));
const paused=()=>!node&&(!media||media.paused);
function paint(){const playing=active();const busy=!!(pending&&enabled&&wanted);const state=String(playing||busy?1:0);if(btn.dataset.playing!==state){btn.dataset.playing=state;btn.innerHTML='<svg viewBox="0 0 22 22" aria-hidden="true">'+(state==="1"?sound:muted)+'</svg>';}let label=playing||busy?"静音背景音乐":wanted&&enabled?"恢复背景音乐":"播放背景音乐";btn.title=label;btn.setAttribute("aria-label",fail&&!playing?"播放背景音乐（轻点重试）":label);btn.setAttribute("aria-pressed",String(playing||busy));if(busy)btn.setAttribute("aria-busy","true");else btn.removeAttribute("aria-busy")}
function place(){
 const dialog=[...document.querySelectorAll("dialog[open]")].reverse().find(visible);let host=null,loc="",anchor=null;
 if(dialog){if(dialog.id==="paper18"&&dialog.querySelector("header")){host=dialog.querySelector("header");loc="paper";anchor=host.querySelector("[data-n18=close]")}else{host=dialog;loc="dialog"}}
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
function playGesture(){
 if(window.V13READY!==true)return;
 gestureCount++;everRequested=true;if(!enabled)return;clearTimeout(pauseTimer);const id=++ticket;wanted=true;pending=true;fail="";paint();
 if(useNative||!initGraphGesture()){useNative=true;playNativeGesture(id);return}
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
function mute(pref=true){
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
 const start=e.target.closest('#board16 [data-action="start"],#pickFree,#pickGuide');
 if(!everRequested&&start){playGesture();return}
 // If a device interrupted its audio session while music was still wanted,
 // the next trusted non-music interaction can resume that same source only.
 if(wanted&&node&&ctx&&ctx.state!=="running"&&!e.target.closest("#music225"))requestResume().catch(()=>{});
},true);
window.addEventListener("pagehide",()=>{if(node){stopBuffer(ctx.currentTime)}if(media){offset=media.currentTime||0;media.pause()}wanted=false;pending=false;++ticket;paint()});
window.addEventListener("pageshow",paint);
paint();place();setInterval(place,130);
window.music225Proof=()=>({enabled,wanted,playing:active(),everRequested,started,userGestures:gestureCount,currentTime:backend==="media"?(media?.currentTime||offset):bufferPosition(),duration:duration(),loop:!!(node?.loop||media?.loop),paused:paused(),context:ctx?.state||null,gain:backend==="media"?media?.volume??null:amp?.gain?.value??null,signal:(()=>{if(!analyser||backend==="media")return null;try{let p=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(p);return Math.sqrt(p.reduce((a,x)=>a+x*x,0)/p.length)}catch{return null}})(),location:btn.dataset.location||null,host:lastHost?.id||lastHost?.className||null,error:fail,backend,ready:!!buffer,pending,stored:(()=>{try{return localStorage.getItem(KEY225)}catch{return null}})()});
window.music227Proof=window.music225Proof;
})();