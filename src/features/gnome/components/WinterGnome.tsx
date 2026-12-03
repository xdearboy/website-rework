import { type SupportedLanguage, getCurrentLang } from '@/i18n';
import { usePrefersReducedMotion } from '@/shared/hooks/usePrefersReducedMotion';
import {
  OWNER_BIRTHDAY,
  getBirthdayCountdown,
  getNewYearCountdown,
} from '@/shared/lib/winterCountdown';
import { useWinterTheme } from '@/shared/lib/winterTheme';
import ModalPortal from '@/shared/ui/ModalPortal';
import SnowBurst from '@/shared/ui/SnowBurst';
import { Heart, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { type GnomeReply, type GnomeTopic, buildTopicReply, replyFromGnome } from '../lib/dialogue';
import PixelGnome, { type GnomePose, PixelLadder } from './PixelGnome';

const HIDDEN_STORAGE_KEY = 'winter-gnome-hidden';
const HOLIDAY_CELEBRATED_KEY = 'winter-holiday-celebrated';
const GNOME_SIZE = 38;
const BASE_PADDING = 16;
const KONAMI_CODES = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'KeyB',
  'KeyA',
] as const;
const PERCH_SELECTOR =
  '#smooth-content h1, #smooth-content h2, #smooth-content h3, #smooth-content h4, #smooth-content p, #smooth-content li, #smooth-content blockquote, #smooth-content pre, #smooth-content hr, #smooth-content section, #smooth-content footer, #smooth-content .rounded-lg, #smooth-content .rounded-xl';

interface DialogueEntry {
  id: number;
  speaker: 'gnome' | 'visitor';
  text: string;
  actionRoute?: GnomeReply['actionRoute'];
}

interface LadderOverlay {
  x: number;
  topY: number;
  height: number;
  progress: number;
  fading: boolean;
}

function readHiddenFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(HIDDEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function defaultHomeCoords(): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 16, y: 600 };
  return { x: BASE_PADDING, y: window.innerHeight - GNOME_SIZE - BASE_PADDING };
}

interface ComponentPerch {
  element: HTMLElement;
  offsetX: number;
  x: number;
  y: number;
}

function findComponentPerch(): ComponentPerch | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(PERCH_SELECTOR));

  const perches: ComponentPerch[] = [];
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 64 || rect.height < 2) continue;
    if (rect.top < 90 || rect.top > vh - 95) continue;
    if (window.getComputedStyle(el).opacity === '0') continue;

    const minX = Math.max(BASE_PADDING, Math.round(rect.left + 8));
    const maxX = Math.min(vw - 260, Math.round(rect.right - GNOME_SIZE - 8));
    if (maxX <= minX) continue;

    const perchX = Math.round(minX + Math.random() * Math.min(200, maxX - minX));
    perches.push({
      element: el,
      offsetX: perchX - Math.round(rect.left),
      x: perchX,
      y: Math.round(rect.top - GNOME_SIZE + 4),
    });
  }

  if (perches.length === 0) return null;
  return perches[Math.floor(Math.random() * perches.length)];
}

function findNearestPerchAt(dropX: number, dropY: number): ComponentPerch | null {
  if (typeof document === 'undefined') return null;

  const footY = dropY + GNOME_SIZE - 4;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(PERCH_SELECTOR));
  let best: { perch: ComponentPerch; distance: number } | null = null;

  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 64 || rect.height < 2) continue;
    if (dropX + GNOME_SIZE < rect.left || dropX > rect.right) continue;
    const dist = Math.abs(rect.top - footY);
    if (dist > 44) continue;
    if (!best || dist < best.distance) {
      best = {
        distance: dist,
        perch: {
          element: el,
          offsetX: Math.max(
            8,
            Math.min(Math.round(rect.width - GNOME_SIZE - 8), Math.round(dropX - rect.left))
          ),
          x: dropX,
          y: Math.round(rect.top - GNOME_SIZE + 4),
        },
      };
    }
  }

  return best?.perch ?? null;
}

function pickRestPose(perched: boolean): GnomePose {
  const roll = Math.random();
  if (roll < 0.2) return 'dance';
  if (roll < 0.45) return 'coffee';
  if (roll < 0.65) return 'sleep';
  return perched ? 'sit' : 'idle';
}

export default function WinterGnome() {
  const { t, i18n } = useTranslation('gnome');
  const { pathname } = useLocation();
  const lang: SupportedLanguage = i18n.resolvedLanguage?.startsWith('en') ? 'en' : getCurrentLang();
  const [winterMode] = useWinterTheme();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [hidden, setHidden] = useState<boolean>(readHiddenFlag);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pose, setPose] = useState<GnomePose>('idle');
  const [frame, setFrame] = useState<0 | 1>(0);
  const [facing, setFacing] = useState<'left' | 'right'>('right');
  const [coords, setCoords] = useState<{ x: number; y: number }>(defaultHomeCoords);
  const [moveDurationMs, setMoveDurationMs] = useState(1800);
  const [ladder, setLadder] = useState<LadderOverlay | null>(null);
  const [storyIndex, setStoryIndex] = useState(0);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [burstOrigin, setBurstOrigin] = useState<{ x: number; y: number } | null>(null);
  const [history, setHistory] = useState<DialogueEntry[]>(() => [
    { id: 1, speaker: 'gnome', text: t('greeting') },
  ]);

  const gnomeButtonRef = useRef<HTMLButtonElement>(null);
  const nextIdRef = useRef(2);
  const coordsRef = useRef(coords);
  coordsRef.current = coords;
  const poseRef = useRef(pose);
  poseRef.current = pose;
  const perchRef = useRef<{ element: HTMLElement; offsetX: number } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionCooldownRef = useRef(0);
  const justDraggedRef = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    setHistory((prev) =>
      prev.length === 1 && prev[0].speaker === 'gnome'
        ? [{ id: prev[0].id, speaker: 'gnome', text: t('greeting') }]
        : prev
    );
  }, [t]);

  useEffect(() => {
    const floorY =
      typeof window !== 'undefined' ? window.innerHeight - GNOME_SIZE - BASE_PADDING : 600;
    perchRef.current = null;
    setCoords({ x: BASE_PADDING, y: floorY });
    setLadder(null);
    setPose('idle');
    void pathname;
  }, [pathname]);

  useEffect(() => {
    if (!winterMode || hidden) return;

    let rafId = 0;
    const syncToScroll = () => {
      const perch = perchRef.current;
      const activePose = poseRef.current;
      const stationary =
        activePose === 'sit' ||
        activePose === 'idle' ||
        activePose === 'wave' ||
        activePose === 'coffee' ||
        activePose === 'sleep' ||
        activePose === 'dance' ||
        activePose === 'love';
      if (perch && stationary) {
        const rect = perch.element.getBoundingClientRect();
        const floorY = window.innerHeight - GNOME_SIZE - BASE_PADDING;
        if (!perch.element.isConnected || rect.top < 24 || rect.top > window.innerHeight - 24) {
          perchRef.current = null;
          setMoveDurationMs(650);
          setPose('idle');
          setCoords((prev) => ({ ...prev, y: floorY }));
        } else {
          const nextY = Math.round(rect.top - GNOME_SIZE + 4);
          const nextX = Math.max(
            BASE_PADDING,
            Math.min(window.innerWidth - 96, Math.round(rect.left + perch.offsetX))
          );
          const current = coordsRef.current;
          if (Math.abs(nextY - current.y) >= 1 || Math.abs(nextX - current.x) >= 1) {
            setMoveDurationMs(0);
            setCoords({ x: nextX, y: nextY });
          }
        }
      }
      rafId = window.requestAnimationFrame(syncToScroll);
    };

    const handleResize = () => {
      if (!perchRef.current) {
        const floorY = window.innerHeight - GNOME_SIZE - BASE_PADDING;
        setMoveDurationMs(0);
        setCoords((prev) => ({
          x: Math.min(prev.x, Math.max(BASE_PADDING, window.innerWidth - 260)),
          y: floorY,
        }));
      }
    };

    rafId = window.requestAnimationFrame(syncToScroll);
    window.addEventListener('resize', handleResize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [winterMode, hidden]);

  useEffect(() => {
    if (pose === 'idle' || pose === 'sit') {
      setFrame(0);
      let blinkReset: ReturnType<typeof setTimeout> | null = null;
      const blinkTimer = setInterval(() => {
        setFrame(1);
        blinkReset = setTimeout(() => setFrame(0), 180);
      }, 3600);
      return () => {
        clearInterval(blinkTimer);
        if (blinkReset) clearTimeout(blinkReset);
      };
    }

    const intervalMs =
      pose === 'coffee' || pose === 'sleep' ? 520 : pose === 'dance' || pose === 'love' ? 180 : 210;
    const animTimer = setInterval(() => {
      setFrame((prev) => (prev === 0 ? 1 : 0));
    }, intervalMs);

    return () => clearInterval(animTimer);
  }, [pose]);

  useEffect(() => {
    if (!winterMode || hidden || open || hovered || dragging || prefersReducedMotion) {
      setLadder(null);
      setPose((prev) => (prev === 'walk' || prev === 'climb' ? 'sit' : prev));
      return;
    }

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const clearPendingTimers = () => {
      for (const timer of timers) clearTimeout(timer);
      timers.length = 0;
    };

    const patrolTimer = setInterval(() => {
      if (typeof window === 'undefined' || window.innerWidth < 640) return;
      clearPendingTimers();

      const current = coordsRef.current;
      const floorY = window.innerHeight - GNOME_SIZE - BASE_PADDING;
      const perch = Math.random() < 0.55 ? findComponentPerch() : null;

      if (perch && Math.abs(perch.y - current.y) >= 36) {
        const walkDuration = Math.min(2200, Math.max(700, Math.abs(perch.x - current.x) * 18));
        const buildDuration = 900;
        const climbDuration = Math.min(2600, Math.max(1000, Math.abs(perch.y - current.y) * 14));
        const topY = Math.min(current.y, perch.y) + 6;
        const ladderHeight = Math.abs(perch.y - current.y) + GNOME_SIZE - 4;

        perchRef.current = null;
        setFacing(perch.x >= current.x ? 'right' : 'left');
        setMoveDurationMs(walkDuration);
        setPose('walk');
        setCoords({ x: perch.x, y: current.y });

        timers.push(
          setTimeout(() => {
            setPose('build');
            setLadder({
              x: perch.x + 8,
              topY,
              height: ladderHeight,
              progress: 0.15,
              fading: false,
            });

            timers.push(
              setTimeout(() => {
                setLadder({
                  x: perch.x + 8,
                  topY,
                  height: ladderHeight,
                  progress: 0.55,
                  fading: false,
                });
              }, 260),
              setTimeout(() => {
                setLadder({
                  x: perch.x + 8,
                  topY,
                  height: ladderHeight,
                  progress: 1,
                  fading: false,
                });
              }, 560),
              setTimeout(() => {
                setMoveDurationMs(climbDuration);
                setPose('climb');
                setCoords({ x: perch.x, y: perch.y });

                timers.push(
                  setTimeout(() => {
                    perchRef.current = { element: perch.element, offsetX: perch.offsetX };
                    const restPose = pickRestPose(true);
                    setPose(restPose);
                    setLadder((prev) => (prev ? { ...prev, fading: true } : null));
                    timers.push(
                      setTimeout(() => {
                        setLadder(null);
                      }, 320)
                    );
                    if (restPose === 'dance') {
                      timers.push(
                        setTimeout(() => {
                          setPose('sit');
                        }, 2600)
                      );
                    }
                  }, climbDuration)
                );
              }, buildDuration)
            );
          }, walkDuration)
        );
        return;
      }

      const targetY = current.y < floorY - 40 && Math.random() < 0.3 ? floorY : current.y;
      if (targetY === floorY) {
        perchRef.current = null;
      }
      const maxStepX = Math.max(40, Math.min(window.innerWidth - 260, current.x + 110));
      const minStepX = Math.max(BASE_PADDING, current.x - 110);
      const targetX = Math.round(minStepX + Math.random() * Math.max(20, maxStepX - minStepX));
      const walkDuration = Math.min(2200, Math.max(800, Math.abs(targetX - current.x) * 20));

      setFacing(targetX >= current.x ? 'right' : 'left');
      setMoveDurationMs(walkDuration);
      setPose('walk');
      setCoords({ x: targetX, y: targetY });
      if (perchRef.current) {
        const rect = perchRef.current.element.getBoundingClientRect();
        perchRef.current.offsetX = targetX - Math.round(rect.left);
      }

      timers.push(
        setTimeout(() => {
          const isPerched = targetY < floorY - 20;
          const restPose = pickRestPose(isPerched);
          setPose(restPose);
          if (restPose === 'dance') {
            timers.push(
              setTimeout(() => {
                setPose(isPerched ? 'sit' : 'idle');
              }, 2600)
            );
          }
        }, walkDuration)
      );
    }, 7500);

    return () => {
      clearInterval(patrolTimer);
      clearPendingTimers();
    };
  }, [winterMode, hidden, open, hovered, dragging, prefersReducedMotion]);

  useEffect(() => {
    if (!winterMode || hidden) return;

    const showMicroToast = (message: string, durationMs = 2800) => {
      setToast(message);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToast(null), durationMs);
    };

    const celebrateSnowstorm = (message: string) => {
      window.dispatchEvent(new CustomEvent('site:snowstorm'));
      const rect = gnomeButtonRef.current?.getBoundingClientRect();
      if (rect) {
        setBurstOrigin({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      }
      setBurstKey((prev) => prev + 1);
      setPose('dance');
      setTimeout(() => setPose(perchRef.current ? 'sit' : 'idle'), 3600);
      showMicroToast(message, 3400);
    };

    const handleLiveEvent = (event: Event) => {
      const custom = event as CustomEvent<{ kind?: 'join' | 'chat' }>;
      if (openRef.current) return;
      const now = Date.now();
      if (now - reactionCooldownRef.current < 8000) return;
      reactionCooldownRef.current = now;
      setPose('wave');
      setTimeout(() => setPose(perchRef.current ? 'sit' : 'idle'), 1800);
      showMicroToast(custom.detail?.kind === 'chat' ? t('reactions.chat') : t('reactions.joined'));
    };

    const handleWishlistReserved = () => {
      setPose('dance');
      setTimeout(() => setPose(perchRef.current ? 'sit' : 'idle'), 2800);
      showMicroToast(t('reactions.reserved'), 3200);
    };

    const handleSnowball = (event: Event) => {
      const custom = event as CustomEvent<{ clientX?: number; clientY?: number }>;
      const rect = gnomeButtonRef.current?.getBoundingClientRect();
      if (!rect || custom.detail?.clientX === undefined || custom.detail?.clientY === undefined) {
        return;
      }
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      if (Math.hypot(custom.detail.clientX - centerX, custom.detail.clientY - centerY) <= 56) {
        setPose('dance');
        setTimeout(() => setPose(perchRef.current ? 'sit' : 'idle'), 2400);
        showMicroToast(t('reactions.snowballHit'), 2600);
      }
    };

    let konamiIdx = 0;
    let typedWord = '';
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (event.code === KONAMI_CODES[konamiIdx]) {
        konamiIdx += 1;
        if (konamiIdx === KONAMI_CODES.length) {
          konamiIdx = 0;
          celebrateSnowstorm(t('reactions.easterEgg'));
          return;
        }
      } else {
        konamiIdx = event.code === KONAMI_CODES[0] ? 1 : 0;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        typedWord = (typedWord + event.key.toLowerCase()).slice(-7);
        if (typedWord === 'cluster') {
          typedWord = '';
          celebrateSnowstorm(t('reactions.easterEgg'));
        }
      }
    };

    window.addEventListener('site:live-event', handleLiveEvent);
    window.addEventListener('site:wishlist-reserved', handleWishlistReserved);
    window.addEventListener('site:snowball', handleSnowball);
    window.addEventListener('keydown', handleKeyDown);

    let holidayTimer: ReturnType<typeof setTimeout> | null = null;
    const ny = getNewYearCountdown();
    const bday = OWNER_BIRTHDAY ? getBirthdayCountdown(OWNER_BIRTHDAY) : null;
    if (ny.isHolidayWeek || bday?.isToday) {
      try {
        if (window.sessionStorage.getItem(HOLIDAY_CELEBRATED_KEY) !== '1') {
          window.sessionStorage.setItem(HOLIDAY_CELEBRATED_KEY, '1');
          holidayTimer = setTimeout(() => celebrateSnowstorm(t('reactions.holiday')), 1200);
        }
      } catch {
        // ignore storage errors
      }
    }

    return () => {
      window.removeEventListener('site:live-event', handleLiveEvent);
      window.removeEventListener('site:wishlist-reserved', handleWishlistReserved);
      window.removeEventListener('site:snowball', handleSnowball);
      window.removeEventListener('keydown', handleKeyDown);
      if (holidayTimer) clearTimeout(holidayTimer);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [winterMode, hidden, t]);

  if (!winterMode) return null;

  const setDismissed = (nextHidden: boolean) => {
    setHidden(nextHidden);
    if (nextHidden) setOpen(false);
    try {
      if (nextHidden) {
        window.localStorage.setItem(HIDDEN_STORAGE_KEY, '1');
      } else {
        window.localStorage.removeItem(HIDDEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors in private browsing
    }
  };

  const triggerGnomeBurst = () => {
    const rect = gnomeButtonRef.current?.getBoundingClientRect();
    if (rect) {
      setBurstOrigin({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
    setBurstKey((prev) => prev + 1);
    setPose('wave');
    setTimeout(() => setPose('idle'), 900);
  };

  const triggerReplyEffects = (reply: GnomeReply) => {
    if (reply.triggerSnowstorm) {
      window.dispatchEvent(new CustomEvent('site:snowstorm'));
    }
    if (reply.triggerBurst) {
      triggerGnomeBurst();
    }
    if (reply.triggerDance || reply.triggerSnowstorm) {
      setPose('dance');
      setTimeout(() => setPose(perchRef.current ? 'sit' : 'idle'), 3600);
    }
  };

  const triggerPetReaction = () => {
    setPose('love');
    setToast(t('reactions.petted'));
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2400);
    setTimeout(() => setPose(perchRef.current ? 'sit' : 'idle'), 2200);
  };

  const handleGnomePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || open) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = coordsRef.current;
    let moved = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      if (!moved && Math.hypot(deltaX, deltaY) < 6) return;
      if (!moved) {
        moved = true;
        justDraggedRef.current = true;
        perchRef.current = null;
        setDragging(true);
        setLadder(null);
      }

      const maxX = Math.max(BASE_PADDING, window.innerWidth - GNOME_SIZE - BASE_PADDING);
      const maxY = Math.max(BASE_PADDING, window.innerHeight - GNOME_SIZE - BASE_PADDING);
      const nextX = Math.max(BASE_PADDING, Math.min(maxX, Math.round(origin.x + deltaX)));
      const nextY = Math.max(BASE_PADDING, Math.min(maxY, Math.round(origin.y + deltaY)));
      setMoveDurationMs(0);
      setFacing(deltaX < 0 ? 'left' : 'right');
      setCoords({ x: nextX, y: nextY });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      if (!moved) return;

      setDragging(false);
      const current = coordsRef.current;
      const snappedPerch = findNearestPerchAt(current.x, current.y);
      if (snappedPerch) {
        perchRef.current = { element: snappedPerch.element, offsetX: snappedPerch.offsetX };
        setMoveDurationMs(120);
        setCoords({ x: snappedPerch.x, y: snappedPerch.y });
        setPose('sit');
      } else {
        setPose('sit');
      }
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 60);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const appendReply = (userLine: string, reply: GnomeReply) => {
    setHistory((prev) => [
      ...prev.slice(-4),
      { id: nextIdRef.current++, speaker: 'visitor', text: userLine },
      {
        id: nextIdRef.current++,
        speaker: 'gnome',
        text: reply.text,
        actionRoute: reply.actionRoute,
      },
    ]);
    triggerReplyEffects(reply);
  };

  const handleTopicClick = (topic: GnomeTopic) => {
    const reply = buildTopicReply(topic, lang, storyIndex);
    if (topic === 'devops') {
      setStoryIndex((prev) => prev + 1);
    }
    appendReply(t(`topics.${topic}`), reply);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || thinking) return;

    const currentStory = storyIndex;
    const localReply = replyFromGnome(trimmed, lang, currentStory);
    setStoryIndex((prev) => prev + 1);
    setInput('');
    setThinking(true);

    setHistory((prev) => [
      ...prev.slice(-5),
      { id: nextIdRef.current++, speaker: 'visitor', text: trimmed },
    ]);

    let finalReply = localReply;
    try {
      const res = await fetch('/api/gnome/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          lang,
          page: pathname,
          history: history.slice(-4).map(({ speaker, text }) => ({ speaker, text })),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          mode?: string;
          reply?: string | null;
          action?: 'dance' | 'fireworks' | 'snowstorm' | null;
        };
        if (data.mode === 'llm' && typeof data.reply === 'string' && data.reply.trim()) {
          finalReply = {
            text: data.reply.trim(),
            actionRoute: localReply.actionRoute,
            triggerBurst:
              localReply.triggerBurst || data.action === 'fireworks' || data.action === 'snowstorm',
            triggerDance:
              localReply.triggerDance || data.action === 'dance' || data.action === 'snowstorm',
            triggerSnowstorm: localReply.triggerSnowstorm || data.action === 'snowstorm',
          };
        }
      }
    } catch {
      // keep local rule-based reply seamlessly
    } finally {
      setThinking(false);
    }

    setHistory((prev) => [
      ...prev.slice(-5),
      {
        id: nextIdRef.current++,
        speaker: 'gnome',
        text: finalReply.text,
        actionRoute: finalReply.actionRoute,
      },
    ]);
    triggerReplyEffects(finalReply);
  };

  if (hidden) {
    return (
      <ModalPortal>
        <button
          type="button"
          onClick={() => setDismissed(false)}
          aria-label={t('showAria')}
          title={t('showAria')}
          className="fixed bottom-4 left-4 z-40 rounded-full p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <PixelGnome className="h-7 w-6" pose="sit" />
        </button>
      </ModalPortal>
    );
  }

  const alignRight = typeof window !== 'undefined' && coords.x > window.innerWidth / 2;
  const openBelow = typeof window !== 'undefined' && coords.y < window.innerHeight * 0.45;

  return (
    <ModalPortal>
      {ladder && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-[39]"
          style={{ transform: `translate3d(${ladder.x}px, ${ladder.topY}px, 0)` }}
        >
          <PixelLadder height={ladder.height} progress={ladder.progress} fading={ladder.fading} />
        </div>
      )}

      <div
        className="pointer-events-none fixed top-0 left-0 z-40 font-mono transition-transform ease-linear"
        style={{
          transform: `translate3d(${coords.x}px, ${coords.y}px, 0)`,
          transitionDuration: `${moveDurationMs}ms`,
        }}
      >
        {open && (
          <div
            className={`pointer-events-auto absolute w-[calc(100vw-24px)] max-w-[330px] rounded-xl border border-primary/35 bg-card/95 p-3 text-xs text-foreground shadow-2xl backdrop-blur-md ${
              openBelow ? 'top-full mt-2' : 'bottom-full mb-2'
            } ${alignRight ? 'right-0' : 'left-0'}`}
          >
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/70 pb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                <span className="font-bold text-primary">{t('name')}</span>
                <span className="text-[11px] text-muted-foreground">
                  {'// '}
                  {t('role')}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={triggerPetReaction}
                  aria-label={t('reactions.petted')}
                  title={t('reactions.petted')}
                  className="rounded p-1 text-pink-400/80 transition-colors hover:bg-muted hover:text-pink-400"
                >
                  <Heart className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t('closeAria')}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="mb-2.5 max-h-40 space-y-2 overflow-y-auto pr-1">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className={
                    entry.speaker === 'visitor'
                      ? 'ml-6 rounded-lg bg-primary/15 px-2.5 py-1.5 text-right text-foreground'
                      : 'mr-4 rounded-lg border border-border/60 bg-background/70 px-2.5 py-1.5 text-foreground/90'
                  }
                >
                  <p className="leading-relaxed">{entry.text}</p>
                  {entry.actionRoute && (
                    <Link
                      to={entry.actionRoute}
                      onClick={() => setOpen(false)}
                      className="mt-1 inline-block text-[11px] font-medium text-primary underline underline-offset-2"
                    >
                      {t(`links.${entry.actionRoute}`)}
                    </Link>
                  )}
                </div>
              ))}
              {thinking && (
                <div className="mr-4 rounded-lg border border-border/60 bg-background/70 px-2.5 py-1.5 text-muted-foreground">
                  <span className="animate-pulse">...</span>
                </div>
              )}
            </div>

            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {(['countdown', 'wishlist', 'devops', 'dance', 'fireworks'] as const).map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => handleTopicClick(topic)}
                  className="rounded border border-border/80 bg-muted/60 px-2 py-1 text-[11px] text-foreground/90 transition-colors hover:border-primary/50 hover:text-primary"
                >
                  {t(`topics.${topic}`)}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                maxLength={120}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={t('inputPlaceholder')}
                aria-label={t('inputPlaceholder')}
                className="min-w-0 flex-1 rounded border border-border bg-background/90 px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={thinking || !input.trim()}
                aria-label={t('sendAria')}
                className="flex size-7 shrink-0 items-center justify-center rounded border border-primary/50 bg-primary/15 text-primary transition-colors hover:bg-primary/25 disabled:opacity-40"
              >
                <Send className="size-3.5" />
              </button>
            </form>
          </div>
        )}

        {!open && toast && (
          <div
            className={`pointer-events-none absolute whitespace-nowrap rounded-lg border border-primary/40 bg-card/95 px-2.5 py-1 text-[11px] text-foreground shadow-lg backdrop-blur-md ${
              openBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
            } ${alignRight ? 'right-0' : 'left-0'}`}
          >
            {toast}
          </div>
        )}

        <div className="group pointer-events-auto relative inline-flex items-start">
          <button
            ref={gnomeButtonRef}
            type="button"
            onPointerDown={handleGnomePointerDown}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onDoubleClick={triggerPetReaction}
            onClick={() => {
              if (justDraggedRef.current) return;
              setOpen((prev) => !prev);
              setPose('wave');
              setTimeout(() => setPose(perchRef.current ? 'sit' : 'idle'), 700);
            }}
            aria-expanded={open}
            aria-label={t('openAria')}
            title={t('openAria')}
            style={{ touchAction: open ? 'auto' : 'none' }}
            className="cursor-grab rounded p-0.5 transition-transform hover:scale-110 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <PixelGnome
              className="h-10 w-9"
              pose={hovered && pose === 'idle' ? 'wave' : pose}
              frame={frame}
              facing={facing}
            />
          </button>

          {!open && (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label={t('hideAria')}
              title={t('hideAria')}
              className="-top-1 -right-2 absolute flex size-4 items-center justify-center rounded-full bg-background/90 text-muted-foreground opacity-0 shadow transition-opacity hover:text-foreground group-hover:opacity-100"
            >
              <X className="size-2.5" />
            </button>
          )}
        </div>
      </div>

      <SnowBurst burstKey={burstKey} origin={burstOrigin} />
    </ModalPortal>
  );
}
