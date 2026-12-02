/**
 * Facts about each course: duration, batches and trainers. People search for
 * exactly these ("UI/UX course duration", "... trainers"), so each fact is
 * shown on the course page, added to its FAQs and to its structured data.
 *
 * FEES ARE NOT PUBLISHED (the institute's decision, 28 November 2026). The
 * page says "call or WhatsApp us for the current fee" instead, in the course
 * details and the FAQ. Do not put fee amounts in this file: everything in the
 * website code is downloaded by every visitor's browser, so it would be
 * public. The real fees belong in the CRM (Courses -> standard fee), which
 * only signed-in staff can see. Never add a price to the structured data
 * without showing it on the page: Google treats hidden prices as spam.
 *
 * How the other facts were set (28 November 2026):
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
const trainers = (domain) => `Certified ${domain} trainers with 8+ years of industry experience.`;

export const TRAINER_EXPERIENCE_LINE = 'Trainers with 8+ years of industry experience';
export const EMI_AVAILABLE = true;
export const TRUST_SECTION_PATHS = new Set([
  '/courses/data-science-course-coimbatore',
  '/courses/full-stack-developer-course-coimbatore',
  '/courses/data-analyst-course-coimbatore',
  '/courses/software-testing-course-coimbatore',
  '/courses/ai-machine-learning-course-coimbatore',
]);

const course = (hours, duration, domain) => ({
  // Not published: the page asks people to call or WhatsApp for the fee.
  fee: null,
  feeNote: '',
  feeOnRequest: true,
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
  //                                                         hours  duration                         trainers in
  '/courses/ui-ux-design-course-coimbatore': course(192, '16 weeks (about 3.5 months)', 'UI/UX design'),
  '/courses/full-stack-developer-course-coimbatore': course(240, '20 weeks (about 4.5 months)', 'full stack (MERN) development'),
  '/courses/data-science-course-coimbatore': course(168, '14 weeks (about 3 months)', 'data science and machine learning'),
  '/courses/data-analyst-course-coimbatore': course(120, '10 weeks (about 2.5 months)', 'data analytics'),
  '/courses/ai-machine-learning-course-coimbatore': course(168, '14 weeks (about 3 months)', 'AI and machine learning'),
  '/courses/python-course-coimbatore': course(108, '9 weeks (about 2 months)', 'Python development'),
  '/courses/java-course-coimbatore': course(120, '10 weeks (about 2.5 months)', 'Java development'),
  '/courses/web-designing-course-coimbatore': course(96, '8 weeks (about 2 months)', 'web design and front-end development'),
  '/courses/figma-course-coimbatore': course(72, '6 weeks (about 1.5 months)', 'UI design and Figma'),
  '/courses/graphic-design-course-coimbatore': course(120, '10 weeks (about 2.5 months)', 'graphic design'),
  '/courses/3d-animation-course-coimbatore': course(168, '14 weeks (about 3 months)', '3D animation'),
  '/courses/cyber-security-course-coimbatore': course(120, '10 weeks (about 2.5 months)', 'cyber security'),
  '/courses/ethical-hacking-course-coimbatore': course(96, '8 weeks (about 2 months)', 'ethical hacking and penetration testing'),
  '/courses/tally-course-coimbatore': course(96, '8 weeks (about 2 months)', 'Tally and GST accounting'),
  '/courses/aws-course-coimbatore': course(96, '8 weeks (about 2 months)', 'AWS cloud'),
  '/courses/azure-course-coimbatore': course(96, '8 weeks (about 2 months)', 'Microsoft Azure'),
  '/courses/cloud-computing-course-coimbatore': course(120, '10 weeks (about 2.5 months)', 'cloud computing and DevOps'),
  '/courses/digital-marketing-course-coimbatore': course(120, '10 weeks (about 2.5 months)', 'digital marketing'),
  '/courses/software-testing-course-coimbatore': course(96, '8 weeks (about 2 months)', 'manual and automation software testing'),
};
