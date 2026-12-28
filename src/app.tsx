import { TriangleAlert } from 'lucide-react';
import { useEffect, type ComponentType } from 'react';
import { createBrowserRouter, isRouteErrorResponse, Link, Outlet, ScrollRestoration, useLocation, useRouteError } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Toaster } from 'sonner';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { EmptyState, Spinner } from '@/components/ui/card';
import { DialogProvider } from '@/components/ui/confirm';
import { DashboardPage, HomePage } from '@/features/dashboard/dashboard-page';
import { ReviewPromptHost } from '@/features/reviews/review-prompt';
import { trackVisit } from '@/lib/analytics/traffic';

/** Loads a page on demand to keep the first load small on slow connections. */
const lazyPage =
  <M,>(load: () => Promise<M>, pick: (module: M) => ComponentType) =>
  async () => ({ Component: pick(await load()) });

function RouteError() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  // A failed chunk load usually means a new version was published.
  const stale = error instanceof Error && /dynamically imported module|Importing a module script failed/i.test(error.message);
  if (!missing) console.error(error);
  return (
    <div className="mx-auto max-w-lg px-4 py-20">
      <EmptyState
        icon={TriangleAlert}
        title={missing ? 'Page not found' : stale ? 'A new version is available' : 'Something went wrong'}
        action={
          missing ? (
            <Button asChild variant="primary">
              <Link to="/">Go to your resumes</Link>
            </Button>
          ) : (
            <Button variant="primary" onClick={() => window.location.reload()}>
              Reload
            </Button>
          )
        }
      >
        {missing ? 'That address does not exist.' : 'Your saved resumes are safe on this device.'}
      </EmptyState>
    </div>
  );
}

function NotFound() {
  return (
    <EmptyState
      icon={TriangleAlert}
      title="Page not found"
      action={
        <Button asChild variant="primary">
          <Link to="/">Go to your resumes</Link>
        </Button>
      }
    />
  );
}

/** Counts one anonymous page view per route change (see lib/analytics/traffic). */
function TrafficRecorder() {
  const { pathname } = useLocation();
  useEffect(() => {
    trackVisit(pathname);
  }, [pathname]);
  return null;
}

function Root() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
      <TrafficRecorder />
    </>
  );
}

const router = createBrowserRouter(
  [
    {
      element: <Root />,
      errorElement: <RouteError />,
      hydrateFallbackElement: <Spinner className="h-dvh" />,
      children: [
        {
          element: <AppShell />,
          errorElement: <RouteError />,
          children: [
            { path: '/', element: <HomePage /> },
            { path: '/dashboard', element: <DashboardPage /> },
            { path: '/templates', lazy: lazyPage(() => import('@/features/templates/templates-page'), (m) => m.TemplatesPage) },
            { path: '/examples', lazy: lazyPage(() => import('@/features/examples/examples-page'), (m) => m.ExamplesPage) },
            { path: '/examples/:id', lazy: lazyPage(() => import('@/features/examples/example-detail-page'), (m) => m.ExampleDetailPage) },
            { path: '/bullets', lazy: lazyPage(() => import('@/features/bullets/bullet-bank-page'), (m) => m.BulletBankPage) },
            { path: '/import', lazy: lazyPage(() => import('@/features/import/import-page'), (m) => m.ImportPage) },
            { path: '/match', lazy: lazyPage(() => import('@/features/match/match-page'), (m) => m.MatchPage) },
            { path: '/applications', lazy: lazyPage(() => import('@/features/applications/applications-page'), (m) => m.ApplicationsPage) },
            { path: '/test-sprint', lazy: lazyPage(() => import('@/features/testprep/test-prep-page'), (m) => m.TestPrepPage) },
            { path: '/paye', lazy: lazyPage(() => import('@/features/paye/paye-page'), (m) => m.PayePage) },
            { path: '/interview/:id', lazy: lazyPage(() => import('@/features/interview/interview-page'), (m) => m.InterviewPage) },
            { path: '/letters', lazy: lazyPage(() => import('@/features/letters/letters-page'), (m) => m.LettersPage) },
            { path: '/letters/new', lazy: lazyPage(() => import('@/features/letters/letters-page'), (m) => m.NewLetterPage) },
            { path: '/letters/:id', lazy: lazyPage(() => import('@/features/letters/letter-page'), (m) => m.LetterPage) },
            { path: '/resumes/:id/check', lazy: lazyPage(() => import('@/features/check/check-page'), (m) => m.CheckPage) },
            { path: '/settings', lazy: lazyPage(() => import('@/features/settings/settings-page'), (m) => m.SettingsPage) },
            { path: '/privacy', lazy: lazyPage(() => import('@/features/privacy/privacy-page'), (m) => m.PrivacyPage) },
            { path: '/terms', lazy: lazyPage(() => import('@/features/terms/terms-page'), (m) => m.TermsPage) },
            { path: '/guide', lazy: lazyPage(() => import('@/features/guide/guide-page'), (m) => m.GuidePage) },
            { path: '/noaccess', lazy: lazyPage(() => import('@/features/admin/admin-page'), (m) => m.AdminPage) },
            { path: '*', element: <NotFound /> },
          ],
        },
        // The editor uses the whole screen, without the app navigation.
        { path: '/resumes/:id', lazy: lazyPage(() => import('@/features/editor/editor-page'), (m) => m.EditorPage), errorElement: <RouteError /> },
        { path: '/r/:payload', lazy: lazyPage(() => import('@/features/share/share-page'), (m) => m.SharePage), errorElement: <RouteError /> },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
);

export function App() {
  return (
    <DialogProvider>
      <RouterProvider router={router} />
      <ReviewPromptHost />
      <Toaster position="bottom-center" richColors closeButton />
    </DialogProvider>
  );
}
