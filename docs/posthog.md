# PostHog

Mainmatter uses PostHog EU Cloud project `389130`. Tracking runs on the production Netlify build at `mainmatter.com` after the visitor grants **Analytics** consent. Older consent does not carry over. Localhost and deploy previews default to off.

## Test the integration

With Chrome installed, run:

```sh
NETLIFY=true CONTEXT=production pnpm build
pnpm test:posthog
```

The browser tests mock analytics and form submissions. Set `CHROME_PATH` if Chrome is installed in a custom location.

For a live check, run this in the console on localhost or a Netlify preview, then enable **Analytics** in Cookie settings:

```js
sessionStorage.setItem(
  "mainmatter.posthog.testUntil",
  String(Date.now() + 15 * 60 * 1000)
);
location.reload();
```

Live test events use `environment = test`. The opt-in expires after 15 minutes or when you close the tab. Mock the form endpoint when checking enquiries.

## Privacy and delivery

- Withdrawal stops capture, aborts pending requests in open pages, and clears PostHog browser storage. The site keeps the consent choice.
- In PostHog, enable **Discard client IP data**. Run **Filter Properties** after **GeoIP** and keep only `$geoip_country_code` and `$geoip_country_name` among the geographic fields. Verify this on a fresh test event.
- Keep session replay disabled. The site does not send referrers, campaign parameters, or ad click IDs.
- Requests use the [Capture API](https://posthog.com/docs/api/capture) without retries. Page-leave and heatmap delivery are best effort.

## Reporting

- Filter dashboards and every funnel step by `environment = production` to exclude test data.
- Use `workshop_contact_succeeded` for confirmed enquiries. Break it down by `source`. The `workshop_slug` property is specific to workshop enquiries.
- `workshop_ticket_checkout_clicked` measures clicks to Ticket Tailor. Use `$pageview` and `$pageleave` for bounce and scroll depth. Heatmaps cover the [Rust workshop overview](https://mainmatter.com/training/rust/).

Feature flags are disabled. Before running an experiment, verify consent and withdrawal for flag requests and filter both exposures and metrics to production. See [PostHog's exposure guide](https://posthog.com/docs/experiments/exposures).
