/* VS Code Material-style flat SVG icons */

interface IconProps { size?: number }

/* ── Chevron ───────────────────────────────────────────── */
export function ChevronRight({ size = 10, color = "#C5C5C5" }: { size?: number; color?: string }) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 10 10" fill="none">
      <path d="M3.5 2 L6.5 5 L3.5 8" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}
export function ChevronDown({ size = 10, color = "#C5C5C5" }: { size?: number; color?: string }) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 10 10" fill="none">
      <path d="M2 3.5 L5 6.5 L8 3.5" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

/* ── Folder ─────────────────────────────────────────────── */
export function FolderClosedIcon({ size = 16, color = "#C09553" }: { size?: number; color?: string }) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M1.5 4 L1.5 12.5 Q1.5 13.5 2.5 13.5 L13.5 13.5 Q14.5 13.5 14.5 12.5 L14.5 6 Q14.5 5 13.5 5 L7.4 5 L5.9 3.3 Q5.6 3 5.1 3 L2.5 3 Q1.5 3 1.5 4 Z" fill={color}/>
    </svg>
  );
}

export function FolderOpenIcon({ size = 16, color = "#C09553" }: { size?: number; color?: string }) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M1.5 4 L1.5 5 L7.4 5 L5.9 3.3 Q5.6 3 5.1 3 L2.5 3 Q1.5 3 1.5 4 Z" fill={color} opacity="0.8"/>
      <path d="M1.5 5 L13.5 5 Q14.5 5 14.5 6 L14.5 12.5 Q14.5 13.5 13.5 13.5 L2.5 13.5 Q1.5 13.5 1.5 12.5 Z" fill={color}/>
      <path d="M1.5 5 L14.5 5" stroke={color} strokeWidth="0.5" opacity="0.6"/>
    </svg>
  );
}

/* ── Document base ─────────────────────────────────────── */
function DocIcon_({ color, badge, size }: { color: string; badge?: React.ReactNode; size: number }) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 16 16" fill="none">
      {/* page */}
      <path d="M4 1.5 L10 1.5 L13.5 5 L13.5 14.5 Q13.5 15 13 15 L3 15 Q2.5 15 2.5 14.5 L2.5 2 Q2.5 1.5 3 1.5 Z" fill={color} opacity="0.9"/>
      {/* fold */}
      <path d="M10 1.5 L13.5 5 L10 5 Z" fill="rgba(0,0,0,0.25)"/>
      <path d="M10 1.5 L10 5 L13.5 5" stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" fill="none"/>
      {/* content lines */}
      <rect x="4" y="7" width="6" height="1" rx="0.5" fill="rgba(255,255,255,0.3)"/>
      <rect x="4" y="9" width="7" height="1" rx="0.5" fill="rgba(255,255,255,0.3)"/>
      <rect x="4" y="11" width="5" height="1" rx="0.5" fill="rgba(255,255,255,0.3)"/>
      {badge}
    </svg>
  );
}

export function PdfIcon({ size = 16 }: IconProps) {
  return <DocIcon_ color="#F44336" size={size} badge={
    <rect x="3" y="6.5" width="5.5" height="5.5" rx="0.5" fill="#B71C1C" opacity="0.5"/>
  } />;
}
export function DocIcon({ size = 16 }: IconProps) {
  return <DocIcon_ color="#3D85D9" size={size} badge={
    <rect x="3" y="6.5" width="5.5" height="5.5" rx="0.5" fill="#1E5FAF" opacity="0.5"/>
  } />;
}
export function ExcelIcon({ size = 16 }: IconProps) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M4 1.5 L10 1.5 L13.5 5 L13.5 14.5 Q13.5 15 13 15 L3 15 Q2.5 15 2.5 14.5 L2.5 2 Q2.5 1.5 3 1.5 Z" fill="#388E3C" opacity="0.9"/>
      <path d="M10 1.5 L13.5 5 L10 5 Z" fill="rgba(0,0,0,0.25)"/>
      {/* grid */}
      <rect x="3.5" y="7" width="8" height="0.75" fill="rgba(255,255,255,0.25)"/>
      <rect x="3.5" y="9" width="8" height="0.75" fill="rgba(255,255,255,0.25)"/>
      <rect x="3.5" y="11" width="8" height="0.75" fill="rgba(255,255,255,0.25)"/>
      <rect x="7.5" y="7" width="0.75" height="5.5" fill="rgba(255,255,255,0.25)"/>
    </svg>
  );
}
export function TxtIcon({ size = 16 }: IconProps) {
  return <DocIcon_ color="#78909C" size={size} />;
}
export function GenericFileIcon({ size = 16 }: IconProps) {
  return <DocIcon_ color="#8A8A8A" size={size} />;
}

export function ImageIcon({ size = 16 }: IconProps) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 16 16" fill="none">
      <rect x="1.5" y="2" width="13" height="12" rx="1.5" fill="#A45BD0" opacity="0.9"/>
      <rect x="2.5" y="3" width="11" height="10" rx="1" fill="#7B35AD" opacity="0.6"/>
      {/* sun */}
      <circle cx="5.5" cy="6" r="1.5" fill="#FDD835"/>
      {/* mountain */}
      <path d="M2.5 12 L6 7 L9.5 12 Z" fill="#2E7D32" opacity="0.9"/>
      <path d="M8 12 L11 8.5 L13.5 12 Z" fill="#1B5E20" opacity="0.7"/>
      {/* snow */}
      <path d="M5.7 7.5 L6 7 L6.3 7.5 Z" fill="white" opacity="0.8"/>
    </svg>
  );
}

export function FileIcon({ size = 16 }: { color?: string; size?: number }) {
  return <GenericFileIcon size={size} />;
}

/* ── Toolbar icon buttons ──────────────────────────────── */
export function NewFileIcon({ size = 16, color = "#C5C5C5" }: { size?: number; color?: string }) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M4 2 L9 2 L12.5 5.5 L12.5 14 Q12.5 14.5 12 14.5 L4 14.5 Q3.5 14.5 3.5 14 L3.5 2.5 Q3.5 2 4 2 Z" stroke={color} strokeWidth="1" fill="none"/>
      <path d="M9 2 L9 5.5 L12.5 5.5" stroke={color} strokeWidth="1" fill="none"/>
      <line x1="8" y1="8.5" x2="8" y2="13" stroke={color} strokeWidth="1.2" strokeLinecap="round"/>
      <line x1="5.5" y1="10.75" x2="10.5" y2="10.75" stroke={color} strokeWidth="1.2" strokeLinecap="round"/>
    </svg>
  );
}
export function NewFolderIcon({ size = 16, color = "#C5C5C5" }: { size?: number; color?: string }) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M1.5 4 Q1.5 3 2.5 3 L5.5 3 L7 4.5 L13.5 4.5 Q14.5 4.5 14.5 5.5 L14.5 12.5 Q14.5 13.5 13.5 13.5 L2.5 13.5 Q1.5 13.5 1.5 12.5 Z" stroke={color} strokeWidth="1" fill="none"/>
      <line x1="8" y1="7.5" x2="8" y2="11.5" stroke={color} strokeWidth="1.2" strokeLinecap="round"/>
      <line x1="6" y1="9.5" x2="10" y2="9.5" stroke={color} strokeWidth="1.2" strokeLinecap="round"/>
    </svg>
  );
}
export function CollapseIcon({ size = 16, color = "#C5C5C5" }: { size?: number; color?: string }) {
  return (
    <svg className="shrink-0" width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M4 6 L7 9 L10 6" stroke={color} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="7" y1="3" x2="7" y2="9" stroke={color} strokeWidth="1.3" strokeLinecap="round"/>
      <line x1="3" y1="12.5" x2="13" y2="12.5" stroke={color} strokeWidth="1.3" strokeLinecap="round"/>
    </svg>
  );
}
