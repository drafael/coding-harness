export type Settings={limit:number; enabled:boolean; tag:string};
export type Layer={ [K in keyof Settings]?:Settings[K]|null };
export type Profile=Layer & {parent?:string};
export type Contract=(profiles:Readonly<Record<string,Profile>>, selected:string, override:Layer)=>Settings;
export const factory=Object.freeze({limit:10,enabled:true,tag:'base'});