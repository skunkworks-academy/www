# Analytics and privacy decision

Status: accepted for the production release on 12 December 2026.

Skunkworks Academy does not load general-purpose analytics or create optional analytics storage by default. Analytics is permitted only after an approved consent-management mechanism has recorded an explicit opt-in for the current visitor. Absence of a consent signal is a denial.

The root page must not embed an unconditional Google Analytics loader or configuration call. The existing CompTIA event adapter remains dormant unless the host supplies `window.SkunkworksAnalyticsConsent === true` after consent. It must not persist campaign attribution, load `gtag.js`, or emit events before that signal.

Advertising consent remains governed separately by the certified CMP described in the privacy and cookie policies. This decision does not treat an advertising consent signal as analytics consent and does not invent an IAB consent record.

Re-enabling broader analytics requires privacy-owner review, a documented retention period, purpose and event inventory, regional consent testing, withdrawal testing, and an updated automated release contract.
