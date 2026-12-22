const alignMenuToggle = (menu, trigger) => {
  const { left, top } = trigger.getBoundingClientRect();
  menu.style.setProperty("--toggle-left", `${left}px`);
  menu.style.setProperty("--toggle-top", `${top}px`);
};

const setupMobileMenu = (menu, trigger) => {
  let background = [];

  menu.addEventListener("beforetoggle", ({ newState }) => {
    if (newState === "open") {
      // Measure before scroll locking changes the viewport width.
      alignMenuToggle(menu, trigger);
      return;
    }

    // Re-enable the opener before the browser restores focus.
    for (const element of background) element.inert = false;
    background = [];
  });

  menu.addEventListener("toggle", ({ newState }) => {
    if (newState !== "open") return;

    menu.querySelector(".nav__list").scrollTop = 0;

    background = document.querySelectorAll(
      "body > :not(.nav, script, [inert]), .nav__wrapper > :not(#nav-menu, [inert])"
    );
    for (const element of background) element.inert = true;
  });
};

const setupDropdown = trigger => {
  const dropdown = trigger.popoverTargetElement;
  if (!dropdown) return;

  const item = trigger.parentElement;
  let openedOnHover = false;
  let closeTimeout;

  trigger.addEventListener("pointerenter", event => {
    if (event.pointerType !== "mouse" || dropdown.matches(":popover-open")) return;

    dropdown.showPopover({ source: trigger });
    openedOnHover = true;
  });

  trigger.addEventListener("click", event => {
    if (!openedOnHover) return;

    // The first click keeps a hovered panel open. Subsequent clicks toggle it natively.
    event.preventDefault();
    openedOnHover = false;
    window.clearTimeout(closeTimeout);
  });

  item.addEventListener("pointerenter", () => window.clearTimeout(closeTimeout));
  item.addEventListener("pointerleave", event => {
    if (event.pointerType !== "mouse" || !openedOnHover) return;

    // Give the pointer time to cross the gap between the trigger and panel.
    closeTimeout = window.setTimeout(() => {
      if (!dropdown.contains(document.activeElement)) dropdown.hidePopover();
    }, 220);
  });

  item.addEventListener("focusout", ({ relatedTarget }) => {
    if (relatedTarget && !item.contains(relatedTarget) && dropdown.matches(":popover-open")) {
      dropdown.hidePopover();
    }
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
  const menu = nav.querySelector("#nav-menu");
  setupMobileMenu(menu, nav.querySelector('[popovertargetaction="show"]'));
  nav.querySelectorAll(".nav__expandable").forEach(setupDropdown);

  const updateOpenMenu = event => {
    const panel = nav.querySelector(":popover-open");
    if (!panel) return;

    const trigger = nav.querySelector(`[popovertarget="${panel.id}"]`);
    if (!trigger.getClientRects().length) {
      panel.hidePopover();
    } else if (panel === menu) {
      if (event.type === "resize") alignMenuToggle(menu, trigger);
    } else {
      const maxLeft = document.documentElement.clientWidth - panel.offsetWidth - 16;
      const left = Math.max(16, Math.min(trigger.getBoundingClientRect().left, maxLeft));
      panel.style.setProperty("--nav-popover-left", `${left}px`);
    }
  };

  nav.addEventListener("toggle", updateOpenMenu, true);
  window.addEventListener("resize", updateOpenMenu);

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
