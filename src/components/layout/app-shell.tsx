import { Book, BookOpenText, Bookmark, BriefcaseBusiness, Calculator, Check, Cloud, CloudAlert, Copy, FileText, FileUp, GraduationCap, Home, LayoutTemplate, LogIn, Mail, Menu, Settings, Share2, ShieldCheck, Sparkles, Target, UserRound, Wand2, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useNavigation } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Dialog } from '@/components/ui/overlay';
import { AuthDialogProvider, useAuthDialog } from '@/features/auth/auth-dialog';
import { NoticeBanner } from '@/features/notices/notice-banner';
import { useAiProvider } from '@/features/ai/use-ai';
import { useStored } from '@/hooks/use-stored';
import { useSync } from '@/hooks/use-sync';
import { referralShareUrl } from '@/lib/analytics/install';
import { dueFollowUps } from '@/lib/applications';
import { listJobs } from '@/lib/storage/repo';
import { cn, plural, SUPPORT_URL } from '@/lib/utils';

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/dashboard', label: 'Resumes', icon: FileText },
  { to: '/templates', label: 'Templates', icon: LayoutTemplate },
  { to: '/examples', label: 'Examples', icon: BookOpenText },
  { to: '/bullets', label: 'Bullet Bank', icon: Bookmark },
  { to: '/import', label: 'Import CV', icon: FileUp },
  { to: '/match', label: 'Job match', icon: Target },
  { to: '/letters', label: 'Cover letters', icon: Mail },
  { to: '/applications', label: 'Applications', icon: BriefcaseBusiness },
  { to: '/test-sprint', label: 'Test Sprint', icon: GraduationCap },
  { to: '/paye', label: 'PAYE checker', icon: Calculator },
  { to: '/guide', label: 'User guide', icon: Book },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} />
      <span className="text-base font-bold tracking-tight text-slate-900">SmartResume</span>
    </Link>
  );
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const jobs = useStored(['jobs'], listJobs);
  const due = dueFollowUps(jobs.data ?? []).length;
  return (
    <div className="space-y-1">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            )
          }
        >
          <item.icon className="size-4.5" aria-hidden />
          {item.label}
          {item.to === '/applications' && due > 0 && (
            <Badge tone="amber" className="ml-auto" aria-label={`${plural(due, 'follow-up')} due`}>
              {due}
            </Badge>
          )}
          {item.to === '/test-sprint' && (
            <Badge tone="amber" className="ml-auto">
              <Sparkles className="size-3" aria-hidden /> Premium
            </Badge>
          )}
        </NavLink>
      ))}
    </div>
  );
}

function AssistantStatus() {
  const ai = useAiProvider();
  const sync = useSync();
  const Icon = ai.active ? Sparkles : Wand2;
  const problem = sync.status === 'error' || sync.status === 'other-account';
  return (
    <div className="space-y-2 text-xs text-slate-500">
      <Link to="/settings" className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 hover:border-brand-300">
        <Icon className="size-4 shrink-0 text-brand-600" aria-hidden />
        <span className="min-w-0 truncate">{ai.label}</span>
      </Link>
      {sync.email ? (
        <Link to="/settings" className="flex items-center gap-2 px-1 hover:text-slate-900">
          {problem ? (
            <CloudAlert className="size-4 shrink-0 text-amber-600" aria-hidden />
          ) : (
            <Cloud className="size-4 shrink-0 text-emerald-600" aria-hidden />
          )}
          {problem ? 'Sync needs attention' : sync.status === 'syncing' ? 'Syncing…' : 'Synced to your account'}
        </Link>
      ) : (
        <p className="flex items-center gap-2 px-1">
          <ShieldCheck className="size-4 shrink-0 text-emerald-600" aria-hidden />
          Saved on this device
        </p>
      )}
    </div>
  );
}

/** Sign-in is free and optional, but it is the only way work follows you across devices — so it stays one tap away. */
function SignInButton({ className }: { className?: string }) {
  const sync = useSync();
  const navigate = useNavigate();
  const auth = useAuthDialog();
  if (!sync.enabled) return null;
  if (sync.email) {
    return (
      <Button variant="ghost" size="sm" className={className} onClick={() => navigate('/settings#sync')} title={`Signed in as ${sync.email}`}>
        <UserRound /> Account
      </Button>
    );
  }
  return (
    <Button
      variant="primary"
      size="sm"
      className={className}
      onClick={() => (auth ? auth.openAuth('signin') : navigate('/settings#sync'))}
    >
      <LogIn /> Sign in
    </Button>
  );
}

function ShareButton() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  // Shared links carry this install's referral code, so new installs credit the sharer.
  const [url, setUrl] = useState(() => window.location.origin + import.meta.env.BASE_URL);
  useEffect(() => {
    void referralShareUrl()
      .then(setUrl)
      .catch(() => undefined);
  }, []);
  const text = 'Build ATS-friendly resumes, cover letters and track applications — free and private. Created by Htech.';
  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(text);

  const socials = [
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
      className: 'bg-[#25D366] text-white hover:bg-[#1fb85a]',
      icon: (
        <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
          <path d="M12.04 2a9.9 9.9 0 0 0-8.49 15l-1.35 4.92 5.05-1.32a9.9 9.9 0 0 0 4.79 1.22h.01A9.9 9.9 0 0 0 22 11.9 9.9 9.9 0 0 0 12.04 2Zm5.8 14.07c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.13.11-1.82-.11a16.4 16.4 0 0 1-1.66-.61c-2.91-1.25-4.81-4.18-4.96-4.38-.14-.2-1.19-1.58-1.19-3.02 0-1.43.75-2.14 1.02-2.43.27-.29.59-.36.79-.36h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.08.15.13.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.77 1.27 1.65 2.06 1.13 1.01 2.09 1.32 2.38 1.47.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.2-.29.39-.24.66-.15.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38Z" />
        </svg>
      ),
    },
    {
      name: 'X',
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      className: 'bg-slate-900 text-white hover:bg-slate-800',
      icon: (
        <svg viewBox="0 0 24 24" className="size-4.5 fill-current" aria-hidden>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      name: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      className: 'bg-[#0A66C2] text-white hover:bg-[#0958a8]',
      icon: (
        <svg viewBox="0 0 24 24" className="size-4.5 fill-current" aria-hidden>
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      ),
    },
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      className: 'bg-[#1877F2] text-white hover:bg-[#1466d2]',
      icon: (
        <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
          <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.19 2.23.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02Z" />
        </svg>
      ),
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      className: 'bg-[#229ED9] text-white hover:bg-[#1d8bc0]',
      icon: (
        <svg viewBox="0 0 24 24" className="size-4.5 fill-current" aria-hidden>
          <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
        </svg>
      ),
    },
    {
      name: 'Email',
      href: `mailto:?subject=${encodeURIComponent('SmartResume — Free ATS-Friendly Resume Builder')}&body=${encodeURIComponent(`${text}\n\n${url}`)}`,
      className: 'bg-slate-600 text-white hover:bg-slate-500',
      icon: <Mail className="size-4.5" aria-hidden />,
    },
  ];

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('App link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link');
    }
  };

  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label="Share SmartResume" title="Share SmartResume" onClick={() => setOpen(true)}>
        <Share2 className="size-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Share SmartResume" description="Help someone land their next job — free and private.">
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {socials.map((s) => (
              <a
                key={s.name}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1.5 rounded-lg p-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <span className={cn('flex size-10 items-center justify-center rounded-full shadow-sm transition-colors', s.className)}>{s.icon}</span>
                <span>{s.name}</span>
              </a>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-sm text-slate-600">{url}</span>
            <Button size="sm" variant="secondary" onClick={() => void copyLink()}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const loading = useNavigation().state === 'loading';
  return (
    <AuthDialogProvider>
    <div className="min-h-dvh lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      {loading && <div className="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-brand-500" aria-hidden />}

      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-hidden">
        <div className="flex min-h-0 flex-1 flex-col gap-6">
          <div className="flex items-center justify-between px-1">
            <Logo />
            <ShareButton />
          </div>
          <div className="px-1">
            <SignInButton className="w-full" />
          </div>
          {/* The nav scrolls on its own when the list is taller than the
              viewport (short screens) — otherwise the last items are cut off. */}
          <nav aria-label="Main" className="-mr-1 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
            <Navigation />
          </nav>
        </div>
        <div className="shrink-0 pt-4">
          <AssistantStatus />
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white pt-[max(0.625rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-2.5 pl-[max(1rem,env(safe-area-inset-left))] sm:bg-white/95 sm:backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          <SignInButton />
          <ShareButton />
          <Button variant="ghost" size="icon" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <Menu />
          </Button>
        </div>
      </header>
      <Dialog open={menuOpen} onOpenChange={setMenuOpen} title="Menu" variant="sheet" className="max-w-xs">
        <div className="space-y-6">
          <nav aria-label="Main">
            <Navigation onNavigate={() => setMenuOpen(false)} />
          </nav>
          <AssistantStatus />
        </div>
      </Dialog>

      <main id="main" className="min-w-0 flex-1">
        <NoticeBanner />
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
        <footer className="border-t border-slate-200/70 px-4 py-4 text-center text-xs text-slate-500 sm:px-6 lg:px-8">
          Built by{' '}
          <a href="https://htechdc.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 hover:underline">
            Htech
          </a>
          {' · '}
          <Link to="/privacy" className="font-medium text-brand-700 hover:underline">
            Privacy
          </Link>
          {' · '}
          <Link to="/terms" className="font-medium text-brand-700 hover:underline">
            Terms
          </Link>
          {' · '}
          <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 hover:underline">
            Report a problem
          </a>
        </footer>
      </main>
    </div>
    </AuthDialogProvider>
  );
}
