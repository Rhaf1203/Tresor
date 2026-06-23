import type { ComponentType } from "react";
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
}

export const PERSONAL_DOCS: readonly PersonalDocCategory[] = [
  { name: "Birth Certificate",     Icon: FileText    },
  { name: "Passport",              Icon: Globe       },
  { name: "Identification Cards",  Icon: CreditCard  },
  { name: "Driver's License",      Icon: Car         },
  { name: "TIN",                   Icon: Receipt     },
  { name: "SSS / GSIS",            Icon: Shield      },
  { name: "PhilHealth",            Icon: Activity    },
  { name: "Pag-IBIG",             Icon: Home        },
  { name: "Voter's ID",            Icon: BookMarked  },
  { name: "Marriage Certificate",  Icon: Heart       },
  { name: "Baptismal Certificate", Icon: BookOpen    },
  { name: "Medical Records",       Icon: Stethoscope },
  { name: "Insurance",             Icon: Umbrella    },
  { name: "Property Documents",    Icon: Building2   },
  { name: "Other Documents",       Icon: FolderOpen  },
];

export const CATEGORY_COUNT = PERSONAL_DOCS.length;
