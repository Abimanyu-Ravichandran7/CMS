import { Container, Row, Col, Accordion, Breadcrumb } from 'react-bootstrap';
import { Link } from 'react-router';
import Seo from '../components/Seo.jsx';
import PageHero from '../components/PageHero';
import GoogleReviews from '../components/GoogleReviews.jsx';
import { COMPANY } from '../data/company.js';
import { SEO_PAGES } from '../data/seoData.js';
import { COURSE_SEO } from '../data/coursePrograms.js';
import { seoPageSchemas } from '../seo/registry.js';
import { mailtoHref } from '../utils/mailto.js';

const CHENNAI_FEATURED_COURSES = [
  '/courses/full-stack-developer-course-coimbatore',
  '/courses/data-science-course-coimbatore',
  '/courses/data-analyst-course-coimbatore',
  '/courses/ui-ux-design-course-coimbatore',
  '/courses/cloud-computing-course-coimbatore',
  '/courses/cyber-security-course-coimbatore',
];

const CHENNAI_SERVICES = [
  { title: 'Software & Web Development', path: '/services/software-web-development', desc: 'Custom web portals, mobile apps, ecommerce, SaaS apps and internal tools for businesses in Pallavaram, Chromepet, Tambaram and Chennai.' },
  { title: 'CRM Solutions', path: '/services/crm-solutions', desc: 'Zoho, Salesforce, HubSpot and bespoke sales CRM implementation and team onboarding across South Chennai.' },
  { title: 'Digital Marketing & SEO', path: '/services/digital-marketing', desc: 'Local SEO, search ads and lead-generation campaigns for Chennai businesses measured against real enquiries.' },
  { title: 'UI/UX & Brand Identity', path: '/services/ui-ux-branding', desc: 'Product UX, Figma design systems, logo design, brand guidelines and visual collateral.' },
];

export default function Chennai() {
  const seo = SEO_PAGES['/chennai'];
  const office = COMPANY.offices[1];
  const headOffice = COMPANY.offices[0];

  return (
    <>
      <Seo
        title={seo.title}
        description={seo.description}
        path="/chennai"
        jsonLd={seoPageSchemas('/chennai')}
      />
      <PageHero padding="80px 0 96px">
        <Breadcrumb className="eduact-breadcrumb mb-3">
          <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/' }}>Home</Breadcrumb.Item>
          <Breadcrumb.Item active>Chennai</Breadcrumb.Item>
        </Breadcrumb>
        <span className="eyebrow">Branch Office &middot; Pallavaram, Chennai</span>
        <h1 style={{ fontFamily: 'var(--heading-font)', fontWeight: 800, color: '#fff', fontSize: 'clamp(30px, 4.5vw, 50px)', maxWidth: '760px', marginBottom: '16px' }}>
          {seo.h1}
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: '16px', maxWidth: '660px', marginBottom: '24px' }}>
          Custom software, CRM and digital marketing from our Pallavaram office (serving Chromepet, Tambaram &amp; Chennai), plus free career counselling and live online IT course enquiries led by our Coimbatore centre in Tamil &amp; English.
        </p>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Link to="/contact" className="btn-eduact btn-eduact-yellow">Enquire About Live Online or Services</Link>
          <a href={`tel:${COMPANY.chennaiPhone.replace(/[^+\d]/g, '')}`} className="btn-eduact" style={{ background: 'rgba(255,255,255,0.14)', color: '#fff', border: '1px solid rgba(255,255,255,0.28)' }}>
            Call Chennai: {COMPANY.chennaiPhone}
          </a>
        </div>
      </PageHero>

      <section className="page-section">
        <Container>
          <Row className="g-4 mb-5">
            <Col lg={6}>
              <div className="eduact-card" style={{ height: '100%' }}>
                <span className="eyebrow" style={{ marginBottom: '8px' }}>South Chennai Branch</span>
                <h2 style={{ fontSize: '24px', marginBottom: '12px' }}>{office.title}</h2>
                <p style={{ fontSize: '15px', marginBottom: '12px', color: 'var(--eduact-black)' }}>
                  {office.lines.join(' ')} &middot; Serving Pallavaram, Chromepet, Tambaram &amp; South Chennai
                </p>
                <p style={{ fontSize: '14px', marginBottom: '8px' }}>
                  <strong>Phone:</strong>{' '}
                  <a href={`tel:${office.phone.replace(/[^+\d]/g, '')}`} style={{ color: 'var(--eduact-base)', fontWeight: 700, textDecoration: 'none' }}>
                    {office.phone}
                  </a>
                </p>
                <p style={{ fontSize: '14px', marginBottom: '8px' }}>
                  <strong>Email:</strong>{' '}
                  <a href={mailtoHref(COMPANY.email)} style={{ color: 'var(--eduact-base)', fontWeight: 600, textDecoration: 'none' }}>
                    {COMPANY.email}
                  </a>
                </p>
                <p style={{ fontSize: '14px', margin: 0 }}>
                  <strong>Hours:</strong> {COMPANY.hours.days}, {COMPANY.hours.time}
                </p>
              </div>
            </Col>
            <Col lg={6}>
              <div className="eduact-card" style={{ height: '100%', background: 'var(--eduact-soft2)' }}>
                <span className="eyebrow" style={{ marginBottom: '8px' }}>One Team &middot; Two Cities</span>
                <h2 style={{ fontSize: '24px', marginBottom: '12px' }}>Connected to Our Coimbatore Training &amp; Engineering Hub</h2>
                <p style={{ fontSize: '14.5px', marginBottom: '14px' }}>
                  Classroom IT training runs at our Coimbatore Head Office ({headOffice.lines.join(' ')}, {headOffice.landmark}, near Gandhipuram &amp; Peelamedu). Chennai learners join via live online classes in Tamil &amp; English, backed by free career counselling, 20+ college MoUs and a 95% placement rate.
                </p>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <Link to="/mou-directory" className="btn-eduact">View MoU Directory</Link>
                  <Link to="/app/verify" className="btn-eduact btn-eduact-yellow">Verify Certificate</Link>
                </div>
              </div>
            </Col>
          </Row>

          <div className="mb-5">
            <span className="eyebrow">Live Online Training (Tamil &amp; English)</span>
            <h2 style={{ fontSize: '28px', marginBottom: '10px' }}>IT Courses Available Live Online for Chennai Learners</h2>
            <p style={{ fontSize: '14.5px', color: 'var(--eduact-text)', marginBottom: '20px', maxWidth: '720px' }}>
              While offline classroom batches run in Coimbatore, students across Pallavaram, Chromepet, Tambaram and Chennai attend live online classes with trainer guidance, real-world projects, certificates and placement support.
            </p>
            <Row className="g-4">
              {CHENNAI_FEATURED_COURSES.map((path) => {
                const c = COURSE_SEO[path];
                if (!c) return null;
                return (
                  <Col md={6} lg={4} key={path}>
                    <div className="eduact-card" style={{ height: '100%' }}>
                      <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>
                        <Link to={path} style={{ color: 'var(--eduact-black)', textDecoration: 'none' }}>{c.courseName}</Link>
                      </h3>
                      <p style={{ fontSize: '13.5px', marginBottom: '12px' }}>{c.description}</p>
                      <Link to={path} className="card-link">View syllabus &amp; batches {'->'}</Link>
                    </div>
                  </Col>
                );
              })}
            </Row>
            <div className="mt-4">
              <Link to="/courses" className="btn-eduact">Explore All 19 Courses {'->'}</Link>
            </div>
          </div>

          <div className="mb-5">
            <span className="eyebrow">Business Solutions</span>
            <h2 style={{ fontSize: '28px', marginBottom: '20px' }}>Digital Solutions for Chennai Businesses</h2>
            <Row className="g-4">
              {CHENNAI_SERVICES.map((svc) => (
                <Col md={6} key={svc.path}>
                  <div className="eduact-card" style={{ height: '100%' }}>
                    <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>
                      <Link to={svc.path} style={{ color: 'var(--eduact-black)', textDecoration: 'none' }}>{svc.title}</Link>
                    </h3>
                    <p style={{ fontSize: '14px', marginBottom: '10px' }}>{svc.desc}</p>
                    <Link to={svc.path} className="card-link">Explore service {'->'}</Link>
                  </div>
                </Col>
              ))}
            </Row>
          </div>

          <div style={{ maxWidth: '860px', margin: '0 auto' }}>
            <span className="eyebrow">FAQ</span>
            <h2 style={{ fontSize: '28px', marginBottom: '20px' }}>Questions About Our Chennai Centre</h2>
            <Accordion defaultActiveKey="0" style={{ borderRadius: '14px', overflow: 'hidden' }}>
              {(seo.faqs || []).map((f, i) => (
                <Accordion.Item eventKey={String(i)} key={f.q}>
                  <Accordion.Header>{f.q}</Accordion.Header>
                  <Accordion.Body style={{ fontSize: '14.5px', color: 'var(--eduact-text)' }}>{f.a}</Accordion.Body>
                </Accordion.Item>
              ))}
            </Accordion>
          </div>
        </Container>
      </section>

      <GoogleReviews heading="What Students & Clients Say About Qaroo" />
    </>
  );
}
