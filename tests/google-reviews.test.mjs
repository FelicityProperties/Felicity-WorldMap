// The Google rating: the words the badge shows, and that it opens our own listing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GOOGLE_REVIEWS, googleReviewsText } from '../js/google-reviews.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const badges = html.match(/<a class="google-reviews[^>]*>/g) ?? [];

assert.equal(badges.length, 2, 'one badge in the footer, one beside the floating WhatsApp button');
for (const badge of badges) assert.match(badge, /query_place_id=ChIJ28Qi0zlpXz4RQLnRSIQabZ8"/, 'opens the Felicity Properties listing');

const text = googleReviewsText({ rating: '4.9', count: 12, asOf: '2027-01-05' });
assert.equal(text.rating, '4.9 on Google · 12 reviews');
assert.equal(text.date, 'Felicity Properties · as of 5 Jan 2027');
assert.match(GOOGLE_REVIEWS.asOf, /^\d{4}-\d{2}-\d{2}$/);
console.log('google-reviews: ok');
