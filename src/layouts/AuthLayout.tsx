import type { ReactNode } from 'react';
import { Wordmark } from '../components/layout/Logo';

/** Night-time towers with a few lit windows: home, after hours. */
function Skyline() {
  const towers = [
    { x: 24, w: 70, h: 210 },
    { x: 104, w: 92, h: 300 },
    { x: 206, w: 64, h: 170 },
    { x: 280, w: 86, h: 250 },
  ];
  const lit = new Set(['0-2-1', '1-1-2', '1-4-0', '1-6-3', '2-1-0', '3-2-2', '3-5-1', '1-8-1']);
  return (
    <svg viewBox="0 0 390 320" className="w-full max-w-md" aria-hidden>
      {towers.map((t, ti) => {
        const cols = Math.floor((t.w - 12) / 18);
        const rows = Math.floor((t.h - 20) / 26);
        return (
          <g key={ti}>
            <rect x={t.x} y={320 - t.h} width={t.w} height={t.h} rx="3" fill="#1C3155" />
            {Array.from({ length: rows }, (_, r) =>
              Array.from({ length: cols }, (_, c) => (
                <rect
                  key={`${r}-${c}`}
                  x={t.x + 9 + c * 18}
                  y={320 - t.h + 14 + r * 26}
                  width="10"
                  height="12"
                  rx="1.5"
                  fill={lit.has(`${ti}-${r}-${c}`) ? '#F3C969' : '#25406B'}
                />
              )),
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(480px,560px)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-white lg:flex">
        <Wordmark tone="light" />
        <div className="max-w-md">
          <p className="text-[2rem] leading-tight font-semibold tracking-tight">Every flat, due and decision of your society, in one place.</p>
          <p className="mt-4 text-white/70">
            Members, roles, maintenance, complaints and elections — with each society’s records kept strictly its own.
          </p>
        </div>
        <Skyline />
      </aside>
      <main className="flex flex-col justify-center bg-panel px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Wordmark />
          </div>
          <h1 className="text-display font-semibold">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
