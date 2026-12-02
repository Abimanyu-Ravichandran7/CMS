import { useState, useEffect } from 'react';
import { Container, Row, Col, Accordion, Breadcrumb } from 'react-bootstrap';
import { Link } from 'react-router';
import Seo from '../../components/Seo.jsx';
import InkLines from '../../components/InkLines.jsx';
import GradientBlobBackground from '../../components/GradientBlobBackground.jsx';
import { COMPANY } from '../../data/company.js';
import { placementApi } from '../../api/placementApi.js';
import BrochureGate from '../../components/BrochureGate';
import { buildFAQSchema } from '../../data/seoData.js';
import { courseFaqs, coursePageSchemas, factRows, factsFor, programPath, relatedCourses, reviewsFor, reviewSummary } from '../../seo/registry.js';
import './ProgramTemplate.css';

const BLOB_COLORS = ['#172A46', '#B3262D', '#F4C430'];

function SectionTitle({ eyebrow, title, desc }) {
  return (
    <div className="section-head reveal">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      {desc && <p className="desc">{desc}</p>}
    </div>
  );
}

function ChipList({ items }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
      {items.map((item) => (
        <span key={item} className="lt-chip">
          {item}
        </span>
      ))}
    </div>
  );
}

function CheckList({ items, cols = 2 }) {
  return (
    <Row>
      {items.map((item) => (
        <Col key={item} xs={12} md={6} lg={cols === 3 ? 4 : 6} style={{ marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '14.5px', color: 'var(--eduact-text)' }}>
            <span className="lt-tick">✓</span>
            <span>{item}</span>
          </div>
        </Col>
      ))}
    </Row>
  );
}

export default function ProgramTemplate({ program, otherPrograms, seoData }) {
  const isCoursePath = seoData || window.location.pathname.startsWith('/courses');
  // A course landing page's own address; a /learning-programs page names its
  // course page as canonical (see seo/registry.js).
  const coursePath = seoData?.canonical ? new URL(seoData.canonical).pathname : null;
  const path = coursePath || `/learning-programs/${program.slug}`;
  const facts = coursePath ? factsFor(coursePath) : null;
  const facts_ = factRows(facts);
  const trainers = facts?.trainers ?? [];
  // The FAQ shown on the page and the FAQ structured data are the same list.
  const faqs = courseFaqs(seoData, program, facts);
  const related = coursePath ? relatedCourses(coursePath) : [];
  const reviews = coursePath ? reviewsFor(coursePath) : [];
  const summary = reviewSummary(reviews);
  const schemas = coursePath ? coursePageSchemas(coursePath, seoData, program, facts) : [buildFAQSchema(faqs)];
  // The brochure is handed over only after the visitor has told us who they
  // are, so the button opens the form rather than the document.
  const [brochureOpen, setBrochureOpen] = useState(false);
  const [placements, setPlacements] = useState([]);

  useEffect(() => {
    let active = true;
    const needles = [program.slug, program.pageName, seoData?.courseName]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
    placementApi
      .list({ limit: 50 }, { credentials: 'omit' })
      .then((res) => {
        if (!active) return;
        const rows = res?.data?.placements || [];
        const matched = rows.filter((r) => {
          const hay = [r.course, r.program, r.track, r.role]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ');
          return needles.some((n) => n && hay.includes(n.split(' ')[0]));
        });
        setPlacements((matched.length ? matched : rows).slice(0, 4));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [program.slug, program.pageName, seoData?.courseName]);

  const sections = [
    { heading: 'Key highlights', items: program.highlights },
    { heading: 'What you will learn', items: program.learn },
    { heading: 'Tools & technologies', items: program.tools },
    {
      heading: 'Course modules',
      items: (program.modules || []).map((m) => `${m.title}: ${(m.items || []).join(', ')}`),
    },
    { heading: 'Career opportunities', items: program.careers },
    { heading: 'Who can join', items: program.audience },
    { heading: 'Course benefits', items: program.benefits },
    { heading: 'Learning modes', items: program.modes },
  ];

  return (
    <div className="learning-template">
      <div className="lt-blobs" aria-hidden="true">
        <GradientBlobBackground colors={BLOB_COLORS} opacity={0.16} />
      </div>
      <Seo
        title={seoData?.title || program.metaTitle}
        description={seoData?.description || program.metaDescription}
        path={path}
        jsonLd={schemas}
      />

      {/* Hero */}
      <div className="lt-hero red-stage" style={{ position: 'relative', overflow: 'hidden' }}>
        <div className="lt-ring2" />
        <Container style={{ position: 'relative', zIndex: 2 }}>
          <Breadcrumb style={{ marginBottom: '14px' }}>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/' }} style={{ color: 'rgba(255,255,255,0.6)' }}>
              Home
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: isCoursePath ? '/courses' : '/learning-programs' }} style={{ color: 'rgba(255,255,255,0.6)' }}>
              {isCoursePath ? 'Courses' : 'Learning Programs'}
            </Breadcrumb.Item>
            <Breadcrumb.Item active style={{ color: '#fff' }}>
              {seoData?.breadcrumb || program.pageName}
            </Breadcrumb.Item>
          </Breadcrumb>
          <span className="eyebrow">{isCoursePath ? 'Course in Coimbatore' : 'Learning Program'}</span>
          <h1 style={{
            fontFamily: 'var(--heading-font)',
            fontWeight: 800,
            color: '#fff',
            fontSize: 'clamp(2rem, 4vw, 3rem)',
            marginTop: '10px',
          }}>{seoData?.h1 || program.pageName}</h1>
          <p style={{ color: 'rgba(255,255,255,0.75)', maxWidth: '640px', marginTop: '14px', fontSize: '16px' }}>
            {program.shortDescription}
          </p>
          <div style={{ marginTop: '22px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Link to="/contact" className="btn-eduact" style={{ background: 'var(--eduact-secondary)', color: 'var(--eduact-black)' }}>
              Request Course Details
            </Link>
            <button
              type="button"
              onClick={() => setBrochureOpen(true)}
              className="btn-eduact-outline"
              style={{ color: '#fff', borderColor: '#F4C430', cursor: 'pointer' }}
            >
              Download Brochure
            </button>
            <Link to="/learning-programs" className="btn-eduact-outline" style={{ color: '#fff' }}>
              View All Programs
            </Link>
          </div>
        </Container>
      </div>

      {/* Introduction (section 2 - ink lines) */}
      <section className="page-section lt-lines" style={{ position: 'relative', overflow: 'hidden' }}>
        <InkLines mode="light" />
        <Container style={{ position: 'relative', zIndex: 1 }}>
          <div className="reveal" style={{ maxWidth: '860px' }}>
            <p className="eyebrow">Program Overview</p>
            <h2 className="lt-title" style={{ fontSize: 'clamp(26px, 3vw, 36px)', color: 'var(--eduact-black)', marginBottom: '20px' }}>
              Why learn {program.pageName}?
            </h2>
            {program.fullDescription.split('\n\n').map((para, i) => (
              <p key={i} style={{ fontSize: '15.5px', lineHeight: 1.8, color: 'var(--eduact-text)', marginBottom: '16px' }}>
                {para}
              </p>
            ))}
          </div>

          {/* Key Highlights */}
          <div className="mt-5 reveal">
            <p className="eyebrow">Key Highlights</p>
            <h3 className="lt-title" style={{ fontSize: '26px', color: 'var(--eduact-black)', marginBottom: '18px' }}>What makes this program valuable</h3>
            <Row className="g-3">
              {program.highlights.map((h, i) => (
                <Col xs={12} md={6} lg={4} key={h}>
                  <div className="lt-highlight">
                    <span className="lt-medal">{String(i + 1).padStart(2, '0')}</span>
                    {h}
                  </div>
                </Col>
              ))}
            </Row>
          </div>
        </Container>
      </section>

      {/* What You Will Learn */}
      <section className="page-section" style={{ background: 'var(--eduact-soft2)' }}>
        <Container>
          <SectionTitle
            eyebrow="Curriculum"
            title="What you will learn"
            desc="A practical, industry-oriented curriculum designed to build job-ready skills step by step."
          />
          <div className="eduact-card reveal">
            <CheckList items={program.learn} cols={2} />
          </div>
        </Container>
      </section>

      {/* Tools & Technologies (section 4 - ink lines) */}
      <section className="page-section lt-lines" style={{ position: 'relative', overflow: 'hidden' }}>
        <InkLines mode="light" />
        <Container style={{ position: 'relative', zIndex: 1 }}>
          <SectionTitle eyebrow="Toolkit" title="Tools & technologies" />
          <ChipList items={program.tools} />
        </Container>
      </section>

      {/* Course Modules */}
      <section className="page-section" style={{ background: 'var(--eduact-soft2)' }}>
        <Container>
          <SectionTitle
            eyebrow="Course Structure"
            title="Course modules"
            desc="Structured modules take you from fundamentals to advanced, project-based application."
          />
          <Row className="g-4">
            {program.modules.map((mod, i) => (
              <Col md={6} lg={4} key={mod.title}>
                <div className="eduact-card reveal">
                  <span className="idx">Module {String(i + 1).padStart(2, '0')}</span>
                  <h3>{mod.title}</h3>
                  <ul style={{ paddingLeft: '18px', margin: 0, listStyle: 'disc' }}>
                    {mod.items.map((item) => (
                      <li key={item} style={{ fontSize: '13.5px', color: 'var(--eduact-text)', marginBottom: '5px' }}>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </Col>
            ))}
          </Row>
        </Container>
      </section>

      {/* Career Opportunities (section 6 - ink lines) */}
      <section className="page-section lt-lines" style={{ position: 'relative', overflow: 'hidden' }}>
        <InkLines mode="light" />
        <Container style={{ position: 'relative', zIndex: 1 }}>
          <SectionTitle
            eyebrow="Career Paths"
            title="Career opportunities"
            desc="Graduates of this program can pursue a range of in-demand roles."
          />
          <div className="eduact-card reveal">
            <ChipList items={program.careers} />
          </div>
        </Container>
      </section>

      {/* Who Can Join + Benefits */}
      <section className="page-section" style={{ background: 'var(--eduact-soft2)' }}>
        <Container>
          <Row className="g-5">
            <Col md={6}>
              <p className="eyebrow">Who can join</p>
              <h3 className="lt-title" style={{ fontSize: '24px', color: 'var(--eduact-black)', marginBottom: '18px' }}>Is this program right for you?</h3>
              <CheckList items={program.audience} cols={1} />
            </Col>
            <Col md={6}>
              <p className="eyebrow">Course benefits</p>
              <h3 className="lt-title" style={{ fontSize: '24px', color: 'var(--eduact-black)', marginBottom: '18px' }}>What you gain</h3>
              <CheckList items={program.benefits} cols={1} />
            </Col>
          </Row>
        </Container>
      </section>

      {/* Certification + Placement + Learning Modes */}
      <section className="page-section">
        <Container>
          <Row className="g-4">
            {program.certification && (
              <Col md={6} lg={4}>
                <div className="eduact-card reveal" style={{ height: '100%' }}>
                  <span className="idx">Certification</span>
                  <h3>Get certified</h3>
                  <p>{program.certification}</p>
                </div>
              </Col>
            )}
            {program.placement && (
              <Col md={6} lg={4}>
                <div className="eduact-card reveal" style={{ height: '100%' }}>
                  <span className="idx">Career Support</span>
                  <h3>Placement support</h3>
                  <p>{program.placement}</p>
                </div>
              </Col>
            )}
            {program.modes.length > 0 && (
              <Col md={12} lg={4}>
                <div className="eduact-card reveal" style={{ height: '100%' }}>
                  <span className="idx">Flexibility</span>
                  <h3>Learning modes</h3>
                  <ChipList items={program.modes} />
                </div>
              </Col>
            )}
          </Row>
        </Container>
      </section>

      {(facts_.length > 0 || trainers.length > 0) && (
        <section className="page-section">
          <Container style={{ maxWidth: '960px' }}>
            <SectionTitle eyebrow="Course details" title={`${seoData?.courseName || program.pageName}: fees, duration and batches`} />
            {facts_.length > 0 && (
              <dl className="lt-facts" style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, max-content) 1fr', gap: '10px 24px', fontSize: '15px' }}>
                {facts_.map((row) => (
                  <div key={row.label} style={{ display: 'contents' }}>
                    <dt style={{ fontWeight: 700, color: 'var(--eduact-black)' }}>{row.label}</dt>
                    <dd style={{ margin: 0, color: 'var(--eduact-text)' }}>{row.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {trainers.length > 0 && (
              <>
                <h3 className="lt-title" style={{ fontSize: '22px', marginTop: '28px' }}>Your trainers</h3>
                <Row className="g-3">
                  {trainers.map((t) => (
                    <Col md={6} key={t.name}>
                      <div className="eduact-card" style={{ height: '100%' }}>
                        <h4 style={{ fontSize: '17px', marginBottom: '4px' }}>{t.name}</h4>
                        <p style={{ margin: 0 }}>{[t.role, t.experience].filter(Boolean).join(' · ')}</p>
                      </div>
                    </Col>
                  ))}
                </Row>
              </>
            )}
          </Container>
        </section>
      )}

      {summary && (
        <section className="page-section" aria-labelledby="student-reviews">
          <Container style={{ maxWidth: '960px' }}>
            <div className="section-head reveal">
              <div>
                <p className="eyebrow">Student reviews</p>
                <h2 id="student-reviews">What our students say</h2>
              </div>
              <p className="desc">
                <strong>{summary.average.toFixed(1)} out of 5</strong> from {summary.count} {summary.count === 1 ? 'review' : 'reviews'} by students of this course.
              </p>
            </div>
            <Row className="g-3">
              {reviews.map((r) => (
                <Col md={6} key={`${r.name}-${r.date}`}>
                  <figure className="eduact-card" style={{ height: '100%', margin: 0 }}>
                    <p aria-label={`${r.rating} out of 5`} style={{ color: '#F4C430', fontSize: '18px', margin: '0 0 6px' }}>
                      {'\u2605'.repeat(r.rating)}
                      <span style={{ color: '#d1d5db' }}>{'\u2605'.repeat(5 - r.rating)}</span>
                    </p>
                    <blockquote style={{ margin: 0, fontSize: '14.5px' }}>{r.text}</blockquote>
                    <figcaption style={{ marginTop: '10px', fontSize: '13px', color: 'var(--eduact-text)' }}>
                      <strong>{r.name}</strong>
                      {r.batch ? ` \u00b7 ${r.batch}` : ''} {'\u00b7'} <time dateTime={r.date}>{r.date}</time>
                    </figcaption>
                  </figure>
                </Col>
              ))}
            </Row>
          </Container>
        </section>
      )}

      {placements.length > 0 && (
        <section className="page-section" style={{ background: 'var(--eduact-soft2)' }}>
          <Container style={{ maxWidth: '960px' }}>
            <SectionTitle
              eyebrow="Student Outcomes"
              title="Verified Graduate Placements"
              desc="Recent Qaroo India learners placed across hiring partners in Tamil Nadu and Bengaluru."
            />
            <Row className="g-3">
              {placements.map((p) => (
                <Col md={6} key={p._id || `${p.studentName}-${p.company}`}>
                  <div className="eduact-card" style={{ height: '100%' }}>
                    <h3 style={{ fontSize: '17px', marginBottom: '4px' }}>{p.studentName}</h3>
                    <p style={{ margin: '0 0 6px', fontWeight: 700, color: 'var(--eduact-base)', fontSize: '14px' }}>
                      {[p.role, p.company].filter(Boolean).join(' · ')}
                    </p>
                    {p.course && <p style={{ margin: 0, fontSize: '13px' }}>{p.course}</p>}
                  </div>
                </Col>
              ))}
            </Row>
          </Container>
        </section>
      )}

      {/* Trust & Verification Strip */}
      <section className="page-section" style={{ paddingTop: '28px', paddingBottom: '28px' }}>
        <Container style={{ maxWidth: '960px' }}>
          <div className="eduact-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <p className="eyebrow" style={{ marginBottom: '4px' }}>Verified Reviews &amp; Credentials</p>
              <h3 style={{ fontSize: '18px', marginBottom: '4px' }}>See real Google Maps student reviews &amp; certificate verification</h3>
              <p style={{ margin: 0, fontSize: '13.5px' }}>
                In-person &amp; live online training backed by our Coimbatore head office and <Link to="/chennai">Pallavaram, Chennai</Link> branch.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Link to="/about#google-reviews" className="btn-eduact" style={{ padding: '9px 16px', fontSize: '13px' }}>Google Reviews</Link>
              <Link to="/app/verify" className="btn-eduact btn-eduact-yellow" style={{ padding: '9px 16px', fontSize: '13px' }}>Verify Certificate</Link>
            </div>
          </div>
        </Container>
      </section>

      {/* FAQ */}
      <section className="page-section" style={{ background: 'var(--eduact-soft2)' }}>
        <Container style={{ maxWidth: '860px' }}>
          <SectionTitle eyebrow="FAQ" title="Frequently asked questions" />
          <Accordion defaultActiveKey="0" style={{ borderRadius: '14px', overflow: 'hidden' }}>
            {faqs.map((f, i) => (
              <Accordion.Item eventKey={String(i)} key={f.q}>
                <Accordion.Header>{f.q}</Accordion.Header>
                <Accordion.Body style={{ fontSize: '14.5px', color: 'var(--eduact-text)' }}>
                  {f.a}
                </Accordion.Body>
              </Accordion.Item>
            ))}
          </Accordion>
        </Container>
      </section>

      {related.length > 0 && (
        <section className="page-section">
          <Container>
            <SectionTitle eyebrow="Related courses" title="You may also like" />
            <Row className="g-4">
              {related.map((c) => (
                <Col md={6} lg={4} key={c.path}>
                  <div className="eduact-card" style={{ height: '100%' }}>
                    <h3><Link to={c.path}>{c.name}</Link></h3>
                    <p>{c.description}</p>
                    <Link to={c.path} className="card-link">View course {'->'}</Link>
                  </div>
                </Col>
              ))}
            </Row>
          </Container>
        </section>
      )}

      {/* Other programs */}
      {!related.length && otherPrograms && otherPrograms.length > 0 && (
        <section className="page-section lt-lines" style={{ position: 'relative', overflow: 'hidden' }}>
          <InkLines mode="light" />
          <Container style={{ position: 'relative', zIndex: 1 }}>
            <SectionTitle eyebrow="Explore more" title="Other learning programs" />
            <Row className="g-4">
              {otherPrograms.map((p) => (
                <Col md={6} lg={4} key={p.slug}>
                  <div className="eduact-card reveal" style={{ height: '100%' }}>
                    <h3>{p.pageName}</h3>
                    <p>{p.shortDescription}</p>
                    <Link to={programPath(p.slug)} className="card-link">View program {'->'}</Link>
                  </div>
                </Col>
              ))}
            </Row>
          </Container>
        </section>
      )}

      {/* CTA */}
      <section className="page-section lt-cta">
        <Container className="text-center">
          <h2 style={{ fontFamily: 'var(--heading-font)', fontWeight: 800, color: '#fff', fontSize: 'clamp(24px, 3vw, 34px)' }}>
            Ready to start your journey with {program.pageName}?
          </h2>
          <p style={{ color: 'rgba(255,255,255,0.75)', maxWidth: '520px', margin: '14px auto 26px' }}>
            Talk to our career counsellors about curriculum, batch timings and fees. Call {COMPANY.primaryPhone} or send an enquiry.
          </p>
          <Link to="/contact" className="btn-eduact" style={{ background: 'var(--eduact-secondary)', color: 'var(--eduact-black)' }}>
            Enquire Now
          </Link>
        </Container>
      </section>

      <BrochureGate
        show={brochureOpen}
        onHide={() => setBrochureOpen(false)}
        title={program.pageName}
        slug={program.slug}
        group="learning"
        href={program.brochure}
        subtitle={program.shortDescription}
        sections={sections}
      />
    </div>
  );
}
