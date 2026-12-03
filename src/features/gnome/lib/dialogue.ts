import type { SupportedLanguage } from '@/i18n';
import {
  OWNER_BIRTHDAY,
  getBirthdayCountdown,
  getNewYearCountdown,
} from '@/shared/lib/winterCountdown';

export type GnomeTopic = 'countdown' | 'wishlist' | 'devops' | 'dance' | 'fireworks';

export interface GnomeReply {
  text: string;
  actionRoute?: '/wishlist' | '/blog' | '/guestbook';
  triggerBurst?: boolean;
  triggerDance?: boolean;
  triggerSnowstorm?: boolean;
}

const DEVOPS_STORIES_RU = [
  'сегодня pod пережил роллинг на readOnlyRootFilesystem без единой 502-й — горжусь собой как гном.',
  'однажды prometheus съел всю память на ноде, а потом пришёл prom++ и похудел в четыре раза.',
  'на сервере два пода, но сообщения прилетают мгновенно — магия Postgres LISTEN/NOTIFY, никакой магии Redis.',
  'если увидишь на /status зелёные лампочки — это я с утра протёр блэкбокс-пробы варежкой.',
] as const;

const DEVOPS_STORIES_EN = [
  'survived a rolling update on readOnlyRootFilesystem today with zero 502s — proud little gnome.',
  'once prometheus ate all node RAM, then prom++ came along on a 4x diet.',
  'two replicas behind nginx, yet live chat lands everywhere via Postgres LISTEN/NOTIFY.',
  'those green dots on /status? polished the blackbox probes with my mitten this morning.',
] as const;

const FALLBACKS_RU = [
  'кхм-кхм! я больше по подам, гирляндам и ёлкам, но звучит солидно.',
  'интересно! записал на берестяную PVC, но пока не понял как ответить лучше.',
  'нажми «запусти салют!» — это всегда лучший аргумент в любом споре.',
] as const;

const FALLBACKS_EN = [
  'hmm! I mostly handle pods, garlands, and pines, yet that sounds solid.',
  'noted onto a persistent volume! still figuring out a smart gnome reply.',
  'try hitting the fireworks button — best argument in any debate.',
] as const;

export function buildTopicReply(
  topic: GnomeTopic,
  lang: SupportedLanguage,
  storyIndex = 0,
  now = new Date()
): GnomeReply {
  const isEn = lang === 'en';

  if (topic === 'countdown') {
    const newYear = getNewYearCountdown(now);
    const birthday = OWNER_BIRTHDAY ? getBirthdayCountdown(OWNER_BIRTHDAY, now) : null;
    if (isEn) {
      const nyPart = newYear.isHolidayWeek
        ? 'Happy New Year today!'
        : `${newYear.parts.days}d ${newYear.parts.hours}h left until New Year`;
      const bdayPart = birthday
        ? birthday.isToday
          ? 'and it is xdearboy birthday today (Dec 29)!'
          : `and ${birthday.days}d left until Dec 29 birthday!`
        : '';
      return { text: `${nyPart}, ${bdayPart}`.trim() };
    }

    const nyPart = newYear.isHolidayWeek
      ? 'Сегодня уже Новый год!'
      : `До Нового года ${newYear.parts.days}д ${newYear.parts.hours}ч`;
    const bdayPart = birthday
      ? birthday.isToday
        ? 'и сегодня ДР у xdearboy (29 декабря)!'
        : `а до ДР (29 декабря) — ${birthday.days}д ${birthday.hours}ч.`
      : '';
    return { text: `${nyPart}, ${bdayPart}`.trim() };
  }

  if (topic === 'wishlist') {
    return isEn
      ? {
          text: 'between us, Fujifilm X-E5 is sitting at the top of S+ tier. you can even reserve gifts right there.',
          actionRoute: '/wishlist',
        }
      : {
          text: 'по секрету: наверху S+ тира лежит Fujifilm X-E5, но и кофе с юморными приколами в D/F там тоже есть.',
          actionRoute: '/wishlist',
        };
  }

  if (topic === 'dance') {
    return {
      text: isEn ? 'boots on, synthwave playing — watch this!' : 'разогреваю валенки — погнали!',
      triggerDance: true,
    };
  }

  if (topic === 'fireworks') {
    return {
      text: isEn ? 'piu-piu! pixel confetti launched!' : 'пиу-пиу! пиксельный салют пошёл!',
      triggerBurst: true,
    };
  }

  const stories = isEn ? DEVOPS_STORIES_EN : DEVOPS_STORIES_RU;
  return { text: stories[Math.abs(storyIndex) % stories.length] };
}

export function replyFromGnome(
  input: string,
  lang: SupportedLanguage,
  storyIndex = 0,
  now = new Date()
): GnomeReply {
  const normalized = input.trim().toLowerCase();
  const isEn = lang === 'en';

  if (!normalized) {
    return {
      text: isEn ? 'say something and I will answer!' : 'напиши пару слов — я отвечу!',
    };
  }

  if (/^(привет|здаров|ку|хай|йо|hi|hello|hey|sup)\b/i.test(normalized)) {
    return {
      text: isEn
        ? 'hey there! welcome to d3vo.ru — pull up a mug and poke around.'
        : 'ку! добро пожаловать на d3vo.ru — заваривай кофе и осваивайся.',
    };
  }

  if (/танц|пляш|диско|туси|музык|dance|party|vibe/.test(normalized)) {
    return buildTopicReply('dance', lang, storyIndex, now);
  }

  if (/^\/?(snowstorm|party)\b|метел|бур[яю]|вьюг|снегопад/.test(normalized)) {
    return {
      text: isEn
        ? 'activating winter overdrive! hold onto your hats!'
        : 'включаю зимний овердрайв! держитесь за шапки!',
      triggerBurst: true,
      triggerDance: true,
      triggerSnowstorm: true,
    };
  }

  if (/салют|фейерверк|снег|firework|snow|boom|confetti/.test(normalized)) {
    return buildTopicReply('fireworks', lang, storyIndex, now);
  }

  if (/др|рожд|новогод|новый год|нг|countdown|birthday|new year|dec|декабр/.test(normalized)) {
    return buildTopicReply('countdown', lang, storyIndex, now);
  }

  if (/виш|подар|wishlist|gift|fuji|камер|моза/.test(normalized)) {
    return buildTopicReply('wishlist', lang, storyIndex, now);
  }

  if (/блог|стать|пост|чита|blog|post|read/.test(normalized)) {
    return {
      text: isEn
        ? 'the latest notes on Prometheus memory and setups live in /blog.'
        : 'свежие заметки про Prometheus, железки и эксперименты лежат в блоге.',
      actionRoute: '/blog',
    };
  }

  if (/гост|чат|онлайн|guestbook|chat|online/.test(normalized)) {
    return {
      text: isEn
        ? 'want to leave a permanent note? check out the guestbook, or pop open the live chat on the right!'
        : 'хочешь оставить запись навсегда — загляни в гостевую, а поболтать вживую можно в чатике справа!',
      actionRoute: '/guestbook',
    };
  }

  if (/k8s|k3s|kub|девопс|devops|под|серв|linux|docker|nginx|bun/.test(normalized)) {
    return buildTopicReply('devops', lang, storyIndex, now);
  }

  const fallbacks = isEn ? FALLBACKS_EN : FALLBACKS_RU;
  return { text: fallbacks[Math.abs(storyIndex) % fallbacks.length] };
}
