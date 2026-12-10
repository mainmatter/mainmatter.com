import { captureWorkshopEvent } from "./workshop-analytics.js";

const filterSlug = value => value.toLowerCase().replaceAll(" ", "-");

const optionFromUrl = (select, slug) =>
  Array.from(select.options).find(option => filterSlug(option.value) === slug)?.value ?? "";

for (const catalog of document.querySelectorAll("[data-workshop-catalog]")) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const filters = catalog.querySelector("[data-workshop-filters]");
  const levelSelect = filters.querySelector("[data-workshop-level]");
  const topicSelect = filters.querySelector("[data-workshop-topic]");
  const ticketsCheckbox = filters.querySelector("[data-workshop-tickets-only]");
  const filterNames = new Map([
    [levelSelect, "level"],
    ...Array.from(filters.querySelectorAll("[data-workshop-topic]"), input => [input, "topic"]),
    [ticketsCheckbox, "ticket_availability"],
  ]);
  const count = filters.querySelector("[data-workshop-count]");
  const empty = catalog.querySelector("[data-workshop-empty]");
  const cards = [...catalog.querySelectorAll("[data-workshop-card]")];
  const cardAnimations = [];
  const topics = new Set(cards.map(card => card.dataset.topic).filter(Boolean));
  for (const topic of [...topics].sort()) {
    topicSelect.add(new Option(topic, topic));
  }
  ticketsCheckbox.disabled = !catalog.querySelector("[data-workshop-tickets-available]");

  function readFiltersFromUrl() {
    const params = new URLSearchParams(window.location.search);
    topicSelect.value = optionFromUrl(topicSelect, params.get("topic"));
    levelSelect.value = topicSelect.value ? "" : optionFromUrl(levelSelect, params.get("level"));
    ticketsCheckbox.checked = !ticketsCheckbox.disabled && params.get("tickets") === "1";
  }

  function writeFiltersToUrl() {
    const url = new URL(window.location.href);
    const activeFilters = {
      level: filterSlug(levelSelect.value),
      topic: filterSlug(topicSelect.value),
      tickets: !ticketsCheckbox.disabled && ticketsCheckbox.checked ? "1" : "",
    };

    for (const [name, value] of Object.entries(activeFilters)) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }

    if (url.href !== window.location.href) window.history.pushState(window.history.state, "", url);
  }

  function updateResults(animate = true, changedFilter) {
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

    const level = levelSelect.value;
    const topic = topicSelect.value;
    const individualsOnly = !ticketsCheckbox.disabled && ticketsCheckbox.checked;
    const visibleCards = [];

    for (const card of cards) {
      const matchesLevel = !level || card.dataset.level === level;
      const matchesTopic = !topic || card.dataset.topic === topic;
      const matchesBooking =
        !individualsOnly || card.querySelector("[data-workshop-tickets-available]");
      card.hidden = !(matchesLevel && matchesTopic && matchesBooking);
      if (!card.hidden) visibleCards.push(card);
    }

    const visibleCount = visibleCards.length;
    count.textContent = `${visibleCount} ${visibleCount === 1 ? "workshop" : "workshops"}`;
    empty.hidden = visibleCount !== 0;
    if (changedFilter) {
      const activeTopicSlugs = Array.from(
        filters.querySelectorAll("select[data-workshop-topic], input[data-workshop-topic]:checked"),
        control => filterSlug(control.value)
      ).filter(Boolean);
      captureWorkshopEvent("workshop_filter_changed", {
        filter: changedFilter,
        level: filterSlug(level) || "all",
        topic: activeTopicSlugs.join(",") || "all",
        tickets_only: individualsOnly,
        result_count: visibleCount,
      });
    }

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

  filters.addEventListener("change", ({ target }) => {
    if (target === levelSelect && levelSelect.value) topicSelect.value = "";
    if (target === topicSelect && topicSelect.value) levelSelect.value = "";
    writeFiltersToUrl();
    updateResults(true, filterNames.get(target));
  });

  window.addEventListener("popstate", () => {
    readFiltersFromUrl();
    updateResults(false);
  });

  readFiltersFromUrl();
  updateResults(false);
  filters.hidden = false;
}
