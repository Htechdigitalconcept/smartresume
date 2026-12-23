import { BriefcaseBusiness, Cloud, CloudAlert, FileText, FileUp, LayoutTemplate, Mail, Menu, Settings, Share2, ShieldCheck, Sparkles, Target, Wand2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigation } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/card';
import { Dialog } from '@/components/ui/overlay';
import { useAiProvider } from '@/features/ai/use-ai';
import { useStored } from '@/hooks/use-stored';
import { useSync } from '@/hooks/use-sync';
import { dueFollowUps } from '@/lib/applications';
import { listJobs } from '@/lib/storage/repo';
import { cn, plural } from '@/lib/utils';

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Resumes', icon: FileText, end: true },
  { to: '/templates', label: 'Templates', icon: LayoutTemplate },
  { to: '/import', label: 'Import CV', icon: FileUp },
  { to: '/match', label: 'Job match', icon: Target },
  { to: '/letters', label: 'Cover letters', icon: Mail },
  { to: '/applications', label: 'Applications', icon: BriefcaseBusiness },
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
    <nav aria-label="Main" className="space-y-1">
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
        </NavLink>
      ))}
    </nav>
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
          Your data stays on this device
        </p>
      )}
    </div>
  );
}

function ShareButton() {
  const share = async () => {
    const url = window.location.origin;
    const data = {
      title: 'SmartResume',
      text: 'Build ATS-friendly resumes, cover letters and track applications — free and private. Created by Htech.',
      url,
    };
    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('App link copied to clipboard');
    } catch {
      toast.error('Could not copy link');
    }
  };
  return (
    <Button variant="ghost" size="icon-sm" aria-label="Share SmartResume" title="Share SmartResume" onClick={() => void share()}>
      <Share2 className="size-4" />
    </Button>
  );
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const loading = useNavigation().state === 'loading';
  return (
    <div className="min-h-dvh lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      {loading && <div className="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-brand-500" aria-hidden />}

      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="space-y-6">
          <div className="flex items-center justify-between px-1">
            <Logo />
            <ShareButton />
          </div>
          <Navigation />
        </div>
        <AssistantStatus />
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          <ShareButton />
          <Button variant="ghost" size="icon" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <Menu />
          </Button>
        </div>
      </header>
      <Dialog open={menuOpen} onOpenChange={setMenuOpen} title="Menu" variant="sheet" className="max-w-xs">
        <div className="space-y-6">
          <Navigation onNavigate={() => setMenuOpen(false)} />
          <AssistantStatus />
        </div>
      </Dialog>

      <main id="main" className="min-w-0 flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
