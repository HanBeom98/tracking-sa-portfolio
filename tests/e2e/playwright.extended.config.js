import local from './playwright.ci.config.js';

// Optional local regression coverage; provider and checkout calls are mocked.
export default {
  ...local,
  testMatch: [
    'replay-playback.spec.js',
    'replay-comparison.spec.js',
    'replay-review.spec.js',
    'replay-review-api.spec.js',
    'replay-purchase.spec.js',
    'replay-merchant-test.spec.js',
    'replay-pass-checkout.spec.js',
    'replay-production-purchase.spec.js',
    'replay-guest-checkout.spec.js',
  ],
};
