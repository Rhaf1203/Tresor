import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  title: string;
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** When true, a password field is shown and passed to onConfirm. */
  requirePassword?: boolean;
  /** External error to display below the password field (e.g. "Incorrect password"). */
  passwordError?: string;
  onConfirm: (password?: string) => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  title, body,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  requirePassword,
  passwordError,
  onConfirm,
  onCancel,
}: Props) {
  const [pw, setPw] = useState("");

  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="w-[320px] max-w-[calc(100vw-1rem)] p-0 gap-0 bg-card border-border">
        <DialogHeader className="pl-4 pr-12 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-destructive shrink-0" />
            <DialogTitle className="text-sm font-semibold text-foreground">{title}</DialogTitle>
          </div>
        </DialogHeader>

        <div className="p-4 flex flex-col gap-4">
          <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>

          {requirePassword && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirm-pw" className="text-[11px] font-medium text-muted-foreground">
                Enter your password to confirm
              </label>
              <Input
                id="confirm-pw"
                type="password"
                value={pw}
                autoFocus
                onChange={(e) => setPw(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && pw) onConfirm(pw);
                  if (e.key === "Escape") onCancel();
                }}
                className="h-8 text-xs bg-secondary border-border"
                placeholder="••••••••"
              />
              {passwordError && (
                <p className="text-xs text-destructive">{passwordError}</p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1 text-xs border-border"
              onClick={onCancel}
            >
              {cancelLabel}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="flex-1 text-xs"
              onClick={() => onConfirm(requirePassword ? pw : undefined)}
              disabled={requirePassword ? !pw : false}
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
