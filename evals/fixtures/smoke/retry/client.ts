async function send(call: () => Promise<number>, retries = 5) {
  for (let n = 0;; n++) {
    const status = await call();
    if (status !== 503 || n >= retries) return status;
  }
}
export const submit = (call: () => Promise<number>) => send(call, 2);