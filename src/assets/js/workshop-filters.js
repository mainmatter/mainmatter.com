import { captureWorkshopEvent } from "./workshop-analytics.js";

const filterSlug = value => value.toLowerCase().replaceAll(" ", "-");

const optionFromUrl = (select, slug) =>
  Array.from(select.options).find(option => filterSlug(option.value) === slug)?.value ?? "";

for (const catalog of document.querySelectorAll("[data-workshop-catalog]")) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const filters = catalog.querySelector("[data-workshop-filters]");
  const levelSelect = filters.querySelector("[data-workshop-level]");
  const topicMenu = filters.querySelector("[data-workshop-topics]");
  const topicSummary = topicMenu.querySelector("summary");
  const topicInputs = [...topicMenu.querySelectorAll("[data-workshop-topic]")];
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
  ticketsCheckbox.disabled = !catalog.querySelector("[data-workshop-tickets-available]");

  const selectedTopics = () => topicInputs.filter(input => input.checked).map(input => input.value);

  function readFiltersFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const topicSlugs = new Set(params.getAll("topic"));
    for (const input of topicInputs) input.checked = topicSlugs.has(filterSlug(input.value));
    levelSelect.value = topicInputs.some(input => input.checked)
      ? ""
      : optionFromUrl(levelSelect, params.get("level"));
    ticketsCheckbox.checked = !ticketsCheckbox.disabled && params.get("tickets") === "1";
  }

  function writeFiltersToUrl() {
    const url = new URL(window.location.href);
    const activeFilters = {
      level: filterSlug(levelSelect.value),
      tickets: !ticketsCheckbox.disabled && ticketsCheckbox.checked ? "1" : "",
    };

    for (const [name, value] of Object.entries(activeFilters)) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    url.searchParams.delete("topic");
    for (const topic of selectedTopics()) url.searchParams.append("topic", filterSlug(topic));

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
    const activeTopics = selectedTopics();
    topicSummary.textContent =
      activeTopics.length > 1
        ? `${activeTopics.length} topics selected`
        : (activeTopics[0] ?? "All topics");
    const individualsOnly = !ticketsCheckbox.disabled && ticketsCheckbox.checked;
    const visibleCards = [];

    for (const card of cards) {
      const matchesLevel = !level || card.dataset.level === level;
      const matchesTopic = !activeTopics.length || activeTopics.includes(card.dataset.topic);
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
    if (target === levelSelect && levelSelect.value) {
      for (const input of topicInputs) input.checked = false;
    }
    if (topicInputs.includes(target) && target.checked) levelSelect.value = "";
    writeFiltersToUrl();
    updateResults(true, filterNames.get(target));
  });

  document.addEventListener("click", ({ target }) => {
    if (topicMenu.open && !topicMenu.contains(target)) topicMenu.open = false;
  });

  topicMenu.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !topicMenu.open) return;
    event.preventDefault();
    topicMenu.open = false;
    topicSummary.focus();
  });

  window.addEventListener("popstate", () => {
    readFiltersFromUrl();
    updateResults(false);
  });

  readFiltersFromUrl();
  updateResults(false);
  filters.hidden = false;
}
