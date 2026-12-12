import * as Race from "./racing";
import * as TP from "./tapestry";
import {mountVillage,visitors} from "./village";
import {album,bossResult,guardians,RibbonRun,welcomeBoss} from "./album";
import {BOSSES,BOSS_STORIES} from "../../levels/bosses";
import {wonderHandle,counterweight} from "../../sim/world/wonders";
import {teamMoves} from "../../sim/actor/team";
import {beginWeave,freshSeed,validSeed,task,goalMet,settle,weavePage,legPage,total,type WeaveRun} from "./weave";
import {legSeed,endlessCourse} from "../../levels/endless";
import {cover,homePage,symbol} from "./home";
import {mapPage} from "./map";
import {Flourish} from "./flourish";
import { Director } from "./director";
import {MatchLog} from "./log";
import {Duo,enabled as roomsEnabled,lobby} from "./room";
import {appearance,mountWardrobe,reward} from "./wardrobe";
import {challengePage,reserve} from "./challenge";
import {daily,variant,type Modifier} from "./runs";
import {circlePage,neighbors,patternBook,sampler} from "./circle";
import {duet} from "../../sim/world/duets";
import {recall,remember} from "./memories";
import { PartnerGestures } from "./gestures";
import { Journey } from "./journey";
import { StitchSim, type RunStats } from "../../sim/sim";
import { AgentBrain } from "../../sim/agent/brain";
import { buildPlatformGraph } from "../../sim/agent/navgraph";
import { buildWorldView } from "../../sim/agent/worldview";
import { bodyCenter } from "../../sim/actor/knitbit";
import { emptyInput, type InputState } from "../../sim/input";
import { COURSES, PLAYGROUND, MENDING_ROOM, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../../levels/yarnbound";
import { encounterCue } from "./feedback";
import { TUG_TICKS } from "../../sim/world/encounter";
import { DeviceCheck } from "./device";
import { AdventureRenderer } from "./render";
import { AdventureInput, onHandle as atHandle, autoTarget, approachingRing } from "./input";
import { StitchAudio } from "../audio/audio";
import { packById } from "../../packs";
import type { SimEvent } from "../../sim/core/events";
import type { AgentMode } from "../../sim/agent/worldview";
import { AdventureSettings } from "./settings";
import { keyLabel, PAD_NAMES, type Comfort } from "./comfort";
import { parseResume, type ResumeRun } from "./resume";
import { AdventureHaptics, eventCue, yarnStatus } from "./feedback";

import { BADGES, validBadge, type BadgeId } from "../../sim/equipment";

export type AdventureReport={course:string;stats:RunStats;score:number;tick:number;challenge:boolean;result:"complete"|"failed";resumed?:boolean;badge?:BadgeId};
import { parseProgress, reconcile, mergeRun, ROUTE_REVISION, type Preferences, type Progress, type TracePoint } from "./progress";
export { parseProgress } from "./progress";
const STORAGE="stitch:yarnbound:v2";
const SUSPEND=STORAGE+":suspend";
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const time=(n:number)=>`${Math.floor(n/60000)}:${String(Math.floor(n/1000)%60).padStart(2,"0")}`;
const icon=(name:string)=>{
  const paths:Record<string,string>={pause:'<path d="M8 5v14M16 5v14"/>',sound:'<path d="M4 9h4l5-4v14l-5-4H4zM17 8q5 4 0 8"/>',mute:'<path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6m0-6-5 6"/>',expand:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',jump:'<path d="m5 11 7-7 7 7M12 5v15"/>',yarn:'<circle cx="15" cy="7" r="4"/><path d="M12 10q-11 0-8 7t13 1"/>',tow:'<path d="M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4"/>',down:'<path d="m7 9 5 5 5-5"/>',button:'<circle cx="12" cy="12" r="9"/><circle cx="9" cy="9" r=".5"/><circle cx="15" cy="9" r=".5"/><circle cx="9" cy="15" r=".5"/><circle cx="15" cy="15" r=".5"/>',spool:'<path d="M6 5h12v14H6zM3 3h18v3H3zm0 15h18v3H3zM7 9l10-2M7 13l10-2M7 17l10-2"/>'};
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]??paths.yarn}</svg>`;
};

/** The same game instance is mounted by both the arcade and the phone preview. */
export function mountAdventure(root:HTMLElement,opts:{cabinet?:{matchId:string;ready:()=>void;event:(type:string,data:unknown)=>void;exit:()=>void};assetBase?:string;seed?:string;coop?:boolean;onReport?:(r:AdventureReport)=>void;onClassic?:()=>void}={}){
  const log=new MatchLog(opts.cabinet?.event);
  root.className="yb-root";root.tabIndex=-1;
  let storageAvailable=true,progress:Progress;
  let savedText:string|null=null;
  try{savedText=localStorage.getItem(STORAGE);progress=parseProgress(savedText);}catch{storageAvailable=false;progress=parseProgress(null);}
  if(!opts.cabinet&&opts.coop!==undefined)progress.preferences.coop=opts.coop;
  if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)progress.preferences.reduced=true;
  let suspended:ResumeRun|null=null;
  try{suspended=parseResume(localStorage.getItem(SUSPEND));}catch{/* Device storage may be unavailable. */}
  let runActive=false,resumedRun=false,runSeed=opts.seed??"yarnbound-2026",runCoop=progress.preferences.coop;
  let captionUntil=0,captionPriority=0;
  let index=0,state:"menu"|"playing"|"pause"|"map"|"result"="menu",lastState="menu";
  let bonusReady=false;
  let weave:WeaveRun=beginWeave("YARN");
  let nextStretch:WeaveRun|null=null;
  let settled:{score:number;bestChain:number;stars:number}|null=null;
  let ribbons=new RibbonRun();
  let racer:Race.Pace|undefined;
  let expedition:TP.Run|undefined;
  let spec:ReturnType<typeof TP.prepare>|undefined;
  let expeditionScore=0;
  let rush:number|null=null;
  const raceInvite=Race.readInvite(location.hash);
  type RunKind="tapestry"|"endless"|"daily"|"remix"|"trial";
  let special:RunKind|null=null,first=false,day="",extra:Modifier|undefined;
  let courseVariant:typeof COURSES[number]|null=null;
  const currentCourse=()=>courseVariant??(index<=-2?BOSSES[-index-2]:index===-1?PLAYGROUND:COURSES[index]);
  let sim:StitchSim,brain:AgentBrain,agentInput:InputState=emptyInput(1);
  let trail:TracePoint[]=[],retries=0,frame=0,last=0,acc=0,disposed=false,hudTick=-1,toastUntil=0,toastText="",toastPriority=0,lastSign=-1;
  let lastCheckpoint=-1,resultShown=false,mode:AgentMode="follow",lastReport:AdventureReport|null=null;
  root.innerHTML=`<header class="yb-top"><a class="yb-wordmark" href="#" aria-label="Stitch and Circuit title screen"><span class="yb-brandmark">${icon("yarn")}</span><span>stitch <i>&</i> circuit<small>YARNBOUND</small></span></a><div class="yb-top-actions"><span class="yb-course-label">A CUTSTONE ADVENTURE</span><button data-ui="sound" class="yb-icon-btn" aria-label="Toggle sound">${icon("sound")}</button><button data-ui="fullscreen" class="yb-icon-btn" aria-label="Enter fullscreen">${icon("expand")}</button><button data-ui="home-options" class="yb-icon-btn yb-home-options" aria-label="Play options">${symbol("options")}</button><button data-ui="pause" class="yb-icon-btn yb-pause" aria-label="Pause game">${icon("pause")}</button></div></header>
    <main class="yb-arena"><canvas class="yb-canvas" aria-label="Stitch and Circuit platforming world"></canvas>
    <div class="yb-hud"><div class="yb-counter">${icon("button")}<b data-hud="buttons">0</b><span class="yb-counter-divider"></span><span class="yb-spools" data-hud="spools"></span></div><div class="yb-clock"><b data-hud="time">0:00</b><span data-hud="retry">0 re-stitches</span></div></div>
    <div class="yb-course-ribbon"><span data-hud="number">01</span><b data-hud="name">Buttonwood Meadow</b></div>
    <div class="yb-toast" role="status" aria-live="polite"></div>
    <div class="yb-caption" role="status" aria-live="polite" hidden></div>
    <div class="yb-state-cue" data-hud="state" hidden></div>
    <div class="yb-encounter" data-hud="encounter" hidden><b data-hud="knots"></b><span data-hud="encounter-instruction" role="status" aria-live="polite"></span><progress data-hud="tug" max="42" value="0" aria-label="Shell loosening"></progress></div>
    <div class="yb-flourish" hidden></div><div class="yb-overlay"></div>
    <div class="yb-progress-track" aria-hidden="true"><div></div></div></main>
    <footer class="yb-controls"><div class="yb-control-note"><span class="yb-companion"><span class="yb-companion-light"></span><b>Circuit</b><span data-hud="mode">Following</span></span><span class="yb-yarn-hint" data-hud="yarn">Tap Circuit to wait</span></div>
    <div class="yb-control-row"><div class="yb-dpad"><button data-action="left" aria-label="Move left">${icon("left")}</button><button data-action="right" aria-label="Move right">${icon("right")}</button></div><div class="yb-key-hint"><span>Move <kbd>←</kbd> <kbd>→</kbd> &nbsp; Jump <kbd>Space</kbd></span><span>Yarn <kbd>X</kbd></span></div><div class="yb-actions"><button class="yb-yarn" data-action="yarn" aria-label="Tap to attach yarn or release; hold to pull up">${icon("yarn")}<span>YARN</span></button><button class="yb-jump" data-action="jump" aria-label="Jump; hold for a higher jump">${icon("jump")}<span>JUMP</span></button></div></div></footer>`;
  const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
  const overlay=$(".yb-overlay"),toast=$(".yb-toast");
  const renderer=new AdventureRenderer($<HTMLCanvasElement>("canvas"),opts.assetBase??"/stitch-yarnbound/");
  let lights:Awaited<ReturnType<typeof import("./starlight").starlight>>|undefined;
  let lightingRequested=false;
  function loadLighting(){
    if(lightingRequested||progress.preferences.reduced||progress.preferences.lowPower||!window.WebGL2RenderingContext)return;
    lightingRequested=true;
    import("./starlight").then(m=>m.starlight(renderer)).then(pass=>{
      if(disposed)pass.dispose();else lights=pass;
    }).catch(()=>{/* Canvas retains all gameplay cues on low-tier devices. */});
  }
  let director=new Director();
  const audio=new StitchAudio();audio.setMuted(!progress.preferences.sound);
  const haptics=new AdventureHaptics();
  let room:Duo|null=null;
  const input=new AdventureInput(root,()=>{if(state==="playing")showPause();else if(state==="pause")resume();},()=>{void audio.resume();});
  input.contextual=true;
  const gestures=new PartnerGestures($<HTMLCanvasElement>("canvas"),renderer,(target,recall)=>{
    if(state!=="playing"||runCoop)return;
    mode=recall||target||mode==="hold"?"follow":"hold";
    sim.setSliders({...sim.getSliders(),agentMode:mode});
    brain.sendTo(target);
    handleEvents([{type:"modeChanged",mode:target?"lead":mode}]);
    announce(target?"Circuit · On my way!":mode==="hold"?"Circuit · I’ll wait here.":"Circuit · Right behind you!",1.6,2);
    updateHud();
  });
  const device=new DeviceCheck();input.onInput=time=>device.input(time);
  function refresh(){
    try{
      const text=localStorage.getItem(STORAGE);
      if(text&&text!==savedText){
        reconcile(progress,parseProgress(text),parseProgress(savedText));
        savedText=text;
      }
    }catch{storageAvailable=false;}
  }
  function save(){
    try{
      refresh();
      const text=JSON.stringify(progress);
      if(text!==savedText)localStorage.setItem(STORAGE,text);
      savedText=text;
    }catch{storageAvailable=false;}
  }
  function saveSuspend(){
    if(runActive)save();
    if(opts.cabinet||room||special||!runActive||!sim||index<0)return;
    const checkpoint=sim.checkpointSave();if(!checkpoint)return;
    suspended={revision:ROUTE_REVISION,course:index,seed:runSeed,coop:runCoop,challenge:!sim.cfg.checkpointRetries,badge:sim.cfg.badge??"none",checkpoint};
    try{localStorage.setItem(SUSPEND,JSON.stringify(suspended));}catch{storageAvailable=false;}
  }
  function clearSuspend(){suspended=null;try{localStorage.removeItem(SUSPEND);}catch{/* no-op */}}
  const announce=(message:string,seconds=4,priority=1)=>{if(performance.now()<toastUntil&&priority<toastPriority)return;toastPriority=priority;if(toastText!==message){toastText=message;toast.textContent=message;}toastUntil=performance.now()+seconds*1000;toast.classList.add("visible");};
  const updateSound=()=>{audio.setMuted(!progress.preferences.sound);audio.setVolumes(progress.preferences.comfort.effectsVolume,progress.preferences.comfort.ambienceVolume);$("[data-ui=sound]").innerHTML=icon(progress.preferences.sound?"sound":"mute");$("[data-ui=sound]").setAttribute("aria-label",progress.preferences.sound?"Mute sound":"Enable sound");};
  const settings=new AdventureSettings(root,input,progress.preferences,()=>{applyPreferences();save();},()=>showOptions());
  function applyPreferences(){
    const p=progress.preferences,c=p.comfort;
    renderer.lowPower=p.lowPower;
    loadLighting();
    input.toggleYarn=p.toggleYarn;root.classList.toggle("large-text",p.largeText);input.togglePull=p.togglePull;input.bindings=c.bindings;input.clear();renderer.comfort=c;renderer.authoring=new URLSearchParams(window.location.search).get("author")==="1";
    root.classList.toggle("left-handed",p.leftHanded);root.classList.toggle("hide-timer",!p.timer);
    root.classList.toggle("high-contrast",c.highContrast);root.classList.toggle("calmer-effects",p.reduced||!c.flashes);
    if(!c.captions)$(".yb-caption").hidden=true;
    if(!c.haptics)haptics.stop();
    const k=c.bindings[0].keys;
    $(".yb-key-hint").innerHTML=`<span>Move <kbd>${keyLabel(k.left)}</kbd> <kbd>${keyLabel(k.right)}</kbd> &nbsp; Jump <kbd>${keyLabel(k.jump)}</kbd></span><span>Yarn <kbd>${keyLabel(k.yarn)}</kbd></span>`;
    updateSound();settings.applyTouch();
    if(sim)sim.setSliders({...sim.getSliders(),reduceFlashing:p.reduced||!c.flashes});
  }
  let residents=visitors(progress);
  let journey=new Journey();
  let flourish=new Flourish();
  const tally=$(".yb-flourish");
  let drawCover:ReturnType<typeof cover>|null=null;
  const patterns=()=>patternBook(progress).filter(b=>b.unlocked).length;
  function bank(){
    for(const [id,r] of Object.entries(progress.courses)){
      reward(progress.wardrobe,id,10);
      if(r.skyThread)reward(progress.wardrobe,id+"-sky",5);
    }
    for(const n of neighbors(progress))if(n.done)reward(progress.wardrobe,n.name,3);
  }
  bank();
  const reset=(n:number)=>{
    residents=visitors(progress);
    renderer.village=progress;
    renderer.outfit=appearance(progress.wardrobe);
    director=new Director();audio.phrase="build";
    bonusReady=false;journey=new Journey();flourish=new Flourish();tally.hidden=true;index=n;toastUntil=0;toastPriority=0;retries=0;lastSign=-1;lastCheckpoint=-1;resultShown=false;lastReport=null;mode=progress.preferences.waitAtStart&&!runCoop?"hold":"follow";
    const course=currentCourse();
    ribbons=new RibbonRun();
    const config=special==="tapestry"?spec:undefined;
    sim=new StitchSim({aiPartner:!runCoop,level:course.level,movement:config?.movement??ADVENTURE_MOVEMENT,sliders:{...(config?.sliders??ADVENTURE_SLIDERS),agentMode:mode,reduceFlashing:progress.preferences.reduced},seed:runSeed,bodies:["stitch","circuit"],startThreads:special?1:5,singleLife:special==="endless"||special==="tapestry",badge:special||room||opts.cabinet||n<=-2?"none":progress.preferences.badge,checkpointRetries:!!opts.cabinet||!!room||!special&&(index<0||!progress.preferences.challenge)});
    brain=new AgentBrain({id:"circuit",seed:runSeed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
    agentInput=emptyInput(1);input.clear();input.togglePull=progress.preferences.togglePull;acc=0;renderer.reset(sim);trail=[[0,sim.bodies.stitch.pos.x,sim.bodies.stitch.pos.y]];root.dataset.theme=course.theme;
    $("[data-hud=name]").textContent=course.level.name;$("[data-hud=number]").textContent=course.number;
    $(".yb-course-label").textContent=`${course.number} / ${course.level.name}`;
    updateHud();
  };
  const syncState=()=>{
    gestures.update(sim,state==="playing"&&!runCoop);settings.close();
    audio.music(state==="playing"?currentCourse().theme:null);
    device.pause();
    drawCover=null;
    root.dataset.screen=state;
    root.classList.toggle("is-playing",state==="playing");
    root.classList.toggle("is-menu",state==="menu"||state==="map");
    overlay.scrollTop=0;overlay.hidden=state==="playing";if(overlay.hidden)overlay.replaceChildren();input.enabled=state==="playing";input.clear();acc=0;
    $("[data-hud=encounter]").hidden=state!=="playing"||!sim.snapshot().encounter;
    root.classList.toggle("left-handed",progress.preferences.leftHanded);root.classList.toggle("hide-timer",!progress.preferences.timer);
    audio.setTension(0);haptics.stop();if(state!=="playing"){toast.classList.remove("visible");$(".yb-caption").hidden=true;$("[data-hud=state]").hidden=true;}
    requestAnimationFrame(()=>{renderer.resize();settings.applyTouch();});
    if(state==="playing")root.focus({preventScroll:true});
    else requestAnimationFrame(()=>{
      if(root.matches(":focus-within")&&root.matches(":has(:focus-visible)"))
        overlay.querySelector<HTMLElement>("button")?.focus({preventScroll:true});
    });
  };
  function showTitle(){
    log.end("title");renderer.localSeat="stitch";saveSuspend();runActive=false;
    rush=null;special=null;courseVariant=null;state="menu";refresh();reset(0);syncState();
    const next=COURSES.find(c=>!progress.courses[c.level.id]);
    const label=Object.keys(progress.courses).length&&next?next.level.name:"";
    overlay.innerHTML=homePage(label,suspended?COURSES[suspended.course].level.name:"",roomsEnabled(),progress.preferences.coop);
    drawCover=cover($<HTMLCanvasElement>(".yb-hero canvas"),renderer.outfit);
    drawCover(0);
    const waiting=drawCover;
    const warm=()=>{
      if(!disposed&&waiting===drawCover)renderer.prepare(COURSES[suspended?.course??(next?COURSES.indexOf(next):0)]);
    };
    if(window.requestIdleCallback)window.requestIdleCallback(warm);
    else requestAnimationFrame(warm);
  }
  function showWeave(seed?:string){
    saveSuspend();refresh();state="map";syncState();
    weave=beginWeave(validSeed(seed)?seed:freshSeed());
    overlay.innerHTML=weavePage(progress.weave,weave.seed,!!seed);
  }
  function openPanel(content:()=>string){
    saveSuspend();refresh();state="map";syncState();overlay.innerHTML=content();
  }
  function showTapestry(){openPanel(()=>TP.home(progress.tapestry,new Date()));}
  const start=(n:number,kind:RunKind|null=null,challenger?:Race.Ghost)=>{
    if(n>=-1)rush=null;
    racer=kind==="trial"?new Race.Pace(n,progress,challenger):undefined;
    spec=kind==="tapestry"&&expedition?TP.prepare(expedition):undefined;
    saveSuspend();
    log.end("restart");special=kind;first=false;
    const today=daily(new Date());
    if(kind==="daily"){
      n=today.index;day=today.day;
      refresh();first=reserve(progress.attempts,day);
      save();
      if(!storageAvailable)first=false;
    }
    runSeed=spec?spec.seed:kind==="endless"?legSeed(weave.seed,weave.leg):kind==="daily"?today.seed:kind==="remix"?"remix-"+COURSES[n].level.id:opts.seed??"yarnbound-2026";
    runCoop=!opts.cabinet&&!special&&progress.preferences.coop;
    courseVariant=spec?spec.course:kind==="endless"?endlessCourse(weave.seed,weave.leg):kind==="daily"||kind==="remix"?variant(COURSES[n],runSeed,kind,kind==="remix"?extra:undefined):null;
    resumedRun=false;reset(n);runActive=true;
    log.start(runSeed,currentCourse().level.id,runCoop,{runKind:special,modifier:extra,badge:sim.cfg.badge,challenge:!sim.cfg.checkpointRetries,aiPartner:!runCoop,startThreads:sim.cfg.startThreads,checkpointRetries:sim.cfg.checkpointRetries},opts.cabinet?.matchId);
    state="playing";syncState();saveSuspend();void audio.resume();
    if(kind==="tapestry"&&expedition){
      const card=TP.view(expedition);
      expeditionScore=expedition.score;
      announce(card.goal+" · "+card.hint,3.2,1);return;
    }
    if(kind==="endless"){
      const goal=task(weave);announce(goal.text+" · +"+goal.bonus+" bonus",2.6,1);return;
    }
    const greeting=runCoop||n<0?"":recall(progress.memory,currentCourse().level.id);announce(greeting?"Circuit · "+greeting:`${currentCourse().number} · ${currentCourse().subtitle}${sim.cfg.badge!=="none"?" · "+BADGES[sim.cfg.badge??"none"].name:""}`,3);};
  function resumeSaved(){
    const saved=suspended;if(!saved)return;
    courseVariant=null;special=null;runSeed=saved.seed;runCoop=saved.coop;progress.preferences.coop=saved.coop;progress.preferences.challenge=saved.challenge;progress.preferences.badge=saved.badge??"none";reset(saved.course);
    if(!sim.restoreCheckpoint(saved.checkpoint)){clearSuspend();showTitle();return;}
    log.start(runSeed,currentCourse().level.id,runCoop,{checkpoint:sim.checkpointSave(),badge:saved.badge,challenge:saved.challenge});
    retries=saved.checkpoint.stats.deaths;lastCheckpoint=saved.checkpoint.checkpoint;resumedRun=true;runActive=true;trail=[];
    agentInput=emptyInput(sim.tick+1);renderer.reset(sim);resume();updateHud();save();
    announce("Welcome back. Treasures kept; speed records need a fresh run.",4);
  }
  function leaveRoom(reason=""){
    room?.close();room=null;runActive=false;showTitle();
    if(reason)overlay.innerHTML=`<section class="yb-panel" role="dialog"><h2>Duet ended</h2><p>${reason}</p><button class="yb-primary" data-ui="title">Back home</button></section>`;
  }
  function pair(request:ConstructorParameters<typeof Duo>[0]){
    overlay.innerHTML='<section class="yb-panel"><p>Connecting…</p><button data-ui="leave" class="yb-secondary">Cancel</button></section>';
    room=new Duo(request,m=>{
      if(!room)return;
      if(m.type==="waiting"){
        const url=new URL(location.href);url.hash="duet="+encodeURIComponent(m.code);
        overlay.innerHTML=`<section class="yb-panel"><h2>Waiting for a friend</h2><p>Anyone with this link can join the empty seat.</p>
          <textarea readonly data-invite aria-label="Private invitation">${escape(url.href)}</textarea>
          <button class="yb-primary" data-ui="invite">Copy invite link</button>
          <button class="yb-secondary" data-ui="leave">Cancel</button></section>`;
      }else if(m.type==="start"){
        special=null;courseVariant=null;first=false;runCoop=true;runSeed=m.seed;
        renderer.localSeat=m.seat;reset(m.index);runActive=true;state="playing";syncState();
        log.start(m.seed,currentCourse().level.id,true,{challenge:false,badge:"none"},m.matchId+"-"+m.seat);
        announce(m.seat==="stitch"?"You’re Stitch":"You’re Circuit",3);
      }else if(m.type==="frame"){
        const events=sim.step({stitch:m.stitch,circuit:m.circuit});
        log.step(m.stitch,m.circuit,events,m.hash,false);
        handleEvents(events);
        if(sim.hash()!==m.hash)return leaveRoom("The two screens fell out of sync.");
        if(sim.outcome){
          log.end(sim.outcome.result);
          const elapsed=time(sim.outcome.stats.timeMs);
          const key=currentCourse().level.id;
          progress.courses[key]=mergeRun(progress.courses[key],{time:sim.outcome.stats.timeMs,retries,spoolIds:sim.snapshot().spoolsTaken,discoveries:sim.snapshot().discoveries,skyThread:sim.threadFound,par:currentCourse().par,eligible:false});
          ribbons.bank(progress,sim,index,true);bank();save();
          leaveRoom("You reached the loom together in "+elapsed+".");
        }
      }else if(m.type==="pause"){
        log.flush();
        state="pause";syncState();
        overlay.innerHTML='<section class="yb-panel"><h2>Duet paused</h2><button class="yb-primary" data-ui="resume">Resume together</button><button class="yb-secondary" data-ui="leave">Leave room</button></section>';
      }else if(m.type==="resume"){state="playing";syncState();}
      else leaveRoom("The other seat disconnected or the invitation expired.");
    });
  }
  function resume(){if(room){room.send({type:"resume"});return;}state="playing";syncState();void audio.resume();}
  function showDevice(){
    state="pause";syncState();
    overlay.innerHTML=`<section class="yb-panel yb-options" role="dialog" aria-modal="true" aria-label="Device check"><div class="yb-kicker">PLAYTEST NOTES</div><h2>How does it feel?</h2><p>Use this local report after playing on your phone. It helps separate slow frames from touch-control problems.</p><textarea class="yb-device-report" readonly aria-label="Local device report"></textarea><p class="yb-help" data-copy-status role="status">Nothing is sent automatically.</p><button class="yb-secondary" data-ui="copy-device">Copy playtest report</button><button class="yb-primary" data-ui="pause-options-back">Back to pause</button></section>`;
    $<HTMLTextAreaElement>(".yb-device-report").value=device.report(root.clientWidth,root.clientHeight,window.devicePixelRatio||1,input.activePointers);
  }
  function showPause(){if(room){room.send({type:"pause"});return;}saveSuspend();log.flush();state="pause";syncState();
    if(opts.cabinet){
      overlay.innerHTML='<section class="yb-panel"><h2>Thread held.</h2><button class="yb-primary" data-ui="resume">Resume</button><button class="yb-secondary" data-ui="exit">Exit to hall</button></section>';
      return;
    }
    const goal=special==="endless"?task(weave):null;
    const title=special==="tapestry"&&expedition?"Stretch "+expedition.leg:goal?"Stretch "+weave.leg+" · "+weave.seed:special||"Thread held";
    overlay.innerHTML=`<section class="yb-panel pause-sheet" role="dialog" aria-modal="true" aria-label="Game paused">
      <div class="yb-kicker">${title.toUpperCase()}</div>
      <h2>${escape(currentCourse().level.name)}</h2>
      <p>${special==="tapestry"&&expedition?[TP.view(expedition).goal,...TP.view(expedition).patterns].join(" · "):goal?goal.text+(bonusReady?" ✓":"")+" · +"+goal.bonus:runCoop?"Playing together":special?"Solo with Circuit":"Tap Circuit to wait. Swipe from Circuit to send them ahead."}</p>
      <button class="yb-primary" data-ui="resume">Keep going <span>→</span></button>
      <div class="seam-actions">
        <button class="yb-secondary" data-ui="map">Map</button>
        ${special?"":'<button class="yb-secondary" data-ui="checkpoint">Checkpoint</button>'}
        <button class="yb-secondary" data-ui="options">Options</button>
      </div>
      <div class="seam-actions">
        <button class="yb-text-button" data-ui="retry">${special==="tapestry"?"Restart run":goal?"Restart weave":special==="daily"?"Practice daily":"Restart"}</button>
        <button class="yb-text-button" data-ui="device">Device check</button>
        <button class="yb-text-button" data-ui="title">Title screen</button>
      </div>
    </section>`;
  }
  function showMap(){
    saveSuspend();refresh();
    if(state!=="map")lastState=state;
    state="map";syncState();
    overlay.innerHTML=mapPage(progress,lastState==="pause");
  }
  function showOptions(){
    if(state!=="pause"){state="map";syncState();}
    const wasPlaying=state==="pause",p=progress.preferences,c=p.comfort;
    const check=(key:string,label:string,on:boolean,comfort=false)=>`<label>${label}<input data-${comfort?"comfort":"pref"}="${key}" type="checkbox" ${on?"checked":""}></label>`;
    const volume=(key:string,label:string,value:number)=>`<label>${label}<input data-volume="${key}" type="range" min="0" max="1" step=".05" value="${value}" aria-label="${label}"><output>${Math.round(value*100)}%</output></label>`;
    const p2=c.bindings[1],pad=c.bindings[0].pad;
    overlay.innerHTML=`<section class="yb-panel yb-options" role="dialog" aria-modal="true" aria-label="Play options"><div class="yb-kicker">MAKE YOURSELF AT HOME</div><h2>Play your way.</h2>
      <details open><summary>Controls & partnership</summary>
      <p class="yb-help">Tap Yarn to latch. Hold to climb, then lift to release. Jump from a ring to sling forward. From a standstill, swipe down on Jump to drop through a thin shelf.</p>
      <details class="field-kit"><summary>Six tricks to try together</summary>
        <p>When no ring is lit, hold Yarn for a beat.</p>
        <p><b>Slingshot</b> · Run with Circuit close and release while moving.</p>
        <p><b>Toss</b> · Stand beside a braced partner and release while still. In co-op your partner holds Yarn too.</p>
        <p><b>Bridge</b> · Stand apart on level ground and release. Jump off the woven line for a trampoline boost.</p>
        <p><b>Parasol</b> · Hold Yarn away from a ring as you descend.</p>
        <p><b>Relay</b> · From a swing, cast again toward Circuit’s next ring.</p>
        <p><b>Scramble</b> · Steer into a wall and jump up it.</p>
      </details>
      <p class="yb-help">Slide from Yarn to Jump for a sling. Jump from a waiting partner’s helmet for extra height.</p>
      <button class="yb-secondary" data-setting="bindings">Keyboard & controller bindings <span>→</span></button>
      <button class="yb-secondary" data-setting="touch">Arrange touch controls <span>→</span></button>
      ${check("leftHanded","Mirror automatic controls",p.leftHanded)}${check("toggleYarn","Tap to reel, tap again to release",p.toggleYarn)}
      ${check("waitAtStart","Circuit waits at the start until tapped",p.waitAtStart)}
      <label>Play with <select data-pref="coop"><option value="false" ${!p.coop?'selected':''}>Circuit, your AI friend</option><option value="true" ${p.coop?'selected':''}>A local second player</option></select></label>
      <p class="yb-help">${p.coop?`Player 2: ${keyLabel(p2.keys.left)} / ${keyLabel(p2.keys.right)} move · ${keyLabel(p2.keys.jump)} jump · ${keyLabel(p2.keys.yarn)} yarn · ${keyLabel(p2.keys.tow)} pull.`:"Tap Circuit to wait or follow. Swipe from Circuit toward a landing to send them ahead. The buddy line catches falls automatically."}</p>
      <p class="yb-help">Controller: ${PAD_NAMES[pad.jump]} jump · ${PAD_NAMES[pad.yarn]} yarn · ${PAD_NAMES[pad.tow]} pull. Crouch + jump drops through stitches.</p></details>
      <details><summary>Sound & feedback</summary>${check("sound","Enable sound",p.sound)}
      ${volume("effectsVolume","Effects",c.effectsVolume)}${volume("ambienceVolume","Yarn ambience",c.ambienceVolume)}
      ${check("captions","Sound captions",c.captions,true)}${check("haptics","Vibration when supported",c.haptics,true)}
      <p class="yb-help">Short pulses mark a latch. Spaced pulses mark a rescue or a snapped strand. Visual cues always remain available.</p></details>
      <details><summary>Visibility & motion</summary>${check("lowPower","Battery saver · 30 fps",p.lowPower)}${check("largeText","Larger text",p.largeText)}${check("highContrast","High contrast",c.highContrast,true)}${check("reduced","Calmer effects preset",p.reduced)}
      ${check("particles","Particles",c.particles,true)}${check("parallax","Background parallax",c.parallax,true)}${check("flashes","Glow & animated emphasis",c.flashes,true)}${check("cameraLead","Camera movement lead",c.cameraLead,true)}
      <p class="yb-help">Calmer effects overrides particles, parallax and cosmetic animation. Camera tracking and hazard timing remain readable.</p></details>
      <details><summary>Adventure preferences</summary>${check("timer","Show run clock",p.timer)}${check("trail","Race my best clean trail",p.trail)}
      <label>Badge for next course <select data-badge>${Object.entries(BADGES).map(([id,b])=>`<option value="${id}" ${id===p.badge?"selected":""}>${b.name}</option>`).join("")}</select></label>
      <p class="yb-help" data-badge-description>${BADGES[p.badge].description} Badges apply to both friends next course. All badges keep exploration rewards; clean-time medals and trails use Original stitch.</p>
      <label>Next course mode <select data-pref="challenge"><option value="false" ${!p.challenge?'selected':''}>Adventure · unlimited retries</option><option value="true" ${p.challenge?'selected':''}>Challenge · 5 life-threads</option></select></label>
      <p class="yb-help">Progress and a checkpoint resume save on this device.${storageAvailable?'':' Saving is unavailable in this browser session.'} Resuming keeps treasures and elapsed play time; enemies reset. Clean speed records require a fresh uninterrupted run.</p></details>
      ${opts.assetBase&&!opts.cabinet?'<a class="yb-text-button" href="./NOTICE.txt" target="_blank" rel="noopener">Credits &amp; licenses →</a>':""}
      <button class="yb-primary" data-ui="${wasPlaying?'pause-options-back':'title'}">All set <span>✓</span></button></section>`;
  }
  let spoolState="";
  function updateHud(){
    const s=sim.snapshot();$("[data-hud=buttons]").textContent=String(s.buttons);
    const encounter=s.encounter;
    $("[data-hud=encounter]").hidden=!encounter||state!=="playing";
    if(encounter){
      $("[data-hud=knots]").textContent=`${BOSS_STORIES[Math.max(0,BOSSES.indexOf(currentCourse()))].name.toUpperCase()} · ${3-encounter.hits} ${3-encounter.hits===1?"knot":"knots"}`;
      const message=encounterCue(encounter,sim.strands[renderer.localSeat].phase==="latched");
      if($("[data-hud=encounter-instruction]").textContent!==message)$("[data-hud=encounter-instruction]").textContent=message;
      $<HTMLProgressElement>("[data-hud=tug]").value=encounter.charge;
      $<HTMLProgressElement>("[data-hud=tug]").max=TUG_TICKS;
      $("[data-hud=spools]").hidden=true;
    }else $("[data-hud=spools]").hidden=false;
    const banked=progress.courses[currentCourse().level.id]?.spoolIds;
    const states=[0,1,2].map(n=>s.spoolsTaken.includes(n)?"collected":banked?.includes(n)?"banked":"");
    if(spoolState!==states.join("|")){
      spoolState=states.join("|");
      $("[data-hud=spools]").innerHTML=states.map((state,n)=>
        `<span class="${state}" aria-label="Spool ${n+1}: ${state==="collected"?"collected this run":state?"in your collection":"missing"}">${icon("spool")}</span>`).join("");
    }
    $("[data-hud=time]").textContent=time(sim.tick*1000/60);
    $("[data-hud=retry]").textContent=sim.cfg.checkpointRetries?`${retries} re-stitch${retries===1?'':'es'}`:`${s.threads} life-threads`;
    if(special==="endless"){
      const style=flourish.summary();
      if(!bonusReady&&goalMet(weave,style,s.spoolsTaken.length,sim.threadFound,s.discoveries.includes("pocket"))){
        bonusReady=true;
        if(state==="playing"){
          const goal=task(weave);
          const cheer={sling:"Look at you fly!",gold:"Two shiny souvenirs!",thread:"We caught a star!",secret:"Our little hideout!",chain:"We’re on a roll!"};
          announce("Circuit · "+cheer[goal.id]+" +"+goal.bonus+" at the loom",2.4,3);
          audio.play({type:"threadRefilled",threads:1},packById("stockinette"));
        }
      }
      $("[data-hud=retry]").textContent=(bonusReady?"✓ ":"")+total(weave,style,s.buttons).toLocaleString("en-US")+" pts";
    }
    if(special==="trial"&&racer)$("[data-hud=retry]").textContent=racer.label();
    if(special==="tapestry"&&expedition){
      if(!sim.outcome)expeditionScore=TP.total(expedition,flourish.summary(),s.buttons,sim.patterns?.lightning);
      $("[data-hud=retry]").textContent=expeditionScore.toLocaleString("en-US")+" pts";
    }
    $("[data-hud=mode]").textContent=runCoop?'Player 2':({follow:'Following',lead:'Leading',hold:'Holding',save:'Rescuing',mimic:'Mirroring'}[mode]);
    const st=sim.strands[renderer.localSeat];
    const ring=autoTarget(sim,renderer.localSeat),latched=st.phase==="latched";
    $(".yb-yarn").classList.toggle("is-ready",!!ring&&!latched);
    $(".yb-yarn").classList.toggle("is-latched",latched);
    const onHandle=atHandle(sim,renderer.localSeat);
    $(".yb-yarn span").textContent=onHandle?"TUG":latched?"REEL":"YARN";
    $(".yb-yarn").setAttribute("aria-label",onHandle?"Tug shell with yarn":latched?"Reel yarn or release":"Latch highlighted ring");
    $("[data-hud=yarn]").textContent=s.buddy.catcher?"Safe catch!":
      latched?"Slide to Jump to sling":ring?progress.preferences.toggleYarn?"Tap to reel · tap to let go":"Tap to latch · hold to reel":
      runCoop?"Buddy line automatic":mode==="hold"?"Tap Circuit to follow":"Tap Circuit to wait";
    const hand=renderer.localSeat,k=sim.bodies[hand],duo=sim.team[hand],w=sim.wonders;
    const hint=(name:string,message:string)=>{
      $(".yb-yarn span").textContent=name;
      $(".yb-yarn").setAttribute("aria-label",message);
      $("[data-hud=yarn]").textContent=message;
    };
    if(onHandle)hint("TUG",encounter?.id==="bobbin-baron"&&encounter.phase==="open"?encounterCue(encounter):encounter?.tugging?"Keep holding":"Hold Yarn together");
    else if(w&&wonderHandle(sim,hand)){
      $(".yb-yarn").classList.add("is-ready");
      hint("TUG",w.powered?"Hold Yarn to open the bow":counterweight(sim,hand==="stitch"?"circuit":"stitch")?"Hold Yarn to wind the spindle":"Bring both friends to the spindle");
    }else if(duo.charge>0){
      const gap=Math.abs(sim.bodies.stitch.pos.x-sim.bodies.circuit.pos.x);
      hint("TEAM",duo.charge<12?"Keep holding Yarn":Math.abs(k.vel.x)>15?"Release for slingshot":gap>54?"Release for bridge":"Release to toss");
    }else if(duo.gliding)hint("GLIDE","Lift to drop");
    else if(!latched&&!ring&&st.phase==="idle"&&!approachingRing(sim,hand)&&s.buddy.connected&&!s.buddy.catcher&&mode!=="hold"&&!duo.locked&&duo.glideTicks<88){
      hint("YARN",k.grounded?"Hold Yarn for a team move":"Hold Yarn to glide");
    }
    const status=yarnStatus(sim,input.pullRequested("stitch"),mode==="hold");
    const cue=$("[data-hud=state]");cue.textContent=`${status.symbol}  ${status.text}`;
    cue.hidden=state!=="playing"||sim.tick<1||status.symbol==="∞";cue.classList.toggle("urgent",status.urgent);
    $(".yb-progress-track > div").style.width=`${Math.min(100,bodyCenter(sim.bodies.stitch).x/(sim.level.map.widthPx-80)*100)}%`;
  }
  function finish(){
    if(!sim.outcome||resultShown)return;resultShown=true;
    const {result,stats}=sim.outcome,course=currentCourse(),spools=stats.spools??0;
    log.end(result);
    const purse=progress.wardrobe.buttons;
    const highlights=()=>{
      const gain=progress.wardrobe.buttons-purse,style=flourish.summary();
      const items=[style.points?style.points+" style pts":"",style.best>1?"×"+style.best+" chain":"",
        journey.catches.length?journey.catches.length+" "+(journey.catches.length===1?"catch":"catches"):"",gain>0?"+"+gain+" wardrobe buttons":""].filter(Boolean);
      return items.length?`<div class="weave-bonus">${items.join(" · ")}</div>`:"";
    };
    if(special==="tapestry"&&expedition){
      refresh();
      const won=result==="complete";
      const out=TP.settle(progress.tapestry,expedition,won,stats,flourish.summary(),
        journey.catches.length,sim.patterns?.lightning,sim.patterns?.perfect);
      expeditionScore=out.score;
      if(out.buttons)reward(progress.wardrobe,out.rewardKey,out.buttons);
      if(won&&expedition.boss)welcomeBoss(progress,BOSSES.indexOf(course));
      runActive=false;save();state="result";syncState();overlay.innerHTML=out.html;
      return;
    }
    if(index<=-2){
      const guardian=-index-2;
      if(result!=="complete"){
        rush=null;runActive=false;state="result";syncState();
        overlay.innerHTML=guardians(progress);return;
      }
      welcomeBoss(progress,guardian);
      progress.bestChain=Math.max(progress.bestChain??0,stats.bestChain??0);
      if(rush!==null)rush+=stats.timeMs+5000*stats.deaths;
      runActive=false;state="result";syncState();
      overlay.innerHTML=bossResult(progress,guardian,rush,stats.timeMs);
      save();return;
    }
    if(index<0){
      runActive=false;state="result";syncState();
      overlay.innerHTML=`<section class="yb-panel" role="dialog" aria-modal="true" aria-label="Practice complete"><div class="yb-kicker">A LITTLE PRACTICE, A LOT OF PLAY</div><h2>Finding your rhythm.</h2><p>You and Circuit made it together. Your adventure resume is waiting.</p><button class="yb-primary" data-ui="practice">Play in the Sewing Circle again →</button><button class="yb-secondary" data-ui="title">Back to adventure</button></section>`;
      return;
    }
    if(special==="endless"){
      const won=result==="complete",style=flourish.summary();
      refresh();
      const out=settle(progress.weave,weave,course.level.id,won,stats,style,
        sim.threadFound,sim.snapshot().discoveries.includes("pocket"));
      settled={score:out.score,bestChain:out.bestChain,stars:out.stars};
      nextStretch=won?out.next:null;
      if(out.gift)reward(progress.wardrobe,"quilt-"+out.patch,2);
      runActive=false;save();state="result";syncState();
      overlay.innerHTML=legPage(weave,out,won,style.points);
      return;
    }
    if(special){
      const win=result==="complete",key="remix-"+index;
      if(special==="daily"&&first&&win){
        progress.attempts[day]=stats.timeMs;
        reward(progress.wardrobe,day,5);
      }
      if(special==="remix"&&win){
        if(!extra)progress.attempts[key]=Math.min(progress.attempts[key]??Infinity,stats.timeMs);
        reward(progress.wardrobe,key,5);
      }
      if(special==="trial"&&win&&(!index||progress.courses[COURSES[index-1].level.id])){
        progress.courses[course.level.id]=mergeRun(progress.courses[course.level.id],{time:stats.timeMs,retries:stats.deaths,spoolIds:sim.snapshot().spoolsTaken,par:course.par,trail:stats.deaths?undefined:trail,skyThread:sim.threadFound,discoveries:sim.snapshot().discoveries});
        bank();
      }
      runActive=false;save();state="result";syncState();
      overlay.innerHTML=`<section class="yb-panel" role="dialog" aria-label="Run complete"><div class="yb-kicker">${special==="daily"?first?"FIRST ATTEMPT":"PRACTICE":special.toUpperCase()}</div>
        <h2>${win?(stats.timeMs/1000).toFixed(2)+" s":"Thread slipped!"}</h2>
        <p>${course.level.name}</p>${highlights()}
        ${special==="trial"&&racer?racer.result(stats.timeMs,win,trail,stats.deaths):""}
        <button class="yb-secondary" data-ui="retry">${special==="daily"?"Practice daily":"Run again"} →</button>
        <button class="yb-primary" data-ui="runs">More runs →</button>
        <button class="yb-secondary" data-ui="title">Title screen</button></section>`;
      return;
    }
    const newRibbons=opts.cabinet?[]:ribbons.bank(progress,sim,index,!resumedRun&&sim.cfg.badge==="none");
    let medals=0;
    let best=false;
    if(result==="complete"){
      const old=progress.courses[course.level.id];best=!resumedRun&&sim.cfg.badge==="none"&&(!old||old.revision!==ROUTE_REVISION||old.timeEligible===false||stats.timeMs<old.time);
      progress.courses[course.level.id]=mergeRun(old,{skyThread:sim.threadFound,time:stats.timeMs,retries:stats.deaths,
        bestChain:stats.bestChain,spoolIds:sim.snapshot().spoolsTaken,discoveries:sim.snapshot().discoveries,par:course.par,eligible:!resumedRun&&sim.cfg.badge==="none",trail:progress.preferences.coop||resumedRun||sim.cfg.badge!=="none"?undefined:trail});
      progress.bestChain=Math.max(progress.bestChain??0,stats.bestChain??0);
      medals=progress.courses[course.level.id].medals;bank();save();
    }
    const score=Math.max(0,Math.round(100000-stats.timeMs/10-stats.deaths*2000+stats.buttons*500+stats.saves*1000+spools*2500+Math.max(0,(stats.bestChain??0)-1)*250));
    lastReport={course:course.level.id,stats,score,tick:sim.tick,challenge:!sim.cfg.checkpointRetries,result,resumed:resumedRun,badge:sim.cfg.badge??"none"};
    opts.onReport?.(lastReport);runActive=false;if(!opts.cabinet)clearSuspend();state="result";syncState();
    if(opts.cabinet){
      overlay.innerHTML=`<section class="yb-panel"><h2>Woven together!</h2><p>${score} points · ${time(stats.timeMs)}</p><button class="yb-primary" data-ui="exit">Exit to hall</button></section>`;
      return;
    }
    const won=result==="complete",collection=progress.courses[course.level.id]?.spools??(won?spools:0),swift=!!progress.courses[course.level.id]?.swift;
    overlay.innerHTML=`<section class="yb-panel yb-result" role="dialog" aria-modal="true" aria-label="Course result"><div class="yb-kicker">${won?(index===5?'THE TAPESTRY IS HOME':'ANOTHER PIECE, WOVEN TOGETHER'):'A LITTLE THREAD BREAK'}</div><div class="yb-medals">${won?'✦'.repeat(medals)+'◇'.repeat(3-medals):icon('spool')}</div><h2>${won?(index===5?'Beautifully tangled.':'Made it. Together.'):'Let’s re-stitch.'}</h2><p>${won?escape(course.level.name):'A fresh spool and another chance.'}</p><div class="yb-result-stats"><div><strong>${time(stats.timeMs)}</strong><span>${best?'Personal best':resumedRun?'Resumed run':sim.cfg.badge!=="none"?'Badge run':'Time'}</span></div><div><strong>${spools}/3</strong><span>Spools this run</span></div><div><strong>${stats.deaths}</strong><span>Re-stitches</span></div></div>
    ${highlights()}
    ${newRibbons.length?`<button class="yb-secondary new-ribbon" data-ui="album">${newRibbons.join(" · ")} ✓</button>`:""}
    ${won&&index===5?sampler(progress)+"<p>Stitch lifted the last corner. Circuit fastened it with a tiny screw. That night, the whole Circle slept under a sky they’d made together.</p>":""}
    ${won?'<button class="yb-secondary" data-ui="circle">'+(index===0?"Read Pip’s letter":"Visit the Sewing Circle")+' <span>✿</span></button>':""}
    <ul class="yb-goals"><li class="${won?'done':''}">Reach the home loom together <span>${won?'✓':'○'}</span></li><li class="${collection===3?'done':''}">Golden spool collection <span>${collection===3?'✓':collection+'/3'}</span></li><li class="${swift?'done':''}">Original stitch · no re-stitches in ${course.par} seconds <span>${swift?'✓':'○'}</span></li></ul>
    <p class="yb-help">${won?`${progress.courses[course.level.id].discoveries?.length??0} / 2 secrets found. `:""}${won?(progress.courses[course.level.id].spools<3?"Try the upper paths for more spools. You keep every one you find.":!progress.courses[course.level.id].swift?"Your spool collection is complete. Try a clean time on the quicker route.":"All three goals woven. Try racing your best clean trail in Play options."):"Try Adventure mode for unlimited checkpoint retries."}</p>
    <button class="yb-primary" data-ui="${won&&index<5?'next':won?'map':'retry'}">${won&&index<5?'Next course':won?'Return to the patchwork map':'Try again'} <span>→</span></button>${won?'<button class="yb-secondary" data-ui="retry">One more run</button>':''}<button class="yb-text-button" data-ui="title">Title screen</button></section>`;
  }
  function handleEvents(events:SimEvent[]){
    flourish.step(sim,events);ribbons.track(sim,events);
    audio.phrase=director.listen(sim.tick,sim.bodies.stitch.pos.x,events);
    const pack=packById(currentCourse().theme==="night"?'nightmarket':currentCourse().theme==="copper"?'tracework':'stockinette');
    let cue:ReturnType<typeof eventCue>=null;
    for(const e of events){
      journey.record(sim,e);
      const quip=special==="endless"||special==="tapestry"?"":remember(progress.memory,currentCourse().level.id,e.type==="unraveled"?journey.losses.at(-1)?.x??sim.bodies.stitch.pos.x:sim.bodies.stitch.pos.x,e);
      if(quip&&!runCoop)announce("Circuit · "+quip,2.3,e.type==="buddyCaught"?4:2);
      const next=eventCue(e,e.type==="encounterPhase"||e.type==="encounterHit"?sim.snapshot().encounter:undefined);if(next&&(!cue||next.priority>cue.priority))cue=next;
      audio.play(e,pack);
      if(e.type==="wonder"){
        if(e.action==="start")announce(sim.wonders?.course.kind==="drum"?"Ride the lift, then board the drum.":"Jump right. Tug the bow above.",2.4,2);
        if(e.action==="boost"&&e.name===sim.wonders?.course.secret)announce("Jump back left into "+e.name+".",2.5,3);
        if(e.action==="mastery"||e.action==="discovery")announce(e.name+" · Ribbon found!",2.2,3);
      }
      if(e.type==="trick"&&e.kind==="perfect")announce(runCoop?"Perfect release!":"Circuit · That was a perfect release!",1.6,2);
      if(e.type==="duo"&&e.move!=="glide")announce(teamMoves[e.move]+"!",1.3,1);
      if(e.type==="stompChain"&&e.count>1)announce(`${e.body==="stitch"?"Stitch":"Circuit"} · ${e.count}-stomp chain! Keep the bounce going.`,2,2);
      if(e.type==="encounterHit")announce(e.hits===3?"Three knots mended. Head to the home loom together!":`${e.hits} / 3 knots mended. Back to the two handles.`,3,3);
      if(e.type==="unraveled")retries++;
      if(e.type==="buddyCaught"){if(runCoop||special==="endless"||e.body==="circuit")announce(e.body==="circuit"?"Got you, Circuit! Keep moving together.":"Circuit’s got you! Steer toward solid ground.",2.5);audio.play({type:"saved",body:e.body,by:e.by},pack);}
      if(e.type==="saved")announce(e.by==="self"?"Caught the thread. Nice save!":"That’s what friends are for. Saved!",2.5);
      if(e.type==="spoolTaken"){announce(`${sim.snapshot().spoolsTaken.length} / 3 golden spools. A little treasure!`,2.5);audio.play({type:'threadRefilled',threads:1},pack);}
      if(e.type==="springBounced")audio.play({type:'jumped',body:e.body},pack);
      if(e.type==="loomTouched"&&e.checkpoint!==lastCheckpoint){lastCheckpoint=e.checkpoint;if(!special&&!sim.level.looms[e.checkpoint].finish)announce(index===0&&sim.wonders&&!sim.wonders.powered?"Stop at the striped spindle. Hold Yarn together.":"Checkpoint woven. Pause to retry from here.",2.5);}
      if(e.type==="skyThread"){
        announce("Sky thread found! A little piece of the torn sky.",3,3);
        audio.play({type:"threadRefilled",threads:1},pack);saveSuspend();
      }
      if(e.type==="circuitClosed")announce(e.circuitId===sim.cfg.level.requiredCircuit?"Circuit closed. Head to the home loom together!":(duet(sim.cfg.level)?.name??"Bridge")+" powered · ride left for a sky thread!",3);
      if(e.type==="discovered"){
        const found=sim.cfg.level.discoveries?.find(d=>d.id===e.discovery);
        announce(found?.kind==="exit"?"Hidden ribbon exit! This path rejoins the adventure.":`${found?.name??"Secret room"} discovered! Look for the ribbon exit.`,4);
        audio.play({type:"threadRefilled",threads:1},pack);
      }
    }
    if(cue){
      const now=performance.now();haptics.play(cue.pattern,now,progress.preferences.comfort.haptics);
      const resolved=events.some(e=>e.type==="saved"||e.type==="buddyCaught"||e.type==="unraveled"||e.type==="respawned");
      if(progress.preferences.comfort.captions&&(resolved||now>captionUntil||cue.priority>=captionPriority)){
        $(".yb-caption").textContent=cue.text;$(".yb-caption").hidden=false;captionUntil=now+2200;captionPriority=cue.priority;
      }
    }
    if(events.some(e=>["loomTouched","spoolTaken","discovered","unraveled","circuitClosed"].includes(e.type)))saveSuspend();
    renderer.effects(events,sim,progress.preferences.reduced);
  }
  function tickGame(){
        const human=input.sample(sim,"stitch"),second=runCoop?input.sample(sim,"circuit"):agentInput;
        const events=sim.step({stitch:human,circuit:second});
        log.step(human,second,events,sim.hash(),sim.cfg.aiPartner);
        if(special==="trial")racer?.step(sim.tick,sim.bodies.stitch.pos.x);
        handleEvents(events);
        if(sim.tick%300===0)saveSuspend();
        if(!resumedRun&&sim.cfg.badge==="none"&&sim.tick%6===0&&trail.length<1801)trail.push([sim.tick,sim.bodies.stitch.pos.x,sim.bodies.stitch.pos.y]);
        brain.notePartnerInput(human);
        if(!runCoop)agentInput=brain.decide(buildWorldView(sim,"circuit"));
        input.state.consume();
        if(sim.outcome)finish();
  }
  let manual=false,fraction=0;
  const describe=()=>JSON.stringify({
    tapestry:special==="tapestry"&&expedition?{...TP.view(expedition),score:expeditionScore}:null,
    race:special==="trial"?racer?.describe():null,team:sim.team,wonders:sim.wonders,
    ribbons:{...ribbons,stamps:[...ribbons.stamps]},bosses:progress.bosses,finds:progress.finds,village:progress.village,
    weave:special==="endless"?{...weave,bonusReady,...(sim.outcome&&settled?settled:{score:total(weave,flourish.summary(),sim.snapshot().buttons)}),task:task(weave)}:null,
    tier:progress.preferences.lowPower?30:60,matchId:log.lastId,seat:renderer.localSeat,online:!!room,runKind:special,first,attempts:progress.attempts,circuitScreen:renderer.toClient(bodyCenter(sim.bodies.circuit)),state,course:currentCourse().level.name,index,seed:runSeed,tick:sim.tick,
    coordinates:"world pixels from top left, +x right +y down, 60 Hz",
    bodies:sim.bodies,strands:sim.strands,buddy:sim.buddy,aim:autoTarget(sim,renderer.localSeat),
    threadFound:sim.threadFound,memory:progress.memory,world:sim.snapshot(),goal:sim.level.looms,terminals:sim.level.terminals,
    outcome:sim.outcome,hash:sim.hash(),journey,flourish:flourish.summary(),mode,phrase:audio.phrase,
    device:device.report(root.clientWidth,root.clientHeight,window.devicePixelRatio,input.activePointers)
  });
  window.render_game_to_text=describe;
  window.advanceTime=(ms)=>{
    if(room||!Number.isFinite(ms)||ms<0||disposed)return;
    manual=true;cancelAnimationFrame(frame);
    if(state==="playing"){
      fraction+=ms*60/1000;
      const ticks=Math.floor(fraction+1e-9);fraction-=ticks;
      for(let i=0;i<ticks&&state==="playing";i++)tickGame();
    }
    last=0;acc=0;manualDelta=Math.min(.5,ms/1000);frameLoop(performance.now());
    if(state==="playing")updateHud();
  };
  window.resumeRealtime=()=>{
    if(manual&&!disposed){manual=false;nextDraw=0;last=0;fraction=0;frame=requestAnimationFrame(frameLoop);}
  };
  let nextDraw=0,manualDelta=0;
  const frameLoop=(now:number)=>{
    // Schedule against elapsed time instead of dropping every other callback.
    // 90/120 Hz displays still simulate at 60 Hz with either drawing budget.
    const interval=1000/(progress.preferences.lowPower?30:60);
    if(!manual&&now+1<nextDraw&&!disposed){
      frame=requestAnimationFrame(frameLoop);
      return;
    }
    nextDraw=nextDraw&&now-nextDraw<interval?nextDraw+interval:now+interval;
    if(disposed)return;const frameStart=performance.now(),wasPlaying=state==="playing";let steps=0;
    const dt=Math.min(.08,(now-(last||now))/1000);last=now;
    if(state==="menu"||state==="map"||state==="result"){
      if(lights)lights.draw(sim,currentCourse().theme,false);
      if(drawCover&&!progress.preferences.reduced&&!manual)drawCover(Math.floor(now/40)*2.4);
      if(!manual)frame=requestAnimationFrame(frameLoop);
      return;
    }
    input.gamepads(runCoop);
    if(state==="playing"){
      if(room)room.controls(input,sim,renderer.localSeat);
      acc=room?0:Math.min(acc+dt,6/60);
      while(acc>=1/60&&state==="playing"){
        steps++;
        acc-=1/60;
        tickGame();
      }
      flourish.paint(tally,progress.preferences.reduced);
      const at=bodyCenter(sim.bodies.stitch);let nearest=-1;
      for(const key of Object.keys(currentCourse().level.signs??{})){const col=Number(key);if(at.x>=col*16&&at.x<(col+10)*16)nearest=col;}
      if(index===-1){
        const neighbor=residents.find(n=>Math.abs(at.x-(n.col+.5)*16)<48);
        if(neighbor&&lastSign!==neighbor.col){
          lastSign=neighbor.col;
          announce(neighbor.name+" · "+(neighbor.done?neighbor.after:neighbor.before),5,3);
        }
      }else if(nearest>=0&&nearest!==lastSign){lastSign=nearest;announce(currentCourse().level.signs![nearest],4.5,0);}
      audio.setTension(Math.max(sim.strands.stitch.tension,sim.strands.circuit.tension,sim.buddy.tension));
      if(sim.tick-hudTick>=6||sim.tick<hudTick){hudTick=sim.tick;updateHud();}
    }
    if(now>toastUntil)toast.classList.remove("visible");
    if(now>captionUntil)$(".yb-caption").hidden=true;
    gestures.update(sim,state==="playing"&&!runCoop);
    renderer.draw(sim,currentCourse(),manual?manualDelta:dt,autoTarget(sim,renderer.localSeat),false,progress.preferences.reduced,special==="trial"?racer?.trail:(!special&&progress.preferences.trail&&!runCoop&&sim.cfg.badge==="none"?progress.courses[currentCourse().level.id]?.trail:undefined),special==="trial"&&racer?.friend?"Friend":"Best");
    if(lights){
      try{lights.draw(sim,currentCourse().theme,wasPlaying&&!progress.preferences.lowPower&&!progress.preferences.reduced&&progress.preferences.comfort.particles);}
      catch{lights.dispose();lights=undefined;}
    }
    if(wasPlaying)device.frame(now,frameStart,performance.now(),steps);else device.pause();
    if(!manual)frame=requestAnimationFrame(frameLoop);
  };
  const click=(e:MouseEvent)=>{
    const el=(e.target as HTMLElement).closest<HTMLElement>("[data-item],[data-ui],[data-course],.yb-wordmark");if(!el)return;e.preventDefault();
    if(el.dataset.ui==="exit"&&opts.cabinet){log.end("exit");opts.cabinet.exit();return;}
    if(el.matches(".yb-wordmark")){if(opts.cabinet&&state!=="playing")return;if(room){showPause();return;}if(state==="playing")showPause();else showTitle();return;}
    if(el.dataset.course){start(Number(el.dataset.course));return;}
    const action=el.dataset.ui;
    if(action==="rooms"&&roomsEnabled()){state="map";syncState();overlay.innerHTML=lobby();}
    else if(action==="leave")leaveRoom();
    else if(action==="invite"){
      const link=$<HTMLTextAreaElement>("[data-invite]");
      try{navigator.clipboard.writeText(link.value).then(()=>el.textContent="Copied",()=>link.select());}
      catch{link.select();}
    }
    else if((action==="host-stitch"||action==="host-circuit")&&roomsEnabled()){
      void audio.resume();pair({type:"create",seat:action==="host-stitch"?"stitch":"circuit",index:Number($<HTMLSelectElement>("[data-room-course]").value)});
    }
    else if(action==="endless"||action==="weave-shuffle")showWeave();
    else if(action==="weave-start"||action==="weave-record"){
      weave=beginWeave(validSeed(el.dataset.route)?el.dataset.route:weave.seed);
      start(0,"endless");
    }else if(action==="weave-continue"&&progress.weave.saved){
      weave={...progress.weave.saved};start(0,"endless");
    }else if((action==="weave-next"||action==="weave-scenic")&&nextStretch){
      weave={...nextStretch,path:action==="weave-next"?"blue":"red"};
      progress.weave.saved={...weave};save();
      start(0,"endless");
    }else if(action==="weave-link"){
      const link=new URL(location.pathname,location.origin);
      link.searchParams.set("weave",weave.seed);
      const showURL=()=>{
        const input=document.createElement("input");
        input.readOnly=true;input.value=link.href;input.setAttribute("aria-label","Route link");
        el.replaceWith(input);input.select();
      };
      if(navigator.clipboard?.writeText)void navigator.clipboard.writeText(link.href).then(()=>el.textContent="Link copied",showURL);
      else showURL();
    }
    else if(action==="album")openPanel(()=>album(progress));
    else if(action==="village"){
      openPanel(()=>"");mountVillage(overlay,progress,save);
    }
    else if(action==="bosses")openPanel(()=>guardians(progress));
    else if(action==="rush"){rush=0;start(-2);}
    else if(action==="rush-next"&&rush!==null&&index<=-2&&-index-1<BOSSES.length)start(index-1);
    else if(action?.match(/^guardian-[0-3]$/)){rush=null;start(-2-Number(action.at(-1)));}
    else if(action==="race-accept"&&raceInvite)start(raceInvite.index,"trial",raceInvite);
    else if(action==="race-copy")void Race.copy(el);
    else if(action==="tapestry"||action==="expedition")showTapestry();
    else if(action?.startsWith("tp-")){
      refresh();
      const chosen=TP.choose(progress.tapestry,action,new Date());save();
      if(chosen){expedition=chosen;start(0,"tapestry");}
      else showTapestry();
    }
    else if(action==="wardrobe"){
      state="map";syncState();
      mountWardrobe(overlay,()=>{refresh();return {w:progress.wardrobe,patterns:patterns()};},
        ()=>{save();renderer.outfit=appearance(progress.wardrobe);});
    }else if(action==="runs"){
      refresh();state="map";syncState();
      overlay.innerHTML=challengePage(progress,new Date());
    }else if(action==="daily"||action==="remix"||action==="trial"){
      extra=($<HTMLSelectElement>("[data-rule]").value||undefined) as Modifier|undefined;
      if(action==="daily"&&navigator.locks){
        const button=el as HTMLButtonElement;
        button.disabled=true;
        void navigator.locks.request("yarnbound-first",()=>{
          if(!disposed&&button.isConnected)start(0,"daily");
        }).catch(()=>{button.disabled=false;});
      }else start(Number(el.dataset.index??0),action);
    }else if(action==="circle"){
      saveSuspend();state="map";syncState();overlay.innerHTML=circlePage(progress);overlay.scrollTop=0;
    }else if(action==="practice")start(-1);
    else if(action==="encounter"){rush=null;start(-2);}
    else if(action==="resume-saved")resumeSaved();
    else if(action==="play")start(suspended?.course??Math.min(COURSES.length-1,COURSES.findIndex(c=>!progress.courses[c.level.id])<0?0:COURSES.findIndex(c=>!progress.courses[c.level.id])));
    else if(action==="resume")resume();else if(action==="pause"){if(state==="playing")showPause();else if(state==="pause")resume();}
    else if(action==="checkpoint"){
      const retry={...emptyInput(sim.tick+1),retryPressed:true},other=emptyInput(sim.tick+1);
      const events=sim.step({stitch:retry,circuit:other});
      log.step(retry,other,events,sim.hash(),sim.cfg.aiPartner);handleEvents(events);
      brain=new AgentBrain({id:"circuit",seed:runSeed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
      agentInput=emptyInput(sim.tick+1);renderer.reset(sim);resume();updateHud();
      if(sim.outcome)finish();else announce("Back at the loom. Collected treasures are still yours.",2);
    }
    else if(action==="retry"){
      if(special==="endless")weave=beginWeave(weave.seed);
      if(special==="tapestry"){
        const restart=TP.choose(progress.tapestry,"tp-retry",new Date());
        if(!restart)return showTapestry();
        expedition=restart;save();
      }
      if(rush!==null){rush=0;start(-2);}
      else start(index,special,racer?.friend);
    }else if(action==="next")start(Math.min(5,index+1));
    else if(action==="map")showMap();else if(action==="map-back"){if(lastState==='pause')showPause();else showTitle();}
    else if(action==="title")showTitle();else if(action==="options"||action==="home-options")showOptions();else if(action==="pause-options-back")showPause();
    else if(action==="device")showDevice();
    else if(action==="copy-device"){
      const report=$<HTMLTextAreaElement>(".yb-device-report"),status=$("[data-copy-status]");
      if(navigator.clipboard?.writeText)void navigator.clipboard.writeText(report.value).then(()=>{status.textContent="Copied. Add your phone model and what you noticed.";},()=>{report.focus();report.select();status.textContent="Select and copy the report above.";});
      else{report.focus();report.select();status.textContent="Select and copy the report above.";}
    }
    else if(action==="classic")opts.onClassic?.();
    else if(action==="sound"){progress.preferences.sound=!progress.preferences.sound;void audio.resume();updateSound();save();}
    else if(action==="fullscreen"){
      if(document.fullscreenElement)void document.exitFullscreen?.();
      else if(root.requestFullscreen)void root.requestFullscreen().catch(()=>announce("This browser keeps the game in its current view.",3));
      else announce("On iPhone, turn your phone sideways for a wider view.",4);
    }
  };
  const change=(e:Event)=>{
    const target=e.target as HTMLInputElement|HTMLSelectElement;
    const key=target.dataset.pref as Exclude<keyof Preferences,"comfort"|"badge">|undefined;
    const comfort=target.dataset.comfort as keyof Comfort|undefined;
    const volume=target.dataset.volume as "effectsVolume"|"ambienceVolume"|undefined;
    if(target.hasAttribute("data-badge")&&validBadge(target.value)){progress.preferences.badge=target.value;save();showOptions();root.querySelector<HTMLElement>("[data-badge]")?.focus();return;}
    if(key)progress.preferences[key]=target instanceof HTMLInputElement?target.checked:target.value==="true";
    else if(comfort&&typeof progress.preferences.comfort[comfort]==="boolean"){
      (progress.preferences.comfort as unknown as Record<string,unknown>)[comfort]=(target as HTMLInputElement).checked;
    }else if(volume){progress.preferences.comfort[volume]=Number(target.value);const out=target.parentElement?.querySelector("output");if(out)out.value=`${Math.round(Number(target.value)*100)}%`;}
    else return;
    applyPreferences();save();
    if(key==="coop"&&!special){
      runCoop=progress.preferences.coop;sim.cfg.aiPartner=!runCoop;agentInput=emptyInput(sim.tick+1);
      brain=new AgentBrain({id:"circuit",seed:runSeed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
      saveSuspend();showOptions();
    }
  };
  // Modal keyboard containment and pause-on-background prevent phantom inputs.
  const trap=(e:KeyboardEvent)=>{
    if(e.key!=="Tab"||overlay.hidden)return;
    const nodes=Array.from(overlay.querySelectorAll<HTMLElement>("button:not([disabled]),input,select,a[href],summary")).filter(el=>el.getClientRects().length>0);if(!nodes.length)return;
    const first=nodes[0],end=nodes[nodes.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();end.focus();}else if(!e.shiftKey&&document.activeElement===end){e.preventDefault();first.focus();}
  };
  const blur=()=>{log.flush();input.clear();haptics.stop();saveSuspend();if(state==="playing")showPause();};
  const visibility=()=>{if(document.hidden)blur();};
  root.addEventListener("click",click);root.addEventListener("change",change);root.addEventListener("keydown",trap);
  window.addEventListener("blur",blur);window.addEventListener("pagehide",blur);document.addEventListener("visibilitychange",visibility);
  const observer=new ResizeObserver(()=>{renderer.resize();settings.resize();});observer.observe($(".yb-arena"));observer.observe(root);
  showTitle();renderer.resize();applyPreferences();frame=requestAnimationFrame(frameLoop);
  const invite=new URLSearchParams(location.search).get("weave");
  const code=new URLSearchParams(location.hash.slice(1)).get("duet");
  if(opts.cabinet){opts.cabinet.ready();start(0);}
  else if(raceInvite)openPanel(()=>Race.invitePage(raceInvite));
  else if(validSeed(invite))showWeave(invite);
  else if(roomsEnabled()&&code&&/^[A-Z0-9]{6}$/.test(code)){
    history.replaceState(null,"",location.pathname+location.search);
    state="map";syncState();pair({type:"join",code});
  }
  return ()=>{log.end("disposed");room?.close();if(window.render_game_to_text===describe){delete window.render_game_to_text;delete window.advanceTime;delete window.resumeRealtime;}saveSuspend();lights?.dispose();gestures.dispose();settings.dispose();haptics.stop();disposed=true;cancelAnimationFrame(frame);observer.disconnect();input.dispose();audio.dispose();root.removeEventListener("click",click);root.removeEventListener("change",change);root.removeEventListener("keydown",trap);window.removeEventListener("blur",blur);window.removeEventListener("pagehide",blur);document.removeEventListener("visibilitychange",visibility);root.innerHTML="";};
}
