export const SITE_URL = 'https://d3vo.ru';

export interface StaticPageMetaEntry {
  route: string;
  title: string;
  description: string;
  ogCommand: string;
}

// nginx resolves /<route> to /<route>/index.html before the SPA fallback
export const PAGE_META_ENTRIES: StaticPageMetaEntry[] = [
  {
    route: 'blog',
    title: 'блог — xdearboy',
    description: 'заметки о коде, devops, инфраструктуре и не только.',
    ogCommand: '~/portfolio $ ls ./blog',
  },
  {
    route: 'status',
    title: 'статус — xdearboy',
    description:
      'живые проверки сайтов и нод кластера: доступность, задержки по фазам, аптайм за 7 дней.',
    ogCommand: '~/portfolio $ curl -s /api/status',
  },
  {
    route: 'gallery',
    title: 'галерея — xdearboy',
    description: 'фотографии: плёнка, цифра, город и всё, что попалось под руку.',
    ogCommand: '~/portfolio $ open ./gallery',
  },
  {
    route: 'uses',
    title: 'uses — xdearboy',
    description: 'железо, ос, редактор, терминал и весь остальной рабочий сетап.',
    ogCommand: '~/portfolio $ cat ~/.config/uses',
  },
  {
    route: 'wpw',
    title: 'синдром WPW — xdearboy',
    description:
      'личная история лечения синдрома Вольфа-Паркинсона-Уайта: две РЧА, холтеры и подробный разбор процедуры.',
    ogCommand: '~/portfolio $ cat ./notes/wpw.md',
  },
  {
    route: 'wishlist',
    title: 'вишлист — xdearboy',
    description: 'тир-лист желаний на день рождения и новый год.',
    ogCommand: '~/portfolio $ cat ./wishlist.tierlist',
  },
  {
    route: 'donate',
    title: 'донат — xdearboy',
    description: 'поддержать проекты и сайт.',
    ogCommand: '~/portfolio $ cat ./donate.txt',
  },
  {
    route: 'guestbook',
    title: 'гостевая книга — xdearboy',
    description: 'оставить сообщение через github-аккаунт.',
    ogCommand: '~/portfolio $ tail -f ./guestbook.log',
  },
  {
    route: 'changelog',
    title: 'changelog — xdearboy',
    description: 'история изменений сайта, собирается из коммитов.',
    ogCommand: '~/portfolio $ git log --oneline',
  },
  {
    route: 'music',
    title: 'музыка — xdearboy',
    description:
      'живой разбор моей библиотеки в яндекс музыке: любимые артисты, жанры, альбомы, продюсеры, звукорежиссёры, клипмейкеры и обложки.',
    ogCommand: '~/portfolio $ curl -s /api/music | jq .summary',
  },
];
