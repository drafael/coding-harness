export type State=readonly [reader:string,writer:string];
export type Edge=readonly [component:0|1,from:string,to:string];
export type Contract=(start:State,goal:State,allowed:readonly State[],edges:readonly Edge[])=>number[]|null;