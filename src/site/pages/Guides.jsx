import { Container, Row, Col, Breadcrumb } from 'react-bootstrap';
import { Link, useParams } from 'react-router';
import Seo from '../components/Seo.jsx';
import PageHero from '../components/PageHero';
import { COMPANY } from '../data/company.js';
import { GUIDES, findGuide } from '../data/guidesData.js';
import { SEO_PAGES } from '../data/seoData.js';
import { COURSE_SEO } from '../data/coursePrograms.js';
import { seoPageSchemas } from '../seo/registry.js';

export function GuidesIndex() {
  const seo = SEO_PAGES['/guides'];
  return (
    <>
      <Seo
        title={seo.title}
        description={seo.description}
        path="/guides"
        jsonLd={seoPageSchemas('/guides')}
      />
      <PageHero padding="80px 0 90px">
        <Breadcrumb className="eduact-breadcrumb mb-3">
          <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/' }}>Home</Breadcrumb.Item>
          <Breadcrumb.Item active>Guides</Breadcrumb.Item>
        </Breadcrumb>
        <span className="eyebrow">Career &amp; Course Guides</span>
        <h1 style={{ fontFamily: 'var(--heading-font)', fontWeight: 800, color: '#fff', fontSize: 'clamp(30px, 4.4vw, 48px)', maxWidth: '760px', marginBottom: '14px' }}>
          {seo.h1}
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: '16px', maxWidth: '640px', margin: 0 }}>
          Practical comparisons of IT tracks, tools and career paths from our training teams in Coimbatore and Chennai.
        </p>
      </PageHero>

      <section className="page-section">
        <Container>
          <Row className="g-4">
            {GUIDES.map((guide) => (
              <Col md={6} lg={4} key={guide.slug}>
                <article className="eduact-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--eduact-base)', marginBottom: '10px' }}>
                    {guide.category} &middot; {guide.readTime}
                  </span>
                  <h2 style={{ fontSize: '19px', lineHeight: 1.35, marginBottom: '10px' }}>
                    <Link to={`/guides/${guide.slug}`} style={{ color: 'var(--eduact-black)', textDecoration: 'none' }}>
                      {guide.h1}
                    </Link>
                  </h2>
                  <p style={{ fontSize: '14px', flex: 1 }}>{guide.description}</p>
                  <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                    <time dateTime={guide.published} style={{ color: '#6b7280' }}>{guide.published}</time>
                    <Link to={`/guides/${guide.slug}`} className="card-link">Read guide {'->'}</Link>
                  </div>
                </article>
              </Col>
            ))}
          </Row>

          <div className="eduact-card mt-5" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <h3 style={{ fontSize: '20px', marginBottom: '6px' }}>Need help picking a track?</h3>
              <p style={{ margin: 0, fontSize: '14.5px' }}>
                Talk to Qaroo India counsellors on {COMPANY.primaryPhone} (Coimbatore) or {COMPANY.chennaiPhone} (Chennai).
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Link to="/courses" className="btn-eduact">Browse All Courses</Link>
              <Link to="/contact" className="btn-eduact btn-eduact-yellow">Book Counselling</Link>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}

export function GuideDetail() {
  const { slug } = useParams();
  const guide = findGuide(slug);

  if (!guide) {
    return (
      <>
        <Seo title="Guide not found | Qaroo India" path={`/guides/${slug || ''}`} noindex />
        <section className="page-section">
          <Container style={{ maxWidth: '720px' }}>
            <h1>Guide not found</h1>
            <p>This guide could not be found. Browse our latest IT career guides and courses below.</p>
            <Link to="/guides" className="btn-eduact">All Career Guides</Link>
          </Container>
        </section>
      </>
    );
  }

  const path = `/guides/${guide.slug}`;
  const otherGuides = GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 3);

  return (
    <>
      <Seo
        title={guide.title}
        description={guide.description}
        path={path}
        jsonLd={seoPageSchemas(path)}
      />
      <PageHero padding="76px 0 86px">
        <Breadcrumb className="eduact-breadcrumb mb-3">
          <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/' }}>Home</Breadcrumb.Item>
          <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/guides' }}>Guides</Breadcrumb.Item>
          <Breadcrumb.Item active>{guide.category}</Breadcrumb.Item>
        </Breadcrumb>
        <span className="eyebrow">{guide.category} &middot; {guide.readTime}</span>
        <h1 style={{ fontFamily: 'var(--heading-font)', fontWeight: 800, color: '#fff', fontSize: 'clamp(28px, 4vw, 44px)', maxWidth: '820px', marginBottom: '12px' }}>
          {guide.h1}
        </h1>
        <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: '15.5px', maxWidth: '680px', margin: 0 }}>
          Published {guide.published} by {COMPANY.name}
        </p>
      </PageHero>

      <section className="page-section">
        <Container style={{ maxWidth: '900px' }}>
          <p style={{ fontSize: '17px', lineHeight: 1.75, color: 'var(--eduact-black)', fontWeight: 500, marginBottom: '28px' }}>
            {guide.intro}
          </p>

          {guide.sections.map((sec) => (
            <div key={sec.heading} style={{ marginBottom: '28px' }}>
              <h2 style={{ fontSize: '22px', marginBottom: '10px' }}>{sec.heading}</h2>
              <p style={{ fontSize: '15.5px', lineHeight: 1.78, margin: 0 }}>{sec.body}</p>
            </div>
          ))}

          <div className="eduact-card" style={{ background: 'var(--eduact-soft2)', marginTop: '32px' }}>
            <h3 style={{ fontSize: '18px', marginBottom: '12px' }}>Key Takeaways</h3>
            <ul style={{ paddingLeft: '20px', margin: 0, display: 'grid', gap: '8px', fontSize: '14.5px' }}>
              {guide.takeaways.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>

          <div style={{ marginTop: '44px' }}>
            <h2 style={{ fontSize: '22px', marginBottom: '18px' }}>Recommended Courses for This Path</h2>
            <Row className="g-3">
              {guide.relatedCourses.map((coursePath) => {
                const c = COURSE_SEO[coursePath];
                if (!c) return null;
                return (
                  <Col md={6} key={coursePath}>
                    <div className="eduact-card" style={{ height: '100%' }}>
                      <h3 style={{ fontSize: '17px', marginBottom: '6px' }}>
                        <Link to={coursePath} style={{ color: 'var(--eduact-black)', textDecoration: 'none' }}>{c.h1}</Link>
                      </h3>
                      <p style={{ fontSize: '13.5px', marginBottom: '10px' }}>{c.description}</p>
                      <Link to={coursePath} className="card-link">Explore syllabus {'->'}</Link>
                    </div>
                  </Col>
                );
              })}
            </Row>
          </div>

          <div style={{ marginTop: '44px' }}>
            <h2 style={{ fontSize: '20px', marginBottom: '14px' }}>More Career Guides</h2>
            <Row className="g-3">
              {otherGuides.map((g) => (
                <Col md={4} key={g.slug}>
                  <div className="eduact-card" style={{ height: '100%' }}>
                    <h3 style={{ fontSize: '15.5px', marginBottom: '8px' }}>
                      <Link to={`/guides/${g.slug}`} style={{ color: 'var(--eduact-black)', textDecoration: 'none' }}>{g.h1}</Link>
                    </h3>
                    <Link to={`/guides/${g.slug}`} className="card-link">Read guide {'->'}</Link>
                  </div>
                </Col>
              ))}
            </Row>
          </div>
        </Container>
      </section>
    </>
  );
}
