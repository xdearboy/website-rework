import SiteBackground from '@/shared/layout/SiteBackground';
import { isLowEndDevice } from '@/shared/lib/deviceCapability';
import { trackPageView } from '@/shared/lib/metrika';
import { getMotionMediaQueries } from '@/shared/lib/motion';
import { scrollToTop } from '@/shared/lib/smoothScroll';
import { useWinterTheme } from '@/shared/lib/winterTheme';
import LanguageSwitcher from '@/shared/ui/LanguageSwitcher';
import PageSkeleton from '@/shared/ui/PageSkeleton';
import WinterToggle from '@/shared/ui/WinterToggle';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollSmoother } from 'gsap/ScrollSmoother';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Suspense, lazy, useEffect, useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import HomePage from './pages/HomePage';
import NotFoundPage from './pages/NotFoundPage';

gsap.registerPlugin(useGSAP, ScrollTrigger, ScrollSmoother);

const BlogPage = lazy(() => import('./pages/BlogPage'));
const BlogPostPage = lazy(() => import('./pages/BlogPostPage'));
const DonatePage = lazy(() => import('./pages/DonatePage'));
const GalleryPage = lazy(() => import('./pages/GalleryPage'));
const WpwPage = lazy(() => import('./pages/WpwPage'));
const UsesPage = lazy(() => import('./pages/UsesPage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const StatusPage = lazy(() => import('./pages/StatusPage'));
const ChangelogPage = lazy(() => import('./pages/ChangelogPage'));
const GuestbookPage = lazy(() => import('./pages/GuestbookPage'));
const MusicPage = lazy(() => import('./pages/MusicPage'));
const WinterSnow = lazy(() => import('./shared/layout/WinterSnow'));
const WinterGnome = lazy(() => import('./features/gnome/components/WinterGnome'));
const LiveDock = lazy(() => import('./features/live/components/LiveDock'));

export default function App() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { pathname, hash } = useLocation();
  const [winterMode] = useWinterTheme();

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(getMotionMediaQueries(), (context) => {
        const { reduceMotion } = context.conditions as { reduceMotion: boolean };

        if (reduceMotion) {
          return;
        }

        if (isLowEndDevice()) {
          return;
        }

        const smoother = ScrollSmoother.create({
          wrapper: '#smooth-wrapper',
          content: '#smooth-content',
          smooth: 1.2,
          smoothTouch: false,
          effects: true,
        });

        return () => smoother.kill();
      });

      return () => mm.revert();
    },
    { scope: wrapperRef }
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: track page views whenever the route pathname changes
  useEffect(() => {
    if (import.meta.env.PROD) {
      trackPageView();
    }
  }, [pathname]);

  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
    if (icon) {
      icon.href = winterMode ? '/favicon-winter.svg' : '/favicon.svg';
    }
  }, [winterMode]);

  useGSAP(() => {
    if (!hash) {
      scrollToTop();
    }

    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [pathname, hash]);

  return (
    <>
      <SiteBackground />
      {winterMode && (
        <Suspense fallback={null}>
          <WinterSnow />
          <WinterGnome />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <LiveDock />
      </Suspense>
      <div className="fixed top-4 right-4 z-50 flex items-center gap-2">
        <WinterToggle />
        <LanguageSwitcher />
      </div>
      <div id="smooth-wrapper" ref={wrapperRef}>
        <div id="smooth-content">
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/blog" element={<BlogPage />} />
              <Route path="/blog/:slug" element={<BlogPostPage />} />
              <Route path="/donate" element={<DonatePage />} />
              <Route path="/gallery" element={<GalleryPage />} />
              <Route path="/wpw" element={<WpwPage />} />
              <Route path="/uses" element={<UsesPage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/status" element={<StatusPage />} />
              <Route path="/changelog" element={<ChangelogPage />} />
              <Route path="/guestbook" element={<GuestbookPage />} />
              <Route path="/music" element={<MusicPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </div>
      </div>
    </>
  );
}
