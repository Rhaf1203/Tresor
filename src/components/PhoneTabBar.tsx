import { FileText, FolderOpen, MoreHorizontal, Package, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  current: "documents" | "categories";
  onDocuments: () => void;
  onCategories: () => void;
  onAdd: () => void;
  onKits: () => void;
  onMore: () => void;
}

/** Main navigation on phones, in reach of the thumb. Wider screens use the sidebar. */
export default function PhoneTabBar({ current, onDocuments, onCategories, onAdd, onKits, onMore }: Props) {
  return (
    <nav aria-label="Vault" className="relative z-50 sm:hidden shrink-0 grid grid-cols-5 items-center border-t border-border bg-card px-1 pt-1 pb-[max(4px,env(safe-area-inset-bottom))]">
      <Tab icon={<FileText size={21} />} label="Files" active={current === "documents"} onClick={onDocuments} />
      <Tab icon={<FolderOpen size={21} />} label="Categories" active={current === "categories"} onClick={onCategories} tour="tour-sidebar" />
      <button onClick={onAdd} aria-label="Add a document" data-tour="tour-add"
        className="mx-auto -mt-[24px] flex h-[64px] w-[64px] items-center justify-center rounded-full border-[5px] border-card bg-primary text-primary-foreground transition-transform duration-150 active:scale-[0.94] cursor-pointer">
        <Plus size={28} strokeWidth={2.4} />
      </button>
      <Tab icon={<Package size={21} />} label="Kits" onClick={onKits} />
      <Tab icon={<MoreHorizontal size={21} />} label="More" onClick={onMore} tour="tour-tools" />
    </nav>
  );
}

function Tab({ icon, label, active = false, onClick, tour }: {
  icon: React.ReactNode; label: string; active?: boolean; onClick: () => void; tour?: string;
}) {
  return (
    <button onClick={onClick} aria-current={active ? "page" : undefined} data-tour={tour}
      className={cn(
        "flex h-[54px] min-w-0 flex-col items-center justify-center gap-[3px] border-none bg-transparent p-0 font-medium cursor-pointer",
        active ? "text-primary font-bold" : "text-muted-foreground",
      )}>
      <span className={cn("flex h-[28px] w-[48px] items-center justify-center rounded-full", active && "bg-primary/15")}>{icon}</span>
      <span className="text-[12px] max-[359px]:text-[11px]">{label}</span>
    </button>
  );
}
