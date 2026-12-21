const setupMenu = trigger => {
  const dropdown = trigger.popoverTargetElement;
  if (!dropdown) return;

  const isMobileMenu = dropdown.id === "nav-menu";
  const positionDropdown = () => {
    const left = Math.max(
      16,
      Math.min(trigger.getBoundingClientRect().left, window.innerWidth - dropdown.offsetWidth - 16)
    );
    dropdown.style.setProperty("--nav-popover-left", `${left}px`);
  };

  window.addEventListener("resize", () => {
    if (!dropdown.matches(":popover-open")) return;
    if (!trigger.getClientRects().length) {
      dropdown.hidePopover();
    } else if (!isMobileMenu) {
      positionDropdown();
    }
  });

  if (isMobileMenu) return;

  dropdown.addEventListener("toggle", ({ newState }) => {
    if (newState === "open") positionDropdown();
  });

  const item = trigger.parentElement;
  let openedOnHover = false;
  let closeTimeout;

  trigger.addEventListener("pointerenter", event => {
    if (event.pointerType !== "mouse" || dropdown.matches(":popover-open")) return;

    dropdown.showPopover({ source: trigger });
    openedOnHover = true;
  });

  item.addEventListener("pointerenter", () => window.clearTimeout(closeTimeout));
  item.addEventListener("pointerleave", event => {
    if (event.pointerType !== "mouse" || !openedOnHover) return;

    // Give the pointer time to cross the gap between the trigger and panel.
    closeTimeout = window.setTimeout(() => {
      if (dropdown.matches(":popover-open") && !dropdown.contains(document.activeElement)) {
        dropdown.hidePopover();
      }
    }, 220);
  });

  dropdown.addEventListener("beforetoggle", ({ newState }) => {
    if (newState === "closed") {
      window.clearTimeout(closeTimeout);
      openedOnHover = false;
    }
  });
};

const nav = document.querySelector(".nav");
if (nav) {
  nav.querySelectorAll('[popovertarget]:not([popovertargetaction="hide"])').forEach(setupMenu);

  // Separate thresholds prevent flicker near the top of the page.
  const handleScroll = () => {
    if (window.scrollY > 24) {
      nav.classList.add("nav__scrolled");
    } else if (window.scrollY <= 4) {
      nav.classList.remove("nav__scrolled");
    }
  };

  handleScroll();
  let isScrollFramePending = false;
  window.addEventListener(
    "scroll",
    () => {
      if (isScrollFramePending) return;

      isScrollFramePending = true;
      window.requestAnimationFrame(() => {
        handleScroll();
        isScrollFramePending = false;
      });
    },
    { passive: true }
  );
}
