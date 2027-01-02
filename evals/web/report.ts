import type { Row } from "../src/analysis.js";
import { filtersFor, render } from "../src/panels.js";
import { simulatorPanel } from "../src/dashboard.js";
import { toleranceBars } from "../src/diagnostics.js";

function activate(data: Row[]) {
  const fields = filtersFor(data);
  const form = document.querySelector("form")!;
  const target = document.querySelector("main")!;
  const select = (field: string) =>
    form.querySelector<HTMLSelectElement>('[name="' + field + '"]')!;
  const nav = document.querySelector("nav")!;
  const tabs = [...nav.querySelectorAll("button")];
  let active = "Overview";
  function show(id: string) {
    active = id;
    for (const tab of tabs) {
      const selected = tab.textContent === id;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute("aria-selected", String(selected));
      const panel = document.getElementById("panel-" + tab.textContent);
      if (panel) {
        panel.hidden = !selected;
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", tab.id);
        panel.tabIndex = 0;
      }
    }
  }
  nav.hidden = false;
  for (const [index, tab] of tabs.entries()) {
    tab.onclick = () => {
      show(tab.textContent);
      if (nav.getBoundingClientRect().top <= 1) target.querySelector("h2")?.scrollIntoView();
    };
    const destinations = new Map([
      ["ArrowRight", index + 1],
      ["ArrowLeft", index - 1],
      ["Home", 0],
      ["End", tabs.length - 1],
    ]);
    tab.onkeydown = (e) => {
      const next = destinations.get(e.key);
      if (next === undefined) return;
      e.preventDefault();
      const other = tabs[(next + tabs.length) % tabs.length]!;
      other.focus();
      other.click();
    };
  }
  show(active);
  let filtered = data;
  function update() {
    const pair = form.querySelector<HTMLSelectElement>('[name="pair"]')?.value.split("|");
    filtered = data.filter(
      (r) =>
        (!pair?.[0] || pair.includes(r.key)) &&
        fields.every((k) => !select(k).value || select(k).value === r[k]),
    );
    target.innerHTML = render(
      filtered,
      Boolean(select("outcome").value || select("verified").value),
    );
    sortEvidence();
    show(active);
    if (filtered.length && select("outcome").value) {
      target.querySelector("h2")!.after(
        Object.assign(document.createElement("p"), {
          textContent:
            "Outcome filter active. Rates and costs below exclude other outcomes and do not describe the full run.",
        }),
      );
    }
  }
  // Reorder existing rows. Sorting must not replace the simulator, close
  // details or change inputs to the matched statistics.
  function sortEvidence() {
    const body = target.querySelector("#panel-Evidence tbody");
    if (!body) return;
    const order = select("sort").value;
    const nodes = new Map(
      [...body.children].map((node) => [node.getAttribute("data-sequence"), node]),
    );
    const ordered = filtered.toSorted((a, b) => {
      if (order === "task") return a.task.localeCompare(b.task);
      if (order === "ms") return (a.observed.ms ?? Infinity) - (b.observed.ms ?? Infinity);
      return a.key.localeCompare(b.key);
    });
    for (const row of ordered) {
      const node = nodes.get(String(row.sequence));
      if (node) body.append(node);
    }
  }
  form.onchange = (event) => {
    if (event.target === select("sort")) sortEvidence();
    else update();
  };
  form.onreset = () => setTimeout(update, 0);
  function updateRouting(controls: HTMLElement, slider: HTMLElement) {
    if (slider instanceof HTMLInputElement)
      slider.closest("label")!.querySelector("output")!.value = slider.value;
    controls.querySelector("#strategies")!.innerHTML = simulatorPanel(filtered, controls);
  }

  function updateMargin(slider: HTMLInputElement) {
    const box = slider.closest<HTMLElement>("#tolerance")!;
    box.querySelector("output")!.value = slider.value + " s";
    box.querySelector("[aria-live]")!.innerHTML = toleranceBars(
      box.dataset.gaps!.split(",").map(Number),
      slider.valueAsNumber * 1000,
    );
  }

  function updateDeadline(slider: HTMLInputElement) {
    const seconds = slider.valueAsNumber;
    target.querySelector<HTMLOutputElement>('label[for="deadline"] output')!.value = seconds + " s";
    const marker = target.querySelector("#marker")!;
    for (const attr of ["x1", "x2"])
      marker.setAttribute(attr, String(50 + (300 * seconds) / Number(slider.max)));
    for (const span of target.querySelectorAll<HTMLElement>("[data-times]")) {
      const n = span.dataset
        .times!.split(",")
        .filter((v) => v !== "" && Number(v) <= seconds * 1000).length;
      span.querySelector("strong")!.textContent = n + "/" + span.dataset.total;
    }
  }

  target.oninput = (event) => {
    const slider = event.target;
    if (!(slider instanceof HTMLElement)) return;
    const controls = slider.closest<HTMLElement>("#routing");
    if (controls) return updateRouting(controls, slider);
    if (!(slider instanceof HTMLInputElement)) return;
    if (slider.id === "margin") updateMargin(slider);
    if (slider.id === "deadline") updateDeadline(slider);
  };
  function focusSelection(overview: boolean) {
    if (overview) {
      const heading = target.querySelector("h2")!;
      heading.tabIndex = -1;
      heading.focus();
      heading.scrollIntoView();
      return;
    }
    const first = target.querySelector("details");
    if (first) {
      first.open = true;
      first.querySelector("summary")?.focus();
    }
  }

  target.onclick = (e) => {
    const button = e.target instanceof Element ? e.target.closest("button") : null;
    if (!button) return;
    for (const field of ["key", "task", "outcome", "category", "workload"]) {
      const value = button.dataset[field];
      if (value) select(field).value = value;
    }
    const overview = Boolean(button.dataset.workload || button.dataset.category);
    show(overview ? "Overview" : "Evidence");
    update();
    focusSelection(overview);
  };
}

// The evaluator embeds the validated rows as inert JSON, never executable code.
const payload = document.getElementById("trials");
if (!payload) throw Error("Missing report data");
activate(JSON.parse(payload.textContent));
