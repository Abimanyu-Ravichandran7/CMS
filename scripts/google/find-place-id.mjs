// Finds the Google place ID of the institute's Google Business Profile, for
// GOOGLE_PLACE_ID (docs/GOOGLE_REVIEWS.md). Run once, with the API key in the
// environment (never on the command line history of a shared machine):
//
//   GOOGLE_PLACES_API_KEY=... node scripts/google/find-place-id.mjs "Qaroo India Private Limited Coimbatore"
//
// Prints each match's place ID, name, address, rating and review count. Pick
// the one that is your listing (check the address).

const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
const query = process.argv.slice(2).join(' ').trim() || 'Qaroo India Private Limited Coimbatore';
if (!key) {
  console.error('Set GOOGLE_PLACES_API_KEY first (see docs/GOOGLE_REVIEWS.md).');
  process.exit(1);
}

const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': key,
    'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount',
  },
  body: JSON.stringify({ textQuery: query }),
});
if (!res.ok) {
  console.error(`Google answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  process.exit(1);
}
const { places = [] } = await res.json();
if (places.length === 0) console.log(`No place found for "${query}". Try the name exactly as on Google Maps.`);
for (const p of places) {
  console.log(`${p.id}\n  ${p.displayName?.text ?? ''}\n  ${p.formattedAddress ?? ''}\n  rating ${p.rating ?? '-'} from ${p.userRatingCount ?? 0} reviews\n`);
}
