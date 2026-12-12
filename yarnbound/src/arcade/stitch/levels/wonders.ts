import {TILE} from "../sim/core/constants";
import type {LevelDef} from "../sim/world/level";

export type WonderCourse = {
  name:string; secret:string; kind:"seam"|"bells"|"drum"|"cotton"|"repair"|"zipper";
  /** Authored in tile units, converted once at construction. */
  start:number; floor:number; span:number; bow:number; rail:number;
  color:string; shade:string; bright:string;
};

const cards:WonderCourse[]=[
  {name:"Daisy Dash",secret:"The Seed Library",kind:"seam",start:43,floor:20,span:18,bow:6,rail:15,color:"#d6587a",shade:"#824051",bright:"#ffbf43"},
  {name:"Bell Choir",secret:"The Wren’s Nest",kind:"bells",start:8,floor:20,span:21,bow:7,rail:15,color:"#199b84",shade:"#235345",bright:"#ffc34e"},
  {name:"Bobbin Express",secret:"The Spare Parts Loft",kind:"drum",start:33,floor:20,span:19,bow:7,rail:15,color:"#d05e39",shade:"#713d2b",bright:"#82e5ef"},
  {name:"Cloud Post",secret:"The Paper Moon",kind:"cotton",start:9,floor:20,span:23,bow:7,rail:15,color:"#8763b3",shade:"#382e63",bright:"#ffc68f"},
  {name:"Darning Day",secret:"The Button Hospital",kind:"repair",start:9,floor:20,span:21,bow:6,rail:15,color:"#2981aa",shade:"#174761",bright:"#ff9ca2"},
  {name:"Needle Run",secret:"The Star Atlas",kind:"zipper",start:44,floor:20,span:21,bow:7,rail:15,color:"#b45598",shade:"#55233c",bright:"#6af1e4"},
];
export function wonderCourse(level:LevelDef){
  const n=/^yarnbound-([1-6])$/.exec(level.id);
  if(!n||!level.yarnbound)return null;
  const card=cards[Number(n[1])-1];
  if(level.grid[card.floor]?.[card.start]!=="#")return null;
  return {...card,start:card.start*TILE,floor:card.floor*TILE,span:card.span*TILE,bow:card.bow*TILE,rail:card.rail*TILE};
}
