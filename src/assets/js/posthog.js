import posthog from "posthog-js/no-external";
import { clearPostHogStorage, postHogStorageName, projectToken } from "./posthog-storage.js";

const apiHost = "https://eu.i.posthog.com";
const allowedEvents = new Set([
  "$pageview",
  "$pageleave",
  "$autocapture",
  "$$heatmap",
  "workshop_detail_clicked",
  "workshop_team_cta_clicked",
  "workshop_contact_started",
  "workshop_contact_succeeded",
  "workshop_ticket_checkout_clicked",
  "workshop_filter_changed",
]);
const allowedProperties = [
  "distinct_id",
  "$session_id",
  "$window_id",
  "$pageview_id",
  "$lib",
  "$lib_version",
  "$browser",
  "$device_type",
  "$os",
  "$process_person_profile",
  "$viewport_height",
  "$viewport_width",
  "$prev_pageview_id",
  "$prev_pageview_duration",
  "$prev_pageview_last_scroll_percentage",
  "$prev_pageview_max_scroll_percentage",
  "$prev_pageview_last_content_percentage",
  "$prev_pageview_max_content_percentage",
  "$event_type",
  "$elements_chain",
  "workshop_slug",
  "placement",
  "source",
  "occurrence_start",
  "filter",
  "level",
  "topic",
  "tickets_only",
  "result_count",
];

export function initPostHog(environment, mayCapture) {
  let transport = null;
  const storageName = postHogStorageName(environment);
  const path = document.body.dataset.analyticsPath || "/";
  const pageUrl = new URL(path, window.location.origin).href;
  const overview = Boolean(document.querySelector("[data-workshop-catalog]"));
  const detail = Boolean(document.querySelector("[data-rust-workshop-detail]"));
  const autocapture =
    overview || detail
      ? {
          dom_event_allowlist: ["click"],
          element_allowlist: ["a", "select"],
          css_selector_allowlist: [
            "[data-workshop-level]",
            "[data-workshop-topic]",
            ".workshop-detail-hero__ticket-link",
            ".workshop-detail-hero__eyebrow-link",
          ],
          css_selector_ignorelist: [
            "form",
            "[data-sensitive]",
            ".ph-no-capture",
            ".ph-no-autocapture",
            "[data-ph-no-autocapture]",
          ],
          capture_copied_text: false,
        }
      : false;

  posthog.init(projectToken, {
    api_host: apiHost,
    persistence: environment === "production" ? "localStorage" : "sessionStorage",
    persistence_name: storageName,
    opt_out_capturing_by_default: true,
    opt_out_persistence_by_default: true,
    consent_persistence_name: storageName,
    person_profiles: "never",
    advanced_disable_flags: true,
    disable_external_dependency_loading: true,
    disable_session_recording: true,
    disable_surveys: true,
    disable_conversations: true,
    disable_product_tours: true,
    disable_web_experiments: true,
    capture_pageview: true,
    capture_pageleave: true,
    capture_heatmaps: overview,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_performance: false,
    rageclick: false,
    request_batching: false,
    save_campaign_params: false,
    save_referrer: false,
    mask_all_element_attributes: true,
    mask_all_text: true,
    get_current_url: () => pageUrl,
    autocapture,
    before_send(event) {
      if (!event || !transport || !mayCapture() || !allowedEvents.has(event.event)) {
        return null;
      }

      const properties = {
        environment,
        $current_url: pageUrl,
        $pathname: path,
        $host: window.location.host,
      };
      for (const key of allowedProperties) {
        if (event.properties[key] !== undefined) properties[key] = event.properties[key];
      }
      if (event.properties.$prev_pageview_pathname) properties.$prev_pageview_pathname = path;
      if (event.event === "$$heatmap") {
        // The SDK buffers points by raw URL, including any query string.
        const points = Object.values(event.properties.$heatmap_data || {}).flat();
        properties.$heatmap_data = { [pageUrl]: points };
      }

      // Own delivery so withdrawal can abort it and the SDK never queues a retry.
      // A keepalive fetch gives navigation events time to leave the page.
      void fetch(`${apiHost}/i/v0/e/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        referrerPolicy: "strict-origin",
        keepalive: true,
        signal: transport.signal,
        body: JSON.stringify({
          api_key: projectToken,
          distinct_id: properties.distinct_id,
          event: event.event,
          uuid: event.uuid,
          timestamp: event.timestamp,
          properties,
        }),
      }).catch(() => {});
      return null;
    },
  });

  return {
    capture(event, properties) {
      if (!transport || !mayCapture()) return false;
      posthog.capture(event, properties);
      return true;
    },
    resume() {
      if (transport) return;
      transport = new AbortController();
      try {
        posthog.opt_in_capturing({ captureEventName: false });
      } catch (error) {
        transport.abort();
        transport = null;
        throw error;
      }
    },
    pause() {
      if (!transport) return;
      transport.abort();
      transport = null;
      try {
        posthog.opt_out_capturing();
        posthog.reset({ resetDeviceID: true });
      } finally {
        clearPostHogStorage(environment);
      }
    },
  };
}
