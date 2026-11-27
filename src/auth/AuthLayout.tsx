/**
 * The signed-out frame: brand panel on wide screens, the form column beside
 * it. Shared by sign-in, forgot password, reset, activation and the public
 * certificate check, so they all look the same.
 */

import { BarChart3, GraduationCap, ShieldCheck, UsersRound, Wallet } from 'lucide-react';
import { lazy, Suspense, type ReactNode } from 'react';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

// The 3D campus scene loads after the sign-in form, on wide screens only.
const CampusScene = lazy(() => import('@/components/visual/CampusScene'));

const HIGHLIGHTS = [
  { icon: GraduationCap, text: 'Enquiry to placement in one record' },
  { icon: Wallet, text: 'Exact fee ledgers, instalments and refunds' },
  { icon: BarChart3, text: 'Live dashboards and scheduled reports' },
  { icon: UsersRound, text: 'Own sign-in for office staff, faculty and students' },
];

/** The Interview Portal keeps its own look (its brand colours), on the same sign-in. */
const INTERVIEW_HIGHLIGHTS = [
  { icon: GraduationCap, text: 'Apply once, follow every step of your application' },
  { icon: BarChart3, text: 'Take your online assessment when you are ready' },
  { icon: UsersRound, text: 'Interview dates, times and places in one place' },
];

function InterviewAside() {
  return (
    <aside
      className="relative hidden overflow-hidden border-r lg:flex lg:flex-col lg:justify-between lg:p-12"
      style={{ background: 'linear-gradient(160deg, #2A254D 0%, #3a1f3d 55%, #931913 100%)', color: '#fff' }}
    >
      <div className="relative flex items-center gap-3.5">
        <div className="rounded-xl border border-white/20 bg-white/95 px-3 py-1.5 shadow-sm">
          <img src="/logo.png" alt="Qaroo India Private Limited" className="h-10 w-auto object-contain" />
        </div>
        <div>
          <span className="block text-lg font-bold tracking-tight">Qaroo Interview Portal</span>
          <span className="text-xs" style={{ color: '#e4cc2e' }}>Careers &amp; assessments</span>
        </div>
      </div>
      <div className="relative max-w-md space-y-6">
        <h2 className="text-3xl leading-tight font-semibold tracking-tight">Your application, interviews and assessments.</h2>
        <ul className="space-y-3">
          {INTERVIEW_HIGHLIGHTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm" style={{ color: 'rgba(255,255,255,0.85)' }}>
              <span className="grid size-8 place-items-center rounded-lg border" style={{ borderColor: 'rgba(228,204,46,0.45)', color: '#e4cc2e' }}>
                <Icon aria-hidden className="size-4" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
      <p className="relative flex items-center gap-2 text-xs" style={{ color: 'rgba(255,255,255,0.65)' }}>
        <ShieldCheck aria-hidden className="size-4" />
        One secure sign-in for the whole institute.
      </p>
    </aside>
  );
}

export function AuthLayout({ children, variant = 'default' }: { children: ReactNode; variant?: 'default' | 'interview' }) {
  if (variant === 'interview') {
    return (
      <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
        <InterviewAside />
        <AuthMain>{children}</AuthMain>
      </div>
    );
  }
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r bg-surface-sunken lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-backdrop-glow" />
        <Suspense fallback={null}>
          <CampusScene variant="hero" className="absolute inset-0" />
        </Suspense>
        {/* Keeps the headline readable over the scene. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-surface-sunken via-surface-sunken/85 to-transparent" />
        <div className="relative flex items-center gap-3.5">
          <div className="rounded-xl bg-white/95 px-3 py-1.5 shadow-sm border border-white/20">
            <img src="/logo.png" alt="Qaroo India Private Limited" className="h-10 w-auto object-contain" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-fg block">Qaroo India Private Limited</span>
            <span className="text-xs text-fg-subtle">Operations &amp; Intelligence Platform</span>
          </div>
        </div>
        <div className="relative max-w-md space-y-6">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight text-fg">
            Admissions, classes, fees and placements in one place.
          </h2>
          <ul className="space-y-3">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-fg-muted">
                <span className="grid size-8 place-items-center rounded-lg border border-primary/25 bg-primary-soft text-primary">
                  <Icon aria-hidden className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-fg-subtle">
          <ShieldCheck aria-hidden className="size-4" />
          Sessions use HttpOnly cookies and are protected against cross-site requests.
        </p>
      </aside>
      <AuthMain>{children}</AuthMain>
    </div>
  );
}

function AuthMain({ children }: { children: ReactNode }) {
  return (
      <main className="flex flex-col px-4 py-6 sm:px-8">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="rounded-lg bg-white/95 px-2 py-1 shadow-sm border border-white/20">
              <img src="/logo.png" alt="Qaroo India Private Limited" className="h-7 w-auto object-contain" />
            </div>
            <span className="font-bold text-fg text-sm">Qaroo India Private Limited</span>
          </div>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="glass holo holo-live w-full max-w-md rounded-card border p-6 sm:p-8">
            <div className="mb-4 flex justify-center">
              <div className="rounded-xl bg-white/95 px-3.5 py-1.5 shadow-sm border border-white/20">
                <img src="/logo.png" alt="Qaroo India Private Limited" className="h-9 w-auto object-contain" />
              </div>
            </div>
            <div className="stagger space-y-7">{children}</div>
          </div>
        </div>

        <footer className="text-center text-xs text-fg-subtle">
          <a href="/app/status" className="underline-offset-2 hover:text-fg hover:underline">
            System status
          </a>
        </footer>
      </main>
  );
}

export function BrandMark({ className = 'size-9' }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl overflow-hidden bg-white/95 p-1 border border-primary/20 shadow-sm ${className}`}>
      <img src="/logo-icon.png" alt="Qaroo India Private Limited" className="size-full object-contain" />
    </span>
  );
}

export function BrandLogo({ className = 'h-8' }: { className?: string }) {
  return (
    <div className="rounded-lg bg-white/95 px-2.5 py-1 shadow-sm border border-white/20 shrink-0">
      <img src="/logo.png" alt="Qaroo India Private Limited" className={`w-auto object-contain ${className}`} />
    </div>
  );
}
