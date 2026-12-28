// Our rating on Google, as the "Felicity Properties" listing shows it: the one place
// it is kept. After a new review, open the listing (the badge's own link), read it, and
// change all three together. Never round or guess: Google's rules ask for the date with
// the figures, and allow no stars or home-made logo beside its name.
export const GOOGLE_REVIEWS = { rating: '5.0', count: 9, asOf: '2026-12-28' };

export function googleReviewsText({ rating, count, asOf } = GOOGLE_REVIEWS) {
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(asOf));
  return { rating: `${rating} on Google · ${count} reviews`, date: `Felicity Properties · as of ${date}` };
}

export function initGoogleReviews() {
  const text = googleReviewsText();
  for (const link of document.querySelectorAll('[data-google-reviews]')) {
    const rating = document.createElement('strong');
    const date = document.createElement('span');
    rating.textContent = text.rating;
    date.textContent = text.date;
    link.replaceChildren(rating, ' ', date);
  }
}
