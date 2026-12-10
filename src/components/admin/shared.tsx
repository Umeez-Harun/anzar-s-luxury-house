import { useState, type ReactNode } from "react";
import { ArrowDownRight } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { errorMessage } from "@/lib/api/client";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="admin-field">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

export function Metric({
  label,
  value,
  note,
  icon,
  trend,
}: {
  label: string;
  value: string;
  note: string;
  icon: ReactNode;
  trend: string;
}) {
  return (
    <div className="metric">
      <div className="metric__top">
        <span>{label}</span>
        <span className="metric__icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <p>
        {trend ? (
          <>
            <ArrowDownRight />
            {trend}
          </>
        ) : (
          note
        )}
      </p>
    </div>
  );
}

/** Loading and error states for an atelier list, in the existing empty-table style. */
export function LoadState({
  loading,
  error,
  onRetry,
  loadingText = "Loading…",
}: {
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  loadingText?: string;
}) {
  if (loading) return <p className="admin-empty">{loadingText}</p>;
  if (!error) return null;
  return (
    <div className="admin-empty" role="alert">
      <p className="text-destructive">{errorMessage(error, "This couldn't be loaded.")}</p>
      <Button size="sm" variant="outline" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** A button that asks for confirmation in a dialog, then runs an async action. */
export function ConfirmAction({
  label,
  title,
  description,
  confirmLabel,
  onConfirm,
  disabled,
  variant = "outline",
}: {
  label: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<unknown>;
  disabled?: boolean;
  variant?: ButtonProps["variant"];
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setPending(true);
    setError("");
    try {
      await onConfirm();
      setOpen(false);
    } catch (actionError) {
      setError(errorMessage(actionError));
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) setError("");
      }}
    >
      <AlertDialogTrigger asChild>
        <Button size="sm" variant={variant} disabled={disabled}>
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button onClick={() => void confirm()} disabled={pending}>
            {pending ? "Working…" : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
