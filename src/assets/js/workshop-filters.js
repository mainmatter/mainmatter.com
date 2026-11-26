function durationInHours(duration) {
  const length = Number.parseFloat(duration);
  return duration.includes("hour") ? length : length * 24;
}

for (const catalog of document.querySelectorAll("[data-workshop-catalog]")) {
  const filters = catalog.querySelector("[data-workshop-filters]");
  const levelButtons = [...filters.querySelectorAll("[data-workshop-level]")];
  const durationSelect = filters.querySelector("[data-workshop-duration]");
  const ticketsOnly = filters.querySelector("[data-workshop-tickets-only]");
  const count = filters.querySelector("[data-workshop-count]");
  const empty = catalog.querySelector("[data-workshop-empty]");
  const cards = [...catalog.querySelectorAll("[data-workshop-card]")];
  const durations = new Set(cards.map(card => card.dataset.duration).filter(Boolean));
  let level = "";

  for (const duration of [...durations].sort((a, b) => durationInHours(a) - durationInHours(b))) {
    durationSelect.add(new Option(duration, duration));
  }

  function updateResults() {
    const duration = durationSelect.value;
    let visibleCount = 0;

    for (const card of cards) {
      const matchesLevel = !level || card.dataset.level === level;
      const matchesDuration = !duration || card.dataset.duration === duration;
      const matchesTickets =
        !ticketsOnly.checked || card.querySelector("[data-workshop-tickets-available]") !== null;
      card.hidden = !(matchesLevel && matchesDuration && matchesTickets);
      if (!card.hidden) visibleCount++;
    }

    count.textContent = `${visibleCount} ${visibleCount === 1 ? "workshop" : "workshops"}`;
    empty.hidden = visibleCount !== 0;
  }

  for (const button of levelButtons) {
    button.addEventListener("click", () => {
      level = button.dataset.workshopLevel;
      for (const option of levelButtons) {
        option.setAttribute("aria-pressed", String(option === button));
      }
      updateResults();
    });
  }

  durationSelect.addEventListener("change", updateResults);
  ticketsOnly.addEventListener("change", updateResults);
  updateResults();
  filters.hidden = false;
}
