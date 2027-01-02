export type Resource={label:string};
export type Lease={value:Resource; release:()=>void};
export type Contract=(open:(key:string)=>Promise<Resource>,close:(value:Resource)=>void)=>{
  acquire:(key:string)=>{ready:Promise<Lease>;cancel:()=>void};
};