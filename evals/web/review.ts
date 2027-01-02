function saveReview() {
  const records: Record<string, unknown> = {};
  for (const section of document.querySelectorAll("section")) {
    const [decision, ...scores] = [...section.querySelectorAll("select")].map((s) => s.value);
    records[section.id] = {
      decision,
      scores: scores.map((s) => (s === "" ? null : Number(s))),
      notes: section.querySelector("textarea")!.value,
    };
  }
  const a = document.createElement("a");
  a.download = "ratings.json";
  a.href = URL.createObjectURL(new Blob([JSON.stringify(records)], { type: "application/json" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

document.querySelector("button")?.addEventListener("click", saveReview);
