# Website growth process: search, reviews and visibility

The working process for getting Qaroo India found by students searching for courses in
Coimbatore ("ui ux designing course in coimbatore", "data analyst course fees", …), drawn
from the website review of 4–28 November 2026. It covers who does what, the one-time setup,
how reviews are collected and published, and the weekly and monthly routine.

Related: [SEO.md](SEO.md) (what the website does for search, keyword map, course facts),
[GOOGLE_REVIEWS.md](GOOGLE_REVIEWS.md) (live Google reviews setup).

## 1. Where things stand (28 November 2026)

- **The live site** (www.qaroo.in) still runs the old website code (repository
  `qaroo-india/QAROO-INDIA-PVT-LTD`, last change 4 November). On Google India it is the
  **3rd organic result for "ui ux designing course in coimbatore"**, through the old address
  `/learning-programs/ui-ux-design`. There were no paid ads on that results page.
- **The new platform** (this repository) contains everything below and replaces the live
  site at cut-over: one address per page, 18 course pages with fees and syllabus, old
  addresses redirected permanently, student reviews with course stars, live Google reviews.
- **Nothing changes in Google until the new platform is deployed.**

## 2. Who does what

| Role | Responsibilities |
|---|---|
| **Owner (Super Admin)** | Google Business Profile, asking for and replying to Google reviews, deciding fees (kept in the CRM, not published) and published figures, Search Console access |
| **Website Manager** | Student review forms and consent, course facts (batches, trainers), checking each update after it goes live |
| **Counsellors and trainers** | Asking every finishing and placed student for a review; telling the Website Manager about batch dates |
| **Developer** | Deploying, the Google reviews API setup, adding reviews and facts to the code, Search Console checks after each release |

## 3. One-time setup

Do these once, in this order. Tick each line.

- [ ] **Deploy the new platform** (DEPLOYMENT.md and MIGRATION.md). The live Vercel project
      builds from the old repository today: either connect it to this repository, or push this
      code there. In Vercel → Domains, keep `www.qaroo.in` as the main domain (the code sends
      `qaroo.in` to `www`; the opposite rule in the dashboard would loop).
- [ ] **Check after going live**: open a course page, *View page source*, and confirm the
      title is the course's own; open `https://www.qaroo.in/learning-programs/ui-ux-design`
      and confirm it moves to `/courses/ui-ux-design-course-coimbatore`; open a made-up address
      and confirm the "Page not found" page.
- [ ] **Google Search Console and Bing Webmaster Tools**: verify the site, submit
      `https://www.qaroo.in/sitemap.xml`, and *Request indexing* for the home page,
      `/courses` and each course page.
- [ ] **Google Business Profile** for the Coimbatore head office and the Chennai branch:
      exact name, address "No.3A, 3rd Floor, Sri Ram Towers, Lakshmi Mills Junction,
      P N Palayam, Coimbatore 641037", phones, opening hours (Mon–Sat 9:00–18:00), the training
      category, each course as a product or service linking to its page, and photos (building,
      signage, classrooms, students in class).
- [ ] **Live Google reviews** on Home and Contact: GOOGLE_REVIEWS.md (API key, place ID, daily
      quota).
- [ ] **One set of facts everywhere** (website, Google Business Profile, Facebook, Instagram,
      Justdial), as decided by the institute on 28 November 2026:
      - address: as above;
      - email: **support@qaroo.in** (the website already uses only this; Facebook still shows
        qarootech@gmail.com: change it);
      - placement: **"95% placement rate"**, which the institute's records prove (the course
        pages already say it). Change Facebook's "guaranteed 100% placements" and any old "75%".
        "100% placement support" means every student gets placement help (a service, not a
        rate) and may stay. Keep the records behind the 95% (period, how it is counted) on
        file, in case anyone asks.
- [ ] **Directory listings** with the same name, address and phone: Justdial, Sulekha,
      UrbanPro, IndiaMART, Coursetakers.
- [ ] **Links from partner colleges**: ask each of the 14 MOU colleges to link to qaroo.in
      from their partner or news page.

## 4. Student reviews (the course-page stars)

These are reviews the institute collects itself. They appear on the course page with its
average rating and are sent to Google as the course's review data, which is how a course
can get star ratings in search results (as FITA's ★ 5.0 does).

**Step by step**

1. **Form.** One Google Form, sent by the counsellor at the end of each course and after a
   placement. Fields:
   - Name as you would like it shown (first name and initial is fine)
   - Course and batch
   - Rating, 1 to 5
   - Your review, in your own words
   - ☐ "I allow Qaroo to publish my review and name on its website"
2. **Check** (Website Manager): the person is a real student of that course (their admission
   in the CRM), and the consent box is ticked. Without consent, the review is not used.
3. **Publish every genuine review, the low ones too**, in the student's own words (typos
   fixed, never the meaning). The developer adds it to `src/site/data/reviews.js` (the
   format is at the top of that file) and deploys. A wrong entry fails the build's tests.
4. **Check** after it goes live: paste the course page into Google's Rich Results Test
   (search.google.com/test/rich-results). It should show "Review snippets" without errors.

**Rules, or Google drops the stars**

- Only real reviews from real students. Never write reviews yourself, ask staff to, or reward
  only good reviews.
- Never copy reviews from Google, Justdial or Facebook into the website file.
- Stars work on course pages only, not on the home, About or Contact pages.
- Even when everything is right, Google decides whether to show stars, a few weeks after
  re-crawling.

## 5. Google reviews (the map results and the Home and Contact pages)

Google reviews power the map results ("Places") that appear above or beside organic results
for local searches, and they appear live on the Home and Contact pages.

1. **Ask** every finishing and placed student, and every business client, for a Google
   review, with the "Write a review" link (on the website's Google reviews section, or from
   the Business Profile). Ask everyone, not only happy students.
2. **Reply** to every review within two days, the critical ones especially, politely and
   without personal details.
3. **Never** offer gifts or discounts for reviews, post reviews for yourself, or ask staff to.
4. **Report** fake or abusive reviews through the Business Profile, not by arguing in replies.

## 6. Weekly routine (about 30 minutes)

- [ ] Google Business Profile: one post (a new batch, a project, a placement), new photos,
      answer any questions.
- [ ] Reply to new Google reviews.
- [ ] Send the review form to students who finished this week.
- [ ] Pass new form responses to the Website Manager.

## 7. Monthly routine (about 1 hour)

- [ ] **Search Console → Performance**: the queries and pages that bring clicks, and pages
      that appear but are rarely clicked (their title or description may need work).
- [ ] **Search Console → Pages and Enhancements**: errors on Course, Review snippets or
      Breadcrumbs; pages "not indexed" that should be.
- [ ] **Course facts** (`src/site/data/courseFacts.js`): the next batch date added and
      current, new trainers (with consent) and verifiable placement results added. Fees are not
      published: keep them in the CRM (Courses → standard fee), never in the website code.
- [ ] **New student reviews** added and deployed.
- [ ] **See what students see**: search the main phrases ("ui ux designing course in
      coimbatore", "data analyst course in coimbatore", …) with the VPN off, in an incognito
      window, from Coimbatore. Note Qaroo's position, the map results and any ads.

## 8. After any change to the website

1. Build passes, including the tests.
2. Deploy, then *View page source* on one changed page.
3. Rich Results Test on one changed course page.
4. Search Console → URL inspection → *Request indexing* for the changed pages.

## 9. Reading a search results page

- **Paid ads** are grouped under a bold "Sponsored results" label (up to four at the top,
  sometimes at the bottom), and can appear inside the AI Overview. Advertisers pay per click,
  and the ads stop when the payment stops.
- **Organic results** cannot be bought: Google ranks them by how well the page matches the
  search, how trustworthy and useful it is, and how well it works on phones.
- **Map results and "Related websites"** come from Google Business Profiles: relevance,
  distance and prominence (reviews, ratings, links). They cannot be bought either.
- A search made through a VPN shows another country's results. Check with the VPN off.

Paid ads (Google Ads, aimed at Coimbatore, leading to the course pages) are an option for
the admission season; they work only while paid, so keep the organic work going alongside.

## 10. Status of everything from the review (4–28 November 2026)

| Item | Where | Status |
|---|---|---|
| Page text readable without JavaScript | New platform | Done: every public page prerendered |
| Own title, description and canonical per page | New platform | Done |
| Trailing-slash mismatch | New platform | Done: one address, `/x/` redirects to `/x` |
| Unknown pages showing the home page | New platform | Done: neutral page, "not found" is noindex |
| Old `/learning-programs/…` and `/business-solutions/…` addresses | New platform | Done: 23 permanent redirects (Google's ranked UI/UX address moves to the course page) |
| Missing `"@context"` in Course and Service data | New platform | Done |
| Course pages (syllabus, duration, trainers; "ask us" for the fee) | New platform | Done: 18 courses. Fees not published, at the institute's request; real fees go in the CRM |
| Student reviews and course stars | New platform | Done: the process in section 4; no reviews yet |
| Live Google reviews on Home and Contact | New platform | Done in code; needs the API key and place ID (GOOGLE_REVIEWS.md) |
| Same address everywhere ("No 3" vs "No.3A") | Owner | Confirmed "No.3A"; update Facebook, Instagram, Justdial and the Business Profile |
| One placement figure | Owner | Decided: **95% placement rate** (proven by the institute's records). Website already consistent; update Facebook ("guaranteed 100% placements") and any old "75%" |
| One email address | Owner | Decided: **support@qaroo.in**. Website already consistent; update Facebook (qarootech@gmail.com) |
| Google Business Profiles (both offices) | Owner | Open |
| Search Console and sitemap | Owner and developer | Open, after deployment |
| Deploying the new platform | Developer | Open (push needs a GitHub sign-in) |
| The two patch files for the old site | Developer | Only if the old site stays live for a while: both features are already in the new platform |
| Pre-rendered page briefly showing a plainer design before the app loads | New platform | Known; a later improvement (rendering the real pages at build time) |
