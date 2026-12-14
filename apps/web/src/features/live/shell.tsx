"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Building2,
  Check,
  ChevronRight,
  ChevronsUpDown,
  MapPin,
  Menu,
  PanelLeftClose,
  QrCode,
} from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { QuickScanModal } from "@/features/qr/quick-scan-modal";
import { LiveNavigation } from "./navigation";
import { WorkspaceHeader } from "./workspace-header";
import {
  LiveAccountMenu,
  LiveLogoutAlert,
  useLiveLogout,
} from "./account-menu";
import { hasWholeCompanyDirectory } from "@/features/setup/contracts";
import { errorText } from "@/lib/api/client";
import { buildBranchSwitchHref, useLiveContext } from "./context";
import { Button } from "@/components/ui/button";
import { StatePanel } from "@/components/layout/state-panel";
import { DriveCoreLogo } from "@/components/brand/drivecore-mark";
import { DriveCoreMotionProvider } from "@/components/motion/primitives";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import {
  LiveChatDrawer,
  LiveNotificationsBell,
} from "@/features/communications/topbar-comms";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function Protected({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const path = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    if (!session.pending && !session.error && !session.user) {
      router.replace(
        `/login?next=${encodeURIComponent(path + (search.size ? `?${search}` : ""))}`,
      );
    } else if (
      !session.pending &&
      !session.error &&
      session.user?.must_change_password &&
      path !== "/account"
    ) {
      router.replace("/account?force_password_change=1");
    } else if (
      !session.pending &&
      !session.error &&
      session.user?.two_factor_enrollment_required &&
      path !== "/account"
    ) {
      router.replace("/account?setup_2fa=1");
    }
  }, [session.pending, session.error, session.user, router, path, search]);
  if (session.pending)
    return (
      <p className="p-page" role="status">
        Restoring your session…
      </p>
    );
  if (session.error)
    return (
      <main className="p-page">
        <StatePanel
          title="Session unavailable"
          onRetry={session.refresh}
        >
          {errorText(session.error)}
        </StatePanel>
      </main>
    );
  if (!session.user)
    return (
      <p className="p-page" role="status">
        Opening sign in…
      </p>
    );
  if (session.user.must_change_password && path !== "/account")
    return (
      <p className="p-page" role="status">
        Password update required before continuing…
      </p>
    );
  if (session.user.two_factor_enrollment_required && path !== "/account")
    return (
      <p className="p-page" role="status">
        Two-factor authentication enrollment required before continuing…
      </p>
    );
  return children;
}

function Selectors({
  onNavigateStart,
}: {
  onNavigateStart?: (href: string) => void;
}) {
  const { user } = useSession();
  const scope = useLiveContext();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const branches =
    scope.directory?.branches.filter(
      (b) => String(b.company_id) === scope.companyId,
    ) ?? [];
  const assigned = user!.companies.find(
    (c) => String(c.id) === scope.companyId,
  )?.branch_id;

  return (
    <div className="flex items-center gap-1.5">
      <Select
        value={scope.companyId}
        onValueChange={(value) => {
          if (value && value !== scope.companyId) {
            const dest = `/companies/${value}/dashboard?branch=all`;
            onNavigateStart?.(dest);
            scope.navigate(dest);
          }
        }}
      >
        <SelectTrigger
          aria-label="Company"
          className="h-8 w-auto min-w-[120px] max-w-[230px] gap-1.5 rounded-lg border-border/70 bg-surface/90 px-2.5 text-xs font-medium transition-transform duration-100 active:scale-[0.98]"
        >
          <Building2
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <SelectValue className="min-w-0 truncate">
            {scope.company?.name ?? "Select company"}
          </SelectValue>
        </SelectTrigger>
        <SelectContent
          align="end"
          className="w-auto min-w-(--anchor-width) max-w-[320px] rounded-xl border border-border bg-popover text-popover-foreground shadow-lg"
        >
          {scope.directory?.companies.map((c) => (
            <SelectItem key={c.id} value={String(c.id)}>
              <span className="max-w-[270px] truncate">{c.name}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={scope.branch}
        onValueChange={(value) => {
          if (value && value !== scope.branch) {
            const dest = buildBranchSwitchHref(
              scope.companyId,
              pathname,
              searchParams,
              value,
            );
            onNavigateStart?.(dest);
            scope.navigate(dest);
          }
        }}
      >
        <SelectTrigger
          aria-label="Branch"
          className="h-8 w-auto min-w-[120px] max-w-[220px] gap-1.5 rounded-lg border-border/70 bg-surface/90 px-2.5 text-xs font-medium transition-transform duration-100 active:scale-[0.98]"
        >
          <MapPin
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <SelectValue className="min-w-0 truncate">
            {scope.branch === "all"
              ? "All accessible branches"
              : (branches.find((b) => String(b.id) === scope.branch)?.name ??
                `Assigned branch #${scope.branch}`)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent
          align="end"
          className="w-auto min-w-(--anchor-width) max-w-[320px] rounded-xl border border-border bg-popover text-popover-foreground shadow-lg"
        >
          <SelectItem value="all">
            <span className="max-w-[270px] truncate">
              All accessible branches
            </span>
          </SelectItem>
          {branches.map((b) => (
            <SelectItem key={b.id} value={String(b.id)}>
              <span className="max-w-[270px] truncate">{b.name}</span>
            </SelectItem>
          ))}
          {assigned && !branches.some((b) => b.id === assigned) ? (
            <SelectItem value={String(assigned)}>
              <span className="max-w-[270px] truncate">
                Assigned branch #{assigned}
              </span>
            </SelectItem>
          ) : null}
        </SelectContent>
      </Select>
    </div>
  );
}

export function LiveShell({ children }: { children: React.ReactNode }) {
  const scope = useLiveContext();
  const session = useSession();
  const path = usePathname();
  const searchParams = useSearchParams();
  const currentUrl =
    path + (searchParams.size ? `?${searchParams.toString()}` : "");
  const [open, setOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [pendingNav, setPendingNav] = useState<{
    href: string;
    fromUrl: string;
  } | null>(null);
  const [logoHintPos, setLogoHintPos] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const [companyPopoverOpen, setCompanyPopoverOpen] = useState(false);
  const companyFooterRef = useRef<HTMLDivElement | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("drivecore.sidebar.collapsed") === "1";
    } catch {
      return false;
    }
  });
  const router = useRouter();
  const { pending, error, logout, renewCsrf } = useLiveLogout();
  const pendingHref =
    pendingNav && pendingNav.fromUrl === currentUrl ? pendingNav.href : null;
  const isNavigating = pendingHref !== null;

  function startNavigation(href: string) {
    if (!href || href === currentUrl) return;
    setPendingNav({ href, fromUrl: currentUrl });
  }

  useEffect(() => {
    if (!pendingHref) return;
    const timer = setTimeout(() => setPendingNav(null), 8000);
    return () => clearTimeout(timer);
  }, [pendingHref]);

  function toggleSidebar() {
    setCompanyPopoverOpen(false);
    setLogoHintPos(null);
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(
          "drivecore.sidebar.collapsed",
          next ? "1" : "0",
        );
      } catch {
        // Ignore storage errors in restricted contexts
      }
      return next;
    });
  }

  function showLogoHint(el: HTMLElement) {
    const rect = el.getBoundingClientRect();
    if (sidebarCollapsed) {
      setLogoHintPos({ top: rect.top + rect.height / 2, left: 76 });
    } else {
      setLogoHintPos({ top: rect.bottom + 6, left: rect.left });
    }
  }

  useEffect(() => {
    if (!companyPopoverOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (
        companyFooterRef.current &&
        !companyFooterRef.current.contains(event.target as Node)
      ) {
        setCompanyPopoverOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setCompanyPopoverOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [companyPopoverOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "b")
        return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      toggleSidebar();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const needsSetup = !!(
    session.user &&
    scope.company &&
    !scope.pending &&
    !scope.error &&
    scope.directory?.branchesAvailable &&
    hasWholeCompanyDirectory(session.user, scope.companyId) &&
    !scope.directory.branches.some(
      (branch) => String(branch.company_id) === scope.companyId,
    ) &&
    path !== `/companies/${scope.companyId}/setup`
  );

  useEffect(() => {
    if (needsSetup)
      router.replace(`/companies/${scope.companyId}/setup?branch=all`);
  }, [needsSetup, router, scope.companyId]);

  if (needsSetup)
    return (
      <p role="status" className="p-page">
        Opening branch setup…
      </p>
    );

  if (path === "/companies")
    return (
      <DriveCoreMotionProvider>
        <div className="min-h-dvh">
          <WorkspaceHeader />
          <main
            id="workspace-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1600px] px-page py-8 outline-none sm:py-10"
          >
            {children}
          </main>
        </div>
      </DriveCoreMotionProvider>
    );

  if (scope.pending)
    return (
      <p role="status" className="p-page">
        Loading organization access…
      </p>
    );

  if (scope.error || !scope.company)
    return (
      <DriveCoreMotionProvider>
        <div className="min-h-dvh">
          <WorkspaceHeader />
          <main className="mx-auto w-full max-w-[1600px] space-y-6 p-page">
            <StatePanel
              title="Context unavailable"
              onRetry={scope.retry}
              href="/companies"
            >
              {scope.error?.message ?? "Select an accessible company."}
            </StatePanel>
          </main>
        </div>
      </DriveCoreMotionProvider>
    );

  const routeSegments = path.split("/").filter(Boolean).slice(2);

  return (
    <DriveCoreMotionProvider>
      <div className="flex min-h-dvh">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:rounded-control focus:bg-surface focus:p-3 focus:outline-2 focus:outline-ring"
        >
          Skip to content
        </a>

        {/* DESKTOP COLLAPSIBLE APPLE-STYLE LEFT SIDEBAR */}
        <motion.aside
          data-testid="sidebar"
          initial={false}
          animate={{ width: sidebarCollapsed ? 68 : 256 }}
          transition={{ type: "spring", bounce: 0, duration: 0.32 }}
          className="sticky top-0 z-40 hidden h-dvh shrink-0 flex-col border-r border-border/70 bg-surface lg:flex"
        >
          {/* Sidebar Brand & Collapse/Reveal Toggle */}
          <div
            className={`flex h-[52px] shrink-0 items-center border-b border-border/60 ${
              sidebarCollapsed
                ? "justify-center px-2"
                : "justify-between px-4"
            }`}
          >
            <button
              type="button"
              onClick={toggleSidebar}
              onMouseEnter={(e) => showLogoHint(e.currentTarget)}
              onMouseLeave={() => setLogoHintPos(null)}
              onFocus={(e) => showLogoHint(e.currentTarget)}
              onBlur={() => setLogoHintPos(null)}
              aria-label={
                sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
              }
              aria-expanded={!sidebarCollapsed}
              className="flex min-w-0 items-center rounded-lg text-left transition-transform duration-100 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-ring"
            >
              <DriveCoreLogo collapsed={sidebarCollapsed} />
            </button>
            {!sidebarCollapsed ? (
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Collapse sidebar"
                className="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors transition-transform duration-100 hover:bg-muted/70 hover:text-foreground active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-ring"
              >
                <PanelLeftClose
                  aria-hidden="true"
                  strokeWidth={1.6}
                  className="size-4"
                />
              </button>
            ) : null}
          </div>

          {/* Scrollable Navigation Rail */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <LiveNavigation
              collapsed={sidebarCollapsed}
              pendingHref={pendingHref}
              onNavigateStart={startNavigation}
            />
          </div>

          {/* Expanded Footer: Clickable Current Company Project Switcher (hidden when collapsed) */}
          {!sidebarCollapsed ? (
            <div
              ref={companyFooterRef}
              className="relative shrink-0 border-t border-border/60 p-2.5"
            >
              <AnimatePresence>
                {companyPopoverOpen ? (
                  <motion.div
                    role="menu"
                    aria-label="Switch company workspace"
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.22 }}
                    className="absolute right-2.5 bottom-full left-2.5 z-50 mb-2 origin-bottom rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
                  >
                    <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-muted-foreground">
                      Workspaces
                    </p>
                    <div className="max-h-56 space-y-0.5 overflow-y-auto">
                      {(scope.directory?.companies ?? []).map((company) => {
                        const isCurrent =
                          String(company.id) === scope.companyId;
                        return (
                          <button
                            key={company.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setCompanyPopoverOpen(false);
                              if (!isCurrent) {
                                const dest = `/companies/${company.id}/dashboard?branch=all`;
                                startNavigation(dest);
                                scope.navigate(dest);
                              }
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                              isCurrent
                                ? "bg-muted/80 font-medium text-foreground"
                                : "font-normal text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                            }`}
                          >
                            <span className="truncate">{company.name}</span>
                            {isCurrent ? (
                              <Check
                                aria-hidden="true"
                                className="size-3.5 shrink-0 text-link"
                              />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-1 border-t border-border/60 pt-1">
                      <Link
                        href="/companies"
                        role="menuitem"
                        onClick={() => setCompanyPopoverOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                      >
                        <Building2
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                        />
                        <span>All workspaces</span>
                      </Link>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <button
                type="button"
                onClick={() => setCompanyPopoverOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={companyPopoverOpen}
                aria-label={`Switch workspace from ${scope.company.name}`}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors transition-transform duration-100 hover:bg-muted/65 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Building2
                    aria-hidden="true"
                    strokeWidth={1.6}
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                  <span className="truncate">{scope.company.name}</span>
                </span>
                <ChevronsUpDown
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
              </button>
            </div>
          ) : null}
        </motion.aside>

        {/* RIGHT WORKSPACE COLUMN: SLIM UTILITY BAR + CONTENT */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            data-testid="topbar"
            className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-surface/85 px-3 backdrop-blur-xl sm:px-5"
          >
            {/* Left: Mobile Drawer Trigger + Contextual Breadcrumbs */}
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="lg:hidden">
                <Sheet open={open} onOpenChange={setOpen}>
                  <SheetTrigger
                    render={
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="Open navigation"
                        className="size-8 rounded-lg border-border/70 bg-surface/90"
                      />
                    }
                  >
                    <Menu className="size-4" aria-hidden="true" />
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[272px] p-0">
                    <div className="flex h-[52px] items-center border-b border-border/60 px-4">
                      <SheetTitle>
                        <DriveCoreLogo />
                      </SheetTitle>
                      <SheetDescription className="sr-only">
                        Company workspace navigation
                      </SheetDescription>
                    </div>
                    <div className="max-h-[calc(100dvh-52px)] overflow-y-auto">
                      <LiveNavigation
                        pendingHref={pendingHref}
                        onNavigateStart={startNavigation}
                        close={() => setOpen(false)}
                      />
                    </div>
                  </SheetContent>
                </Sheet>
              </div>

              <div className="hidden min-w-0 items-center gap-1.5 text-xs text-muted-foreground md:flex">
                <Link
                  href="/companies"
                  className="shrink-0 font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Companies
                </Link>
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0 opacity-50"
                />
                <span className="max-w-[160px] truncate font-medium text-foreground">
                  {scope.company.name}
                </span>
                {routeSegments.slice(0, 2).map((segment) => (
                  <span
                    key={segment}
                    className="inline-flex min-w-0 items-center gap-1.5"
                  >
                    <ChevronRight
                      aria-hidden="true"
                      className="size-3.5 shrink-0 opacity-50"
                    />
                    <span className="truncate font-mono text-[11px] capitalize text-muted-foreground">
                      {segment}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            {/* Right: Context Selectors + Quick Scan + Comms + Theme + Account */}
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <div className="hidden sm:block">
                <Selectors onNavigateStart={startNavigation} />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScanOpen(true)}
                aria-label="Scan QR or barcode"
                className="h-8 gap-1.5 rounded-lg border-border/70 bg-surface/90 px-2.5 text-xs font-medium transition-transform duration-100 active:scale-[0.98]"
              >
                <QrCode className="size-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">Scan QR</span>
              </Button>
              <LiveNotificationsBell />
              <LiveChatDrawer />
              <ThemeToggle />
              <LiveAccountMenu
                pending={pending}
                showWorkspacesLink
                onLogout={() => {
                  void logout();
                }}
              />
            </div>

            {/* Instant Apple-style Route Switching Progress Bar */}
            <AnimatePresence>
              {isNavigating ? (
                <motion.div
                  key="route-progress"
                  role="progressbar"
                  aria-label="Loading page"
                  initial={{ scaleX: 0.08, opacity: 1 }}
                  animate={{ scaleX: 0.86, opacity: 1 }}
                  exit={{ scaleX: 1, opacity: 0 }}
                  transition={{
                    scaleX: { duration: 1.6, ease: [0.22, 1, 0.36, 1] },
                    opacity: { duration: 0.2 },
                  }}
                  className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2.5px] origin-left bg-link"
                />
              ) : null}
            </AnimatePresence>
          </header>

          {/* Compact Mobile Selectors Row (< sm) */}
          <div className="border-b border-border/60 bg-surface/75 px-3 py-2 sm:hidden">
            <Selectors onNavigateStart={startNavigation} />
          </div>

          <LiveLogoutAlert
            error={error}
            pending={pending}
            onRetry={() => {
              void logout();
            }}
            onRenewCsrf={renewCsrf}
          />

          <main
            id="main-content"
            tabIndex={-1}
            aria-busy={isNavigating}
            className={`mx-auto w-full max-w-[1600px] flex-1 space-y-6 px-4 py-5 outline-none transition-opacity duration-150 sm:px-6 sm:py-6 ${
              isNavigating ? "opacity-60" : "opacity-100"
            }`}
            key={`${session.epoch}:${scope.companyId}:${scope.branch}:${JSON.stringify(session.user)}`}
          >
            {children}
          </main>
        </div>

        {/* Portaled Custom Popover for DriveCore Logo Collapse/Expand */}
        {typeof document !== "undefined"
          ? createPortal(
              <AnimatePresence>
                {logoHintPos ? (
                  <motion.div
                    key={sidebarCollapsed ? "expand-hint" : "collapse-hint"}
                    role="tooltip"
                    initial={{
                      opacity: 0,
                      scale: 0.96,
                      x: sidebarCollapsed ? -4 : 0,
                      y: sidebarCollapsed ? 0 : -4,
                    }}
                    animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.2 }}
                    style={{
                      top: logoHintPos.top,
                      left: logoHintPos.left,
                      transform: sidebarCollapsed
                        ? "translateY(-50%)"
                        : undefined,
                    }}
                    className="pointer-events-none fixed z-[100] rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-popover-foreground shadow-lg"
                  >
                    {sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  </motion.div>
                ) : null}
              </AnimatePresence>,
              document.body,
            )
          : null}

        <QuickScanModal open={scanOpen} onOpenChange={setScanOpen} />
      </div>
    </DriveCoreMotionProvider>
  );
}
