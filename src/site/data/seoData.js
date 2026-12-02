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
    title: 'IT Courses & Software Services in Coimbatore & Chennai | Qaroo',
    description: 'Qaroo India (Coimbatore & Chennai): classroom & live online IT courses in Tamil & English with placement support, plus software, CRM & digital marketing.',
    h1: 'IT Courses & Digital Solutions in Coimbatore & Chennai',
    canonical: 'https://www.qaroo.in/',
    priority: '1.0',
    // The home page shows exactly these questions (pages/Home.jsx), and its
    // FAQ structured data is built from the same list.
    faqs: [
      {
        q: 'What services and programs does Qaroo India offer?',
        a: 'Qaroo India runs two divisions: career-ready IT courses in Coimbatore and via live online classes in Tamil & English (data science, data analytics, full stack development, Python, Java, AI and machine learning, UI/UX design, cyber security and ethical hacking, cloud computing, digital marketing, graphic design, 3D animation, software testing and Tally) and digital solutions for businesses (software development, CRM systems, digital marketing, UI/UX and branding, and business consulting).'
      },
      {
        q: 'Where are Qaroo India offices located?',
        a: `Our head office and classroom training centre is at ${COMPANY.offices[0].address.street}, ${COMPANY.offices[0].address.locality} ${COMPANY.offices[0].address.postalCode} (${COMPANY.offices[0].landmark.toLowerCase()}, near Gandhipuram and Peelamedu). Our Chennai branch office is at ${COMPANY.offices[1].address.street}, ${COMPANY.offices[1].address.locality} ${COMPANY.offices[1].address.postalCode} for business solutions and live online batch enquiries.`
      },
      {
        q: 'Do your IT training programs provide placement support?',
        a: 'Yes. Backed by a 95% placement rate and 20+ institutional MoUs, Qaroo India provides placement support for every student: resume preparation, mock interviews and interview referrals, plus free career counselling and a free demo class.'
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
    description: 'Software & IT training institute in Coimbatore: job oriented computer courses, data analytics, full stack, AI, cloud & internships with placement.',
    h1: 'IT Courses in Coimbatore',
    canonical: 'https://www.qaroo.in/courses',
    breadcrumb: 'Courses',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', item: 'https://www.qaroo.in/' },
      { name: 'Courses', item: 'https://www.qaroo.in/courses' }
    ],
    faqs: [
      {
        q: 'Are IT courses available both in Coimbatore and live online?',
        a: `Yes. As a software training institute in Coimbatore, software training center in Coimbatore, IT course institute in Coimbatore and computer training institute in Coimbatore, classroom batches run at our head office (${COMPANY.offices[0].lines.join(' ')}, ${COMPANY.offices[0].landmark}, near Gandhipuram and Peelamedu). Students from Tiruppur, Erode, Pollachi, Chennai and across India join our computer courses in Coimbatore, computer classes in Coimbatore and computer programming courses in Coimbatore at the IT training centre in Coimbatore or live online.`
      },
      {
        q: 'What languages are the classes taught in?',
        a: 'Classes are taught in Tamil & English so freshers, beginners, non-IT graduates (B.Com, B.Sc, BBA, BA) and working professionals learn job oriented courses in Coimbatore and placement courses in Coimbatore clearly.'
      },
      {
        q: 'Do you offer short term certificate courses and internships?',
        a: 'Yes. We run short courses in Coimbatore, short term courses in Coimbatore, 3 months courses in Coimbatore and short term certificate courses in Coimbatore (6 to 20 weeks, 2 hours daily, Monday to Saturday) alongside an internship certificate course in Coimbatore and IT internship training in Coimbatore. Every learner receives resume preparation, mock interviews and placement training in Coimbatore at our IT training institute in Coimbatore with placement and software training institute in Coimbatore with placement support.'
      },
      {
        q: 'What is the fee structure and can I attend a free demo class?',
        a: `Call ${COMPANY.primaryPhone} or WhatsApp ${COMPANY.whatsapp} for current course fees and batch timings. Free career counselling, a free demo class and interest-free EMI options are available.`
      }
    ],
    schema: {
      '@type': 'CollectionPage',
      name: 'IT Courses in Coimbatore',
      description: 'IT courses in Coimbatore (classroom & live online, Tamil & English): Data Science, Full Stack, Python, Java, UI/UX, AWS, Tally with placement support.',
      provider: { '@id': 'https://www.qaroo.in/#organization' }
    }
  },
  '/courses/data-science-course-coimbatore': {
    internalSlug: 'data-science-business-analytics',
    courseName: 'Data Science Course',
    title: 'Data Science Course in Coimbatore with Placement | Qaroo',
    description: 'Data science & data scientist training in Coimbatore (Python, ML & analytics) with live projects, internship & placement in Tamil & English.',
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
      { q: 'Does this course include placement assistance?', a: 'Yes. Backed by our 95% placement rate, we provide placement support for every student: resume preparation, mock interviews and interview referrals across Coimbatore, Chennai and Bangalore.' },
      { q: 'Will I work on real-world projects and get an internship certificate?', a: 'Yes, learners build practical capstone projects with real datasets and receive an official internship completion certificate.' }
    ],
    schema: {
      '@type': 'Course',
      name: 'Data Science Course in Coimbatore',
      description: 'Data science course in Coimbatore (classroom & live online, Tamil & English): Python, ML and analytics, with live projects, internship & placement support.',
      url: 'https://www.qaroo.in/courses/data-science-course-coimbatore',
      inLanguage: ['en', 'ta'],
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
    description: 'Full stack developer, MERN stack, Java & Python full stack course in Coimbatore (Tamil & English) with live projects, internship & placement.',
    h1: 'Full Stack Developer Course in Coimbatore',
    alternateName: ['MERN Stack Course in Coimbatore', 'Java Full Stack Developer Course in Coimbatore', 'Python Full Stack Course in Coimbatore'],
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
      { q: 'Is there internship and job placement assistance?', a: 'Yes. Backed by our 95% placement rate, we provide placement support for every student: resume preparation, mock interviews and interview referrals across IT firms in Coimbatore, Chennai and Bangalore.' },
      { q: 'Can non-computer science students enroll?', a: 'Yes, our training starts from fundamentals and guides learners step-by-step through practical software development practices.' },
    ],
    schema: {
      '@type': 'Course',
      name: 'Full Stack Developer Course in Coimbatore',
      description: 'Full stack MERN developer course in Coimbatore (classroom & live online, Tamil & English) with front end, back end, projects, internship & placement support.',
      url: 'https://www.qaroo.in/courses/full-stack-developer-course-coimbatore',
      inLanguage: ['en', 'ta'],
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
    description: 'Cyber security course in Coimbatore (classroom & live online, Tamil & English): network security, ethical hacking labs, internship & placement support.',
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
      description: 'Cyber security course in Coimbatore (classroom & live online, Tamil & English): network security, ethical hacking labs, internship & placement support.',
      url: 'https://www.qaroo.in/courses/cyber-security-course-coimbatore',
      inLanguage: ['en', 'ta'],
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
    title: 'Artificial Intelligence & ML Course in Coimbatore | Qaroo',
    description: 'Artificial intelligence & machine learning course in Coimbatore (Python, deep learning, NLP & GenAI) with projects, internship & placement.',
    h1: 'AI & Machine Learning Course in Coimbatore',
    alternateName: ['Artificial Intelligence Course in Coimbatore', 'Machine Learning Training in Coimbatore'],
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
      description: 'AI & machine learning course in Coimbatore (classroom & live online, Tamil & English) with Python, real projects, internship & placement support.',
      url: 'https://www.qaroo.in/courses/ai-machine-learning-course-coimbatore',
      inLanguage: ['en', 'ta'],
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
    title: 'UI UX Design Course in Coimbatore | Figma & UX | Qaroo',
    description: 'UI UX design course in Coimbatore (classroom & live online, Tamil & English): user research, wireframes, Figma prototypes, portfolio & placement.',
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
      description: 'UI/UX design course in Coimbatore (classroom & live online, Tamil & English): user research, wireframes, Figma prototypes, portfolio & placement support.',
      url: 'https://www.qaroo.in/courses/ui-ux-design-course-coimbatore',
      inLanguage: ['en', 'ta'],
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
    description: 'Digital marketing training in Coimbatore (SEO, Google Ads & social media marketing course) with live campaigns, Tamil & English classes & placement.',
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
      description: 'Digital marketing course in Coimbatore (classroom & live online, Tamil & English): SEO, Google Ads, social media, live campaigns & placement support.',
      url: 'https://www.qaroo.in/courses/digital-marketing-course-coimbatore',
      inLanguage: ['en', 'ta'],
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
    title: 'Website & Software Development Company in Coimbatore | Qaroo',
    description: 'Custom software, mobile apps, ecommerce and website development company in Coimbatore & Chennai, built for your business workflow by Qaroo India.',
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
      { q: 'What types of software does Qaroo India develop?', a: 'We build custom web applications, mobile apps, SaaS platforms, enterprise portals, e-commerce websites, and internal business tools tailored to your operational requirements.' },
      { q: 'Where is your software development team located?', a: 'Our primary engineering hub is located at Sri Ram Towers, P.N. Palayam, Coimbatore (near Gandhipuram and Peelamedu), with our branch office in Pallavaram, Chennai.' },
      { q: 'Do you provide ongoing support and maintenance after launch?', a: 'Yes, we offer comprehensive post-launch SLA support, security updates, server monitoring, and feature iteration.' }
    ],
    schema: {
      '@type': 'Service',
      name: 'Software & Web Development',
      serviceType: 'Software and web development',
      description: 'Custom software, mobile apps, ecommerce and website development company in Coimbatore & Chennai, built for your business workflow by Qaroo India.',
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
    title: 'CRM Software Company in Coimbatore | Custom CRM | Qaroo',
    description: 'CRM software implementation and custom CRM solutions for small business and sales teams in Coimbatore and Chennai — Zoho, Salesforce, HubSpot & custom tools.',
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
      { q: 'What CRM platforms does Qaroo India work with?', a: 'We implement and customize leading CRM platforms (HubSpot, Zoho, Salesforce) as well as develop bespoke, proprietary CRM systems for small businesses and specialized sales workflows.' },
      { q: 'How does a custom CRM benefit our sales team?', a: 'It eliminates manual data entry, automates lead assignment and follow-up reminders, and provides management with real-time pipeline visibility.' }
    ],
    schema: {
      '@type': 'Service',
      name: 'CRM Solutions',
      serviceType: 'CRM solutions',
      description: 'CRM software implementation and custom CRM solutions for small business and sales teams in Coimbatore and Chennai — Zoho, Salesforce, HubSpot & custom tools.',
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
    title: 'Digital Marketing & SEO Company in Coimbatore | Qaroo India',
    description: 'Digital marketing agency and SEO company in Coimbatore & Chennai: local SEO, Google Ads, social media marketing & lead generation for growing businesses.',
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
      { q: 'What digital marketing services do you offer in Coimbatore?', a: 'We provide search engine optimization (local and technical SEO), Google Ads (PPC), social media marketing, B2B/B2C lead generation campaigns, and content strategy.' },
      { q: 'How long does it take to see SEO results for my business?', a: 'Targeted local SEO results typically begin showing noticeable improvements in rankings and enquiries within 6 to 12 weeks.' }
    ],
    schema: {
      '@type': 'Service',
      name: 'Digital Marketing',
      serviceType: 'Digital marketing',
      description: 'Digital marketing agency and SEO company in Coimbatore & Chennai: local SEO, Google Ads, social media marketing & lead generation for growing businesses.',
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
    title: 'UI/UX Design, Logo & Branding Agency in Coimbatore | Qaroo',
    description: 'Branding agency and logo design company in Coimbatore & Chennai: UI/UX design, visual identity systems and digital product design by Qaroo India.',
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
      description: 'Branding agency and logo design company in Coimbatore & Chennai: UI/UX design, visual identity systems and digital product design by Qaroo India.',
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
    title: 'Business & Digital Strategy Consultant in Coimbatore | Qaroo',
    description: 'Business consultant and digital strategy advisor in Coimbatore & Chennai helping startups and SMEs plan software, CRM, branding and growth systems.',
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
    title: 'Qaroo India Pallavaram, Chennai | Software, SEO & Live Online',
    description: 'Qaroo India Pallavaram, Chennai: software, CRM, UI/UX & digital marketing for Pallavaram, Chromepet & Tambaram, plus live online IT course enquiries.',
    h1: 'Qaroo India — Pallavaram, Chennai Branch',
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
        a: `Our Chennai branch office is at ${COMPANY.offices[1].lines.join(' ')} in Pallavaram (serving Pallavaram, Chromepet, Tambaram and South Chennai enquiries). You can reach us on ${COMPANY.chennaiPhone} or ${COMPANY.email}.`
      },
      {
        q: 'Where do classroom IT courses run, and how can Chennai students join?',
        a: 'Classroom IT training runs at our Coimbatore head office (Lakshmi Mills Junction, P.N. Palayam). Learners from Pallavaram, Chromepet, Tambaram and across Chennai join our live online classes in Tamil & English with the same trainers, projects, certificates and placement support.'
      },
      {
        q: 'Do you also offer software development and digital marketing in Chennai?',
        a: 'Yes. Qaroo India supports businesses across Pallavaram, Chromepet, Tambaram and Chennai with custom web applications, CRM solutions, brand identity design and local SEO campaigns.'
      }
    ],
    schema: {
      '@type': 'LocalBusiness',
      name: 'Qaroo India Private Limited — Chennai Branch',
      description: 'Branch office at Pallavaram, Chennai for software, CRM and digital marketing solutions, plus live online IT training enquiries.',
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
