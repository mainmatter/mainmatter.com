import { resetDetails } from "./accordion.js";

// Scrolling event listener for the sticky nav bar.

const nav = document.querySelector(".nav");
const scrollEnterThreshold = 24;
const scrollExitThreshold = 4;
let isScrollFramePending = false;

const handleScroll = () => {
  if (window.scrollY > scrollEnterThreshold) {
    nav.classList.add("nav__scrolled");
  } else if (window.scrollY <= scrollExitThreshold) {
    nav.classList.remove("nav__scrolled");
  }
};

const dropdowns = nav.querySelectorAll(".nav-popover");
const opensOnHover = nav.classList.contains("nav--rust-workshops");
const mobileMenu = nav.querySelector("#nav-menu");
const mobileMenuTrigger = nav.querySelector(
  '[popovertarget="nav-menu"][popovertargetaction="show"]'
);

const getDropdownTrigger = dropdown => nav.querySelector(`[popovertarget="${dropdown.id}"]`);

const positionDropdown = dropdown => {
  const trigger = getDropdownTrigger(dropdown);
  const left = Math.max(
    16,
    Math.min(trigger.getBoundingClientRect().left, window.innerWidth - dropdown.offsetWidth - 16)
  );
  dropdown.style.setProperty("--nav-popover-left", `${left}px`);
};

dropdowns.forEach(dropdown => {
  dropdown.addEventListener("toggle", ({ newState }) => {
    if (newState === "open") {
      positionDropdown(dropdown);
      return;
    }

    dropdown.querySelectorAll(".nav__nested[open]").forEach(resetDetails);
  });

  if (!opensOnHover) return;

  const trigger = getDropdownTrigger(dropdown);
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
});

window.addEventListener("resize", () => {
  if (
    opensOnHover &&
    mobileMenu.matches(":popover-open") &&
    !mobileMenuTrigger.getClientRects().length
  ) {
    mobileMenu.hidePopover();
  }

  dropdowns.forEach(dropdown => {
    if (!dropdown.matches(":popover-open")) return;
    if (opensOnHover && !getDropdownTrigger(dropdown).getClientRects().length) {
      dropdown.hidePopover();
    } else {
      positionDropdown(dropdown);
    }
  });
});

// Run once immediately to handle reloads mid-page
handleScroll();

window.addEventListener(
  "scroll",
  () => {
    if (isScrollFramePending) {
      return;
    }

    isScrollFramePending = true;
    window.requestAnimationFrame(() => {
      handleScroll();
      isScrollFramePending = false;
    });
  },
  { passive: true }
);
