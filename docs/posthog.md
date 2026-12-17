# PostHog

Mainmatter uses PostHog EU Cloud project `389130`. Analytics runs on `mainmatter.com` after Analytics consent. Visitors can change their choice in **Cookie settings**.

- Track pageviews and scroll depth across the site. Heatmaps cover workshop listings.
- Track workshop detail clicks, filter changes, confirmed enquiries, and Ticket Tailor checkout clicks.
- Filter reports by `environment = production`. Use `workshop_category` and `workshop_slug` to group workshop events.
- Session Replay runs across the site. PostHog controls sampling, keeps recordings for 30 days, and retains country-level geography.

## Manual check

- Confirm the SDK loads after consent on production and stays off on localhost and deploy previews.
- Check the slug and category on a workshop click. Use a mocked form endpoint to verify that only successful submissions count as enquiries.
- Check that replays exclude forms and omit URL queries and fragments. Turn off Analytics and confirm recording and event capture stop.
