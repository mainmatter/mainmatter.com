function durationInHours(duration) {
  const length = Number.parseFloat(duration);
  return duration.includes("hour") ? length : length * 24;
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

for (const catalog of document.querySelectorAll("[data-workshop-catalog]")) {
  const filters = catalog.querySelector("[data-workshop-filters]");
  const levelButtons = [...filters.querySelectorAll("[data-workshop-level]")];
  const durationSelect = filters.querySelector("[data-workshop-duration]");
  const ticketsOnly = filters.querySelector("[data-workshop-tickets-only]");
  const count = filters.querySelector("[data-workshop-count]");
  const empty = catalog.querySelector("[data-workshop-empty]");
  const cards = [...catalog.querySelectorAll("[data-workshop-card]")];
  const durations = new Set(cards.map(card => card.dataset.duration).filter(Boolean));
  const cardAnimations = [];
  let level = "";

  for (const duration of [...durations].sort((a, b) => durationInHours(a) - durationInHours(b))) {
    durationSelect.add(new Option(duration, duration));
  }

  function updateResults(animate = true) {
    const previousPositions = new Map();
    const shouldAnimate =
      animate && !reducedMotion.matches && typeof catalog.animate === "function";

    if (shouldAnimate) {
      for (const card of cards) {
        if (!card.hidden) previousPositions.set(card, card.getBoundingClientRect());
      }
    }

    for (const animation of cardAnimations) animation.cancel();
    cardAnimations.length = 0;

    const duration = durationSelect.value;
    const visibleCards = [];

    for (const card of cards) {
      const matchesLevel = !level || card.dataset.level === level;
      const matchesDuration = !duration || card.dataset.duration === duration;
      const matchesTickets =
        !ticketsOnly.checked || card.querySelector("[data-workshop-tickets-available]") !== null;
      card.hidden = !(matchesLevel && matchesDuration && matchesTickets);
      if (!card.hidden) visibleCards.push(card);
    }

    const visibleCount = visibleCards.length;
    count.textContent = `${visibleCount} ${visibleCount === 1 ? "workshop" : "workshops"}`;
    empty.hidden = visibleCount !== 0;

    if (!shouldAnimate) return;

    // Measure the new grid before starting any transforms.
    const currentPositions = visibleCards.map(card => [card, card.getBoundingClientRect()]);
    const timing = { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" };

    for (const [card, position] of currentPositions) {
      const previous = previousPositions.get(card);
      if (!previous) {
        cardAnimations.push(
          card.animate(
            [
              { opacity: 0, transform: "translateY(0.5rem)" },
              { opacity: 1, transform: "none" },
            ],
            timing
          )
        );
        continue;
      }

      const x = previous.left - position.left;
      const y = previous.top - position.top;
      if (x || y) {
        cardAnimations.push(
          card.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], timing)
        );
      }
    }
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

  durationSelect.addEventListener("change", () => updateResults());
  ticketsOnly.addEventListener("change", () => updateResults());
  updateResults(false);
  filters.hidden = false;
}
