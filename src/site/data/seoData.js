/**
 * Centralized SEO page metadata and Schema.org graph generator.
 * Fully aligned with Qaroo Master SEO Strategy Blueprint.
 */

import { CAREERS_PAGE } from './careers.js';
import { COMPANY } from './company.js';
import { COURSE_SEO } from './coursePrograms.js';
import { GUIDE_SEO } from './guidesData.js';

const SITE = 'https://www.qaroo.in';

export const SEO_PAGES = {
  '/': {
    title: 'Qaroo India | IT Courses & Software in Coimbatore & Chennai',
    description: 'Job-ready IT courses with internships and dedicated placement support, plus software, CRM and digital marketing. Offices in Coimbatore and Chennai.',
    h1: 'IT Courses & Digital Solutions in Coimbatore & Chennai',
    canonical: 'https://www.qaroo.in/',
    priority: '1.0',
    // The home page shows exactly these questions (pages/Home.jsx), and its
    // FAQ structured data is built from the same list.
    faqs: [
      {
        q: 'What services and programs does Qaroo India offer?',
        a: 'Qaroo India runs two divisions: career-ready IT courses in Coimbatore (data science, data analytics, full stack development, Python, Java, AI and machine learning, UI/UX design, cyber security and ethical hacking, cloud computing, digital marketing, graphic design, 3D animation and Tally) and digital solutions for businesses (software development, CRM systems, digital marketing, UI/UX and branding, and business consulting).'
      },
      {
        q: 'Where are Qaroo India offices located?',
        a: `Our head office is at ${COMPANY.offices[0].address.street}, ${COMPANY.offices[0].address.locality} ${COMPANY.offices[0].address.postalCode}${COMPANY.offices[0].landmark ? ` (${COMPANY.offices[0].landmark.toLowerCase()})` : ''}. Our branch office is at ${COMPANY.offices[1].address.street}, ${COMPANY.offices[1].address.locality} ${COMPANY.offices[1].address.postalCode}.`
      },
      {
        q: 'Do your IT training programs provide placement support?',
        a: 'Yes, Qaroo India provides dedicated placement assistance with 20+ MoUs, mock interviews, portfolio development, and direct hiring partner referrals.'
      },
      {
        q: 'Do you work with businesses and train individuals at the same time?',
        a: 'Yes - Business Solutions and Learning are two divisions of the same organization, run to the same standard.'
      },
      {
        q: 'How do I see your CSR project history?',
        a: 'The CSR Projects section on our website lists our programs by year - 2024-25 and 2025-26 - with full details added as each project is confirmed.'
      },
      {
        q: 'What is the MOU Directory?',
        a: 'Our MOU Directory documents every memorandum of understanding on record - who the partner is, what it can offer students, and our assessment of how strong the collaboration actually is.'
      }
    ]
  },
  '/about': {
    title: 'About Qaroo India | IT Training & Software Company',
    description: 'Qaroo India builds software, brands and digital campaigns, and runs career-focused IT training: 6,000+ students trained and 20+ MoUs with organisations.',
    h1: 'About Qaroo India Private Limited',
    canonical: 'https://www.qaroo.in/about',
    breadcrumb: 'About',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'About', item: 'https://www.qaroo.in/about' }
    ],
    schema: {
      '@type': 'AboutPage',
      name: 'About Qaroo India Private Limited',
      description: 'Qaroo India builds software, brands and digital campaigns, and runs career-focused IT training: 6,000+ students trained and 20+ MoUs with organisations.',
      about: { '@id': 'https://www.qaroo.in/#organization' }
    }
  },
  '/contact': {
    title: 'Contact Qaroo India | Coimbatore & Chennai Offices',
    description: 'Visit Qaroo at Sri Ram Towers, P.N.Palayam, Coimbatore (opp. LuLu Hypermarket) or Pallavaram, Chennai. Call +91 90439 27967 or email us.',
    h1: 'Contact Qaroo India',
    canonical: 'https://www.qaroo.in/contact',
    breadcrumb: 'Contact',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Contact', item: 'https://www.qaroo.in/contact' }
    ],
    schema: {
      '@type': 'ContactPage',
      name: 'Contact Qaroo India Private Limited',
      description: 'Visit Qaroo at Sri Ram Towers, P.N.Palayam, Coimbatore (opp. LuLu Hypermarket) or Pallavaram, Chennai. Call +91 90439 27967 or email us.',
      mainEntity: { '@id': 'https://www.qaroo.in/#organization' }
    }
  },
  '/courses': {
    title: 'IT Courses in Coimbatore with Placement Support | Qaroo',
    description: 'Data science, full stack, cyber security, AI & machine learning and UI/UX courses in Coimbatore with live projects, internships and placement support.',
    h1: 'IT Courses in Coimbatore',
    canonical: 'https://www.qaroo.in/courses',
    breadcrumb: 'Courses',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Courses', item: 'https://www.qaroo.in/courses' }
    ],
    schema: {
      '@type': 'CollectionPage',
      name: 'IT Courses in Coimbatore',
      description: 'Data science, full stack, cyber security, AI & machine learning and UI/UX courses in Coimbatore with live projects, internships and placement support.',
      provider: { '@id': 'https://www.qaroo.in/#organization' }
    }
  },
  '/courses/data-science-course-coimbatore': {
    internalSlug: 'data-science-business-analytics',
    courseName: 'Data Science Course',
    title: 'Data Science Course in Coimbatore with Placement | Qaroo',
    description: 'Hands-on data science course in Coimbatore covering Python, machine learning and analytics, with live projects, internship and placement support.',
    h1: 'Data Science Course in Coimbatore',
    canonical: 'https://www.qaroo.in/courses/data-science-course-coimbatore',
    breadcrumb: 'Data Science',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Courses', item: 'https://www.qaroo.in/courses' },
      { name: 'Data Science', item: 'https://www.qaroo.in/courses/data-science-course-coimbatore' }
    ],
    faqs: [
      { q: 'Who is eligible to join the Data Science course in Coimbatore?', a: 'Graduates, students, and working professionals from any stream (Engineering, B.Sc, BCA, B.Com, MBA) with analytical interest can join. No prior programming background is required.' },
      { q: 'Does this course include placement assistance?', a: 'Yes, Qaroo India provides dedicated placement support (backed by a 95% placement rate), including resume workshops, mock technical interviews, and referrals to hiring companies in Coimbatore, Chennai, and Bangalore.' },
      { q: 'Will I work on real-world projects and get an internship certificate?', a: 'Yes, learners build practical capstone projects with real datasets and receive an official internship completion certificate.' }
    ],
    schema: {
      '@type': 'Course',
      name: 'Data Science Course in Coimbatore',
      description: 'Hands-on data science course in Coimbatore covering Python, machine learning and analytics, with live projects, internship and placement support.',
      url: 'https://www.qaroo.in/courses/data-science-course-coimbatore',
      inLanguage: 'en',
      courseCode: 'QAR-DS-101',
      educationalCredentialAwarded: 'Certification in Data Science & Business Analytics',
      provider: {
        '@type': 'EducationalOrganization',
        '@id': 'https://www.qaroo.in/#organization',
        name: 'Qaroo India Private Limited',
        sameAs: 'https://www.qaroo.in/'
      },
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: ['onsite', 'online'],
        courseWorkload: 'PT120H'
      },
      offers: {
        '@type': 'Offer',
        category: 'Paid',
        priceCurrency: 'INR',
        availability: 'https://schema.org/InStock',
        url: 'https://www.qaroo.in/courses/data-science-course-coimbatore'
      }
    }
  },
  '/courses/full-stack-developer-course-coimbatore': {
    internalSlug: 'full-stack-development',
    courseName: 'Full Stack Developer Course',
    title: 'Full Stack Developer Course in Coimbatore | MERN Stack | Qaroo',
    description: 'Become a full stack developer: front end, back end and databases through real projects, with internship and placement support. Classes in Coimbatore.',
    h1: 'Full Stack Developer Course in Coimbatore',
    canonical: 'https://www.qaroo.in/courses/full-stack-developer-course-coimbatore',
    breadcrumb: 'Full Stack Development',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Courses', item: 'https://www.qaroo.in/courses' },
      { name: 'Full Stack Development', item: 'https://www.qaroo.in/courses/full-stack-developer-course-coimbatore' }
    ],
    faqs: [
      { q: 'Is this a MERN stack course?', a: 'Yes. The full stack course is built on the MERN stack: MongoDB, Express, React and Node.js, together with HTML, CSS, JavaScript, REST APIs, Git and deployment.' },
      { q: 'What technologies are covered in the Full Stack Developer course?', a: 'The curriculum covers HTML5, CSS3, JavaScript (ES6+), React.js, Node.js, Express, MongoDB, REST APIs, Git, and cloud deployment.' },
      { q: 'Is there internship and job placement assistance?', a: 'Yes, students receive dedicated placement support with interview scheduling across leading IT firms in Coimbatore, Chennai, and Bangalore.' },
      { q: 'Can non-computer science students enroll?', a: 'Yes, our training starts from fundamentals and guides learners step-by-step through practical software development practices.' },
    ],
    schema: {
      '@type': 'Course',
      name: 'Full Stack Developer Course in Coimbatore',
      description: 'Become a full stack developer: front end, back end and databases through real projects, with internship and placement support. Classes in Coimbatore.',
      url: 'https://www.qaroo.in/courses/full-stack-developer-course-coimbatore',
      inLanguage: 'en',
      courseCode: 'QAR-FSD-102',
      educationalCredentialAwarded: 'Certification in Full Stack Development',
      provider: {
        '@type': 'EducationalOrganization',
        '@id': 'https://www.qaroo.in/#organization',
        name: 'Qaroo India Private Limited',
        sameAs: 'https://www.qaroo.in/'
      },
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: ['onsite', 'online'],
        courseWorkload: 'PT120H'
      },
      offers: {
        '@type': 'Offer',
        category: 'Paid',
        priceCurrency: 'INR',
        availability: 'https://schema.org/InStock',
        url: 'https://www.qaroo.in/courses/full-stack-developer-course-coimbatore'
      }
    }
  },
  '/courses/cyber-security-course-coimbatore': {
    internalSlug: 'cyber-security-ethical-hacking',
    courseName: 'Cyber Security Course',
    title: 'Cyber Security Course in Coimbatore | Qaroo',
    description: 'Cyber security course in Coimbatore covering network security, ethical hacking and practical labs, with internship and placement support from Qaroo.',
    h1: 'Cyber Security Course in Coimbatore',
    canonical: 'https://www.qaroo.in/courses/cyber-security-course-coimbatore',
    breadcrumb: 'Cyber Security',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Courses', item: 'https://www.qaroo.in/courses' },
      { name: 'Cyber Security', item: 'https://www.qaroo.in/courses/cyber-security-course-coimbatore' }
    ],
    faqs: [
      { q: 'What will I learn in the Cyber Security course in Coimbatore?', a: 'You will learn network security, ethical hacking, vulnerability assessments, penetration testing, cryptography, and defensive security measures in hands-on labs.' },
      { q: 'Do you prepare students for industry certifications?', a: 'Yes, our syllabus aligns with recognized certifications such as CEH (Certified Ethical Hacker) and CompTIA Security+.' },
      { q: 'What are the career paths after completing this course?', a: 'Graduates can work as Cyber Security Analysts, Penetration Testers, SOC Analysts, and Information Security Consultants.' }
    ],
    schema: {
      '@type': 'Course',
      name: 'Cyber Security Course in Coimbatore',
      description: 'Cyber security course in Coimbatore covering network security, ethical hacking and practical labs, with internship and placement support from Qaroo.',
      url: 'https://www.qaroo.in/courses/cyber-security-course-coimbatore',
      inLanguage: 'en',
      courseCode: 'QAR-SEC-103',
      educationalCredentialAwarded: 'Certification in Cyber Security & Ethical Hacking',
      provider: {
        '@type': 'EducationalOrganization',
        '@id': 'https://www.qaroo.in/#organization',
        name: 'Qaroo India Private Limited',
        sameAs: 'https://www.qaroo.in/'
      },
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: ['onsite', 'online'],
        courseWorkload: 'PT120H'
      },
      offers: {
        '@type': 'Offer',
        category: 'Paid',
        priceCurrency: 'INR',
        availability: 'https://schema.org/InStock',
        url: 'https://www.qaroo.in/courses/cyber-security-course-coimbatore'
      }
    }
  },
  '/courses/ai-machine-learning-course-coimbatore': {
    internalSlug: 'ai-machine-learning',
    courseName: 'AI & Machine Learning Course',
    title: 'AI & Machine Learning Course in Coimbatore | Qaroo',
    description: 'Learn artificial intelligence and machine learning with Python through real projects. Classroom course in Coimbatore with internship and placement support.',
    h1: 'AI & Machine Learning Course in Coimbatore',
    canonical: 'https://www.qaroo.in/courses/ai-machine-learning-course-coimbatore',
    breadcrumb: 'AI & Machine Learning',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Courses', item: 'https://www.qaroo.in/courses' },
      { name: 'AI & Machine Learning', item: 'https://www.qaroo.in/courses/ai-machine-learning-course-coimbatore' }
    ],
    faqs: [
      { q: 'What topics are included in the AI & Machine Learning course?', a: 'The course covers Python programming, supervised and unsupervised machine learning, deep learning with PyTorch/TensorFlow, computer vision, and NLP.' },
      { q: 'Are there prerequisites for this program?', a: 'Basic mathematics and logical thinking are helpful. We teach Python programming and data handling from scratch.' },
      { q: 'Does the program include live industry projects?', a: 'Yes, students build end-to-end AI applications, predictive models, and image/text classifiers that can be showcased on GitHub.' }
    ],
    schema: {
      '@type': 'Course',
      name: 'AI & Machine Learning Course in Coimbatore',
      description: 'Learn artificial intelligence and machine learning with Python through real projects. Classroom course in Coimbatore with internship and placement support.',
      url: 'https://www.qaroo.in/courses/ai-machine-learning-course-coimbatore',
      inLanguage: 'en',
      courseCode: 'QAR-AIML-104',
      educationalCredentialAwarded: 'Certification in Artificial Intelligence & Machine Learning',
      provider: {
        '@type': 'EducationalOrganization',
        '@id': 'https://www.qaroo.in/#organization',
        name: 'Qaroo India Private Limited',
        sameAs: 'https://www.qaroo.in/'
      },
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: ['onsite', 'online'],
        courseWorkload: 'PT120H'
      },
      offers: {
        '@type': 'Offer',
        category: 'Paid',
        priceCurrency: 'INR',
        availability: 'https://schema.org/InStock',
        url: 'https://www.qaroo.in/courses/ai-machine-learning-course-coimbatore'
      }
    }
  },
  '/courses/ui-ux-design-course-coimbatore': {
    internalSlug: 'ui-ux-design',
    courseName: 'UI/UX Design Course',
    title: 'UI/UX Design Course in Coimbatore | Qaroo',
    description: 'UI/UX design course in Coimbatore: user research, wireframes, prototypes and Figma, ending with a portfolio, internship and placement support.',
    h1: 'UI/UX Design Course in Coimbatore',
    canonical: 'https://www.qaroo.in/courses/ui-ux-design-course-coimbatore',
    breadcrumb: 'UI/UX Design',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Courses', item: 'https://www.qaroo.in/courses' },
      { name: 'UI/UX Design', item: 'https://www.qaroo.in/courses/ui-ux-design-course-coimbatore' }
    ],
    faqs: [
      { q: 'What design tools are taught in the UI/UX course?', a: 'You will master Figma, FigJam, wireframing tools, interactive prototyping, and design systems.' },
      { q: 'Do I need drawing or graphic design skills to join?', a: 'No, UI/UX is focused on user research, user psychology, information architecture, and digital interfaces. Anyone with an eye for usability can excel.' },
      { q: 'Will I have a complete design portfolio by the end of the course?', a: 'Yes, each student completes 2 to 3 comprehensive case studies published on Behance/Dribbble with recruiter-ready documentation.' }
    ],
    schema: {
      '@type': 'Course',
      name: 'UI/UX Design Course in Coimbatore',
      description: 'UI/UX design course in Coimbatore: user research, wireframes, prototypes and Figma, ending with a portfolio, internship and placement support.',
      url: 'https://www.qaroo.in/courses/ui-ux-design-course-coimbatore',
      inLanguage: 'en',
      courseCode: 'QAR-UIUX-105',
      educationalCredentialAwarded: 'Certification in UI/UX Product Design',
      provider: {
        '@type': 'EducationalOrganization',
        '@id': 'https://www.qaroo.in/#organization',
        name: 'Qaroo India Private Limited',
        sameAs: 'https://www.qaroo.in/'
      },
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: ['onsite', 'online'],
        courseWorkload: 'PT120H'
      },
      offers: {
        '@type': 'Offer',
        category: 'Paid',
        priceCurrency: 'INR',
        availability: 'https://schema.org/InStock',
        url: 'https://www.qaroo.in/courses/ui-ux-design-course-coimbatore'
      }
    }
  },
  '/courses/digital-marketing-course-coimbatore': {
    internalSlug: 'digital-marketing',
    courseName: 'Digital Marketing Course',
    title: 'Digital Marketing Course in Coimbatore with Placement | Qaroo',
    description: 'Master SEO, Google Ads, social media marketing, content strategy, and performance analytics with hands-on campaigns and placement support.',
    h1: 'Digital Marketing Course in Coimbatore',
    canonical: 'https://www.qaroo.in/courses/digital-marketing-course-coimbatore',
    breadcrumb: 'Digital Marketing Course',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Courses', item: 'https://www.qaroo.in/courses' },
      { name: 'Digital Marketing', item: 'https://www.qaroo.in/courses/digital-marketing-course-coimbatore' }
    ],
    faqs: [
      { q: 'What modules are taught in the Digital Marketing course?', a: 'Modules cover Search Engine Optimization (SEO), Google Search & Display Ads, Meta Ads (Facebook & Instagram), Email Marketing, Google Analytics, and Lead Generation.' },
      { q: 'Will I run real ad campaigns during the course?', a: 'Yes, students plan and execute live advertising campaigns to gain real-world performance marketing experience.' }
    ],
    schema: {
      '@type': 'Course',
      name: 'Digital Marketing Course in Coimbatore',
      description: 'Master SEO, Google Ads, social media marketing, content strategy, and performance analytics with hands-on campaigns and placement support.',
      url: 'https://www.qaroo.in/courses/digital-marketing-course-coimbatore',
      inLanguage: 'en',
      courseCode: 'QAR-DM-106',
      educationalCredentialAwarded: 'Certification in Digital Marketing & Growth Analytics',
      provider: {
        '@type': 'EducationalOrganization',
        '@id': 'https://www.qaroo.in/#organization',
        name: 'Qaroo India Private Limited',
        sameAs: 'https://www.qaroo.in/'
      },
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: ['onsite', 'online'],
        courseWorkload: 'PT90H'
      }
    }
  },
  '/services': {
    title: 'Software, CRM & Digital Marketing Services | Qaroo India',
    description: 'Custom software, web development, CRM, UI/UX and branding, digital marketing and strategy for businesses in Coimbatore, Chennai and across India.',
    h1: 'Digital Solutions for Businesses',
    canonical: 'https://www.qaroo.in/services',
    breadcrumb: 'Services',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Services', item: 'https://www.qaroo.in/services' }
    ],
    schema: {
      '@type': 'CollectionPage',
      name: 'Digital Solutions for Businesses',
      description: 'Custom software, web development, CRM, UI/UX and branding, digital marketing and strategy for businesses in Coimbatore, Chennai and across India.',
      provider: { '@id': 'https://www.qaroo.in/#organization' }
    }
  },
  '/services/software-web-development': {
    internalSlug: 'web-development',
    serviceType: 'Software and web development',
    title: 'Software & Web Development Company in Coimbatore | Qaroo',
    description: 'Custom software, websites and web apps built around your requirements by Qaroo India\'s development team in Coimbatore. Tell us about your project.',
    h1: 'Software & Web Development in Coimbatore',
    canonical: 'https://www.qaroo.in/services/software-web-development',
    breadcrumb: 'Software & Web Development',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Services', item: 'https://www.qaroo.in/services' },
      { name: 'Software & Web Development', item: 'https://www.qaroo.in/services/software-web-development' }
    ],
    faqs: [
      { q: 'What types of software does Qaroo India develop?', a: 'We build custom web applications, SaaS platforms, enterprise portals, e-commerce stores, and internal business tools tailored to your operational requirements.' },
      { q: 'Where is your software development team located?', a: 'Our primary engineering hub is located at Sri Ram Towers, P.N. Palayam, Coimbatore, with branch presence in Chennai.' },
      { q: 'Do you provide ongoing support and maintenance after launch?', a: 'Yes, we offer comprehensive post-launch SLA support, security updates, server monitoring, and feature iteration.' }
    ],
    schema: {
      '@type': 'Service',
      name: 'Software & Web Development',
      serviceType: 'Software and web development',
      description: 'Custom software, websites and web apps built around your requirements by Qaroo India\'s development team in Coimbatore. Tell us about your project.',
      url: 'https://www.qaroo.in/services/software-web-development',
      provider: {
        '@id': 'https://www.qaroo.in/#organization'
      },
      areaServed: [
        { '@type': 'City', name: 'Coimbatore' },
        { '@type': 'City', name: 'Chennai' },
        { '@type': 'Country', name: 'India' }
      ]
    }
  },
  '/services/crm-solutions': {
    internalSlug: 'crm-solutions',
    serviceType: 'CRM solutions',
    title: 'CRM Solutions for Businesses in Coimbatore | Qaroo',
    description: 'CRM setup and custom CRM solutions that organise your leads, sales and customer follow-ups. Qaroo India works with businesses in Coimbatore and Chennai.',
    h1: 'CRM Solutions for Growing Businesses',
    canonical: 'https://www.qaroo.in/services/crm-solutions',
    breadcrumb: 'CRM Solutions',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Services', item: 'https://www.qaroo.in/services' },
      { name: 'CRM Solutions', item: 'https://www.qaroo.in/services/crm-solutions' }
    ],
    faqs: [
      { q: 'What CRM platforms does Qaroo India work with?', a: 'We implement and customize leading CRM platforms (HubSpot, Zoho, Salesforce) as well as develop bespoke, proprietary CRM systems for specialized business workflows.' },
      { q: 'How does a custom CRM benefit our sales team?', a: 'It eliminates manual data entry, automates lead assignment and follow-up reminders, and provides management with real-time pipeline visibility.' }
    ],
    schema: {
      '@type': 'Service',
      name: 'CRM Solutions',
      serviceType: 'CRM solutions',
      description: 'CRM setup and custom CRM solutions that organise your leads, sales and customer follow-ups. Qaroo India works with businesses in Coimbatore and Chennai.',
      url: 'https://www.qaroo.in/services/crm-solutions',
      provider: {
        '@id': 'https://www.qaroo.in/#organization'
      },
      areaServed: [
        { '@type': 'City', name: 'Coimbatore' },
        { '@type': 'City', name: 'Chennai' },
        { '@type': 'Country', name: 'India' }
      ]
    }
  },
  '/services/digital-marketing': {
    internalSlug: 'digital-marketing',
    serviceType: 'Digital marketing',
    title: 'Digital Marketing Agency in Coimbatore | Qaroo India',
    description: 'SEO, social media and paid ads that bring real enquiries. Qaroo India is a digital marketing agency in Coimbatore working with businesses across India.',
    h1: 'Digital Marketing Agency in Coimbatore',
    canonical: 'https://www.qaroo.in/services/digital-marketing',
    breadcrumb: 'Digital Marketing',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Services', item: 'https://www.qaroo.in/services' },
      { name: 'Digital Marketing', item: 'https://www.qaroo.in/services/digital-marketing' }
    ],
    faqs: [
      { q: 'What digital marketing services do you offer in Coimbatore?', a: 'We provide search engine optimization (SEO), Google Ads (PPC), social media marketing, lead generation campaigns, and content strategy.' },
      { q: 'How long does it take to see SEO results for my business?', a: 'Targeted local SEO results typically begin showing noticeable improvements in rankings and enquiries within 6 to 12 weeks.' }
    ],
    schema: {
      '@type': 'Service',
      name: 'Digital Marketing',
      serviceType: 'Digital marketing',
      description: 'SEO, social media and paid ads that bring real enquiries. Qaroo India is a digital marketing agency in Coimbatore working with businesses across India.',
      url: 'https://www.qaroo.in/services/digital-marketing',
      provider: {
        '@id': 'https://www.qaroo.in/#organization'
      },
      areaServed: [
        { '@type': 'City', name: 'Coimbatore' },
        { '@type': 'City', name: 'Chennai' },
        { '@type': 'Country', name: 'India' }
      ]
    }
  },
  '/services/ui-ux-branding': {
    internalSlug: 'graphic-design-branding',
    serviceType: 'UI/UX design and branding',
    title: 'UI/UX Design & Branding Agency in Coimbatore | Qaroo',
    description: 'UI/UX design, logos and brand identity that make your business memorable. Qaroo India\'s design team works with brands in Coimbatore and Chennai.',
    h1: 'UI/UX Design & Branding in Coimbatore',
    canonical: 'https://www.qaroo.in/services/ui-ux-branding',
    breadcrumb: 'UI/UX & Branding',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Services', item: 'https://www.qaroo.in/services' },
      { name: 'UI/UX & Branding', item: 'https://www.qaroo.in/services/ui-ux-branding' }
    ],
    faqs: [
      { q: 'What does your branding and design package include?', a: 'We deliver complete brand identity guidelines, logo design, typography, color palettes, marketing collateral, and full digital UI/UX design systems.' }
    ],
    schema: {
      '@type': 'Service',
      name: 'UI/UX Design & Branding',
      serviceType: 'UI/UX design and branding',
      description: 'UI/UX design, logos and brand identity that make your business memorable. Qaroo India\'s design team works with brands in Coimbatore and Chennai.',
      url: 'https://www.qaroo.in/services/ui-ux-branding',
      provider: {
        '@id': 'https://www.qaroo.in/#organization'
      },
      areaServed: [
        { '@type': 'City', name: 'Coimbatore' },
        { '@type': 'City', name: 'Chennai' },
        { '@type': 'Country', name: 'India' }
      ]
    }
  },
  '/services/business-strategy': {
    internalSlug: 'business-strategy',
    serviceType: 'Digital and business strategy consulting',
    title: 'Digital Strategy Consulting in Coimbatore | Qaroo India',
    description: 'Digital strategy and growth planning that matches your goals to the right software, design and marketing. Qaroo India, Coimbatore and Chennai.',
    h1: 'Digital & Business Strategy Consulting',
    canonical: 'https://www.qaroo.in/services/business-strategy',
    breadcrumb: 'Business Strategy',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Services', item: 'https://www.qaroo.in/services' },
      { name: 'Business Strategy', item: 'https://www.qaroo.in/services/business-strategy' }
    ],
    faqs: [
      { q: 'Who are your business strategy consulting services designed for?', a: 'We consult for startups, growing SMEs, and established organizations looking to digitize operations, scale sales pipelines, and adopt modern software architectures.' }
    ],
    schema: {
      '@type': 'Service',
      name: 'Digital & Business Strategy Consulting',
      serviceType: 'Digital and business strategy consulting',
      description: 'Digital strategy and growth planning that matches your goals to the right software, design and marketing. Qaroo India, Coimbatore and Chennai.',
      url: 'https://www.qaroo.in/services/business-strategy',
      provider: {
        '@id': 'https://www.qaroo.in/#organization'
      },
      areaServed: [
        { '@type': 'City', name: 'Coimbatore' },
        { '@type': 'City', name: 'Chennai' },
        { '@type': 'Country', name: 'India' }
      ]
    }
  },
  '/chennai': {
    title: 'IT Courses & Software Services in Chennai | Pallavaram | Qaroo',
    description: 'Qaroo India branch office in Pallavaram, Chennai: practical IT courses with placement support plus software, CRM and marketing. Visit No.13/4, Chavadi Street.',
    h1: 'IT Courses & Digital Solutions in Pallavaram, Chennai',
    canonical: 'https://www.qaroo.in/chennai',
    breadcrumb: 'Chennai',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Chennai', item: 'https://www.qaroo.in/chennai' }
    ],
    faqs: [
      {
        q: 'Where is Qaroo India located in Chennai?',
        a: `Our Chennai branch office is at ${COMPANY.offices[1].lines.join(' ')} in Pallavaram. You can reach us on ${COMPANY.chennaiPhone} or ${COMPANY.email}.`
      },
      {
        q: 'Which IT courses can Chennai students join at Qaroo India?',
        a: 'Chennai learners can join Full Stack Development (MERN), Data Science, Data Analytics, Python, Java, UI/UX Design, Cyber Security, Cloud Computing (AWS & Azure), Digital Marketing and Software Testing.'
      },
      {
        q: 'Do you also offer software development and digital marketing in Chennai?',
        a: 'Yes. Qaroo India builds custom web applications, CRM integrations, brand identity systems and local SEO campaigns for businesses across Chennai and Coimbatore.'
      }
    ],
    schema: {
      '@type': 'EducationalOrganization',
      name: 'Qaroo India Private Limited — Chennai Branch',
      description: 'IT training and digital solutions branch office at Pallavaram, Chennai.',
      parentOrganization: { '@id': 'https://www.qaroo.in/#organization' },
      location: { '@id': 'https://www.qaroo.in/#chennai-office' },
      telephone: COMPANY.chennaiPhone,
      email: COMPANY.email,
      areaServed: [
        { '@type': 'City', name: 'Chennai' },
        { '@type': 'State', name: 'Tamil Nadu' }
      ]
    }
  },
  '/guides': {
    title: 'IT Career Guides & Course Roadmaps | Qaroo India',
    description: 'Practical career guides from Qaroo India: choosing IT courses after graduation, data science vs analytics, full stack tracks and Chennai or Coimbatore options.',
    h1: 'IT Career & Course Guides',
    canonical: 'https://www.qaroo.in/guides',
    breadcrumb: 'Guides',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Guides', item: 'https://www.qaroo.in/guides' }
    ],
    schema: {
      '@type': 'CollectionPage',
      name: 'IT Career & Course Guides',
      description: 'Practical career guides from Qaroo India: choosing IT courses after graduation, data science vs analytics, full stack tracks and Chennai or Coimbatore options.',
      publisher: { '@id': 'https://www.qaroo.in/#organization' }
    }
  },
  ...GUIDE_SEO,
};

// The course landing pages added for search: same shape as the hand-written
// entries above (canonical, breadcrumbs); their Course schema is generated
// from the programme content (see seo/registry.js).
for (const [path, entry] of Object.entries(COURSE_SEO)) {
  SEO_PAGES[path] = {
    ...entry,
    canonical: `${SITE}${path}`,
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', item: `${SITE}/` },
      { name: 'Courses', item: `${SITE}/courses` },
      { name: entry.breadcrumb, item: `${SITE}${path}` },
    ],
  };
}

/**
 * Titles and descriptions of the other public pages, used both by the page
 * itself (in the browser) and by the prerendered HTML, so the two never
 * disagree. Kept under about 60 and 160 characters, the lengths search
 * results show in full.
 */
export const PAGE_META = {
  '/learning-programs': {
    title: 'Learning Programs & Career Tracks | Qaroo India',
    description: 'Career-ready IT learning programs from Qaroo India: data science, full stack, UI/UX, cyber security, AI & ML, graphic design, software testing and more.',
    h1: 'Learning Programs',
  },
  '/business-solutions': {
    title: 'Business Solutions | Software, CRM & Marketing | Qaroo India',
    description: 'Business solutions from Qaroo India: web and software development, CRM, UX research, branding, digital marketing and strategy, from Coimbatore and Chennai.',
    h1: 'Business Solutions',
  },
  '/careers': {
    title: CAREERS_PAGE.seoTitle || 'Careers at Qaroo India | Jobs in Coimbatore',
    description: CAREERS_PAGE.seoDescription || 'Open positions at Qaroo India in Coimbatore. See current vacancies and apply online.',
    h1: 'Careers at Qaroo India',
  },
  '/csr-projects': {
    title: 'CSR Projects | Skill Development | Qaroo India',
    description: 'CSR projects by Qaroo India: workforce readiness, education access and digital empowerment programs with CSR and academic partners across Tamil Nadu.',
    h1: 'CSR Projects',
  },
  '/mou-directory': {
    title: 'MOU Directory | Institutional Partnerships | Qaroo India',
    description: 'Memorandums of Understanding signed by Qaroo India with colleges and CSR partners for training, internships, software, branding and digital marketing.',
    h1: 'MOU Directory',
  },
  '/privacy-policy': {
    title: 'Privacy Policy | Qaroo India',
    description: 'Privacy Policy for Qaroo India Private Limited: how we collect, use and protect your personal information.',
    h1: 'Privacy Policy',
  },
  '/terms': {
    title: 'Terms of Use | Qaroo India',
    description: 'Terms of Use for the Qaroo India Private Limited website. Please read these terms before using our services.',
    h1: 'Terms of Use',
  },
  '/sitemap': {
    title: 'Sitemap | Qaroo India',
    description: 'Every page on the Qaroo India website: IT courses in Coimbatore, business solutions, careers, CSR projects and the MOU directory.',
    h1: 'Sitemap',
  },
};

/**
 * Builds breadcrumb structured data for Schema.org
 */
export function buildBreadcrumbSchema(items) {
  if (!items || !items.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((crumb, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: crumb.name,
      item: crumb.item
    }))
  };
}

/**
 * Builds FAQPage structured data for Schema.org
 */
export function buildFAQSchema(faqs) {
  if (!faqs || !faqs.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.a
      }
    }))
  };
}
