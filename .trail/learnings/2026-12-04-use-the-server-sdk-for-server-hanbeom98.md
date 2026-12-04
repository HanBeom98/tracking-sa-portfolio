---
title: Use the server SDK for server transaction concurrency tests
author: HanBeom98
date: 2026-12-04
branch: codex/portfolio-replay-sync-20261205
id: l-9ea333ab
scope: repo
status: active
src: agent
touches:
  - docs/portfolio-snapshot.md
  - docs/portfolio-verification.md
  - tests/emulator/replay-coaching-security.test.mjs
  - cloud-functions/replay-coaching-credit-orders.js
---

## Decided
The credit order idempotency emulator test must execute its server-only order manager with the existing Firebase Admin SDK. Keep browser SDK clients for Security Rules assertions. Restrict the Admin test app to the fixed loopback emulator and the demo project, terminate it after the suite, and preserve duplicate payment, cross-account reuse and refund invariants.

## Tried and ruled out
The first public replay-sync CI failed 1 of 88 emulator checks with PAYMENT_ALREADY_APPLIED during two concurrent confirmations. The unchanged server manager was being exercised through the browser SDK's optimistic transactions, which can observe reads across a competing commit and throw the business error before commit-time retry. Do not relax the assertion or production duplicate-payment protection to make this pass. Aligning the test with the server SDK passed all 88 checks and the complete CI.

## Watch out
This is an additional public test adaptation, separate from the private replay source delta. Preserve it when updating the public snapshot. No production code, Rules, payment activation or new runtime dependency changed. Successful CI: 47383303741, source/test commit 34869860af0c82046331500469e5f9a6c915bf14.

In the code:
- tests/emulator/replay-coaching-security.test.mjs
- cloud-functions/replay-coaching-credit-orders.js
- docs/portfolio-snapshot.md
- docs/portfolio-verification.md
