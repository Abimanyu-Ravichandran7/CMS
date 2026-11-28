# Live Google reviews: setup

The Home and Contact pages can show the institute's **live Google rating, total number of
reviews and up to five reviews**, straight from its Google Business Profile, with links to
"See all reviews on Google" and "Write a review". Until the two settings below exist, the
section is hidden and nothing else changes.

How it works: the website asks the server (`GET /api/v1/public/google-reviews`), the server
asks Google's Places API (New) and passes the answer on. The API key stays on the server.

## Setup (about 20 minutes, done once by the developer)

1. **Google Cloud project.** At console.cloud.google.com create a project (or use one), turn
   on **billing**, and enable **Places API (New)**.
2. **API key.** APIs & Services → Credentials → Create credentials → API key. Restrict it:
   *API restrictions* → only **Places API (New)**. (The server calls Google, so a referrer
   restriction does not apply.)
3. **Find the place ID** of the Business Profile, on your own computer:
   ```bash
   GOOGLE_PLACES_API_KEY=<the key> node scripts/google/find-place-id.mjs "Qaroo India Private Limited Coimbatore"
   ```
   It prints each match's ID, name and address; pick the listing whose address is yours.
   (Google's Place ID Finder page gives the same ID.)
4. **Vercel.** Project → Settings → Environment Variables (Production):
   - `GOOGLE_PLACES_API_KEY` = the key
   - `GOOGLE_PLACE_ID` = the place ID

   Redeploy. Never put the key in a file in the repository.
5. **Cost cap.** Each time a visitor scrolls to the section the server makes one Place
   Details request that includes reviews. Check the current price and the free monthly
   allowance on Google's Maps Platform pricing page for India, then in Google Cloud set a
   **daily quota** for Places API (New) and a **budget alert**, so the bill cannot run away.
   The website already asks only when the section scrolls into view, and limits each
   visitor to 60 requests per 15 minutes.
6. **Check.** Open the Home page, scroll to "What people say about us on Google", and
   compare the rating and count with Google Maps.

## What is shown, and Google's rules it follows

- Each review shows its author's name, photo and profile link, the star rating, how long
  ago it was written, the text, "Translated by Google" when Google translated it, and a link
  to the review on Google Maps.
- The reviews appear in Google's own order; the page says so. Nobody picks or edits them.
- "Source: Google Maps" is shown with the section.

## What is not possible, and why

- **Only five reviews.** The Places API returns at most five, chosen by Google. Showing all
  reviews needs Google's Business Profile API, which requires Google's approval and the
  owner's login.
- **No choosing the good ones.** Google requires its order.
- **No stored copies.** Google's terms do not allow keeping its review content, so nothing is
  saved and the answer is never cached (`Cache-Control: no-store`).
- **No stars in search results from these.** Google does not allow reviews taken from another
  site in structured data. Course stars in search come only from the institute's own student
  reviews (`src/site/data/reviews.js`; see PROCESS.md).

## Troubleshooting

- Section missing: one of the two settings is not set, the place ID is not valid, or Google
  refused the request. The server log says which ("Google reviews: …"); the key is never
  logged.
- Google answers 403: the key is not allowed to use Places API (New), or billing is off.

Code: `src/server/modules/website/googleReviews.service.ts`, `src/site/components/GoogleReviews.jsx`;
tests: `tests/googleReviews.test.ts`, `src/site/components/GoogleReviews.test.jsx` (Google is simulated).
