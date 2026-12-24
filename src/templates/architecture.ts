import { DeckBuilder, INK, MARK, ROUTE, SOFT } from './build';

export function architectureDeck() {
  const d = new DeckBuilder('Checkout architecture review', '#e9edf2');
  const line = '#8292a3';

  const box = (p: string, x: number, y: number, w: number, h: number, title: string, body = '', fill = '#f4f6f9') => {
    d.shape(p, 'rect', x, y, w, h, { fill, stroke: '#3d4c5c', strokeWidth: 2 });
    d.text(p, x - w / 2 + 18, y - h / 2 + 14, w - 36, title, { fontSize: 25, bold: true });
    if (body) d.text(p, x - w / 2 + 18, y - h / 2 + 50, w - 36, body, { fontSize: 20, color: SOFT });
  };

  d.slide('sys', 'root', 'System overview', { notes: 'Start with the path of one order, left to right. Everything else hangs off it.' });
  d.text('sys', -740, -400, 1000, 'What happens when someone pays', { fontSize: 52, bold: true });
  d.text('sys', -740, -328, 900, 'Four services and one queue sit between the button and the parcel.', { fontSize: 27, color: SOFT });
  box('sys', -590, 30, 250, 150, 'Web checkout', 'Collects address and payment');
  box('sys', -110, 30, 400, 330, 'Orders', '');
  box('sys', 330, -110, 270, 130, 'Payments', 'Card and wallet providers');
  box('sys', 330, 170, 270, 130, 'Queue', 'order.placed');
  box('sys', 660, 60, 200, 110, 'Warehouse', 'Picks and packs');
  box('sys', 660, 270, 200, 110, 'Email', 'Receipts');
  d.line('sys', -460, 30, -316, 30, { arrow: true, stroke: ROUTE, strokeWidth: 4 });
  d.line('sys', 94, -50, 190, -92, { arrow: true, stroke: ROUTE, strokeWidth: 4 });
  d.line('sys', 94, 110, 190, 150, { arrow: true, stroke: ROUTE, strokeWidth: 4 });
  d.line('sys', 468, 150, 556, 84, { arrow: true, stroke: line, strokeWidth: 3.5 });
  d.line('sys', 468, 190, 556, 250, { arrow: true, stroke: line, strokeWidth: 3.5 });

  d.slide('ord', 'sys', 'Inside Orders', { x: -110, y: 52, scale: 0.225, notes: 'The key point: the order and the event are written in one transaction.' });
  d.text('ord', -740, -400, 1100, 'Orders writes twice, commits once', { fontSize: 52, bold: true });
  box('ord', -560, -30, 300, 160, 'POST /orders', 'Checks stock and price, then opens a transaction');
  d.shape('ord', 'rect', 90, 40, 700, 520, { stroke: MARK, strokeWidth: 3, dash: 'dashed' });
  d.text('ord', -240, -206, 500, 'One database transaction', { fontSize: 24, color: MARK });
  box('ord', 90, -50, 560, 150, 'orders', 'One row per order, with status and total');
  box('ord', 90, 170, 560, 170, 'outbox', '');
  box('ord', 620, 170, 260, 130, 'Relay', 'Reads the outbox, sends to the queue');
  d.line('ord', -406, -40, -198, -50, { arrow: true, stroke: ROUTE, strokeWidth: 4 });
  d.line('ord', -406, 0, -198, 150, { arrow: true, stroke: ROUTE, strokeWidth: 4 });
  d.line('ord', 374, 170, 484, 170, { arrow: true, stroke: ROUTE, strokeWidth: 4 });
  d.text('ord', -740, 340, 1100, 'If the queue is down, orders still go through. The relay catches up later.', { fontSize: 27, color: SOFT });

  d.slide('out', 'ord', 'The outbox table', { x: 200, y: 176, scale: 0.075, notes: 'sent_at is the only column the relay ever updates.' });
  d.text('out', -740, -400, 1100, 'The outbox table', { fontSize: 52, bold: true });
  const rows = [['id', 'bigint', 'Order of delivery'], ['topic', 'text', 'order.placed, order.refunded'], ['payload', 'jsonb', 'What the consumer needs, nothing more'], ['created_at', 'timestamptz', 'When the order committed'], ['sent_at', 'timestamptz', 'Empty until the relay has sent it']];
  rows.forEach(([name, type, why], i) => {
    const y = -270 + i * 100;
    d.line('out', -740, y + 72, 740, y + 72, { stroke: '#c3ccd6', strokeWidth: 2 });
    d.text('out', -740, y, 360, name!, { fontSize: 33, font: 'mono', color: i === 4 ? MARK : INK });
    d.text('out', -340, y, 320, type!, { fontSize: 33, font: 'mono', color: SOFT });
    d.text('out', 40, y, 700, why!, { fontSize: 33 });
  });
  d.text('out', -740, 280, 1400, 'Consumers must accept the same event twice: the relay can crash after sending and before it writes sent_at.', { fontSize: 30, color: SOFT });

  d.slide('risk', 'sys', 'Open questions', { x: 560, y: -330, scale: 0.17, notes: 'Ask for an owner for each before the meeting ends.' });
  d.text('risk', -740, -400, 1300, 'Three things to decide today', { fontSize: 56, bold: true });
  ['How long do we keep sent rows in the outbox?', 'Who gets paged when the relay falls behind, and how far behind is too far?', 'Does a refund reuse this path, or go straight to Payments?'].forEach((q, i) => {
    d.text('risk', -740, -210 + i * 170, 90, String(i + 1), { fontSize: 74, bold: true, color: ROUTE, lineHeight: 1 });
    d.text('risk', -640, -204 + i * 170, 1300, q, { fontSize: 42 });
  });
  return d.build();
}
