export function esc(value: unknown) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function seconds(ms: number | null) {
  return ms === null ? "—" : (ms / 1000).toFixed(1) + "s";
}

export function precise(ms: number) {
  return ms < 100 ? ms + " ms" : (ms / 1000).toFixed(2) + " s";
}

export function rate(count: number, total: number) {
  if (!total) return "—";
  return `${count}/${total} · ${Number(((count * 100) / total).toFixed(1))}%`;
}

export function pp(fraction: number) {
  return (100 * fraction).toFixed(1) + " pp";
}

export function unique(values: string[]) {
  return [...new Set(values)].sort();
}

export function color(index: number) {
  if (index === 0) return "#096e76";
  if (index === 1) return "#7046ac";
  return `hsl(${(176 + index * 69) % 360} 60% 37%)`;
}

export function section(title: string, caption: string, body: string) {
  return `<section><h2>${title}</h2><p>${caption}</p>${body}</section>`;
}

export function table(headers: string[], rows: string[]) {
  const columns = headers.map((heading) => `<th>${esc(heading)}</th>`).join("");
  return `<div class="scroll"><table><thead><tr>${columns}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}
