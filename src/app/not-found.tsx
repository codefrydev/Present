import Link from 'next/link';
import { SitePage } from '@/components/site/Frame';
import { buttonStyle } from '@/components/ui/styles';

export default function NotFound() {
  return (
    <SitePage>
      <div className="mx-auto max-w-[1240px] px-4 py-20 sm:px-6">
        <h1 className="text-[32px] leading-tight font-bold">There is no page here</h1>
        <p className="mt-2 text-ink-2">The address may be mistyped, or the page may have moved.</p>
        <p className="mt-5 flex gap-2"><Link href="/" className={buttonStyle('solid')}>Go to the start</Link><Link href="/decks/" className={buttonStyle('plain')}>Your decks</Link></p>
      </div>
    </SitePage>
  );
}
