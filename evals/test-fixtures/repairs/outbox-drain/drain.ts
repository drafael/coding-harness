export async function drain(q: string[], send: (job: string) => Promise<void>) {
  while (q.length) {
    await send(q[0]);
    q.shift();
  }
}
