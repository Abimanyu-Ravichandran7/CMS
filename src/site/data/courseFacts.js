/**
 * Facts about each course that only the institute can give: fee, duration,
 * batches, trainers and placement record. People search for exactly these
 * ("UI/UX course fees in Coimbatore", "... syllabus", "... trainers",
 * "... placement"), so each filled-in fact is shown on the course page, added
 * to its FAQs, and added to the page's structured data (a fee becomes the
 * price Google can show).
 *
 * Leave a field empty ('' / null / []) until it is confirmed. Empty fields
 * are simply not shown: nothing on the site is a placeholder. Use real,
 * verifiable figures only (a placement claim must be one you can prove).
 *
 *   fee          number in rupees, e.g. 45000 (the full course fee)
 *   feeNote      e.g. 'Including GST. EMI available.'
 *   duration     e.g. '4 months'
 *   hours        number of teaching hours, e.g. 120
 *   modes        any of 'Classroom', 'Online' (live online)
 *   batches      e.g. 'Weekday mornings and weekend batches'
 *   nextBatch    e.g. 'Starts 5 January 2027' (keep it current, or leave empty)
 *   trainers     [{ name, role, experience }] -- only with each trainer's consent
 *   placements   a verifiable sentence, e.g. '42 learners placed in 2026 at ...'
 *   hiringPartners  company names that hired your learners (with permission)
 */

const empty = () => ({ fee: null, feeNote: '', duration: '', hours: null, modes: [], batches: '', nextBatch: '', trainers: [], placements: '', hiringPartners: [] });

export const COURSE_FACTS = {
  '/courses/ui-ux-design-course-coimbatore': empty(),
  '/courses/full-stack-developer-course-coimbatore': empty(),
  '/courses/data-science-course-coimbatore': empty(),
  '/courses/data-analyst-course-coimbatore': empty(),
  '/courses/ai-machine-learning-course-coimbatore': empty(),
  '/courses/python-course-coimbatore': empty(),
  '/courses/java-course-coimbatore': empty(),
  '/courses/web-designing-course-coimbatore': empty(),
  '/courses/figma-course-coimbatore': empty(),
  '/courses/graphic-design-course-coimbatore': empty(),
  '/courses/3d-animation-course-coimbatore': empty(),
  '/courses/cyber-security-course-coimbatore': empty(),
  '/courses/ethical-hacking-course-coimbatore': empty(),
  '/courses/tally-course-coimbatore': empty(),
  '/courses/aws-course-coimbatore': empty(),
  '/courses/azure-course-coimbatore': empty(),
  '/courses/cloud-computing-course-coimbatore': empty(),
  '/courses/digital-marketing-course-coimbatore': empty(),
};
