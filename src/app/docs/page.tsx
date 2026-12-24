import Link from 'next/link';
import type { ReactNode } from 'react';
import { CookieSettings } from '@/components/site/Analytics';
import { SitePage } from '@/components/site/Frame';
import { Breadcrumbs } from '@/components/site/JsonLd';
import { SHORTCUTS } from '@/lib/shortcuts';
import { HOW_TO_URL, PRIVACY_URL, pageMetadata } from '@/lib/site';

export const metadata = pageMetadata({ title: 'How to make a zooming presentation', description: 'Nest slides, zoom without limits, present with speaker notes, and export a deck that plays offline. The full guide to ZUI Canvas, with every keyboard shortcut.', path: '/docs/' });

const CONTENTS: [string, string][] = [
  ['start', 'Making a deck'], ['zoom', 'Zooming and nesting'], ['edit', 'Editing'], ['touch', 'Phones and tablets'], ['present', 'Presenting'], ['share', 'Sharing and exporting'], ['storage', 'Where decks are stored'], ['privacy', 'Analytics and cookies'], ['keys', 'Keyboard shortcuts'], ['format', 'Deck file format'],
];

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-rule py-8 first:border-t-0 first:pt-0">
      <h2 className="text-[24px] leading-tight font-bold tracking-[-0.01em]">{title}</h2>
      <div className="mt-3 max-w-[42rem] space-y-3.5 text-[16px]">{children}</div>
    </section>
  );
}

const Key = ({ children }: { children: ReactNode }) => <kbd className="rounded-sm border border-rule-2 bg-panel px-1.5 py-0.5 font-sans text-[0.88em] whitespace-nowrap">{children}</kbd>;

export default function DocsPage() {
  return (
    <SitePage>
      <Breadcrumbs trail={[['Guide', '/docs/']]} />
      <div className="mx-auto grid max-w-[1240px] gap-x-14 gap-y-8 px-4 py-10 sm:px-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-[-0.01em]">Guide</h1>
          <nav aria-label="On this page" className="mt-4 lg:sticky lg:top-6">
            <ul className="border-l border-rule text-[15px] max-lg:columns-2">
              {CONTENTS.map(([id, label]) => <li key={id}><a href={`#${id}`} className="block py-1 pl-3 text-ink-2 hover:text-ink hover:underline">{label}</a></li>)}
            </ul>
          </nav>
        </div>
        <div>
          <Part id="start" title="Making a deck">
            <p>Open the <Link href="/studio/?template=blank" className="text-route underline underline-offset-3">studio</Link> with a blank deck, or start from a <Link href="/templates/" className="text-route underline underline-offset-3">template</Link>. The list on the left is the slide path: the order you present in. The canvas in the middle has no edges.</p>
            <p>“Add slide” puts a new slide beside the current one. The arrow next to it offers two other places: inside the current slide, at a fifth of its size, or around whatever is on screen now. You can also press <Key>S</Key> and drag a slide anywhere.</p>
            <p>Drag slides in the list to change the order. Moving a slide in the list does not move it on the canvas.</p>
            <p>To build one from start to finish, follow <a href={HOW_TO_URL} className="text-route underline underline-offset-3">the six-step example on our blog</a>. It also helps you choose how high the camera should fly.</p>
          </Part>
          <Part id="zoom" title="Zooming and nesting">
            <p>Scroll to zoom at the pointer. The ruler beside the canvas shows how deep you are, with a mark for every slide. Click a mark to fly there, or drag along the ruler to zoom.</p>
            <p>Anything you add belongs to the slide it lands on, and moves and scales with it. Drag an object off its slide and it is released; drop it on another slide and it joins that one. A slide dropped on a larger slide becomes nested the same way.</p>
            <p>Zoom runs to 10<sup>120</sup> in either direction. New objects always appear at a comfortable size for wherever you are.</p>
          </Part>
          <Part id="edit" title="Editing">
            <p>Double-click text to edit it. Drag a side handle to set where lines wrap, or a corner to scale it. Shapes stretch from any handle; hold <Key>Shift</Key> to keep their proportions.</p>
            <p>Objects snap to the edges and centres of whatever is around them. Hold <Key>Ctrl</Key> or <Key>Cmd</Key> while dragging to turn that off.</p>
            <p>Add images with the image button, by dropping them on the canvas, or by pasting. Each can be up to 25 MB.</p>
            <p>When nothing is selected, the panel on the right holds the deck’s own settings: canvas colour, grid, and how long and how high flights go.</p>
          </Part>
          <Part id="touch" title="Phones and tablets">
            <p>Drag with one finger to move around and pinch to zoom. Tap an object to select it, then drag to move it. Touch and hold to start selecting several.</p>
            <p>Slides and properties open from the two ends of the bar at the bottom.</p>
          </Part>
          <Part id="present" title="Presenting">
            <p>Press Present, or <Key>Ctrl</Key> + <Key>Enter</Key> (<Key>Cmd</Key> on a Mac). Click or press <Key>→</Key> for the next slide; click the left third of the screen to go back. On a touch screen, swipe.</p>
            <p>You can leave the path at any time: scroll to zoom into something, drag to look around, then press <Key>→</Key> to carry on.</p>
            <p>Press <Key>S</Key> for a second window with your notes, the next slide and a timer. Keep it on your own screen and put the slides on the projector. Either window can change slides.</p>
            <p>If your system is set to reduce motion, slides change without flying.</p>
          </Part>
          <Part id="share" title="Sharing and exporting">
            <p><strong>Web page.</strong> One HTML file with the slides, images and player inside. It opens in any current browser and needs no connection. Speaker notes are left out unless you tick the box.</p>
            <p><strong>Deck file.</strong> A .json file you can import on another device to keep editing.</p>
            <p><strong>Images.</strong> A PNG of one slide, or a zip of all of them, each 2560 pixels wide.</p>
            <p>A link to your own deck only opens in the browser that holds it, because the deck is not on a server. Send the web page instead. Links to templates work for everyone.</p>
          </Part>
          <Part id="storage" title="Where decks are stored">
            <p>Decks and images are kept in this browser’s storage on this device. They are saved as you work, and nothing is uploaded.</p>
            <p>They are deleted if you clear the browser’s data for this site. Safari may also remove them if you do not open the site for seven days. Private windows forget them when closed. Export a deck file for anything you want to keep.</p>
            <p>If the same deck is open in two tabs, the second one to save will stop and ask which version to keep.</p>
          </Part>
          <Part id="privacy" title="Analytics and cookies">
            <p>If you agree to it, Google Analytics counts which pages are opened, and when a deck is created from a template, presented or exported. It loads only after you say yes, and not at all otherwise.</p>
            <p>It is not told what is in your decks. Titles, text, images, notes and deck addresses are kept out of everything it receives. Decks you export contain no analytics.</p>
            <p>Your answer is shared with the rest of codefrydev.in. See the <a href={PRIVACY_URL} className="text-route underline underline-offset-3">privacy policy</a>. <CookieSettings className="text-route underline underline-offset-3" /></p>
          </Part>
          <Part id="keys" title="Keyboard shortcuts">
            <p>“Mod” is <Key>Cmd</Key> on a Mac and <Key>Ctrl</Key> elsewhere.</p>
            {SHORTCUTS.map(({ group, keys }) => (
              <div key={group}>
                <h3 className="mt-5 mb-1.5 text-[17px] font-semibold">{group}</h3>
                <table className="w-full border-t border-rule text-[15px]">
                  <thead className="sr-only"><tr><th scope="col">Keys</th><th scope="col">What they do</th></tr></thead>
                  <tbody>
                    {keys.map(([k, what]) => (
                      <tr key={k + what} className="border-b border-rule">
                        <th scope="row" className="w-[45%] py-1.5 pr-4 text-left align-top font-normal"><Key>{k}</Key></th>
                        <td className="py-1.5 text-ink-2">{what}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </Part>
          <Part id="format" title="Deck file format">
            <p>A deck file is plain JSON, so you can generate one from a script. The top level has <code className="font-mono text-[0.9em]">format</code> (always “zui-canvas”), <code className="font-mono text-[0.9em]">version</code> (1), <code className="font-mono text-[0.9em]">title</code>, <code className="font-mono text-[0.9em]">scene</code> and <code className="font-mono text-[0.9em]">assets</code>.</p>
            <p><code className="font-mono text-[0.9em]">scene.nodes</code> lists every object with its parent before it. Position, scale and rotation are relative to the parent, measured from its centre. <code className="font-mono text-[0.9em]">scene.slideOrder</code> is the slide path. Images live in <code className="font-mono text-[0.9em]">assets</code> as data URLs.</p>
            <p>Export any template to see a complete example. A file that does not fit is refused with the reason, and your other decks are not touched.</p>
          </Part>
        </div>
      </div>
    </SitePage>
  );
}
