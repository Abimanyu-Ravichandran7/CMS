/**
 * Facts about each course: fee, duration, batches and trainers. People
 * search for exactly these ("UI/UX course fees in Coimbatore", "... duration",
 * "... trainers"), so each fact is shown on the course page, added to its
 * FAQs and to the page's structured data (the fee becomes the price Google
 * can show).
 *
 * How they were set (28 November 2026, at the institute's request):
 *
 *   fee       Near the middle of what Coimbatore institutes publicly list
 *             for the same course (see docs/SEO.md, "Course facts"), scaled
 *             by the course's class hours. Change them freely; they are the
 *             institute's prices.
 *   hours     One 2-hour class for every topic in the course syllabus, plus
 *             practice, lab and project classes, rounded up to whole weeks
 *             of 6 classes (2 hours a day, Monday to Saturday).
 *   duration  hours / 12 (12 hours a week), in weeks and approximate months.
 *
 * Left empty on purpose, until there is something real to say:
 *   nextBatch       a real start date ('Starts 5 January 2027'), kept current
 *   trainers        [{ name, role, experience }], only with each trainer's consent
 *   placements      a verifiable sentence ('42 learners placed in 2026 at ...')
 *   hiringPartners  company names that hired learners, with their permission
 *
 * Empty fields are simply not shown: nothing on the site is a placeholder.
 */

const SCHEDULE = '2 hours a day, Monday to Saturday';
const MODES = ['Classroom', 'Online'];
const TAX = 'Taxes as applicable.';
const trainers = (domain) => `Certified ${domain} trainers with hands-on industry experience.`;

const course = (fee, hours, duration, domain) => ({
  fee,
  feeNote: TAX,
  duration,
  hours,
  modes: MODES,
  batches: SCHEDULE,
  nextBatch: '',
  trainerNote: trainers(domain),
  trainers: [],
  placements: '',
  hiringPartners: [],
});

export const COURSE_FACTS = {
  //                                                         fee     hours  duration                         trainers in
  '/courses/ui-ux-design-course-coimbatore': course(35000, 192, '16 weeks (about 3.5 months)', 'UI/UX design'),
  '/courses/full-stack-developer-course-coimbatore': course(45000, 240, '20 weeks (about 4.5 months)', 'full stack (MERN) development'),
  '/courses/data-science-course-coimbatore': course(45000, 168, '14 weeks (about 3 months)', 'data science and machine learning'),
  '/courses/data-analyst-course-coimbatore': course(30000, 120, '10 weeks (about 2.5 months)', 'data analytics'),
  '/courses/ai-machine-learning-course-coimbatore': course(45000, 168, '14 weeks (about 3 months)', 'AI and machine learning'),
  '/courses/python-course-coimbatore': course(15000, 108, '9 weeks (about 2 months)', 'Python development'),
  '/courses/java-course-coimbatore': course(18000, 120, '10 weeks (about 2.5 months)', 'Java development'),
  '/courses/web-designing-course-coimbatore': course(15000, 96, '8 weeks (about 2 months)', 'web design and front-end development'),
  '/courses/figma-course-coimbatore': course(10000, 72, '6 weeks (about 1.5 months)', 'UI design and Figma'),
  '/courses/graphic-design-course-coimbatore': course(25000, 120, '10 weeks (about 2.5 months)', 'graphic design'),
  '/courses/3d-animation-course-coimbatore': course(40000, 168, '14 weeks (about 3 months)', '3D animation'),
  '/courses/cyber-security-course-coimbatore': course(35000, 120, '10 weeks (about 2.5 months)', 'cyber security'),
  '/courses/ethical-hacking-course-coimbatore': course(30000, 96, '8 weeks (about 2 months)', 'ethical hacking and penetration testing'),
  '/courses/tally-course-coimbatore': course(10000, 96, '8 weeks (about 2 months)', 'Tally and GST accounting'),
  '/courses/aws-course-coimbatore': course(20000, 96, '8 weeks (about 2 months)', 'AWS cloud'),
  '/courses/azure-course-coimbatore': course(20000, 96, '8 weeks (about 2 months)', 'Microsoft Azure'),
  '/courses/cloud-computing-course-coimbatore': course(30000, 120, '10 weeks (about 2.5 months)', 'cloud computing and DevOps'),
  '/courses/digital-marketing-course-coimbatore': course(30000, 120, '10 weeks (about 2.5 months)', 'digital marketing'),
};
