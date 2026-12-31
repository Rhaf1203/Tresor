// Guilloché: the fine interlaced line patterns engraved on passports,
// certificates and banknotes. Drawn in currentColor, always decorative.

function closedPath(radius: number, amplitude: number, petals: number): string {
  const steps = petals * 14;
  const points = Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    const r = radius * (1 + amplitude * Math.cos(petals * angle));
    return `${(r * Math.cos(angle)).toFixed(1)} ${(r * Math.sin(angle)).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
}

const RINGS = [
  { path: closedPath(170, 0.13, 18), petals: 18, copies: 6 },
  { path: closedPath(118, 0.22, 10), petals: 10, copies: 8 },
  { path: closedPath(62, 0.42, 6),   petals: 6,  copies: 9 },
];

/** The ornament's lines, 400 units wide and centered on 0,0. For use inside an <svg>. */
export function RosetteLines({ strokeWidth }: { strokeWidth: number }) {
  return (
    <g fill="none" stroke="currentColor" strokeWidth={strokeWidth}>
      {RINGS.map(({ path, petals, copies }) =>
        Array.from({ length: copies }, (_, i) => (
          <path key={`${petals}-${i}`} d={path} transform={`rotate(${(i * 360) / (petals * copies)})`} />
        )),
      )}
    </g>
  );
}

/** A round engraved ornament, like the one behind a certificate's seal. */
export function Rosette({ className, strokeWidth = 0.7 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="-200 -200 400 400" className={className} aria-hidden="true">
      <RosetteLines strokeWidth={strokeWidth} />
    </svg>
  );
}

const WAVE_LENGTH = 48;

function wavePath(width: number, amplitude: number): string {
  let d = `M0 0`;
  for (let x = 0; x < width; x += WAVE_LENGTH / 2) {
    const up = (x / (WAVE_LENGTH / 2)) % 2 === 0 ? -1 : 1;
    d += `q${WAVE_LENGTH / 4} ${up * amplitude * 2} ${WAVE_LENGTH / 2} 0`;
  }
  return d;
}

/** Interlaced waves, as printed across security paper. For use inside an <svg>. */
export function Waves({ width, height, gap = 11 }: { width: number; height: number; gap?: number }) {
  const down = wavePath(width, 7), up = wavePath(width, -7);
  return (
    <g fill="none" stroke="currentColor" strokeWidth={0.6}>
      {Array.from({ length: Math.ceil(height / gap) + 1 }, (_, i) => (
        <g key={i} transform={`translate(0 ${i * gap})`}><path d={down} /><path d={up} /></g>
      ))}
    </g>
  );
}

/** Security paper as a background layer, up to 800px square; the parent needs `relative overflow-hidden`. */
export function PaperTexture({ className = "" }: { className?: string }) {
  return (
    <svg className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden="true">
      <Waves width={800} height={800} gap={12} />
    </svg>
  );
}
