import { Link } from 'react-router';
import Seo from '../components/Seo.jsx';
import LegalLayout from '../components/LegalLayout.jsx';
import { PAGE_META } from '../data/seoData.js';
import { GUIDES } from '../data/guidesData.js';
import { COURSE_PAGES } from '../seo/registry.js';

export default function SitemapPage() {
  const links = [
    { to: '/', label: 'Home' },
    { to: '/about', label: 'About Us' },
    { to: '/chennai', label: 'Chennai Branch (Pallavaram)' },
    { to: '/courses', label: 'IT Courses in Coimbatore' },
    ...COURSE_PAGES.map((c) => ({ to: c.path, label: c.name })),
    { to: '/guides', label: 'IT Career & Course Guides' },
    ...GUIDES.map((g) => ({ to: `/guides/${g.slug}`, label: g.h1 })),
    { to: '/services', label: 'Services & Business Solutions' },
    { to: '/services/software-web-development', label: 'Software & Web Development' },
    { to: '/services/crm-solutions', label: 'CRM Solutions' },
    { to: '/services/digital-marketing', label: 'Digital Marketing Services' },
    { to: '/services/ui-ux-branding', label: 'UI/UX Design & Branding' },
    { to: '/services/business-strategy', label: 'Business Strategy Consulting' },
    { to: '/careers', label: 'Careers' },
    { to: '/csr-projects', label: 'CSR Projects' },
    { to: '/mou-directory', label: 'MOU Directory' },
    { to: '/contact', label: 'Contact Us' },
    { to: '/privacy-policy', label: 'Privacy Policy' },
    { to: '/terms', label: 'Terms of Use' },
  ];
  return (
    <>
      <Seo
        title={PAGE_META['/sitemap'].title}
        description={PAGE_META['/sitemap'].description}
        path="/sitemap"
      />
      <LegalLayout title="Sitemap" eyebrow="Navigation">
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '12px' }}>
          {links.map((l) => (
            <li key={l.to}>
              <Link to={l.to} style={{ fontSize: '15px', color: 'var(--eduact-base)', fontWeight: 600, textDecoration: 'none' }}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </LegalLayout>
    </>
  );
}
