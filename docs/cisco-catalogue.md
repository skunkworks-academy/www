# Cisco catalogue maintenance

Edit `data/cisco-courses.json`, then run `npm run cisco:generate` and `npm run validate:cisco`. The generator updates static catalogue cards, enrolment options and reviewed detail pages. Do not edit generated sections or detail pages directly.

The import date describes the Academy export, not verified availability today. Only records with an editorial summary and official source receive detail pages. Keep course IDs stable: existing enquiry URLs depend on them. Preserve versions and beta markers until a newer Academy export establishes a replacement. Record reviewed dates and source limitations; do not infer duration, language, prices, dates or certification from a title.

Add new reviewed detail routes to `publisher-policy.json` and its date overrides; regenerate the sitemap with `npm run publisher:apply`. Review the diff and retain only the intended policy changes. Run `npm run build` before release.

The form retains its existing FormSubmit destination and privacy notice. The dedicated next-steps page does not grant learning access or prove successful delivery. Browser tests must intercept the form POST; do not send test enrolments to staff.
