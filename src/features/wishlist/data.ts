import type { TierDefinition, WishlistItem } from './types';

export const TIER_DEFINITIONS: TierDefinition[] = [
  { tier: 'S+', backgroundColor: '#f6c945', textColor: '#181825' },
  { tier: 'S', backgroundColor: '#ff7f7f', textColor: '#181825' },
  { tier: 'A', backgroundColor: '#ffbf7f', textColor: '#181825' },
  { tier: 'B', backgroundColor: '#ffff7f', textColor: '#181825' },
  { tier: 'C', backgroundColor: '#7fff7f', textColor: '#181825' },
  { tier: 'D', backgroundColor: '#7fdfff', textColor: '#181825' },
  { tier: 'F', backgroundColor: '#ff7fff', textColor: '#181825' },
];

export const wishlistItems: WishlistItem[] = [
  {
    id: 'fuji-xe5',
    tier: 'S+',
    occasions: ['birthday'],
    title: {
      ru: 'Fujifilm X-E5',
      en: 'Fujifilm X-E5',
    },
    subtitle: {
      ru: 'дальномерная беззеркалка · 40.2 MP, IBIS',
      en: 'rangefinder mirrorless · 40.2 MP, IBIS',
    },
    price: '~$1,100',
    image: '/wishlist/fuji-xe5.svg',
    url: 'https://fujifilm-x.com/global/products/cameras/x-e5/',
    note: {
      ru: 'компактный алюминиевый корпус, колесо плёночных симуляций и матрица 40.2 МП со стабом — идеальный апгрейд для стрита и поездок.',
      en: 'compact machined-aluminum body, film simulation dial, and 40.2 MP sensor with IBIS — dream street & travel camera.',
    },
  },
  {
    id: 'moza-r5',
    tier: 'S+',
    occasions: ['birthday'],
    title: {
      ru: 'Moza R5 Bundle',
      en: 'Moza R5 Bundle',
    },
    subtitle: {
      ru: 'Direct Drive руль 5.5 Nm + педали SR-P Lite',
      en: '5.5 Nm Direct Drive wheelbase + SR-P Lite pedals',
    },
    price: '~$500',
    image: '/wishlist/moza-r5.svg',
    url: 'https://mozaracing.com/product/r5-bundle/',
    note: {
      ru: 'комплект симрейсинг-руля с базой Direct Drive 5.5 Nm, баранкой ES, креплением к столу и стальными педалями на датчиках Холла.',
      en: 'complete sim-racing bundle with 5.5 Nm Direct Drive base, ES steering wheel, table clamp, and Hall-sensor steel pedals.',
    },
  },
  {
    id: 'nikon-lens',
    tier: 'S',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'оптика на Nikon D3300',
      en: 'lens for Nikon D3300',
    },
    subtitle: {
      ru: 'AF-S DX 35mm f/1.8G / 50mm f/1.8G или телевик',
      en: 'AF-S DX 35mm f/1.8G / 50mm f/1.8G or telephoto',
    },
    price: '~12 000–25 000 ₽',
    image: '/wishlist/nikon-lens.svg',
    url: 'https://www.nikonusa.com/p/af-s-dx-nikkor-35mm-f18g/2183',
    note: {
      ru: 'сейчас есть кит 18-55mm — хочется светосильный фикс или телевик на Nikon F (обязательно AF-S / с мотором в объективе, т.к. у D3300 нет отвёртки).',
      en: 'currently shooting on the 18-55mm kit — looking for a fast prime or telephoto for Nikon F (must be AF-S with built-in focus motor for D3300).',
    },
  },
  {
    id: 'nvme-2tb',
    tier: 'S',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'SSD NVMe 2 ТБ',
      en: '2 TB NVMe SSD',
    },
    subtitle: {
      ru: 'апгрейд хранилища в десктоп',
      en: 'storage upgrade for the desktop',
    },
    price: '~13 000 ₽',
    image: '/wishlist/nvme-2tb.svg',
    note: {
      ru: 'чтобы заменить старый 500 ГБ HDD и не экономить место под исходники фото, игры и локальные стенды.',
      en: 'to retire the old 500 GB HDD and have plenty of fast space for RAW photos, games, and local lab environments.',
    },
  },
  {
    id: 'ram-32gb',
    tier: 'S',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: '32 ГБ DDR4 RAM',
      en: '32 GB DDR4 RAM',
    },
    subtitle: {
      ru: 'апгрейд десктопа с 16 до 32 ГБ',
      en: 'desktop memory upgrade 16 → 32 GB',
    },
    price: '~7 000 ₽',
    image: '/wishlist/ram-32gb.svg',
    note: {
      ru: 'сейчас в десктопе 16 ГБ — 32 ГБ сильно помогут под виртуалки, контейнеры, сборку и тяжёлые браузерные вкладки.',
      en: 'currently on 16 GB — 32 GB would give much needed headroom for VMs, containers, builds, and heavy browser tabs.',
    },
  },
  {
    id: 'yubikey',
    tier: 'A',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'YubiKey 5C NFC',
      en: 'YubiKey 5C NFC',
    },
    subtitle: {
      ru: 'аппаратный ключ для SSH, GitHub и 2FA',
      en: 'hardware security key for SSH, GitHub & 2FA',
    },
    price: '~5 500–7 500 ₽',
    image: '/wishlist/yubikey.svg',
    url: 'https://www.yubico.com/product/yubikey-5c-nfc/',
    note: {
      ru: 'аппаратный FIDO2/PGP-ключ с USB-C и NFC — закрыть SSH, GitHub и все важные аккаунты железобетонной 2FA.',
      en: 'hardware FIDO2/PGP key with USB-C and NFC for rock-solid SSH, GitHub, and 2FA security.',
    },
  },
  {
    id: 'jewelry',
    tier: 'A',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'бижутерия',
      en: 'jewelry & accessories',
    },
    subtitle: {
      ru: 'кольца, цепочка или браслет',
      en: 'rings, chain, or bracelet',
    },
    image: '/wishlist/jewelry.svg',
    note: {
      ru: 'минималистичные серебряные или стальные украшения: кольцо, цепь на шею или аккуратный браслет.',
      en: 'minimalist silver or stainless steel pieces: a ring, neck chain, or clean bracelet.',
    },
  },
  {
    id: 'vps-dedicated',
    tier: 'A',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'VPS или дедик',
      en: 'VPS or dedicated server',
    },
    subtitle: {
      ru: 'сервер под проекты и homelab',
      en: 'server for side projects & homelab',
    },
    image: '/wishlist/server.svg',
    note: {
      ru: 'любой бодрый VPS или выделенный сервер (или пополнение баланса у хостера) под k3s, ботов, мониторинг и эксперименты.',
      en: 'any solid VPS or dedicated server (or hosting credit) for k3s, bots, monitoring, and experiments.',
    },
  },
  {
    id: 'perfume',
    tier: 'A',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'парфюм / отливанты',
      en: 'perfume / decant set',
    },
    subtitle: {
      ru: 'флакон или набор нишевых отливантов',
      en: 'full bottle or niche decant discovery set',
    },
    price: '~3 000–8 000 ₽',
    image: '/wishlist/perfume.svg',
    note: {
      ru: 'хороший повседневный или вечерний аромат (либо сет отливантов, чтобы попробовать разные варианты).',
      en: 'a great daily or evening fragrance, or a discovery set of niche decants to try new scents.',
    },
  },
  {
    id: 'clothing',
    tier: 'B',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'одежда',
      en: 'clothing',
    },
    subtitle: {
      ru: 'худи, свитшот или плотная футболка · размер M',
      en: 'hoodie, crewneck, or heavyweight tee · size M',
    },
    image: '/wishlist/clothing.svg',
    note: {
      ru: 'размер M — что-нибудь удобное и качественное в тёмных или нейтральных тонах: оверсайз худи, свитшот или плотная футболка.',
      en: 'size M — something comfortable and well-made in dark or neutral tones: oversized hoodie, crewneck, or heavyweight tee.',
    },
  },
  {
    id: 'camera-sling',
    tier: 'B',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'слинг под камеру',
      en: 'camera sling bag',
    },
    subtitle: {
      ru: 'компактная сумка 3–6L для Nikon D3300',
      en: 'compact 3–6L sling for Nikon D3300',
    },
    price: '~4 000–8 000 ₽',
    image: '/wishlist/camera-sling.svg',
    note: {
      ru: 'удобная компактная сумка или слинг, куда влезут камера с объективом, запасной аккумулятор и пауэрбанк на прогулки.',
      en: 'compact sling bag that fits a camera with lens, spare battery, and a power bank for street walks.',
    },
  },
  {
    id: 'camera-strap-battery',
    tier: 'B',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'ремень + аккум D3300',
      en: 'camera strap + EN-EL14a',
    },
    subtitle: {
      ru: 'быстросъёмный ремень и запасная батарея',
      en: 'quick-release strap & spare Nikon battery',
    },
    price: '~2 500–4 500 ₽',
    image: '/wishlist/camera-strap-battery.svg',
    note: {
      ru: 'удобный кистевой/плечевой ремень на быстросъёмах и запасной аккумулятор EN-EL14a для долгих прогулок с Nikon D3300.',
      en: 'comfortable quick-release wrist/neck strap and a spare EN-EL14a battery for longer shoots with Nikon D3300.',
    },
  },
  {
    id: 'gan-charger',
    tier: 'B',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'GaN-зарядка 100W',
      en: '100W GaN charger',
    },
    subtitle: {
      ru: 'компактный блок питания для MacBook и гаджетов',
      en: 'compact multi-port USB-C brick for MacBook & gear',
    },
    price: '~3 000–5 000 ₽',
    image: '/wishlist/gan-charger.svg',
    note: {
      ru: 'компактный многопортовый блок питания USB-C в поездки с MacBook Air и телефоном.',
      en: 'compact multi-port USB-C GaN charger for traveling with the MacBook Air and phone.',
    },
  },
  {
    id: 'powerbank',
    tier: 'B',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'повербанк 65–100W',
      en: '65–100W power bank',
    },
    subtitle: {
      ru: '20 000 mAh с USB-C PD под MacBook и телефон',
      en: '20,000 mAh USB-C PD for MacBook & phone',
    },
    price: '~4 000–7 000 ₽',
    image: '/wishlist/powerbank.svg',
    note: {
      ru: 'бодрый повербанк (Anker, Baseus, Ugreen и т.п.) с быстрой зарядкой по Type-C, чтобы заряжать и телефон, и ноут в дороге.',
      en: 'reliable USB-C PD power bank (Anker, Baseus, Ugreen) strong enough to top up both phone and laptop on the road.',
    },
  },
  {
    id: 'gift-cert',
    tier: 'C',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'сертификат Ozon / DNS',
      en: 'Ozon / tech store gift card',
    },
    subtitle: {
      ru: 'если лень гадать с конкретным подарком',
      en: 'when you do not want to guess',
    },
    image: '/wishlist/gift-cert.svg',
    note: {
      ru: 'беспроигрышный вариант на любой бюджет — пойдёт в копилку на железо, оптику или технику.',
      en: 'zero-miss option at any budget — goes straight toward hardware, lenses, or gear.',
    },
  },
  {
    id: 'sd-card',
    tier: 'C',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'SD-карта 128–256 ГБ',
      en: '128–256 GB SD card',
    },
    subtitle: {
      ru: 'быстрая карта под Nikon D3300 и RAW-ы',
      en: 'fast SD card for Nikon D3300 & RAW shooting',
    },
    price: '~2 000–4 000 ₽',
    image: '/wishlist/sd-card.svg',
    note: {
      ru: 'быстрая и надёжная SD-карта (UHS-I/UHS-II), чтобы снимать серии в RAW и не переживать за место.',
      en: 'fast and reliable SD card (UHS-I/UHS-II) for RAW burst shooting with plenty of space.',
    },
  },
  {
    id: 'specialty-coffee',
    tier: 'C',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'спешелти кофе',
      en: 'specialty coffee beans',
    },
    subtitle: {
      ru: 'свежая обжарка в зёрнах под эспрессо',
      en: 'freshly roasted espresso beans',
    },
    price: '~1 000–2 500 ₽',
    image: '/wishlist/coffee.svg',
    url: 'https://tastycoffee.ru/',
    note: {
      ru: 'пачка хорошего спешелти-зерна под эспрессо (Tasty Coffee, Rockets, Submarine и т.п.) — идеально под латте/мокко.',
      en: 'a bag of good specialty espresso beans — great for daily espresso and milk drinks.',
    },
  },
  {
    id: 'syrups',
    tier: 'C',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'набор сиропов Monin',
      en: 'Monin syrup set',
    },
    subtitle: {
      ru: 'клубника, карамель, орех для кофе',
      en: 'strawberry, caramel & hazelnut for espresso',
    },
    price: '~1 500–2 500 ₽',
    image: '/wishlist/syrups.svg',
    note: {
      ru: 'классический набор сиропов под эспрессо с молоком и какао (особенно клубничный, карамельный и ореховый).',
      en: 'classic coffee syrup set for espresso with milk and cocoa — especially strawberry, caramel, and hazelnut.',
    },
  },
  {
    id: 'good-tea',
    tier: 'C',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'хороший чай',
      en: 'quality loose-leaf tea',
    },
    subtitle: {
      ru: 'улун, габа или пуэр',
      en: 'oolong, GABA, or pu-erh',
    },
    price: '~1 000–2 500 ₽',
    image: '/wishlist/tea.svg',
    note: {
      ru: 'хороший листовой чай или подарочный набор разных сортов — для спокойных вечеров за кодом.',
      en: 'quality loose-leaf tea or a tasting sampler for calm late-night coding sessions.',
    },
  },
  {
    id: 'electric-screwdriver',
    tier: 'C',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'электроотвёртка',
      en: 'precision electric screwdriver',
    },
    subtitle: {
      ru: 'Xiaomi Mijia / Hoto с набором бит',
      en: 'Xiaomi Mijia / Hoto precision bit set',
    },
    price: '~1 500–3 000 ₽',
    image: '/wishlist/screwdriver.svg',
    note: {
      ru: 'аккуратная аккумуляторная отвёртка с магнитными битами — разбирать комп, ноут и мелкую электронику без мучений.',
      en: 'compact USB-C precision screwdriver with magnetic bits for PC builds, laptops, and tinkering.',
    },
  },
  {
    id: 'board-game',
    tier: 'C',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'настольная игра',
      en: 'board game',
    },
    subtitle: {
      ru: 'для компании на ДР и Новый год',
      en: 'for friends on birthday & New Year nights',
    },
    price: '~1 500–4 000 ₽',
    image: '/wishlist/board-game.svg',
    note: {
      ru: 'весёлая или тактическая настолка на компанию (типа Codenames, Бункер, Взрывные котята, Каркассон или что-то похожее).',
      en: 'fun party or strategy board game for friends (Codenames, Carcassonne, or something similar).',
    },
  },
  {
    id: 'music-sub',
    tier: 'D',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'Spotify или Tidal',
      en: 'Spotify or Tidal',
    },
    subtitle: {
      ru: 'подписка на музыку',
      en: 'music streaming subscription',
    },
    price: '~500–2 500 ₽',
    image: '/wishlist/music-sub.svg',
    note: {
      ru: 'оплата подписки на Spotify или Tidal (или подарочная карта / инвайт).',
      en: 'Spotify or Tidal subscription renewal, gift card, or slot.',
    },
  },
  {
    id: 'usbc-cable',
    tier: 'D',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'USB-C кабель 100–240W',
      en: '100–240W USB-C cable',
    },
    subtitle: {
      ru: 'в оплётке, можно с экранчиком ваттметра',
      en: 'braided PD cable, wattage display is a plus',
    },
    price: '~600–1 500 ₽',
    image: '/wishlist/usbc-cable.svg',
    note: {
      ru: 'надёжный длинный кабель Type-C — Type-C (100W или 240W) в пару к GaN-зарядке и повербанку.',
      en: 'sturdy long Type-C to Type-C cable (100W/240W) to pair with the GaN charger and power bank.',
    },
  },
  {
    id: 'thermo-mug',
    tier: 'D',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'термокружка',
      en: 'insulated tumbler',
    },
    subtitle: {
      ru: 'под чай или воду на стол и в дорогу',
      en: 'for tea or water at the desk & on the go',
    },
    price: '~1 200–2 500 ₽',
    image: '/wishlist/thermo-mug.svg',
    note: {
      ru: 'строгая матовая термокружка или бутылка с крышкой, чтобы не пролить рядом с клавиатурой.',
      en: 'clean matte insulated mug or bottle with a spill-proof lid next to the keyboard.',
    },
  },
  {
    id: 'stickers',
    tier: 'D',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'стикеры и пины',
      en: 'stickers & pins',
    },
    subtitle: {
      ru: 'Linux / DevOps / фото / кот-тематика',
      en: 'Linux / DevOps / photo / cat vibes',
    },
    price: '~300–1 000 ₽',
    image: '/wishlist/stickers.svg',
    note: {
      ru: 'классные виниловые наклейки на ноут или аккуратные эмалевые пины на рюкзак и слинг.',
      en: 'nice vinyl stickers for the laptop or enamel pins for the backpack and sling.',
    },
  },
  {
    id: 'yaml-mug',
    tier: 'F',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'кружка «senior yaml»',
      en: '«senior yaml» mug',
    },
    subtitle: {
      ru: 'или любой смешной айтишный мем',
      en: 'or any funny devops meme mug',
    },
    price: '~500 ₽',
    image: '/wishlist/yaml-mug.svg',
    note: {
      ru: 'рофл-кружка для чая на созвонах, чем абсурднее надпись — тем лучше.',
      en: 'meme mug for tea during calls — the more absurd the caption, the better.',
    },
  },
  {
    id: 'funny-socks',
    tier: 'F',
    occasions: ['new_year', 'birthday'],
    title: {
      ru: 'прикольные носки',
      en: 'meme socks',
    },
    subtitle: {
      ru: 'новогодние с оленями, котами или кодом',
      en: 'festive reindeer, cats, or code prints',
    },
    price: '~400 ₽',
    image: '/wishlist/funny-socks.svg',
    note: {
      ru: 'обязательная новогодняя классика — смешные тёплые носки, можно целой коробкой.',
      en: 'mandatory holiday classic — cozy meme socks, a whole gift box works too.',
    },
  },
  {
    id: 'rubber-duck',
    tier: 'F',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'уточка для дебага',
      en: 'rubber duck debugger',
    },
    subtitle: {
      ru: 'на случай если k3s опять не поднимается',
      en: 'for when k3s refuses to come up',
    },
    price: '~300 ₽',
    image: '/wishlist/rubber-duck.svg',
    note: {
      ru: 'классическая резиновая утка на стол, чтобы было кому вслух объяснять причины падения прода.',
      en: 'classic desk rubber duck to explain production outages to out loud.',
    },
  },
  {
    id: 'doshirak',
    tier: 'F',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'коробка доширака',
      en: 'box of instant noodles',
    },
    subtitle: {
      ru: 'стратегический запас на ночь деплоя',
      en: 'emergency deploy-night rations',
    },
    price: '~600 ₽',
    image: '/wishlist/doshirak.svg',
    note: {
      ru: 'чистый мем-подарок на Новый год или ДР — коробка красного дошика никогда не пропадёт.',
      en: 'pure meme gift — a box of spicy instant noodles never goes to waste.',
    },
  },
  {
    id: 'lavash-blanket',
    tier: 'F',
    occasions: ['new_year', 'birthday'],
    title: {
      ru: 'плед-лаваш',
      en: 'tortilla burrito blanket',
    },
    subtitle: {
      ru: 'завернуться как шаурма за компом',
      en: 'roll up like a shawarma at the desk',
    },
    price: '~900–1 500 ₽',
    image: '/wishlist/lavash-blanket.svg',
    note: {
      ru: 'абсолютная новогодняя имба — круглый мягкий плед с принтом лаваша, чтобы греться холодными зимними вечерами.',
      en: 'absolute winter classic — round cozy tortilla-print blanket for cold coding nights.',
    },
  },
  {
    id: 'meme-cat',
    tier: 'F',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'мемный кот на стол',
      en: 'meme cat plush / figure',
    },
    subtitle: {
      ru: 'плюшевый кот или смешная фигурка',
      en: 'plushie or funny desk cat figure',
    },
    price: '~500–1 500 ₽',
    image: '/wishlist/meme-cat.svg',
    note: {
      ru: 'компаньон на стол в честь пиксельного кота на фавиконке сайта.',
      en: 'desk companion in honor of the pixel cat on the site favicon.',
    },
  },
  {
    id: 'sour-gummies',
    tier: 'F',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'кислые мармеладки',
      en: 'sour gummies / candy',
    },
    subtitle: {
      ru: 'банка или пачка ядрёных кислых конфет',
      en: 'jar or pack of super sour candy',
    },
    price: '~500–1 000 ₽',
    image: '/wishlist/sour-gummies.svg',
    note: {
      ru: 'легальный сахарный допинг на ночь вместо энергетиков — чем кислее, тем лучше.',
      en: 'legal sugar boost instead of energy drinks — the sourer, the better.',
    },
  },
  {
    id: 'lottery-ticket',
    tier: 'F',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'лотерейный билет',
      en: 'lottery ticket',
    },
    subtitle: {
      ru: 'шанс самому выбить бюджет на Fuji X-E5',
      en: 'a shot at funding the Fuji X-E5',
    },
    price: '~100–300 ₽',
    image: '/wishlist/lottery-ticket.svg',
    note: {
      ru: 'официальный апгрейд-пасс в S+ тир, если вдруг повезёт на Новый год.',
      en: 'official RNG upgrade pass to S+ tier if luck strikes.',
    },
  },
  {
    id: 'prod-sign',
    tier: 'F',
    occasions: ['birthday', 'new_year'],
    title: {
      ru: 'табличка «чиню прод»',
      en: '«fixing prod» door sign',
    },
    subtitle: {
      ru: 'на дверь или на стол: «не входить, падает прод»',
      en: 'door hanger or desk sign for incidents',
    },
    price: '~400–800 ₽',
    image: '/wishlist/prod-sign.svg',
    note: {
      ru: 'предупреждающая табличка на случай ночных деплоев и аварий.',
      en: 'warning sign for late-night deploys and production incidents.',
    },
  },
];
