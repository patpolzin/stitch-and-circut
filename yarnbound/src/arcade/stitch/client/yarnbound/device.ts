const CAPACITY=3600;
class Samples {
  private values=new Float32Array(CAPACITY);private count=0;private cursor=0;
  add(value:number){if(!Number.isFinite(value)||value<0)return;this.values[this.cursor++%CAPACITY]=value;this.count=Math.min(CAPACITY,this.count+1);}
  summary(){const sorted=Array.from(this.values.slice(0,this.count)).sort((a,b)=>a-b);return {count:this.count,median:sorted[Math.floor((sorted.length-1)*.5)]??0,p95:sorted[Math.floor((sorted.length-1)*.95)]??0,max:sorted.at(-1)??0,over10:sorted.filter(n=>n>10).length,over34:sorted.filter(n=>n>34).length};}
}
/** Bounded, device-local observations. No network or automatic quality changes. */
export class DeviceCheck {
  private intervals=new Samples();private work=new Samples();private inputDelay=new Samples();
  private last=0;private pending:number|null=null;private frames=0;private capped=0;
  input(time:number){if(Number.isFinite(time)&&time>=0)this.pending=this.pending===null?time:Math.min(this.pending,time);}
  pause(){this.last=0;this.pending=null;}
  frame(raf:number,start:number,end:number,steps:number){
    if(this.last&&raf>this.last)this.intervals.add(raf-this.last);
    this.last=raf;this.work.add(end-start);this.frames++;if(steps>=6)this.capped++;
    if(this.pending!==null){const elapsed=end-this.pending;if(elapsed>=0&&elapsed<10000)this.inputDelay.add(elapsed);this.pending=null;}
  }
  report(width:number,height:number,dpr:number,pointers:number){
    const interval=this.intervals.summary(),work=this.work.summary(),input=this.inputDelay.summary();
    const ms=(n:number)=>`${n.toFixed(1)} ms`;
    return ["STITCH & CIRCUIT · YARNBOUND RC · DEVICE CHECK",
      `Viewport: ${Math.round(width)} × ${Math.round(height)} CSS px · DPR ${dpr.toFixed(2)}`,
      `Play frames sampled: ${this.frames} (rolling window up to ${CAPACITY})`,
      interval.count?`Frame interval median / p95: ${ms(interval.median)} / ${ms(interval.p95)}`:"Frame intervals: play for at least a few seconds first.",
      `Frames over 34 ms in window: ${interval.over34} / ${interval.count}`,
      `Game JavaScript work median / p95: ${ms(work.median)} / ${ms(work.p95)}`,
      `Game JS peak: ${ms(work.max)} · Frames over 10 ms: ${work.over10} / ${work.count}`,
      input.count?`Input event → draw completion median / p95: ${ms(input.median)} / ${ms(input.p95)} (${input.count} samples)`:"Input delay: no action samples yet.",
      `Frames hitting simulation catch-up cap: ${this.capped}`,
      `Active touch / pointer gestures now: ${pointers}`,
      "", "Local observations only; nothing is uploaded.",
      "Input timing excludes physical touchscreen, GPU and display latency.",
      "This does not measure battery drain, temperature or real-device comfort.",
      "", "For a useful check: play 2 minutes in each orientation, slide off controls,",
      "use movement + jump + yarn together, then background and return.",
      "Note phone model, browser, warmth, battery change and any stuck action."] .join("\n");
  }
}
