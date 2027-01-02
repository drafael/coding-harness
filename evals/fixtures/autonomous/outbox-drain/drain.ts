export async function drain(queue:string[],deliver:(job:string)=>Promise<void>) {
  while(queue.length) await deliver(queue.shift()!);
}