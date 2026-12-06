# Shared contact form — lightweight proposal

Date: 2026-12-05. Targets: Curigrove (www.curigrove.com) and Music Tree (music.curigrove.com), same operator Chu Lu. Status: shared contact channel approved in principle; this concrete integration/provider proposal is not implemented or separately approved. Selected application developer remains Claude; none launched by this proposal. Publication requires final owner approval.

## Alignment and legal assessment

**ALIGNED** with the PO's confirmed additional-channel decision and small-site release objective. Reuse Curigrove's static page/layout and Music Tree's inert legal links. Avoid shared accounts, a support-ticket system, new Music Tree persistence or child-data uploads. Risk: Medium for a bounded new contact-data submission to an external processor; reopen the risk/scope check if account/child records or authentication are involved. Long-term alignment cannot be fully verified beyond available project documents and the approved legal/contact scope; Curigrove has no discoverable AGENTS/Development Workflow files, so do not import new product requirements from another repository.

DDG section 5(1)(2) requires rapid electronic contact and direct communication for covered services. Given the outward-facing brand promotion and planned commercial development, preparing both sites to meet that requirement is the recommended bounded approach; free access does not establish an exemption. CJEU C-298/07 permits an online enquiry form answered by email in place of a public telephone number, subject to rapid/direct/effective communication. Its 30–60-minute fact pattern is not a universal statutory deadline. It also addresses an exceptional requested non-electronic route when a recipient loses network access. No guarantee that a bare form or a next-day reply policy satisfies the rule is made. Do not publish invented response times or demand a private public telephone number.

## Minimum implementation proposed for Claude

- One page at https://www.curigrove.com/kontakt/index.html, linked clearly from both Impressums and existing legal navigation. A native new-tab link from Music Tree preserves its session/drafts. This cross-site dependency is explicit: the form page must be published/working before Music Tree relies on it; Curigrove need not be live during preparation.
- Use Curigrove's existing HTML/CSS and a native HTTPS POST to one hosted form endpoint. No iframe, tracking widget, external font, Supabase function/table or client-side email/API secret. A public submission endpoint is not a credential and must have provider-side abuse protection.
- Require a reply email address and a bounded message; name optional. At most an optional site/topic selector. No account IDs, browser-storage data, child names, practice records, page query strings or automatic diagnostics are attached. No file uploads. Explain not to submit passwords, authentication/deletion codes, health information or child records. Deletion requests still use the verified manual procedure; a submitted email address is not proof of account ownership.
- Start with native field validation, bounded input, an accessible honeypot and provider-side spam/rate controls; no third-party CAPTCHA/tracking script by default. Check spam/quota behavior and the provider's metadata processing. A honeypot/domain allowlist is not a complete security boundary.
- Submit only on the visitor's deliberate action. Success means the provider accepted the message, not that a human has read or replied. Show a usable failure and the existing email alternative. Do not expose a fake success-only static form or require the visitor's email application for form submission.
- Deliver notifications to contact@curigrove.com (existing Porkbun to Gmail path); operator replies from Gmail. Disclose the actual recipient chain, including the form processor and its mail subprocessors. EU form hosting does not make the entire Gmail delivery chain EU-only. Keep existing purpose-based retention and delete resolved copies from the form archive/mailbox where applicable. No blanket mandatory GDPR-consent checkbox where another valid basis covers the enquiry; provide the relevant privacy notice at collection.
- Update both privacy notices and contact details for the implemented facts only. Keep the two sites' other disclosures separate. Do not claim new processing before activation or remove release holds on the strength of this proposal.

## Provider option and material findings

Form.taxi is a technically lightweight candidate, not an already selected or contracted provider. Current official documents describe an Austrian operator, Germany-based hosting, a panel-generated Article 28 agreement, email delivery via Mailjet, and configurable spam filtering/honeypot. The public sample agreement is not an executed agreement and excludes special-category submissions. An owner-approved account/actual agreement and confirmed chosen configuration are needed before activation.

The current free plan lists 3 forms, 40 monthly submissions and a monthly archive. **After quota exhaustion, messages continue to be accepted/stored but contents are inaccessible until upgrading.** This undermines an unattended assumption of effective contact; do not recommend it as an unlimited/guaranteed free channel. A paid plan still has limits. Before selecting this provider, agree a workable quota/notification/availability arrangement or select an equivalent EU service with acceptable limit behavior. No subscription, account creation, agreement acceptance or upgrade is authorized by this proposal. Prices/currency vary and no paid amount is approved here.

The owner needs a realistic monitoring/reply arrangement and a tested Gmail reply path. Do not promise 24/7 availability or a particular legal response standard without support. If that operating arrangement cannot make the form an effective route, return only this narrow contact issue for a decision rather than reopening the entire legal review.

## Proportionate verification and release

Claude's technical plan should identify exact edits, endpoint/configuration needs, chosen-provider terms/retention, failure/spam/quota behavior, accessible validation and a minimal rollback. Implementation follows approval of that concrete proposal through the existing workflow; no developer is launched here. Reuse completed legal/layout/static evidence. Check desktop/mobile/keyboard, submitted field allowlist, no external scripts/storage/account data, success/error paths, and synthetic end-to-end receipt plus operator reply. Any actual external test message must be expressly authorized and contain no real child information. Verify provider archive access and deletion behavior without deleting unrelated messages. Review only the affected integration/privacy slice before final owner acceptance; no extra audit programme.

After explicit publication approval, verify HTTPS, the actual form URL, links from both sites and actual submission behavior immediately after deployment. Curigrove's present 404 is expected and is not a preparation blocker. Music Tree retains its remaining SMTP/RLS/privacy and E1.2 acceptance gates. No push, merge, DNS/hosting change, provider commitment or deployment was performed.

## Primary sources checked

- DDG section 5: https://www.gesetze-im-internet.de/ddg/__5.html
- CJEU C-298/07, especially paragraphs 25, 32–40: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62007CJ0298
- Provider privacy/AVV documentation: https://docs.form.taxi/de/privacy
- Provider privacy notice (Mailjet/retention): https://form.taxi/de/privacy
- Provider plans and excess-quota behavior: https://form.taxi/de/plans
- Provider spam/honeypot behavior: https://docs.form.taxi/de/spam-protection
- Sample AV agreement, not executed: https://form.taxi/panel/privacy/download_av_sample/de

Source claims are attributed; no provider dashboard, actual owner-specific agreement, live configured endpoint or complete data-flow test was inspected.
