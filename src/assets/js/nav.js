const alignMenuToggle = (menu, trigger) => {
  const { left, top } = trigger.getBoundingClientRect();
  menu.style.setProperty("--toggle-left", `${left}px`);
  menu.style.setProperty("--toggle-top", `${top}px`);
};

const setupMobileMenu = (menu, trigger) => {
  const list = menu.querySelector(".nav__list");
  let background = [];

  menu.addEventListener("beforetoggle", ({ newState }) => {
    if (newState === "open") {
      alignMenuToggle(menu, trigger);
      menu.setAttribute("data-animated", "");
      return;
    }

    for (const element of background) element.inert = false;
    background = [];
  });

  menu.addEventListener("toggle", ({ newState }) => {
    if (newState !== "open") return;

    list.scrollTop = 0;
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

  const clearHover = () => {
    openedOnHover = false;
    window.clearTimeout(closeTimeout);
  };

  trigger.addEventListener("pointerenter", event => {
    if (event.pointerType !== "mouse" || dropdown.matches(":popover-open")) return;

    dropdown.showPopover({ source: trigger });
    openedOnHover = true;
  });

  trigger.addEventListener("click", event => {
    if (!openedOnHover) return;

    event.preventDefault();
    clearHover();
  });

  item.addEventListener("pointerenter", () => window.clearTimeout(closeTimeout));
  item.addEventListener("pointerleave", event => {
    if (event.pointerType !== "mouse" || !openedOnHover) return;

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
    if (newState === "closed") clearHover();
  });
};

const nav = document.querySelector(".nav");
if (nav) {
  const menu = nav.querySelector("#nav-menu");
  const menuTrigger = nav.querySelector('[popovertargetaction="show"]');
  setupMobileMenu(menu, menuTrigger);
  nav.querySelectorAll(".nav__expandable").forEach(setupDropdown);

  const updateOpenMenu = event => {
    if (
      event.type === "resize" &&
      menu.hasAttribute("data-animated") &&
      !menuTrigger.getClientRects().length
    ) {
      menu.removeAttribute("data-animated");
    }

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

  let scrollPending = false;
  const updateScrollState = () => {
    scrollPending = false;
    if (window.scrollY > 24) nav.classList.add("nav__scrolled");
    else if (window.scrollY <= 4) nav.classList.remove("nav__scrolled");
  };

  const handleScroll = () => {
    if (scrollPending) return;
    scrollPending = true;
    window.requestAnimationFrame(updateScrollState);
  };

  updateScrollState();
  window.addEventListener("scroll", handleScroll, { passive: true });
}
