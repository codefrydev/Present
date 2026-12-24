import { DeckLibrary } from '@/components/site/DeckLibrary';
import { SitePage } from '@/components/site/Frame';
import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata({ title: 'Your decks', description: 'Decks saved in this browser.', path: '/decks/', index: false });

export default function DecksPage() {
  return <SitePage><DeckLibrary /></SitePage>;
}
