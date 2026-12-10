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
import { FieldError, FormError } from "@/components/ErrorText";

/** A labelled admin form field; with `error` and `name` it shows the API's message for it. */
export function Field({
  label,
  children,
  error,
  name,
}: {
  label: string;
  children: ReactNode;
  error?: unknown;
  name?: string;
}) {
  return (
    <div className="admin-field">
      <Label>{label}</Label>
      {children}
      {name && <FieldError error={error} name={name} />}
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
      <FormError error={error} fallback="This couldn't be loaded." />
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
  const [error, setError] = useState<unknown>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await onConfirm();
      setOpen(false);
    } catch (actionError) {
      setError(actionError);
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
        if (!next) setError(null);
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
        <FormError error={error} />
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
