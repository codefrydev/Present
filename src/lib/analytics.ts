import { BASE_PATH } from './site';

/**
 * Google Analytics, loaded only after a visitor accepts it.
 *
 * Decks are private, and the studio puts a deck's title in the tab and its id in the address.
 * Left alone, GA reports both. So every hit here carries an address and title worked out from
 * the route, and GA's automatic tracking of in-page navigation, which reads the real ones, is
 * switched off.
 */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? '';

/** Shared with codefrydev.in, so a visitor who answered there is not asked again here. */
const KEY = 'cookie-consent';
const CHANGED = 'zui-consent';

export type Consent = 'accepted' | 'declined' | null;

type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void } & Record<string, unknown>;
const win = () => window as unknown as GtagWindow;

export function getConsent(): Consent {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'accepted' || v === 'declined' ? v : null;
  } catch {
    return 'declined'; // Storage is blocked: the answer could not be remembered, so do not ask or track.
  }
}

/** null asks again. */
export function setConsent(value: Consent) {
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {
    return;
  }
  if (GA_ID) win()[`ga-disable-${GA_ID}`] = value !== 'accepted';
  window.dispatchEvent(new Event(CHANGED));
}

export function onConsent(fn: () => void): () => void {
  window.addEventListener(CHANGED, fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener(CHANGED, fn);
    window.removeEventListener('storage', fn);
  };
}

const TITLES: Record<string, string> = { '/': 'Home', '/templates/': 'Templates', '/docs/': 'Guide', '/decks/': 'Your decks', '/studio/': 'Studio', '/present/': 'Present' };

/** Address and title that are safe to report: never the query, apart from campaign tags. */
export function safePage(href: string): { page_location: string; page_title: string } {
  const url = new URL(href);
  const route = url.pathname.slice(BASE_PATH.length) || '/';
  const tags = new URLSearchParams([...url.searchParams].filter(([k]) => /^utm_(source|medium|campaign|term|content)$/.test(k)));
  const slug = /^\/templates\/([a-z-]+)\/$/.exec(route)?.[1];
  return {
    page_location: url.origin + url.pathname + (tags.size ? `?${tags}` : ''),
    page_title: slug ? `Template: ${slug}` : (TITLES[route] ?? 'Not found'),
  };
}

let last: string | null = null;

function start(): boolean {
  if (!GA_ID || getConsent() !== 'accepted') return false;
  const w = win();
  if (w.gtag) return true;
  const layer: unknown[] = (w.dataLayer = w.dataLayer ?? []);
  w.gtag = function gtag() {
    // gtag.js only understands the arguments object itself, not an array.
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  };
  w.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  w.gtag('js', new Date());
  w.gtag('set', { ...safePage(location.href), page_referrer: referrer() });
  w.gtag('config', GA_ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  script.onload = () => {
    const push = layer.push;
    layer.push = (...items: unknown[]) => {
      const kept = items.filter((i) => !String((i as { event?: unknown } | null)?.event ?? '').startsWith('gtm.historyChange'));
      return kept.length ? push.apply(layer, kept) : layer.length;
    };
  };
  document.head.append(script);
  return true;
}

function referrer(): string {
  if (last) return last;
  try {
    return new URL(document.referrer).origin === location.origin ? safePage(document.referrer).page_location : document.referrer;
  } catch {
    return '';
  }
}

/** Reports the current page once. Does nothing until the visitor has accepted. */
export function trackPage() {
  if (!start()) return;
  const page = safePage(location.href);
  if (page.page_location === last) return;
  win().gtag!('set', { ...page, page_referrer: referrer() });
  win().gtag!('event', 'page_view');
  last = page.page_location;
}

type Events = {
  deck_create: { template: string };
  deck_export: { format: 'web_page' | 'deck_file' | 'image' | 'images' };
  deck_present: { source: 'own' | 'template' };
};

/** Counts an action. Takes only fixed words, so nothing from a deck can end up in it. */
export function track<K extends keyof Events>(name: K, params: Events[K]) {
  if (start()) win().gtag!('event', name, params);
}
