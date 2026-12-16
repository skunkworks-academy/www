# Mastering Asterisk – From Beginner to Expert

Skunkworks Academy | VoIP & PBX | Curriculum revision: 7 December 2026 | Pre-release review

## Programme purpose

Develop progressively deeper Asterisk operational skills, from SIP signalling and PBX routing to dial-plan applications, resilient systems and communications APIs. Use supported Asterisk releases and PJSIP throughout; legacy chan_sip is historical migration awareness only.

## Technical baseline

Candidate reference version: Asterisk 22.12.0 LTS (official November 2026 download listing); Asterisk 24 LTS is a separate compatibility target. Before every cohort, check current security advisories, pin the approved patch, authenticate the artifact and record runtime acceptance. Ubuntu 24.04 LTS disposable VM is the proposed standard, not yet an approved hosted environment. PJSIP endpoint/auth/AoR, digest authentication, explicit internal contexts and restricted RTP form the common configuration model. No real trunks or public SIP access in learner labs. No shared passwords. No moving image tags.

## Learning pathway

| Module | Learning outcome | Independent assessment | Status |
|---|---|---|---|
| Asterisk basics | Explain PBX, SIP, RTP, codecs, endpoint/AoR and call flow | AST-101: PBX Foundations, 90 min, design evidence, 100 points | Existing guide corrected |
| Installation and configuration | Verify and install supported release, configure PJSIP and validate calls | AST-102: Installing and Configuring Asterisk, 150 min, live evidence, 100 points | Draft; runtime acceptance pending |
| VoIP and PBX systems | Apply conditional dial plans, voicemail retrieval and internal forwarding | AST-103: Dial-plan Applications, Voicemail and Call Forwarding | Planned; reference lessons revised |
| Advanced Asterisk features | Implement isolated ConfBridge, bounded queues and IVR with error handling | AST-104: Conferencing, Queues and IVR | Planned |
| Troubleshooting and maintenance | Diagnose authentication, codec, media and route failures; restore a known-good configuration | AST-105: Troubleshooting and Recovery | Planned |
| Secure communications | Evaluate TLS/SRTP, network segmentation, access controls and synthetic monitoring | AST-106: Secure PBX Operations | Planned |
| Asterisk APIs and automation | Distinguish AGI, AMI and ARI; build bounded synthetic call-control tasks | AST-107: ARI and Communications Automation | Planned |

Every assessment is self-contained, independently marked and supplied with its own starter scenario or fresh lab. No cumulative final project. AST-103–107 are proposed identifiers, not available labs, and require separate approved objectives, rubrics and runtime evidence before release.

## Asterisk basics

Introduce Asterisk, Linux CLI, SIP signalling versus RTP media, dialled extensions and PJSIP objects. Practice: [AST-101](https://github.com/skunkworks-academy/labs-guides/tree/main/tracks/asterisk/AST-101). Model 1000 Reception, 1001 Instructor Desk and 1002 Lab Support; distinguish design traces from observed calls.

## Installation and configuration

- [Installation lesson](installing-asterisk-and-basic-configuration.html): version, verified source, isolated PJSIP setup and CLI.
- [Basic VoIP setup](basic-voip-setup.html): signalling and media tests.
- [Phone configuration](voip-phone-and-sip-configuration.html): register synthetic accounts and diagnose contact state.
- [AST-102 guide](https://github.com/skunkworks-academy/labs-guides/tree/main/tracks/asterisk/AST-102): canonical practical instructions and configuration generator. Draft until acceptance.

## VoIP and PBX systems

Teach PJSIP first, then conditional Dial status, authenticated voicemail retrieval and forwarding between explicitly listed internal endpoints. [Voicemail reference lesson](custom-voicemail-application.html). AST-103 is planned; do not run the illustrative snippets as a complete lab. The previous lesson's voicemail and forwarding outcomes move here rather than being deleted.

## Advanced Asterisk features

[Advanced dial plans](advanced-dial-plans.html): ConfBridge replaces legacy MeetMe as the recommended conferencing pattern, PJSIP queue members, limited wait times, explicit IVR entry and invalid/timeout handlers. No outbound route or real provider. The references are unvalidated examples, not an approved AST-104 practical.

## Troubleshooting and maintenance

[Troubleshooting reference lesson](troubleshooting-common-issues.html): endpoints, contacts, context, codecs, RTP boundaries, least privilege and restoration. Introduce safe TLS/SRTP and ARI concepts in later independent labs.

## Academy learning pillars and quality gates

| Pillar | Application |
|---|---|
| Learn | Modular objectives, diagrams with text equivalents, current official references |
| Teach | Instructor facilitation, fault cards, accommodations, evidence-based feedback |
| Practice | Reproducible isolated scenarios, synthetic accounts and runtime tests |
| Certify | Independent rubrics and internal achievement mapping; no external certification claim |
| Work | Operational scenarios, incident diagnosis and professional redacted evidence |
| Publish | Draft review, accessibility/brand checks and explicit owner acceptance; no production release from this revision |
| Connect / Partner / Manage | Approved training support and provider-neutral sandbox; lifecycle, resource and privacy governance |

Use Academy's [shared brand/navigation contract](../docs/brand-navigation.md) and [learning design guidance](https://www.skunkworksacademy.com/plugins/academy-learning-design/). Use semantic design tokens, shared navigation, light/dark, mobile readability and keyboard accessibility. Avoid one-off coloured headers and legacy dependencies. Maintain original public paths and section anchors; no changes to learner identifiers or progress storage.

## Assessment governance

AST-101 retains 20/30/25/15/10 weights. AST-102 uses 15/20/20/25/15/5 weights, independent positive and negative calls, a safety gate, fault diagnosis and teardown. Proposed pass threshold 75/100, subject to policy approval. No invented live evidence. Future modules each require independent outcome-to-evidence mapping and a separate rubric.

## External resources

- [Asterisk version lifecycle](https://docs.asterisk.org/About-the-Project/Asterisk-Versions/)
- [Official source downloads](https://downloads.asterisk.org/pub/telephony/asterisk/)
- [Installing Asterisk from source](https://docs.asterisk.org/Getting-Started/Installing-Asterisk/Installing-Asterisk-From-Source/)
- [PJSIP object relationships](https://docs.asterisk.org/Configuration/Channel-Drivers/SIP/Configuring-res_pjsip/PJSIP-Configuration-Sections-and-Relationships/)
- [PJSIP authentication](https://docs.asterisk.org/Configuration/Channel-Drivers/SIP/Configuring-res_pjsip/PJSIP-Authentication/)
- [Asterisk 22 API documentation](https://docs.asterisk.org/Asterisk_22_Documentation/)
- [Asterisk project source](https://github.com/asterisk/asterisk)
- [Reference repository](https://github.com/skunkworks-academy/asterisk)

## Contact us

Use the Academy's existing support and instructor channels. Submit learner evidence only through approved private channels.

## Release dependency

Coordinate the labs-guides and asterisk reference repository changes before publishing these lessons. Do not merge or release any of the three changes until the draft lab links resolve and runtime, assessment and platform acceptance gates are approved.
