const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

for (const catalog of document.querySelectorAll("[data-workshop-catalog]")) {
  const filters = catalog.querySelector("[data-workshop-filters]");
  const audienceButtons = [...filters.querySelectorAll("[data-workshop-audience]")];
  const offeringLinks = catalog.querySelectorAll("[data-workshop-offering]");
  const grid = catalog.querySelector("#rust-workshop-grid");
  const count = filters.querySelector("[data-workshop-count]");
  const empty = catalog.querySelector("[data-workshop-empty]");
  const cards = [...catalog.querySelectorAll("[data-workshop-card]")];
  const cardAnimations = [];
  let audience = audienceButtons.find(button => button.getAttribute("aria-pressed") === "true")
    ?.dataset.workshopAudience;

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

    const visibleCards = [];

    for (const card of cards) {
      card.hidden =
        audience === "individual" && !card.querySelector("[data-workshop-tickets-available]");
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

  function selectAudience(nextAudience) {
    if (audience === nextAudience) return;

    audience = nextAudience;
    for (const button of audienceButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.workshopAudience === audience));
    }
    updateResults();
  }

  for (const button of audienceButtons) {
    button.addEventListener("click", () => selectAudience(button.dataset.workshopAudience));
  }

  for (const link of offeringLinks) {
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      event.preventDefault();
      selectAudience(link.dataset.workshopOffering);
      grid.focus({ preventScroll: true });
      grid.scrollIntoView({
        block: "nearest",
        behavior: reducedMotion.matches ? "instant" : "smooth",
      });
    });
  }

  updateResults(false);
  filters.hidden = false;
}
