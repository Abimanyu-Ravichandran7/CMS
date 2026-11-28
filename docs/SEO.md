# Search visibility (SEO)

The day-to-day process (who does what, reviews, weekly and monthly routine) is in
[PROCESS.md](PROCESS.md).

How Qaroo India's website is set up to be found for searches like **"UI/UX course in
Coimbatore"**, what was fixed, and what only the institute can do. The code work is done;
most of what remains is outside the code, and it matters as much.

## 1. Where things stand (28 November 2026)

- On Google India, qaroo.in is the **3rd organic result for "ui ux designing course in
  coimbatore"** (a screenshot of 28 November 2026), through the old address
  `/learning-programs/ui-ux-design`; there were no paid ads on that page. That address now
  redirects permanently to the course page, so the ranking moves with it. (An earlier
  check with a US-based search tool, not Google India, wrongly showed no results for Qaroo.)
- Competitors on the same searches: FITA, LeadPro Infotech, ACTE, Xplore IT Corp,
  IntelliMindz, Intellipaat, DataMites. Search Console (section 3) gives the exact picture.
- The live site is still the old project. **Nothing below helps until the new site is
  deployed** to www.qaroo.in.

## 2. What was fixed in the website

| Problem | Fix |
|---|---|
| Over 30 pages reached Google looking like copies of the home page (same title, heading, and a canonical tag pointing at the home page) | Every public page is now built as real HTML with its own title, description, canonical address, headings, content and structured data (52 pages) |
| Mistyped or removed addresses showed the home page | Unknown addresses get a neutral page shell with no canonical; a missing page or course tells search engines not to index it |
| Each course page had two competing official addresses (with and without a trailing slash) | One address per page, no trailing slash; `/courses/x/` redirects to `/courses/x` |
| The same course at two addresses (`/learning-programs/ui-ux-design` and `/courses/ui-ux-design-course-coimbatore`), the same for services; menus linked to both | The second address names the course or service page as canonical; menus, hub, footer and sitemap link to the canonical page only |
| Course pages were thin (about 300 words; the UI/UX page showed 6 of 12 modules) | Full syllabus, tools, careers, who can join, certification, FAQs and related courses: 700–930 words per course page |
| 12 of the requested courses had no page | New pages: data analyst, Python, Java, web designing (HTML, CSS), Figma, graphic design, 3D animation, ethical hacking, Tally with GST, AWS, Azure, cloud computing. Full stack now says MERN stack. Digital marketing got the syllabus it never had |
| The visible FAQ and the FAQ structured data were different lists | One list for both, on every course, service and the home page |
| Course structured data had a "price" with no price, and no `@context` | Generated, valid Course data; a price only from a real fee |
| Address "No 3" in one place and "No.3A" in another; the Chennai office listed with the Coimbatore phone | Name, address and phone come only from `src/site/data/company.js`, everywhere |
| Sitemap listed duplicates and mixed addresses | Generated from the same page list: 40 pages, each once |
| Old addresses (`/learning-programs/…`, `/business-solutions/…`) duplicated the new pages, and Google ranks one of them | 23 permanent (308) redirects in `vercel.json` and in the app, from the same mapping as the canonical tags; a test keeps the two in step |
| No reviews on course pages, no course stars possible | A "Student reviews" section and Course rating data from `src/site/data/reviews.js` (genuine reviews with consent only; the process is in PROCESS.md) |
| No Google reviews on the site | Live Google rating and reviews on Home and Contact (GOOGLE_REVIEWS.md), display only |
| Course pages were not linked from the courses hub or the rest of the site | The hub, the footer of every page and the HTML sitemap link every course page; each course links three related courses |
| No way to verify the site with Google or Bing | `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION` build settings (see DEPLOYMENT.md) |

Every course page shows its duration, hours, learning modes, schedule and trainers
(section 4), in the page, in its FAQs and in its structured data. **Fees are not published**
(the institute's decision): the page says "call or WhatsApp us for the current fee" instead.
Placement figures, named trainers and batch start dates are not shown until they are given.

## 3. What only the institute can do, in order of impact

1. **Deploy the new site** (push the code, then follow MIGRATION.md's cut-over list).
2. **Google Search Console** (free): verify www.qaroo.in (a DNS TXT record, or the HTML tag
   through `GOOGLE_SITE_VERIFICATION`), submit `https://www.qaroo.in/sitemap.xml`, then use
   "URL inspection → Request indexing" on the course pages. Do the same in Bing Webmaster
   Tools (it can import from Search Console).
3. **Google Business Profile** for the Coimbatore office (and Chennai). For "course in
   Coimbatore" searches, the map results at the top usually decide who gets the call.
   - Name exactly as on the website, no added keywords; the same address and phone as the
     website (`company.js`: "No.3A, Sri Ram Towers" and, for Chennai, +91 99449 91217, both
     confirmed by the institute on 28 November 2026).
   - Primary category for the training business (for example "Computer training school").
   - Add each course as a product or service, with its description and a link to its page.
   - Photos of the building, signage, classrooms and students in class; opening hours.
   - A short post every week (new batch, a student's project, a placement).
4. **Reviews**: ask every student at the end of their course for a Google review, and reply
   to every review. Never buy or write reviews: Google removes them and can suspend the
   profile.
5. **Keep the course facts current** (section 4): add batch start dates,
   named trainers (with their consent) and verifiable placement results when available.
6. **Course pages**: the syllabus of all 18 pages and the 12 new courses were confirmed on
   28 November 2026. To drop a course later, delete its entry; the menus, hub, sitemap and
   footer follow automatically.
7. **Listings with the same name, address and phone**: Justdial, Sulekha, UrbanPro,
   IndiaMART, Coursetakers.
8. **Links from other sites**: ask the 14 MOU colleges and CSR partners to link to
   qaroo.in from their partner or news pages; share student success stories on LinkedIn with
   a link to the course page. One link from a college website is worth more than many
   directory listings.
9. **Articles** answering the questions people search for, for each course: "fees in
   Coimbatore 2026", "syllabus", "salary for freshers", "career roadmap", "X vs Y". The site
   has no articles section yet; that is the next thing to build (section 6).

Realistic timing: movement in Search Console within 2–3 months of going live; top
positions for competitive searches typically take 4–9 months of steady reviews, links and
content. No one can honestly guarantee the first position.

## 4. Course facts

`src/site/data/courseFacts.js` has one entry per course page. Each filled-in fact appears on
the page, in its FAQs ("How long is…", "classroom and online?", "Who are the trainers…") and
in its structured data.

**Fees are not published** (the institute's decision, 28 November 2026). Each course page
shows "Call +91 90439 27967 or WhatsApp +91 98944 68201 for the current fee", in the course
details and in the FAQ ("What is the fee for … in Coimbatore?"), so the page still answers
fee searches and turns them into calls.

- **No fee amounts in the website code.** Everything in it is downloaded by every visitor's
  browser, so a fee written there is public. The real fees belong in the CRM (Courses →
  standard fee), which only signed-in staff can see.
- **Never a price in the structured data that the page does not show.** Google requires
  structured data to describe what visitors see; a hidden price counts as spammy markup and
  can cost the course pages their rich results, or bring a manual penalty.
- If the institute later decides to show fees (all of them, or "from ₹…" on the courses
  page), set `fee` in `courseFacts.js`: the page, the FAQ and the course price in the
  structured data then all show it together.

**How the other facts were set (28 November 2026, at the institute's request)**

- **Duration:** one 2-hour class for every topic in the course syllabus, plus practice, lab
  and project classes, rounded up to whole weeks of 6 classes (2 hours a day, Monday to
  Saturday, the institute's opening days).
- **Trainers:** "certified … trainers with hands-on industry experience" (the institute's
  description).
- **Modes:** classroom (Coimbatore) and live online for every course.

| Course | Hours | Duration |
|---|---|---|
| Full stack (MERN) | 240 | 20 weeks |
| UI/UX design | 192 | 16 weeks |
| Data science | 168 | 14 weeks |
| AI & machine learning | 168 | 14 weeks |
| 3D animation | 168 | 14 weeks |
| Data analyst | 120 | 10 weeks |
| Cyber security | 120 | 10 weeks |
| Cloud computing | 120 | 10 weeks |
| Digital marketing | 120 | 10 weeks |
| Graphic design | 120 | 10 weeks |
| Java | 120 | 10 weeks |
| Python | 108 | 9 weeks |
| Ethical hacking | 96 | 8 weeks |
| AWS | 96 | 8 weeks |
| Azure | 96 | 8 weeks |
| Web designing | 96 | 8 weeks |
| Tally with GST | 96 | 8 weeks |
| Figma | 72 | 6 weeks |

**Still empty on purpose** (shown only once given):

| Field | Example |
|---|---|
| `nextBatch` | `'Starts 5 January 2027'` (keep it current) |
| `trainers` | `[{ name, role, experience }]`, only with each trainer's consent |
| `placements` | a verifiable sentence, e.g. `'42 learners placed in 2026 at …'` |
| `hiringPartners` | company names that hired your learners, with their permission |

**Placement and email** (decided by the institute, 28 November 2026): the placement figure
is **"95% placement rate"**, which the institute's records prove; it is the only rate on the
website. "100% placement support" means every student gets placement help (a service, not a
rate). The email is **support@qaroo.in**. Use the same figure and email on Facebook, Instagram,
Justdial and the Google Business Profile (Facebook still shows "guaranteed 100% placements"
and qarootech@gmail.com). New course pages state no rate of their own: the 95% is the
institute's figure, not a per-course one.

## 5. Keyword map: one page per course

| Course | Page | Main search | Also targets |
|---|---|---|---|
| UI/UX design | /courses/ui-ux-design-course-coimbatore | ui ux course in coimbatore | ui ux design training, fees, syllabus, with placement |
| Figma | /courses/figma-course-coimbatore | figma course in coimbatore | figma training, prototyping |
| Full stack (MERN) | /courses/full-stack-developer-course-coimbatore | full stack developer course in coimbatore | mern stack course, fees, placement |
| Web designing | /courses/web-designing-course-coimbatore | web designing course in coimbatore | html css course, javascript basics |
| Java | /courses/java-course-coimbatore | java course in coimbatore | java training, spring boot |
| Python | /courses/python-course-coimbatore | python course in coimbatore | python training for beginners, django |
| Data analyst | /courses/data-analyst-course-coimbatore | data analyst course in coimbatore | power bi course, sql, fees |
| Data science | /courses/data-science-course-coimbatore | data science course in coimbatore | with placement, fees |
| AI & ML | /courses/ai-machine-learning-course-coimbatore | ai and machine learning course in coimbatore | artificial intelligence training |
| Cyber security | /courses/cyber-security-course-coimbatore | cyber security course in coimbatore | network security training |
| Ethical hacking | /courses/ethical-hacking-course-coimbatore | ethical hacking course in coimbatore | penetration testing, ceh topics |
| Cloud computing | /courses/cloud-computing-course-coimbatore | cloud computing course in coimbatore | devops, docker, kubernetes |
| AWS | /courses/aws-course-coimbatore | aws course in coimbatore | aws training, certification |
| Azure | /courses/azure-course-coimbatore | azure course in coimbatore | az-900, az-104 |
| Digital marketing | /courses/digital-marketing-course-coimbatore | digital marketing course in coimbatore | seo course, google ads |
| Graphic design | /courses/graphic-design-course-coimbatore | graphic design course in coimbatore | photoshop, illustrator |
| 3D animation | /courses/3d-animation-course-coimbatore | 3d animation course in coimbatore | blender, maya, animation course |
| Tally | /courses/tally-course-coimbatore | tally course in coimbatore | tally prime with gst |

Rules that keep this working: one page per course (no near-copies for other cities unless
the course is really taught there, with its own content); keep facts current (an old batch
date hurts); link new articles to their course page.

## 6. For developers

- One source of rules: `src/site/seo/registry.js` (canonical addresses, course FAQs,
  structured data, facts). The browser (`components/Seo.jsx`), the prerender
  (`scripts/site/prerender.mjs`) and the sitemap (`scripts/site/build-sitemap.mjs`) all use
  it; `scripts/site/pages.mjs` lists the prerendered pages.
- Course content: `src/site/data/coursePrograms.js` (new courses) and `programs.js`; page
  titles: `src/site/data/seoData.js`. In the browser, content edited in the website admin
  wins, and any field left empty there falls back to the code copy.
- Vercel: `cleanUrls` and `trailingSlash: false`; pages are `dist/<route>.html`; any other
  address is served `dist/spa.html` (no canonical). The standalone server does the same.
- Prerendered HTML is built at deploy time from the code copy; after editing a course in
  the website admin, redeploy so the prerendered HTML matches.
- Tests: `src/site/seo/registry.test.js`, `src/site/components/Seo.test.jsx`.
- Next: an articles (blog) section in the website admin, with its own prerendered pages
  and sitemap entries.
