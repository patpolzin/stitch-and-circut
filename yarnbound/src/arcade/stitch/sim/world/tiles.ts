import { TILE } from "../core/constants";
import type { AABB } from "../core/math";
import type { MovingPlatform } from "./mechanisms";

/** Table 6.1's terrain nouns — the level dictionary, nothing more. */
export enum Tile {
  Empty = 0,
  Solid = 1,      // solid knit
  OneWay = 2,     // one-way stitch
  Needle = 3,     // needle pit — death
  Water = 4,      // water short — pops strands
  BeltL = 5,      // moving loom-belt
  BeltR = 6,
  Latchable = 7,  // fabric tagged latchable (§3.2.2)
  SlopeUp = 8,
  SlopeDown = 9,
}

export interface MoveResult {
  x: number;
  y: number;
  hitX: boolean;
  hitY: boolean;
  grounded: boolean;
  groundTile: Tile;
  wallDir: -1 | 0 | 1;
}

export class Tilemap {
  platforms:MovingPlatform[]=[];
  readonly hasSlopes:boolean;
  readonly cols: number;
  readonly rows: number;
  constructor(private grid: Tile[][],readonly modern=false) {
    this.rows = grid.length;
    this.cols = grid[0]?.length ?? 0;
    this.hasSlopes=grid.some(row=>row.some(t=>t===Tile.SlopeUp||t===Tile.SlopeDown));
  }

  at(cx: number, cy: number): Tile {
    if (cy < 0) return Tile.Empty;
    // Outside the strip horizontally, and below it, is solid — the world
    // has edges and the void is not an exit.
    if (cx < 0 || cx >= this.cols || cy >= this.rows) return Tile.Solid;
    return this.grid[cy][cx];
  }

  get widthPx(): number {
    return this.cols * TILE;
  }
  get heightPx(): number {
    return this.rows * TILE;
  }

  private solidAt(cx: number, cy: number,box?:AABB): boolean {
    const tile=this.at(cx,cy);
    if(tile===Tile.Solid||(this.modern&&(tile===Tile.BeltL||tile===Tile.BeltR)))return true;
    if(box&&(tile===Tile.SlopeUp||tile===Tile.SlopeDown)){
      const x=tile===Tile.SlopeUp?Math.min((cx+1)*TILE,box.x+box.w):Math.max(cx*TILE,box.x);
      return box.y+box.h>this.slopeY(cx,cy,x)+.02&&box.y<(cy+1)*TILE;
    }
    return false;
  }

  slopeY(cx:number,cy:number,x:number):number {
    const u=Math.max(0,Math.min(TILE,x-cx*TILE));
    return cy*TILE+(this.at(cx,cy)===Tile.SlopeUp?TILE-u:u);
  }

  /** Highest walkable surface in a narrow vertical band, using the full feet. */
  floor(box:AABB,near:number,above:number,below:number,drop=false):{y:number;tile:Tile}|null {
    let best:{y:number;tile:Tile}|null=null;
    const take=(y:number,tile:Tile)=>{if(y>=near-above-.05&&y<=near+below+.05&&(!best||y<best.y))best={y,tile};};
    for(let cy=Math.floor((near-above)/TILE)-1;cy<=Math.floor((near+below)/TILE);cy++){
      for(let cx=Math.floor(box.x/TILE);cx<=Math.floor((box.x+box.w-.01)/TILE);cx++){
        const tile=this.at(cx,cy);
        if(tile===Tile.SlopeUp||tile===Tile.SlopeDown){
          const x=tile===Tile.SlopeUp?Math.min((cx+1)*TILE,box.x+box.w-.01):Math.max(cx*TILE,box.x);
          take(this.slopeY(cx,cy,x),tile);
        }else if(tile===Tile.Solid||tile===Tile.BeltL||tile===Tile.BeltR||(!drop&&tile===Tile.OneWay))take(cy*TILE,tile);
      }
    }
    return best;
  }

  platformUnder(box:AABB,tolerance=1.5):MovingPlatform|undefined {
    return this.platforms.find(p=>box.x+box.w>p.x+.01&&box.x<p.x+p.w-.01&&Math.abs(box.y+box.h-p.y)<=tolerance);
  }

  move(box:AABB,dx:number,dy:number,opts:{drop:boolean;prevBottom:number;groundSnap?:number;ignorePlatforms?:boolean}):MoveResult {
    const nearPlatform=!opts.ignorePlatforms&&this.platforms.some(p=>
      Math.max(box.x,box.x+dx)+box.w>=Math.min(p.x,p.x-p.dx)&&
      Math.min(box.x,box.x+dx)<=Math.max(p.x,p.x-p.dx)+p.w&&
      Math.max(box.y,box.y+dy)+box.h+2>=Math.min(p.y,p.y-p.dy)&&
      Math.min(box.y,box.y+dy)<=Math.max(p.y,p.y-p.dy)+p.h);
    if(!this.hasSlopes&&!nearPlatform&&!opts.groundSnap)return this.moveGrid(box,dx,dy,opts);
    let result:MoveResult={x:box.x,y:box.y,hitX:false,hitY:false,grounded:false,groundTile:Tile.Empty,wallDir:0};
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/4)),sx=dx/steps,sy=dy/steps;
    let grounded=!!opts.groundSnap;
    for(let i=0;i<steps;i++){
      const at={...box,x:result.x,y:result.y},feet=at.y+box.h;
      // Follow a ramp upward before checking its side; no whole-tile auto-step.
      if(grounded&&dy>=0&&!opts.drop){
        const ramp=this.floor({...at,x:at.x+sx},feet,Math.abs(sx)+.2,0);
        if(ramp&&ramp.y<feet){
          const lifted={...at,x:at.x+sx,y:ramp.y-box.h-.01};
          if(!this.touches(lifted,Tile.Solid))at.y=lifted.y;
        }
      }
      const r=this.moveGrid(at,result.hitX?0:sx,result.hitY?0:sy,{...opts,prevBottom:Math.min(opts.prevBottom,at.y+box.h)});
      const end={...box,x:r.x,y:r.y},endFeet=r.y+box.h;
      let floorY=Infinity,tile=Tile.Empty;
      if(dy>=0){
        const follow=grounded&&!opts.drop?Math.max(opts.groundSnap??0,this.hasSlopes?Math.abs(sx)+.1:0):0;
        const floor=this.floor(end,at.y+box.h,0,Math.max(0,endFeet-at.y-box.h)+follow,opts.drop);
        if(floor&&endFeet+follow>=floor.y-.05){floorY=floor.y;tile=floor.tile;}
        if(!opts.drop&&!opts.ignorePlatforms)for(const p of this.platforms){
          if(end.x+box.w<=p.x||end.x>=p.x+p.w)continue;
          const crossed=opts.prevBottom<=p.y-p.dy+.5&&endFeet>=p.y-.05;
          const held=Math.abs(at.y+box.h-p.y)<1.5&&endFeet>=p.y-.05;
          if((crossed||held)&&p.y<floorY){floorY=p.y;tile=Tile.OneWay;}
        }
      }
      if(Number.isFinite(floorY)){r.y=floorY-box.h-.01;r.hitY=true;r.grounded=true;r.groundTile=tile;}
      grounded=r.grounded;
      result={...r,hitX:result.hitX||r.hitX,hitY:result.hitY||r.hitY,wallDir:r.wallDir||result.wallDir};
    }
    const settled={...box,x:result.x,y:result.y},foot=result.y+box.h;
    const floor=this.floor(settled,foot,0,1.05,opts.drop),platform=!opts.drop&&!opts.ignorePlatforms?this.platformUnder(settled):undefined;
    result.grounded=!!floor||!!platform;
    if(floor)result.groundTile=floor.tile;else if(platform)result.groundTile=Tile.OneWay;
    return result;
  }

  /**
   * Move an AABB by (dx, dy) against the grid — horizontal pass then
   * vertical, sub-stepped so nothing tunnels even when a tow or a pop
   * flings a body faster than a tile per tick.
   */
  private moveGrid(box: AABB, dx: number, dy: number, opts: { drop: boolean; prevBottom: number }): MoveResult {
    let x = box.x;
    let y = box.y;
    let hitX = false;
    let hitY = false;
    let wallDir: -1 | 0 | 1 = 0;

    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (TILE / 2)));
    const sx = dx / steps;
    const sy = dy / steps;

    for (let i = 0; i < steps; i++) {
      // ── horizontal ──
      if (sx !== 0 && !hitX) {
        const nx = x + sx;
        const edge = sx > 0 ? nx + box.w : nx;
        const cx = Math.floor(edge / TILE);
        const cy0 = Math.floor(y / TILE);
        const cy1 = Math.floor((y + box.h - 0.01) / TILE);
        let blocked = false;
        for (let cy = cy0; cy <= cy1; cy++) {
          if (this.solidAt(cx, cy,{...box,x:nx,y})) blocked = true;
        }
        if (blocked) {
          hitX = true;
          wallDir = sx > 0 ? 1 : -1;
          x = sx > 0 ? cx * TILE - box.w - 0.01 : (cx + 1) * TILE + 0.01;
        } else {
          x = nx;
        }
      } else if (hitX) {
        // stay put horizontally
      } else {
        x += sx;
      }

      // ── vertical ──
      if (!hitY) {
        const ny = y + sy;
        if (sy > 0) {
          const bottom = ny + box.h;
          const cy = Math.floor(bottom / TILE);
          const cx0 = Math.floor(x / TILE);
          const cx1 = Math.floor((x + box.w - 0.01) / TILE);
          let blocked = false;
          for (let cx = cx0; cx <= cx1; cx++) {
            const t = this.at(cx, cy);
            if (t === Tile.Solid || t === Tile.BeltL || t === Tile.BeltR) blocked = true;
            else if (
              t === Tile.OneWay &&
              !opts.drop &&
              opts.prevBottom <= cy * TILE + 0.5
            ) {
              blocked = true;
            }
          }
          if (blocked) {
            hitY = true;
            y = cy * TILE - box.h - 0.01;
          } else {
            y = ny;
          }
        } else if (sy < 0) {
          const cy = Math.floor(ny / TILE);
          const cx0 = Math.floor(x / TILE);
          const cx1 = Math.floor((x + box.w - 0.01) / TILE);
          let blocked = false;
          for (let cx = cx0; cx <= cx1; cx++) {
            if (this.solidAt(cx, cy,{...box,x,y:ny})) blocked = true;
          }
          if (blocked) {
            hitY = true;
            y = (cy + 1) * TILE + 0.01;
          } else {
            y = ny;
          }
        }
      }
    }

    // Grounded probe: 1px below the settled feet.
    const bottom = y + box.h + 1;
    const cy = Math.floor(bottom / TILE);
    const cx0 = Math.floor(x / TILE);
    const cx1 = Math.floor((x + box.w - 0.01) / TILE);
    let grounded = false;
    let groundTile = Tile.Empty;
    for (let cx = cx0; cx <= cx1; cx++) {
      const t = this.at(cx, cy);
      const supports =
        t === Tile.Solid ||
        t === Tile.BeltL ||
        t === Tile.BeltR ||
        (t === Tile.OneWay && !opts.drop && y + box.h <= cy * TILE + 0.5);
      if (supports) {
        grounded = true;
        if (t !== Tile.Solid) groundTile = t;
        else if (groundTile === Tile.Empty) groundTile = t;
      }
    }
    return { x, y, hitX, hitY, grounded, groundTile, wallDir };
  }

  /** Do any of the tiles under this box match the given tile kind? */
  touches(box: AABB, kind: Tile): boolean {
    const cx0 = Math.floor(box.x / TILE);
    const cx1 = Math.floor((box.x + box.w - 0.01) / TILE);
    const cy0 = Math.floor(box.y / TILE);
    const cy1 = Math.floor((box.y + box.h - 0.01) / TILE);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        if (kind===Tile.Solid?this.solidAt(cx,cy,box):this.at(cx, cy) === kind) return true;
      }
    }
    return false;
  }

  /** Is there a latchable surface (solid or tagged fabric) at this point? */
  latchTargetAt(x: number, y: number): "solid" | "fabric" | null {
    const t = this.at(Math.floor(x / TILE), Math.floor(y / TILE));
    if (t === Tile.Latchable) return "fabric";
    return null;
  }
}
