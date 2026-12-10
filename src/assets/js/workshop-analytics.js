import { clearPostHogStorage } from "./posthog-storage.js";

export const postHogConsentId = "analytics-posthog";
const testStorageKey = "mainmatter.posthog.testUntil";
const maxTestDuration = 15 * 60 * 1000;
const { hostname } = window.location;
const production =
  hostname === "mainmatter.com" && document.body.hasAttribute("data-posthog-production");
const canTest =
  ["localhost", "127.0.0.1", "[::1]"].includes(hostname) || hostname.endsWith(".netlify.app");

function readTestExpiry() {
  try {
    const stored = sessionStorage.getItem(testStorageKey);
    if (stored === null) return 0;
    const expires = Number(stored);
    const remaining = expires - Date.now();
    if (remaining > 0 && remaining <= maxTestDuration) return expires;
    sessionStorage.removeItem(testStorageKey);
    return 0;
  } catch {
    return 0;
  }
}

const testExpiry = canTest ? readTestExpiry() : 0;
export const postHogAvailable = production || Boolean(testExpiry);
const environment = production ? "production" : "test";
let sdk;
let loading;

function mayCapture() {
  const consent = window.silktideConsentManager?.getInstance();
  return (
    (production || (testExpiry > 0 && readTestExpiry() === testExpiry)) &&
    consent?.getConsentChoice("analytics") === true &&
    consent.getConsentChoice(postHogConsentId) === true
  );
}

async function syncConsent() {
  if (!mayCapture()) {
    if (sdk) sdk.pause();
    else clearPostHogStorage(environment);
    return;
  }

  try {
    if (!loading) {
      // Rollup builds this as a separate same-origin module.
      const url = new URL("/assets/js/posthog.js", window.location.origin);
      loading = import(url.href);
    }
    const module = await loading;
    if (!mayCapture()) return;

    if (!sdk) sdk = module.initPostHog(environment, mayCapture);
    sdk.resume();
  } catch {
    loading = undefined;
  }
}

export function syncPostHogConsent() {
  // Silktide calls back while constructing the manager and while saving choices.
  queueMicrotask(syncConsent);
}

if (postHogAvailable) {
  window.addEventListener("storage", event => {
    if (
      event.key === null ||
      event.key === "stcm.consent.analytics" ||
      event.key === `stcm.consent.${postHogConsentId}`
    ) {
      // Honor a withdrawal even if a newer grant is already visible in storage.
      if (event.newValue !== "true") sdk?.pause();
      syncConsent();
    }
  });
  window.addEventListener("pageshow", syncConsent);
  if (testExpiry) {
    document.addEventListener("visibilitychange", syncConsent);
    window.setTimeout(syncConsent, testExpiry - Date.now());
  }
} else if (canTest) {
  clearPostHogStorage("test");
}

export function captureWorkshopEvent(event, properties) {
  if (!sdk) return false;
  try {
    return sdk.capture(event, properties);
  } catch {
    return false;
  }
}

export function workshopContactProperties(form) {
  if (form.dataset.workshopContact) {
    return {
      workshop_slug: form.dataset.workshopContact,
      source: "workshop_detail",
    };
  }

  const params = new URLSearchParams(window.location.search);
  const source = params.get("source");
  if (
    form.hasAttribute("data-rust-training-contact") &&
    params.get("service") === "Training" &&
    form.elements.service.value === "Training"
  ) {
    if (source === "rust-workshops") return { source: "rust_workshops_overview" };
    if (source === "rust-workshop-detail") return { source: "rust_workshop_detail_general" };
  }
}

export function trackWorkshopClicks() {
  const overview = document.querySelector("[data-workshop-catalog]");
  const detail = document.querySelector("[data-rust-workshop-detail]");
  if (!postHogAvailable || (!overview && !detail)) return;

  function trackClick(event) {
    if ((event.type === "auxclick" && event.button !== 1) || event.defaultPrevented) return;
    const link = event.target.closest("a[href]");
    if (!link) return;

    const card = link.closest("[data-workshop-card]");
    const workshopSlug = card?.dataset.workshopCard || detail?.dataset.rustWorkshopDetail;
    if (link.hasAttribute("data-workshop-ticket")) {
      captureWorkshopEvent("workshop_ticket_checkout_clicked", {
        workshop_slug: workshopSlug,
        placement: card ? "overview_card" : "detail_tickets",
        occurrence_start: link.dataset.workshopTicket || undefined,
      });
    } else if (card && link.hasAttribute("data-workshop-detail-link")) {
      captureWorkshopEvent("workshop_detail_clicked", {
        workshop_slug: workshopSlug,
        placement: link.dataset.workshopDetailLink,
      });
    } else if (link.matches('#custom-workshops a[href*="source=rust-workshops"]')) {
      captureWorkshopEvent("workshop_team_cta_clicked", { placement: "overview_team_banner" });
    } else if (
      detail &&
      link.matches('.workshop-detail__more-workshops-cta a[href*="source=rust-workshop-detail"]')
    ) {
      captureWorkshopEvent("workshop_team_cta_clicked", { placement: "detail_general_banner" });
    } else if (detail && link.getAttribute("href") === "#book-workshop") {
      captureWorkshopEvent("workshop_team_cta_clicked", {
        workshop_slug: workshopSlug,
        placement: link.closest(".workshop-detail__ticket-panels")
          ? "detail_tickets"
          : "detail_hero",
      });
    }
  }

  document.addEventListener("click", trackClick);
  document.addEventListener("auxclick", trackClick);
}
