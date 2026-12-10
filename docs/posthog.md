# PostHog

The site uses EU Cloud project `389130`. Production capture requires a Netlify production build served from `mainmatter.com` and an explicit grant of the updated **Analytics** choice in Silktide. An Analytics grant made before PostHog was introduced does not enable PostHog. Contact conversions count a successful response from the form webhook. Keep Plausible's existing goals separate when comparing conversion counts.

## Local and preview verification

With Chrome installed, run `NETLIFY=true CONTEXT=production pnpm build` then `pnpm test:posthog`. Set `CHROME_PATH` if Chrome is installed in a custom location. The browser suite uses mocked responses for every analytics and form request. It checks heatmap and `$pageleave` receipt during real navigation. The headless fixture sets the user agent at browser launch because Chrome can drop a per-page DevTools override during `pagehide`, causing the SDK to classify the event as bot traffic.

The site sends consented events via PostHog's [Capture API](https://posthog.com/docs/api/capture). Each event uses an abortable, uncompressed keepalive request. This bypasses SDK batching, compression, unload beacons and retries. The browser shares a 64 KiB budget across pending keepalive bodies, so a large heatmap or burst of events can be dropped. A cross-origin preflight or a network failure can also prevent delivery. Withdrawing Analytics aborts pending requests in open documents, discards buffered heatmap points, and clears PostHog browser storage while retaining your consent choice. A closed document cannot abort a request that outlives it.

For an intentional live integration check, open a localhost or Netlify preview tab. In the console, run the following, then grant **Analytics** in cookie preferences.

```js
sessionStorage.setItem(
  "mainmatter.posthog.testUntil",
  String(Date.now() + 15 * 60 * 1000)
);
location.reload();
```

This sends real analytics events to the shared project with `environment = test`. The opt-in expires after 15 minutes. Verify the funnel in one tab on the same origin. Test mode stores the anonymous visitor and session IDs in that tab's session storage. Production uses first-party local storage after consent. To end early, close the tab. Use mocked form endpoints for all enquiry checks.

## Country-level geography

Enable **Settings → Project → IP data capture configuration → Discard client IP data**. This removes the raw IP from stored events. PostHog can still use the IP during ingestion for GeoIP enrichment.

To keep country reporting, run **Filter Properties** after **GeoIP** in **Data pipelines → Transformations**. Keep `$geoip_country_code` and `$geoip_country_name`. Remove the other `$geoip_*` properties, including city, postal code, coordinates, subdivisions, time zone, and continent. Enter exact property names in the template. Use the transformation preview to check the output, then inspect a fresh opt-in test event for the country fields and verify that the raw IP and finer geography are absent. The transformation applies to new events.

## Reporting setup

- Enable **Discard client IP data** in project settings and confirm the DPA and the event retention period used for the privacy disclosure.
- Filter dashboards and saved insights by the **event property** `environment = production`. Apply that filter to all funnel steps, including the overview `$pageview` step. A positive match also excludes older events that lack the property. If Web Analytics does not expose the property in its filter picker, use a Product Analytics insight or SQL with this filter.
- Use `workshop_contact_succeeded` as the primary conversion. Break it down by `source`. `workshop_detail` includes the workshop slug. `rust_workshops_overview` and `rust_workshop_detail_general` cover enquiries from the respective CTAs through the generic contact form when Training remains selected at submission. These enquiries have no workshop slug. Use `workshop_contact_started` for abandonment. For overview CTR, divide overview sessions with `workshop_detail_clicked` by sessions with a `/training/rust/` pageview. Use `workshop_filter_changed` for level, topic and ticket availability.
- Track `workshop_ticket_checkout_clicked` as an outbound click. Paid orders and attribution through Ticket Tailor are follow-up work.
- Referrers, UTMs and ad click IDs are excluded. PostHog channel and campaign attribution is therefore limited. Enquiry source and workshop attribution come from the explicit workshop funnel events.
- Use `$pageview` and `$pageleave` for bounce and scroll depth. Bounce rate reflects the restricted set of autocaptured interactions and may be affected by dropped page-leave requests. Use the canonical production URL `https://mainmatter.com/training/rust/` for the position heatmap. Coordinates are scoped to that page in code. The event hook sends them before the SDK's final project URL allowlist filter. Element Clickmap receives masked autocapture for the level and topic controls and the workshop detail hero's ticket and category links. Form interactions and instrumented conversion links are outside the element allowlist. Check Clickmap selector matching and production URL coverage in the project UI.
- Keep session replay off in project settings. The SDK also disables it. Before enabling replay, add a separate unchecked replay consent choice, block forms and sensitive DOM, mask text, attributes and URLs, disable console, network and canvas capture, and verify consent withdrawal and snapshot payloads with mocks. Use scoped URLs and sampling when rolling it out.

## Client-side experiments

Serve the control in the static HTML. In a future experiment, enable flag evaluation only for consented production visitors on the relevant page. Use the same anonymous browser ID for flag evaluation, exposure and conversions. Set a short deadline for resolving the variant, reserve its layout space, and keep the control if assignment is late. Keep the canonical URL unchanged.

Flag evaluation is currently disabled. The event transport does not control the SDK's separate flag requests. Before enabling flags, verify consent and withdrawal for those requests in the production runtime, including for manual QA. The capture allowlist currently excludes standard flag exposures and variant properties. Emit exposure when the chosen variant is rendered. Allowlist the chosen exposure event and its required fields, including `$feature/<flag-key>` if using a custom exposure. Require `environment = production` on every exposure and experiment metric event. Measure confirmed enquiries with `workshop_contact_succeeded`. See [PostHog's exposure documentation](https://posthog.com/docs/experiments/exposures).
