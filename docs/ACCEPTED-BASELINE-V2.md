# Reevizit V2 — Accepted Product Baseline

**Status: ACCEPTED BY OWNER — 8 December 2026**

This document records the accepted V2 public experience as the baseline for all subsequent Reevizit development.

## Baseline source

- Repository: `juicyblxst-lang/reevizit-platform`
- Working branch: `feature/branding-catalogue`
- Accepted baseline commit: `ed4efaaa7058895481ec4d8889d71ca65d20fa4b`
- Production branch: `main` — unchanged by this acceptance.
- Pull request #1 remains Draft and unmerged.

## What is accepted

The owner has explicitly accepted the current V2 stage after reviewing the working service-selection and checkout experience.

The accepted experience includes:
- The current Reevizit visual identity, layout, typography, palette and component language.
- The current homepage and service catalogue presentation.
- The current service selection and consultation checkout journey.
- The 10% consultation commitment explanation and consent step.
- The current checkout layout, order summary and payment presentation.
- The shared site navigation and sticky behavior.
- The additive, restrained motion treatment and reduced-motion support.
- The consent modal rendered as a viewport-level portal, with a Reevizit ember-gradient pill CTA and explicit consent validation.

## Change policy

1. Treat this V2 experience as the design and customer-journey baseline.
2. Preserve existing layout, palette, typography, hierarchy, spacing and interaction patterns when extending it.
3. Prefer additive improvements and targeted fixes over redesigns.
4. New buttons should follow the established Reevizit pill-button language unless a component has a deliberate documented exception.
5. Keep the experience responsive and accessible, including keyboard focus and reduced-motion behavior.
6. Do not remove, rewrite or materially change accepted behavior without explicit owner approval.
7. Future changes must be made on `feature/branding-catalogue` and reviewed in Preview before any production release.
8. This acceptance applies to the V2 product experience only. It is not production-release approval, database-migration approval, payment activation approval, or authorization to merge PR #1.

## Verification boundary

The accepted state is recorded at the source commit above. The latest feature-head GitHub Actions run associated with this commit completed successfully, including the Reevizit checks and general CI workflows.

This record does not claim that every route has undergone manual browser, mobile, accessibility or payment-provider acceptance testing. Those remain separate verification gates in the stage checklists.

## Forward rule

**Build on V2. Do not redesign V2 by default.**
