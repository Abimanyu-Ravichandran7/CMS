import type { LeadIntegrationsConfigDto, LeadWebhookIngestResultDto } from '@ims/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  buildGoogleAppsScriptCode,
  buildIndeedAppsScriptCode,
  buildJustdialAppsScriptCode,
  parseGenericLeadPayload,
  parseIndeedPayload,
  parseJustdialPayload,
} from '../../server/modules/webhooks/leadWebhookParsers';
import { LeadIntegrationsPanel } from './LeadIntegrationsPanel';

const { mockGet, mockPost } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  api: {
    get: mockGet,
    post: mockPost,
  },
}));

describe('Justdial & Indeed lead parsers', () => {
  it('parses Justdial Lead API query/POST parameters cleanly', () => {
    const lead = parseJustdialPayload({
      leadid: 'JD998877',
      prefix: 'Mr',
      name: 'Arjun Kumar',
      mobile: '+91 98765 43210',
      email: 'Arjun@Example.com',
      category: 'Data Analytics',
      area: 'Gandhipuram',
      city: 'Coimbatore',
    });

    expect(lead.provider).toBe('justdial');
    expect(lead.sourceName).toBe('Justdial');
    expect(lead.name).toBe('Mr Arjun Kumar');
    expect(lead.phoneNormalized).toBe('9876543210');
    expect(lead.email).toBe('arjun@example.com');
    expect(lead.interest).toBe('Data Analytics');
    expect(lead.externalId).toBe('JD998877');
    expect(lead.note).toContain('Gandhipuram, Coimbatore');
  });

  it('extracts caller details from Justdial alert emails (including User Area/City & enquired-for lines)', () => {
    const lead = parseJustdialPayload({
      subject: 'New Justdial Enquiry for Python Training',
      body: 'Name: Divya S\nMobile No: 98422-11223\nCity: Coimbatore\nRequirement: Python Training',
      messageId: 'msg-jd-1',
    });

    expect(lead.name).toBe('Divya S');
    expect(lead.phoneNormalized).toBe('9842211223');
    expect(lead.interest).toBe('Python Training');

    const instantAlert = parseJustdialPayload({
      subject: 'Enquiry for Qaroo Technologies India Pvt Ltd (Papanaickenpalayam, Coimbatore)',
      body: 'Dear Mr Gobinath S(Proprietor)\nPriya enquired for Tally Training Institutes.\nUser Area : Gandhipuram\nUser City : Coimbatore\nUser State : Tamil Nadu\nView Contact Details: https://www.justdial.com/view-lead/abc',
      messageId: 'msg-jd-2',
    });

    expect(instantAlert.name).toBe('Priya');
    expect(instantAlert.interest).toBe('Tally Training Institutes');
    expect(instantAlert.phone).toBe('Pending phone (Justdial)');
    expect(instantAlert.note).toContain('Gandhipuram, Coimbatore, Tamil Nadu');
    expect(instantAlert.note).toContain('https://www.justdial.com/view-lead/abc');
  });

  it('parses Indeed application alert emails (with or without phone)', () => {
    const withPhone = parseIndeedPayload({
      subject: 'New application for Data Analytics Trainer from Priya Sharma',
      body: 'Candidate: Priya Sharma\nEmail: priya.s@indeedemail.com\nPhone: 97890 12345\nLocation: Coimbatore\nQualification: MCA\nExperience: 2 years\nView: https://employers.indeed.com/candidates/123',
      messageId: 'msg-ind-1',
    });

    expect(withPhone.provider).toBe('indeed');
    expect(withPhone.sourceName).toBe('Indeed');
    expect(withPhone.name).toBe('Priya Sharma');
    expect(withPhone.phoneNormalized).toBe('9789012345');
    expect(withPhone.email).toBe('priya.s@indeedemail.com');
    expect(withPhone.interest).toBe('Data Analytics Trainer');
    expect(withPhone.note).toContain('Qualification: MCA');
    expect(withPhone.note).toContain('https://employers.indeed.com/candidates/123');

    const emailOnly = parseIndeedPayload({
      subject: 'Karthik R applied for Full Stack Intern on Indeed',
      body: '<p>Email: karthik@example.com</p><p>Location: Chennai</p>',
    });
    expect(emailOnly.name).toBe('Karthik R');
    expect(emailOnly.phone).toBe('Email only (karthik@example.com)');
    expect(emailOnly.phoneNormalized).toBe('');
    expect(emailOnly.interest).toBe('Full Stack Intern');
    expect(emailOnly.skippedReason).toBeUndefined();

    const digestMail = parseIndeedPayload({
      subject: '5 new candidates applied today for your jobs',
      body: 'Daily candidate digest: review your sponsored jobs on Indeed.',
    });
    expect(digestMail.skippedReason).toBeTruthy();

    const jobAlertMail = parseIndeedPayload({
      from: 'Indeed <donotreply@jobalert.indeed.com>',
      subject: 'Freshers – Garment Export Company at WINTEX KNITWEAR INC. 11 more Fresher jobs in Tiruppur, Tamil Nadu',
      body: 'Jobs 1-12 of 12 new jobs\nSee matching results on Indeed: https://in.indeed.com/jobs?q=Fresher',
    });
    expect(jobAlertMail.skippedReason).toBeTruthy();

    const realActionRequiredIndeed = parseIndeedPayload({
      from: 'Ashika A <conversation-ashikamubarak-businessdevelopmentass-5i7@indeedemail.com>',
      subject: '[Action required] New application for Business Development Associate, Coimbatore, Tamil Nadu',
      body: "Indeed For Employers\nAshika A applied\nBusiness Development Associate • Coimbatore, Tamil Nadu\nQualifications\nBusiness development\nBachelor's degree\nSee full application\nView resume",
      htmlBody:
        '<a href="https://cts.indeed.com/v1/logo">Indeed For Employers</a><a href="https://cts.indeed.com/v1/full-app-123">See full application</a>',
      messageId: 'msg-ind-real-1',
    });
    expect(realActionRequiredIndeed.skippedReason).toBeUndefined();
    expect(realActionRequiredIndeed.name).toBe('Ashika A');
    expect(realActionRequiredIndeed.interest).toBe('Business Development Associate');
    expect(realActionRequiredIndeed.email).toBe('conversation-ashikamubarak-businessdevelopmentass-5i7@indeedemail.com');
    expect(realActionRequiredIndeed.phone).toBe('Via Indeed');
    expect(realActionRequiredIndeed.note).toContain('Location: Coimbatore, Tamil Nadu');
    expect(realActionRequiredIndeed.note).toContain("Qualification: Business development, Bachelor's degree");
    expect(realActionRequiredIndeed.note).toContain('https://cts.indeed.com/v1/full-app-123');

    const realJdHtmlButton = parseJustdialPayload({
      subject: '🔥Verified Enquiry for Qaroo Technologies India Pvt Ltd ( Palani)',
      body: 'Dear Mr Gobinath S(Proprietor)\nPriya enquired for Ethical Hacking Training Institutes.\nUser City : Palani\nUser State : Tamil Nadu',
      htmlBody: '<a href="https://fapp1.justdial.com/JMBISPDWHEQ?id=xyz">View Contact Details</a>',
    });
    expect(realJdHtmlButton.skippedReason).toBeUndefined();
    expect(realJdHtmlButton.name).toBe('Priya');
    expect(realJdHtmlButton.interest).toBe('Ethical Hacking Training Institutes');
    expect(realJdHtmlButton.note).toContain('https://fapp1.justdial.com/JMBISPDWHEQ?id=xyz');

    const jdPromo = parseJustdialPayload({
      subject: 'Upgrade your Justdial business listing today',
      body: 'Get more visibility with Justdial Paid Plans.',
    });
    expect(jdPromo.skippedReason).toBeTruthy();

    const jdPerf = parseJustdialPayload({
      subject: 'Enquiry for Qaroo Technologies',
      body: 'Your Business Performance Last Week Lead Count 8 Avg. Response Time 0 Growth Tip for the Week. Call 88888 88888 or customerservice@justdial.com',
    });
    expect(jdPerf.phoneNormalized).toBe('');
    expect(jdPerf.email).toBeNull();
    expect(jdPerf.skippedReason).toBeTruthy();
  });

  it('parses generic webhooks and builds a populated Google Apps Script', () => {
    const generic = parseGenericLeadPayload({
      source: 'LinkedIn',
      name: 'Meena R',
      phone: '9900112233',
      course: 'Full Stack Development',
    });
    expect(generic.sourceName).toBe('LinkedIn');
    expect(generic.phoneNormalized).toBe('9900112233');

    const script = buildGoogleAppsScriptCode({
      secret: 'sec-123',
      justdialWebhookUrl: 'https://www.qaroo.in/api/v1/webhooks/justdial',
      indeedWebhookUrl: 'https://www.qaroo.in/api/v1/webhooks/indeed',
    });
    expect(script).toContain('sec-123');
    expect(script).toContain('https://www.qaroo.in/api/v1/webhooks/indeed');
    expect(script).toContain('syncQarooLeadsAndApplications');

    const indeedOnly = buildIndeedAppsScriptCode({
      secret: 'sec-123',
      indeedWebhookUrl: 'https://www.qaroo.in/api/v1/webhooks/indeed',
    });
    expect(indeedOnly).toContain('qaroolearnings@gmail.com');
    expect(indeedOnly).toContain('syncIndeedApplicationsToQaroo');
    expect(indeedOnly).not.toContain('justdial');

    const justdialOnly = buildJustdialAppsScriptCode({
      secret: 'sec-123',
      justdialWebhookUrl: 'https://www.qaroo.in/api/v1/webhooks/justdial',
    });
    expect(justdialOnly).toContain('qarootech@gmail.com');
    expect(justdialOnly).toContain('syncJustdialLeadsToQaroo');
    expect(justdialOnly).toContain('jdmagicbox.com');
    expect(justdialOnly).not.toContain('indeed');
  });
});

describe('LeadIntegrationsPanel UI', () => {
  it('loads separate Indeed (qaroolearnings) and Justdial (qarootech) configs and triggers test capture', async () => {
    const config: LeadIntegrationsConfigDto = {
      secret: 'secret-token-xyz',
      justdialWebhookUrl: 'https://www.qaroo.in/api/v1/webhooks/justdial?secret=secret-token-xyz',
      indeedWebhookUrl: 'https://www.qaroo.in/api/v1/webhooks/indeed',
      genericWebhookUrl: 'https://www.qaroo.in/api/v1/webhooks/leads',
      appsScriptCode: 'function syncQarooLeadsAndApplications() {}',
      indeedAppsScriptCode: 'function syncIndeedApplicationsToQaroo() {}',
      justdialAppsScriptCode: 'function syncJustdialLeadsToQaroo() {}',
      recentActivity: [
        {
          id: 'aud-1',
          provider: 'justdial',
          summary: 'Captured Justdial lead: Ravi (Data Analytics)',
          leadId: 'lead-101',
          occurredAt: '2026-12-08T10:00:00.000Z',
        },
      ],
    };

    const testRes: LeadWebhookIngestResultDto = {
      ok: true,
      provider: 'indeed',
      leadId: 'lead-102',
      created: true,
      sourceName: 'Indeed',
      name: 'Test Indeed Applicant 123',
    };

    mockGet.mockResolvedValue(config);
    mockPost.mockResolvedValueOnce(testRes);

    const qc = new QueryClient();
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <LeadIntegrationsPanel canRotate={true} />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Captured Justdial lead: Ravi/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open lead' }).getAttribute('href')).toBe('/leads?lead=lead-101');

    fireEvent.click(screen.getByRole('button', { name: /Test Indeed Capture/i }));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/settings/lead-integrations/test', { provider: 'indeed' }));
  });
});
