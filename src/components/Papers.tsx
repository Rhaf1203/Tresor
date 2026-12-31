import { useId } from "react";
import { RosetteLines, Waves } from "./Guilloche";

// Drawn sample documents. Deliberately generic: no real seals or layouts, and
// every one says SPECIMEN. They are paper, so they look the same in every theme.

const paper = (hue: number) => `oklch(0.95 0.035 ${hue})`;
const line  = (hue: number) => `oklch(0.72 0.09 ${hue})`;
const ink   = (hue: number) => `oklch(0.36 0.09 ${hue})`;

interface SheetProps { width: number; height: number; hue: number; className?: string; children: React.ReactNode }

function Sheet({ width, height, hue, className, children }: SheetProps) {
  const clip = useId();
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className={className} aria-hidden="true">
      <clipPath id={clip}><rect width={width} height={height} rx={14} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width={width} height={height} fill={paper(hue)} />
        <g color={line(hue)} opacity={0.75}><Waves width={width} height={height} /></g>
        <g fill={ink(hue)}>{children}</g>
      </g>
    </svg>
  );
}

const Field = ({ x, y, label, value }: { x: number; y: number; label: string; value: string }) => (
  <>
    <text x={x} y={y} fontSize={9} opacity={0.75}>{label}</text>
    <text x={x} y={y + 15} fontSize={13} fontWeight={650}>{value}</text>
  </>
);

/** The card-sized documents: licenses, IDs, insurance. */
function IdCard({ title, hue, fields, className }: {
  title: string; hue: number; fields: [label: string, value: string][]; className?: string;
}) {
  return (
    <Sheet width={330} height={208} hue={hue} className={className}>
      <rect width={330} height={46} fill={ink(hue)} />
      <text x={18} y={30} fontSize={17} fontWeight={750} fill={paper(hue)} className="font-display">{title}</text>
      <text x={312} y={29} fontSize={9} letterSpacing={1.4} textAnchor="end" fill={paper(hue)}>SPECIMEN</text>
      <rect x={18} y={64} width={88} height={112} rx={6} fill={line(hue)} opacity={0.65} />
      <circle cx={62} cy={106} r={19} />
      <path d="M28 176c2-32 16-44 34-44s32 12 34 44z" />
      {fields.map(([label, value], i) => <Field key={label} x={124} y={76 + i * 36} label={label} value={value} />)}
      <g transform="translate(282 160) scale(0.19)" color={ink(hue)}><RosetteLines strokeWidth={2.4} /></g>
    </Sheet>
  );
}

export function PassportCover({ className }: { className?: string }) {
  const gold = "oklch(0.82 0.1 85)";
  return (
    <svg viewBox="0 0 236 332" width={236} height={332} className={className} aria-hidden="true">
      <rect width={236} height={332} rx={14} fill="oklch(0.36 0.1 18)" />
      <rect x={7} width={1.5} height={332} fill="oklch(0.28 0.08 18)" />
      <g fill={gold} textAnchor="middle">
        <text x={118} y={58} fontSize={25} fontWeight={750} letterSpacing={2.5} className="font-display">PASSPORT</text>
        <text x={118} y={78} fontSize={9.5} letterSpacing={2.2}>SPECIMEN</text>
      </g>
      <g transform="translate(118 178) scale(0.4)" color={gold}><RosetteLines strokeWidth={1.7} /></g>
      <g fill="none" stroke={gold} strokeWidth={2.2}>
        <rect x={102} y={280} width={32} height={20} rx={3} />
        <circle cx={118} cy={290} r={5} />
        <path d="M102 290h11M123 290h11" />
      </g>
    </svg>
  );
}

/** The passport's data page. `expiry` is printed where a real one shows it. */
export function PassportPage({ expiry, className }: { expiry: string; className?: string }) {
  return (
    <Sheet width={360} height={248} hue={18} className={className}>
      <text x={20} y={34} fontSize={18} fontWeight={750} className="font-display">Passport</text>
      <text x={340} y={32} fontSize={9} letterSpacing={1.4} textAnchor="end">SPECIMEN</text>
      <rect x={20} y={50} width={92} height={118} rx={6} fill={line(18)} opacity={0.65} />
      <circle cx={66} cy={94} r={20} />
      <path d="M30 168c2-34 17-47 36-47s34 13 36 47z" />
      <Field x={130} y={62}  label="Name" value="SANTOS, MARIA" />
      <Field x={130} y={100} label="Passport no." value="P1234567A" />
      <Field x={130} y={138} label="Date of expiry" value={expiry} />
      <rect y={192} width={360} height={56} fill={paper(18)} opacity={0.85} />
      <g fontSize={12.5} letterSpacing={2.1} fontFamily="ui-monospace, Consolas, monospace">
        <text x={20} y={214}>P&lt;XXXSANTOS&lt;&lt;MARIA&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</text>
        <text x={20} y={234}>P1234567A&lt;0XXX0000000F0000000&lt;&lt;&lt;&lt;&lt;</text>
      </g>
    </Sheet>
  );
}

function Certificate({ title, hue, className }: { title: string; hue: number; className?: string }) {
  return (
    <Sheet width={270} height={356} hue={hue} className={className}>
      <rect x={13} y={13} width={244} height={330} rx={6} fill="none" stroke={ink(hue)} strokeWidth={1.4} />
      <rect x={18} y={18} width={234} height={320} rx={4} fill="none" stroke={ink(hue)} strokeWidth={0.6} />
      <text x={135} y={56} fontSize={20} fontWeight={750} textAnchor="middle" className="font-display">{title}</text>
      <text x={135} y={74} fontSize={9} letterSpacing={1.8} textAnchor="middle">SPECIMEN</text>
      <Field x={38} y={110} label="Name" value="Maria Santos" />
      <Field x={38} y={152} label="Place" value="Quezon City" />
      <Field x={38} y={194} label="Registry no." value="0000-00000" />
      <path d="M38 300h92" stroke={ink(hue)} strokeWidth={1} />
      <text x={38} y={314} fontSize={9} opacity={0.75}>Civil registrar</text>
      <path d="M42 292c10-22 16-20 15-6s10-14 17-9 4 12 12 4 12-3 24-6" fill="none" stroke={ink(hue)} strokeWidth={1.7} strokeLinecap="round" />
      <g transform="translate(196 276) scale(0.24)" color={ink(hue)}><RosetteLines strokeWidth={2} /></g>
    </Sheet>
  );
}

export const BirthCertificate  = (p: { className?: string }) => <Certificate title="Certificate of Birth" hue={150} {...p} />;
export const DriversLicense    = (p: { className?: string }) => <IdCard title="Driver's License" hue={250} fields={[["Name", "SANTOS, MARIA"], ["License no.", "N00-00-000000"], ["Expires", "18 DEC 2026"]]} {...p} />;
export const HealthInsurance   = (p: { className?: string }) => <IdCard title="Health Insurance" hue={175} fields={[["Member", "SANTOS, MARIA"], ["Policy no.", "HI-000000"], ["Valid until", "27 AUG 2027"]]} {...p} />;
export const NationalId        = (p: { className?: string }) => <IdCard title="National ID" hue={70} fields={[["Name", "SANTOS, MARIA"], ["ID no.", "0000-0000-0000"], ["Born", "04 MAR 1991"]]} {...p} />;

const STAMP_INK = { green: "oklch(0.48 0.14 150)", amber: "oklch(0.52 0.14 55)", red: "oklch(0.5 0.2 27)" };

/** A rubber stamp. Sits on paper, so its ink doesn't follow the theme either. */
export function Stamp({ text, tone, className = "" }: { text: string; tone: keyof typeof STAMP_INK; className?: string }) {
  return (
    <span className={`font-display pointer-events-none inline-block rounded-[8px] border-[3px] px-[12px] py-[3px] text-[22px] font-extrabold uppercase leading-[1.2] tracking-[0.04em] outline-[1.5px] outline-offset-[-7px] bg-white/85 ${className}`}
      style={{ color: STAMP_INK[tone], borderColor: STAMP_INK[tone] }}>
      {text}
    </span>
  );
}
