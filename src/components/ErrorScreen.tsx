import { Component, useEffect, type ErrorInfo, type ReactNode } from "react";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isNetworkError, NETWORK_MESSAGES } from "@/lib/api/client";
import { logError } from "@/lib/log";
import { reportLovableError } from "@/lib/lovable-error-reporting";

/** Never the raw error: a network message when the store couldn't be reached, else a calm line. */
function friendlyText(error: unknown, otherwise = PAGE_TEXT) {
  return isNetworkError(error) && error.kind !== "http" ? NETWORK_MESSAGES[error.kind] : otherwise;
}

const PAGE_TEXT =
  "Something went wrong on our side. You can try again, or return to the collections.";

function StoreFrame({ children }: { children: ReactNode }) {
  return (
    <div className="store-shell">
      <header className="store-header">
        <div className="store-header__top">
          {/* A plain link: a full load gives the app a clean start after a crash. */}
          <a href="/" className="store-wordmark" aria-label="Anzar's home">
            ANZAR'S
          </a>
          <div className="store-header__edition">OBJECTS OF QUIET DISTINCTION</div>
        </div>
      </header>
      <main className="account-main">{children}</main>
    </div>
  );
}

/** The storefront's crash screen: friendly text, Try again and Go home. */
export function ErrorScreen({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <StoreFrame>
      <section className="account-auth" role="alert">
        <p className="eyebrow">SOMETHING WENT WRONG</p>
        <h1>This page didn't load.</h1>
        <p className="account-sub">{friendlyText(error)}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={onRetry}>
            <RotateCcw /> Try again
          </Button>
          <Button asChild variant="outline">
            <a href="/">Go home</a>
          </Button>
        </div>
      </section>
    </StoreFrame>
  );
}

/** The not-found message, for use inside a page that already has the store header. */
export function NotFoundContent({
  title = "This page isn't here.",
  text = "The page may have moved, or the link may be incomplete. The collections are a good place to begin again.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <section className="account-auth">
      <p className="eyebrow">404 · PAGE NOT FOUND</p>
      <h1>{title}</h1>
      <p className="account-sub">{text}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/">Explore the collections</Link>
        </Button>
      </div>
    </section>
  );
}

/** Root notFoundComponent: unknown URLs. */
export function NotFoundScreen() {
  return (
    <StoreFrame>
      <NotFoundContent />
    </StoreFrame>
  );
}

function useReportRouteError(error: unknown, boundary: string) {
  useEffect(() => {
    logError(boundary, error);
    reportLovableError(error, { boundary });
  }, [error, boundary]);
}

/** Root errorComponent: a crashing storefront page. */
export function RootErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useReportRouteError(error, "tanstack_root_error_component");
  return (
    <ErrorScreen
      error={error}
      onRetry={() => {
        void router.invalidate();
        reset();
      }}
    />
  );
}

/** /admin errorComponent: the atelier's crash screen, in the sign-in card's style. */
export function AdminErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useReportRouteError(error, "tanstack_admin_error_component");
  return (
    <div className="admin-gate">
      <div className="admin-gate__card" role="alert">
        <a href="/" className="admin-brand">
          ANZAR'S<span>THE ATELIER</span>
        </a>
        <h1>The atelier didn't load.</h1>
        <p>{friendlyText(error)}</p>
        <Button
          className="w-full"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          <RotateCcw /> Try again
        </Button>
        <a href="/" className="admin-back-link">
          <ArrowLeft /> Return to storefront
        </a>
      </div>
    </div>
  );
}

type SectionBoundaryProps = {
  /** Named in dev logs and error reports. */
  name: string;
  children: ReactNode;
  /** Custom fallback; the default is a compact message with Try again. */
  fallback?: (props: { error: unknown; reset: () => void }) => ReactNode;
};

/**
 * Keeps a crash inside one part of a page (an atelier panel, a product step, the bag) from
 * blanking the rest. Try again re-renders the part; state held above the boundary is kept.
 */
type SectionBoundaryState = { failed: boolean; error: unknown };

export class SectionBoundary extends Component<SectionBoundaryProps, SectionBoundaryState> {
  override state: SectionBoundaryState = { failed: false, error: undefined };

  static getDerivedStateFromError(error: unknown): SectionBoundaryState {
    return { failed: true, error };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    logError(`section ${this.props.name}`, { error, componentStack: info.componentStack });
    reportLovableError(error, { boundary: `section_${this.props.name}` });
  }

  reset = () => this.setState({ failed: false, error: undefined });

  override render() {
    const { failed, error } = this.state;
    if (!failed) return this.props.children;
    if (this.props.fallback) return this.props.fallback({ error, reset: this.reset });
    return (
      <div className="admin-empty" role="alert">
        <p>This section didn't load.</p>
        <p>{friendlyText(error, "Please try again.")}</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={this.reset}>
          <RotateCcw /> Try again
        </Button>
      </div>
    );
  }
}

/**
 * Runs `children()` inside its own component, so an error thrown while building that JSX happens
 * below the nearest boundary instead of in the parent's render (where no inner boundary sees it).
 */
export function RenderInBoundary({ children }: { children: () => ReactNode }) {
  return <>{children()}</>;
}
