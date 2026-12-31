import type { ComponentType, CSSProperties } from "react";
import {
  FileText, Heart, BookOpen, CreditCard, Globe, Car,
  Shield, Activity, Home, Receipt, BookMarked, Stethoscope,
  Umbrella, Building2, FolderOpen,
} from "lucide-react";

// Single source of truth for the built-in categories — the landing page
// derives its "N categories" copy from this, so the two can't drift apart.

export interface PersonalDocCategory {
  name: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
  /** The category's own color, as an oklch hue. Used through the cat-* styles. */
  hue: number;
}

export const PERSONAL_DOCS: readonly PersonalDocCategory[] = [
  { name: "Birth Certificate",     Icon: FileText,    hue: 150 },
  { name: "Passport",              Icon: Globe,       hue: 18 },
  { name: "Identification Cards",  Icon: CreditCard,  hue: 250 },
  { name: "Driver's License",      Icon: Car,         hue: 285 },
  { name: "TIN",                   Icon: Receipt,     hue: 75 },
  { name: "SSS / GSIS",            Icon: Shield,      hue: 232 },
  { name: "PhilHealth",            Icon: Activity,    hue: 160 },
  { name: "Pag-IBIG",             Icon: Home,        hue: 40 },
  { name: "Voter's ID",            Icon: BookMarked,  hue: 300 },
  { name: "Marriage Certificate",  Icon: Heart,       hue: 350 },
  { name: "Baptismal Certificate", Icon: BookOpen,    hue: 205 },
  { name: "Medical Records",       Icon: Stethoscope, hue: 185 },
  { name: "Insurance",             Icon: Umbrella,    hue: 325 },
  { name: "Property Documents",    Icon: Building2,   hue: 60 },
  { name: "Other Documents",       Icon: FolderOpen,  hue: 95 },
];

/** Categories people add themselves share one color. */
export const CUSTOM_CATEGORY_HUE = 95;

/** Sets the color the cat-* styles use, for this element and everything in it. */
export const hueStyle = (hue: number) => ({ "--hue": hue }) as CSSProperties;

export const CATEGORY_COUNT = PERSONAL_DOCS.length;
