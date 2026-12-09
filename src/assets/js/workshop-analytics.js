export const postHogConsentId = "analytics-posthog";
const testStorageKey = "mainmatter.posthog.testUntil";
const maxTestDuration = 15 * 60 * 1000;
const { hostname } = window.location;
const production =
  hostname === "mainmatter.com" && document.body.hasAttribute("data-posthog-production");
const canTest =
  ["localhost", "127.0.0.1", "[::1]"].includes(hostname) || hostname.endsWith(".netlify.app");

function readTestExpiry() {
  if (!canTest) return 0;
  try {
    const expires = Number(sessionStorage.getItem(testStorageKey));
    const remaining = expires - Date.now();
    return remaining > 0 && remaining <= maxTestDuration ? expires : 0;
  } catch {
    return 0;
  }
}

const testExpiry = readTestExpiry();
export const postHogAvailable = production || Boolean(testExpiry);
const environment = production ? "production" : "test";
let sdk;
let loading;

function mayCapture() {
  const consent = window.silktideConsentManager?.getInstance();
  return (
    (production || (Date.now() < testExpiry && readTestExpiry() === testExpiry)) &&
    consent?.getConsentChoice("analytics") === true &&
    consent.getConsentChoice(postHogConsentId) === true
  );
}

async function syncConsent() {
  if (!mayCapture()) {
    sdk?.pause();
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
      syncConsent();
    }
  });
  window.addEventListener("pageshow", syncConsent);
  if (testExpiry) window.setTimeout(syncConsent, testExpiry - Date.now());
}

export function captureWorkshopEvent(event, properties, options) {
  if (!sdk || !mayCapture()) return false;
  try {
    return Boolean(sdk.capture(event, properties, options));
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
  if (
    form.hasAttribute("data-rust-training-contact") &&
    params.get("source") === "rust-workshops" &&
    params.get("service") === "Training" &&
    form.elements.service.value === "Training"
  ) {
    return { source: "rust_workshops_overview" };
  }
}

export function trackWorkshopClicks() {
  const overview = document.querySelector("[data-workshop-catalog]");
  const detail = document.querySelector("[data-rust-workshop-detail]");
  if (!postHogAvailable || (!overview && !detail)) return;
  const navigationCapture = { transport: "sendBeacon", send_instantly: true };

  function trackClick(event) {
    if ((event.type === "auxclick" && event.button !== 1) || event.defaultPrevented) return;
    const link = event.target.closest("a[href]");
    if (!link) return;

    const card = link.closest("[data-workshop-card]");
    const workshopSlug = card?.dataset.workshopCard || detail?.dataset.rustWorkshopDetail;
    if (link.hasAttribute("data-workshop-ticket")) {
      captureWorkshopEvent(
        "workshop_ticket_checkout_clicked",
        {
          workshop_slug: workshopSlug,
          placement: card ? "overview_card" : "detail_tickets",
          occurrence_start: link.dataset.workshopTicket || undefined,
        },
        navigationCapture
      );
    } else if (card && link.hasAttribute("data-workshop-detail-link")) {
      captureWorkshopEvent(
        "workshop_detail_clicked",
        { workshop_slug: workshopSlug, placement: link.dataset.workshopDetailLink },
        navigationCapture
      );
    } else if (
      link.matches('#custom-workshops a[href*="source=rust-workshops"]') ||
      (detail && link.getAttribute("href") === "#book-workshop")
    ) {
      captureWorkshopEvent(
        "workshop_team_cta_clicked",
        {
          workshop_slug: workshopSlug,
          placement: detail
            ? link.closest("#workshop-tickets")
              ? "detail_tickets"
              : "detail_hero"
            : "overview_team_banner",
        },
        navigationCapture
      );
    }
  }

  document.addEventListener("click", trackClick);
  document.addEventListener("auxclick", trackClick);
}
