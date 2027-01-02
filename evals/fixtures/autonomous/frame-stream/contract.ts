export type Event={value:string}|{error:'invalid'|'incomplete'};
export type Contract=()=>{push:(chunk:string,final?:boolean)=>Event[]};