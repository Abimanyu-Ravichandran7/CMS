/**
 * Student reviews, shown on their course page with the average rating, and
 * sent to Google as the course's review and rating data (the stars Google
 * can show next to a course page in search results).
 *
 * The process (docs/PROCESS.md, "Student reviews"):
 *   1. At the end of each course (and after placement), students fill in the
 *      review form: name as they want it shown, course and batch, rating 1-5,
 *      their review in their own words, and the consent tick box.
 *   2. The Website Manager checks the person is a real student of that course
 *      (their admission in the CRM) and that consent was given.
 *   3. Every genuine review is added here, the low ones too, in the
 *      student's own words (typos fixed, never the meaning). Then redeploy.
 *
 * Never: write reviews yourself, ask staff to, reward only good reviews, or
 * copy reviews from Google, Justdial or Facebook into this file (Google does
 * not allow reviews taken from other sites in this data). Google reviews are
 * shown separately, live from Google (components/GoogleReviews.jsx).
 *
 * One entry per review:
 *   {
 *     course: '/courses/ui-ux-design-course-coimbatore',  // the course page address
 *     name: 'Priya S.',            // as the student asked it to be shown
 *     batch: 'June 2026',          // optional
 *     rating: 5,                   // whole number, 1 to 5
 *     text: 'In the student's own words.',
 *     date: '2026-11-20',          // when the review was given (YYYY-MM-DD)
 *     consent: true,               // the student ticked "I allow Qaroo to publish my review and name"
 *   }
 *
 * An entry without consent, or with a missing field, is not shown (and a test fails).
 */
export const STUDENT_REVIEWS = [];
