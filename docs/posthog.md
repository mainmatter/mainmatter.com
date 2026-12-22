# PostHog

Mainmatter uses PostHog EU Cloud project `389130`. Analytics runs on `mainmatter.com` after Analytics consent. Visitors can change their choice in **Cookie settings**.

- Track pageviews and scroll depth across the site. Heatmaps cover workshop listings.
- Web Vitals measure loading speed (FCP and LCP), responsiveness (INP), and layout stability (CLS). Element attribution and network timing are off.
- Track workshop detail clicks, filter changes, confirmed enquiries, and Ticket Tailor checkout clicks.
- Filter reports by `environment = production`. Use `workshop_category` and `workshop_slug` to group workshop events.
- Session Replay runs across the site. PostHog controls sampling, keeps recordings for 30 days, and retains country-level geography.


