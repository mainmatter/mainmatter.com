export const postHogConsentId = "analytics-posthog";
export const postHogAvailable =
  window.location.hostname === "mainmatter.com" &&
  document.body.hasAttribute("data-posthog-production");

let sdk;

function analyticsAllowed() {
  return (
    postHogAvailable &&
    window.silktideConsentManager.getInstance()?.getConsentChoice(postHogConsentId) === true
  );
}

export function syncPostHogConsent() {
  // Silktide invokes its callbacks while creating the consent manager.
  queueMicrotask(async () => {
    if (!analyticsAllowed()) {
      sdk?.opt_out_capturing();
      return;
    }

    try {
      if (!sdk) {
        const sdkUrl = new URL("/assets/js/posthog.js", window.location.origin);
        const { default: posthog } = await import(sdkUrl.href);
        if (!analyticsAllowed()) return;

        sdk =
          sdk ||
          posthog.init("phc_yNyZ3byjFbHvqfRmrX4YkAvn2TA7rgRzWvxupnE85jUw", {
            api_host: "https://eu.i.posthog.com",
            persistence: "localStorage",
            person_profiles: "never",
            opt_out_capturing_by_default: true,
            opt_out_persistence_by_default: true,
            advanced_disable_flags: true,
            disable_session_recording: true,
            capture_exceptions: false,
            capture_performance: false,
            capture_dead_clicks: false,
            autocapture: false,
            capture_pageview: true,
            capture_pageleave: true,
            capture_heatmaps: Boolean(document.querySelector("article[data-workshop-analytics]")),
            save_campaign_params: false,
            save_referrer: false,
            mask_personal_data_properties: true,
            disable_capture_url_hashes: true,
            property_denylist: ["$referrer", "$referring_domain", "$search_keyword"],
            before_send(event) {
              if (!event || !analyticsAllowed()) return null;

              const { properties } = event;
              const pageUrl = window.location.origin + document.body.dataset.analyticsPath;
              properties.environment = "production";
              properties.$current_url = pageUrl;
              // Session attribution is populated even with save_referrer disabled.
              for (const key of Object.keys(properties)) {
                if (key.startsWith("$session_entry_")) delete properties[key];
              }
              if (properties.$heatmap_data) {
                properties.$heatmap_data = {
                  [pageUrl]: Object.values(properties.$heatmap_data).flat(),
                };
              }
              return event;
            },
          });
      }
      sdk.opt_in_capturing({ captureEventName: false });
    } catch {
      // Analytics can be blocked by the browser.
    }
  });
}

if (postHogAvailable) {
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === `stcm.consent.${postHogConsentId}`) {
      syncPostHogConsent();
    }
  });
  window.addEventListener("pageshow", syncPostHogConsent);
}

export function captureWorkshopEvent(event, properties, options) {
  if (analyticsAllowed()) sdk?.capture(event, properties, options);
}

export function workshopProperties(workshop) {
  return {
    workshop_slug: workshop.dataset.workshopAnalytics,
    workshop_category: workshop.dataset.workshopCategory,
  };
}

function trackWorkshopLink(event) {
  if (event.defaultPrevented || (event.type === "auxclick" && event.button !== 1)) return;
  const link = event.target.closest("a[data-workshop-detail-link], a[data-workshop-ticket]");
  const workshop = link?.closest("[data-workshop-analytics]");
  if (!workshop) return;

  const properties = workshopProperties(workshop);
  if (link.hasAttribute("data-workshop-ticket")) {
    captureWorkshopEvent(
      "workshop_ticket_checkout_clicked",
      {
        ...properties,
        placement: workshop.matches("article") ? "overview_card" : "detail_tickets",
        occurrence_start: link.dataset.workshopTicket,
      },
      { send_instantly: true }
    );
  } else {
    captureWorkshopEvent(
      "workshop_detail_clicked",
      { ...properties, placement: link.dataset.workshopDetailLink },
      { send_instantly: true }
    );
  }
}

if (postHogAvailable) {
  document.addEventListener("click", trackWorkshopLink);
  document.addEventListener("auxclick", trackWorkshopLink);
}
