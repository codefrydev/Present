import { zoomParts } from '@/engine/camera';

/** A magnification such as 25k× or 1.1×10¹³. */
export function Zoom({ log }: { log: number }) {
  const { text, exp, tail } = zoomParts(log);
  return <span className="whitespace-nowrap tabular-nums">{text}{exp && <sup className="text-[0.72em] leading-none">{exp}</sup>}{tail}</span>;
}
