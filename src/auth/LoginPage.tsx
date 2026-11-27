import { loginSchema } from '@ims/shared';
import { Briefcase, GraduationCap, LockKeyhole, Mail, Presentation, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { SegmentedItem, SegmentedList } from '@/components/ui/Segmented';
import { ApiRequestError } from '@/lib/api';
import { useZodForm } from '@/lib/forms';
import { AuthLayout } from './AuthLayout';
import { useAuth } from './AuthProvider';

/** Only same-app paths are honoured as a return target (no open redirects). */
function safeNext(value: string | null): string {
  // "/\evil.example" is read by browsers as "//evil.example" (another site).
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '/';
}

/**
 * The website admin (/admin) is another page of this site and signs in here.
 * Its paths are left with a full page load; everything else is a route of
 * this app. Only this prefix leaves -- never an arbitrary URL.
 */
const OTHER_PAGE = /^\/admin(?:[/?#]|$)/;

function go(navigate: ReturnType<typeof useNavigate>, next: string) {
  if (OTHER_PAGE.test(next)) window.location.replace(next);
  else navigate(next, { replace: true });
}

type Audience = 'office' | 'faculty' | 'student';

/**
 * Who is signing in. This only changes the wording and the help links: the
 * server decides what an account can reach, so choosing the wrong tab can
 * never open the wrong area (a student who signs in under "Office" still
 * lands in their portal).
 */
const AUDIENCES: Record<Audience, { label: string; icon: LucideIcon; title: string; help: string; placeholder: string }> = {
  office: {
    label: 'Office',
    icon: Briefcase,
    title: 'Office sign in',
    help: 'For the owner and office staff. Use the email and password the owner set up for you.',
    placeholder: 'you@institute.com',
  },
  faculty: {
    label: 'Faculty',
    icon: Presentation,
    title: 'Faculty sign in',
    help: 'For trainers. Use the email on your trainer record and the password the office gave you.',
    placeholder: 'trainer@institute.com',
  },
  student: {
    label: 'Student',
    icon: GraduationCap,
    title: 'Student portal',
    help: 'Use the email you gave at admission to see your classes, attendance, exams, fees and certificates.',
    placeholder: 'you@example.com',
  },
};

/**
 * The three sign-in pages. They share one form and one sign-in service; the
 * server decides what each account reaches and where it lands.
 *   crm         -- /login: office staff, faculty, students (tabs change wording only)
 *   interview   -- /interview/login: candidates, interview admins, interviewers
 *   super-admin -- /super-admin/login: owners only (refused by the server otherwise)
 */
type Portal = 'crm' | 'interview' | 'super-admin';

const PORTAL_COPY: Record<Exclude<Portal, 'crm'>, { title: string; help: string; placeholder: string }> = {
  interview: {
    title: 'Interview Portal',
    help: 'Candidates: sign in with the email on your application, and your mobile number as the password. Interview staff: your email and password.',
    placeholder: 'you@example.com',
  },
  'super-admin': {
    title: 'Super Admin sign in',
    help: 'For the institute owner only. Everyone else signs in through CRM Login.',
    placeholder: 'owner@institute.com',
  },
};
const AUDIENCE_KEYS = Object.keys(AUDIENCES) as Audience[];
const STORAGE_KEY = 'ims.login.audience';

function rememberedAudience(): Audience | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return AUDIENCE_KEYS.includes(value as Audience) ? (value as Audience) : null;
  } catch {
    return null;
  }
}

function remember(audience: Audience): void {
  try {
    localStorage.setItem(STORAGE_KEY, audience);
  } catch {
    // Private mode or blocked storage: the tab just isn't remembered.
  }
}

export function LoginPage({ portal = 'crm' }: { portal?: Portal }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const next = safeNext(params.get('next') ?? (portal === 'super-admin' ? '/console' : null));
  const justReset = params.get('reset') === '1';
  const fromUrl = params.get('as') as Audience | null;
  const audience: Audience = fromUrl && AUDIENCE_KEYS.includes(fromUrl) ? fromUrl : (rememberedAudience() ?? 'office');
  const copy = portal === 'crm' ? AUDIENCES[audience] : PORTAL_COPY[portal];
  const [formError, setFormError] = useState<string | null>(null);

  const form = useZodForm(loginSchema, { defaultValues: { email: params.get('email') ?? '', password: '' } });

  if (auth.status === 'authenticated') {
    if (OTHER_PAGE.test(next)) {
      window.location.replace(next);
      return null;
    }
    return <Navigate to={next} replace />;
  }

  const choose = (value: Audience) => {
    remember(value);
    setFormError(null);
    setParams(
      (current) => {
        const p = new URLSearchParams(current);
        p.set('as', value);
        return p;
      },
      { replace: true, state: location.state },
    );
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await auth.signIn({ ...values, portal });
      if (portal === 'crm') remember(audience);
      go(navigate, next);
    } catch (error) {
      setFormError(error instanceof ApiRequestError ? error.message : 'Could not sign in. Please try again.');
    }
  });

  return (
    <AuthLayout variant={portal === 'interview' ? 'interview' : 'default'}>
      {portal === 'crm' && (
        <SegmentedList label="Who is signing in" className="grid grid-cols-3 gap-1 rounded-control border bg-surface p-1">
          {AUDIENCE_KEYS.map((key) => {
            const { label, icon: Icon } = AUDIENCES[key];
            return (
              <SegmentedItem key={key} selected={key === audience} onClick={() => choose(key)} className="px-2 py-2">
                <Icon aria-hidden className="size-4" />
                {label}
              </SegmentedItem>
            );
          })}
        </SegmentedList>
      )}

      <div key={`${portal}-${audience}`} className="animate-fade-in space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">{copy.title}</h1>
        <p className="text-sm text-fg-muted">{copy.help}</p>
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {justReset && !formError && (
          <div role="status" className="rounded-control border border-success/35 bg-success-soft px-3 py-2.5 text-sm text-fg">
            Your password is set. Sign in with it now.
          </div>
        )}
        {formError && (
          <div role="alert" className="rounded-control border border-danger/35 bg-danger-soft px-3 py-2.5 text-sm text-danger">
            {formError}
          </div>
        )}
        <Field label="Email" error={form.formState.errors.email?.message} required>
          <Input
            type="email"
            autoComplete="username"
            autoFocus
            placeholder={copy.placeholder}
            leading={<Mail aria-hidden className="size-4" />}
            {...form.register('email')}
          />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message} required>
          <Input
            type="password"
            autoComplete="current-password"
            leading={<LockKeyhole aria-hidden className="size-4" />}
            {...form.register('password')}
          />
        </Field>
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>

      <div className="space-y-1.5 text-center text-sm">
        <p>
          <Link to="/forgot-password" className="text-primary hover:underline">Forgot your password?</Link>
        </p>
        {portal === 'crm' && audience === 'student' && (
          <p className="text-fg-subtle">
            First time here? <Link to="/activate" className="text-primary hover:underline">Activate your portal login</Link>
          </p>
        )}
        {portal === 'crm' && audience === 'faculty' && <p className="text-fg-subtle">No login yet? Ask the institute office to give you one.</p>}
        {portal === 'crm' && audience === 'office' && <p className="text-fg-subtle">Staff accounts are created by the owner.</p>}
        {portal === 'interview' && (
          <p className="text-fg-subtle">
            Not applied yet? <a href="/careers" className="text-primary hover:underline">See our open positions</a>
          </p>
        )}
        {portal === 'interview' && (
          <p className="text-fg-subtle">
            Office staff? <Link to="/login" className="text-primary hover:underline">Use CRM Login</Link>
          </p>
        )}
      </div>
    </AuthLayout>
  );
}

// Re-exported for existing imports (the sidebar uses it).
export { BrandMark, BrandLogo } from './AuthLayout';
