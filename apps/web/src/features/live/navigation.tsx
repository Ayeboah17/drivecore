"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronRight,
  LayoutDashboard,
  ClipboardList,
  CarFront,
  UsersRound,
  CalendarRange,
  Wrench,
  Package,
  Landmark,
  Loader2,
  ShoppingCart,
  ChartNoAxesCombined,
  Settings2,
} from "lucide-react";
import { navigation } from "@/lib/navigation/definitions";
import {
  can,
  canAccessFinance,
  canAccessInventory,
  canAccessMaintenance,
  canAccessOperations,
  canAccessProcurement,
  canAccessRentals,
  canAccessReports,
  canAccessUserAdmin,
  canManageCompanySettings,
  isDriverRole,
  type User,
} from "@/lib/api/contracts";
import { useSession } from "@/features/auth/session-provider";
import { useLiveContext } from "./context";

const icons = {
  dashboard: LayoutDashboard,
  operations: ClipboardList,
  fleet: CarFront,
  customers: UsersRound,
  rentals: CalendarRange,
  maintenance: Wrench,
  inventory: Package,
  finance: Landmark,
  procurement: ShoppingCart,
  reports: ChartNoAxesCombined,
  administration: Settings2,
};

type NavigationItem = (typeof navigation)[number];
type NavKey = NavigationItem["key"];

const NAV_SECTIONS: ReadonlyArray<{
  id: string;
  label: string;
  keys: readonly NavKey[];
}> = [
  { id: "overview", label: "Overview", keys: ["dashboard", "operations"] },
  {
    id: "fleet-commercial",
    label: "Fleet & commercial",
    keys: ["fleet", "customers", "rentals"],
  },
  {
    id: "maintenance-supply",
    label: "Maintenance & supply",
    keys: ["maintenance", "inventory", "procurement"],
  },
  {
    id: "finance-admin",
    label: "Finance & admin",
    keys: ["finance", "reports", "administration"],
  },
];

interface NavSubItem {
  label: string;
  href: string;
  tabKey?: string;
  exactPath?: string;
  isDefaultTab?: boolean;
}

function getSubItems(
  key: NavKey,
  user: User,
  companyId: string,
  branch: string,
): NavSubItem[] {
  const b = `branch=${encodeURIComponent(branch)}`;
  const base = `/companies/${companyId}`;
  const driverOnly = isDriverRole(user);

  switch (key) {
    case "operations": {
      const items: NavSubItem[] = [];
      if (can(user, "rentals.view") || can(user, "reservations.view")) {
        items.push({
          label: "Dispatch desk",
          href: `${base}/operations?tab=dispatch&${b}`,
          tabKey: "dispatch",
          isDefaultTab: true,
        });
      }
      if (!driverOnly && can(user, "vehicles.view")) {
        items.push({
          label: "GPS & telematics",
          href: `${base}/operations?tab=telematics&${b}`,
          tabKey: "telematics",
        });
      }
      if (!driverOnly) {
        items.push({
          label: "Approvals queue",
          href: `${base}/operations?tab=approvals&${b}`,
          tabKey: "approvals",
        });
      }
      if (!driverOnly && can(user, "documents.view")) {
        items.push({
          label: "Compliance & expiries",
          href: `${base}/operations?tab=compliance&${b}`,
          tabKey: "compliance",
        });
      }
      if (can(user, "documents.view")) {
        items.push({
          label: "Documents",
          href: `${base}/operations?tab=documents&${b}`,
          tabKey: "documents",
        });
      }
      return items;
    }

    case "fleet": {
      const items: NavSubItem[] = [
        {
          label: "Vehicle & asset register",
          href: `${base}/vehicles?${b}`,
          exactPath: `${base}/vehicles`,
        },
      ];
      if (can(user, "vehicles.manage")) {
        items.push({
          label: "Add asset",
          href: `${base}/vehicles/new?${b}`,
          exactPath: `${base}/vehicles/new`,
        });
      }
      return items;
    }

    case "customers": {
      const items: NavSubItem[] = [
        {
          label: "Customer directory",
          href: `${base}/customers?${b}`,
          exactPath: `${base}/customers`,
        },
      ];
      if (can(user, "customers.manage")) {
        items.push({
          label: "Add customer",
          href: `${base}/customers/new?${b}`,
          exactPath: `${base}/customers/new`,
        });
      }
      return items;
    }

    case "rentals": {
      const items: NavSubItem[] = [
        {
          label: "Reservations & rentals",
          href: `${base}/rentals?${b}`,
          exactPath: `${base}/rentals`,
        },
      ];
      if (can(user, "quotations.view")) {
        items.push({
          label: "Quotations",
          href: `${base}/quotations?${b}`,
          exactPath: `${base}/quotations`,
        });
      }
      return items;
    }

    case "maintenance": {
      const items: NavSubItem[] = [
        {
          label: "Work orders",
          href: `${base}/maintenance?tab=work_orders&${b}`,
          tabKey: "work_orders",
          isDefaultTab: true,
        },
        {
          label: "Incidents & RCA",
          href: `${base}/maintenance?tab=incidents&${b}`,
          tabKey: "incidents",
        },
        {
          label: "Preventive schedules",
          href: `${base}/maintenance?tab=schedules&${b}`,
          tabKey: "schedules",
        },
        {
          label: "Fuel logs",
          href: `${base}/maintenance?tab=fuel&${b}`,
          tabKey: "fuel",
        },
      ];
      return items;
    }

    case "inventory": {
      return [
        {
          label: "Spare parts",
          href: `${base}/inventory?tab=parts&${b}`,
          tabKey: "parts",
          isDefaultTab: true,
        },
        {
          label: "Tyres & batteries",
          href: `${base}/inventory?tab=components&${b}`,
          tabKey: "components",
        },
        {
          label: "Stock movements",
          href: `${base}/inventory?tab=movements&${b}`,
          tabKey: "movements",
        },
      ];
    }

    case "procurement": {
      const items: NavSubItem[] = [
        {
          label: "Purchase orders",
          href: `${base}/procurement?tab=purchase-orders&${b}`,
          tabKey: "purchase-orders",
          isDefaultTab: true,
        },
        {
          label: "Requisitions",
          href: `${base}/procurement?tab=requisitions&${b}`,
          tabKey: "requisitions",
        },
      ];
      if (can(user, "suppliers.view")) {
        items.push({
          label: "Suppliers",
          href: `${base}/procurement?tab=suppliers&${b}`,
          tabKey: "suppliers",
        });
      }
      return items;
    }

    case "finance": {
      const items: NavSubItem[] = [];
      if (can(user, "invoices.view")) {
        items.push(
          {
            label: "Invoices & AR",
            href: `${base}/finance?tab=invoices&${b}`,
            tabKey: "invoices",
            isDefaultTab: true,
          },
          {
            label: "Payments & refunds",
            href: `${base}/finance?tab=payments&${b}`,
            tabKey: "payments",
          },
          {
            label: "Credit control",
            href: `${base}/finance?tab=credit&${b}`,
            tabKey: "credit",
          },
        );
      }
      if (can(user, "expenses.view")) {
        items.push({
          label: "Expenses",
          href: `${base}/finance?tab=expenses&${b}`,
          tabKey: "expenses",
        });
      }
      if (
        can(user, "invoices.view") ||
        can(user, "expenses.view") ||
        can(user, "suppliers.view")
      ) {
        items.push({
          label: "Accounts payable",
          href: `${base}/finance?tab=payables&${b}`,
          tabKey: "payables",
        });
      }
      if (can(user, "invoices.view") || can(user, "gl.view")) {
        items.push(
          {
            label: "Bank reconciliation",
            href: `${base}/finance?tab=banking&${b}`,
            tabKey: "banking",
          },
          {
            label: "Fixed assets",
            href: `${base}/finance?tab=assets&${b}`,
            tabKey: "assets",
          },
        );
      }
      if (can(user, "invoices.view")) {
        items.push({
          label: "Sales commissions",
          href: `${base}/finance?tab=commissions&${b}`,
          tabKey: "commissions",
        });
      }
      if (can(user, "gl.view")) {
        items.push({
          label: "General ledger",
          href: `${base}/finance?tab=ledger&${b}`,
          tabKey: "ledger",
        });
      }
      return items;
    }

    case "reports": {
      const items: NavSubItem[] = [];
      if (can(user, "invoices.view")) {
        items.push({
          label: "Financial reports",
          href: `${base}/reports?tab=financial&${b}`,
          tabKey: "financial",
          isDefaultTab: true,
        });
      }
      if (can(user, "gl.view") || can(user, "invoices.view")) {
        items.push({
          label: "Financial statements",
          href: `${base}/reports?tab=statements&${b}`,
          tabKey: "statements",
        });
      }
      if (can(user, "vehicles.view")) {
        items.push({
          label: "Fleet utilization",
          href: `${base}/reports?tab=fleet&${b}`,
          tabKey: "fleet",
        });
      }
      if (can(user, "vehicles.view") || can(user, "work_orders.view")) {
        items.push({
          label: "Maintenance KPIs",
          href: `${base}/reports?tab=maintenance_kpis&${b}`,
          tabKey: "maintenance_kpis",
        });
      }
      if (can(user, "invoices.view") || can(user, "vehicles.view")) {
        items.push({
          label: "Scheduled reports",
          href: `${base}/reports?tab=scheduled&${b}`,
          tabKey: "scheduled",
        });
      }
      items.push({
        label: "Detailed stats",
        href: `${base}/reports?tab=stats&${b}`,
        tabKey: "stats",
      });
      if (can(user, "audit.view")) {
        items.push({
          label: "Audit trail",
          href: `${base}/reports?tab=audit&${b}`,
          tabKey: "audit",
        });
      }
      return items;
    }

    case "administration": {
      const items: NavSubItem[] = [];
      if (can(user, "users.view")) {
        items.push({
          label: "Team & users",
          href: `${base}/users?tab=users&${b}`,
          tabKey: "users",
          isDefaultTab: true,
        });
      }
      if (can(user, "users.manage")) {
        items.push({
          label: "Invitations",
          href: `${base}/users?tab=invitations&${b}`,
          tabKey: "invitations",
        });
      }
      if (canManageCompanySettings(user, companyId)) {
        items.push({
          label: "Company settings",
          href: `${base}/users?tab=settings&${b}`,
          tabKey: "settings",
        });
      }
      if (can(user, "branches.manage")) {
        items.push({
          label: "Branch setup",
          href: `${base}/setup?${b}`,
          exactPath: `${base}/setup`,
        });
      }
      return items;
    }

    default:
      return [];
  }
}

const SPRING_SNAPPY = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.28,
};

export function LiveNavigation({
  collapsed = false,
  pendingHref = null,
  onNavigateStart,
  close,
}: {
  collapsed?: boolean;
  pendingHref?: string | null;
  onNavigateStart?: (href: string) => void;
  close?: () => void;
}) {
  const { user } = useSession();
  const scope = useLiveContext();
  const path = usePathname();
  const searchParams = useSearchParams();
  const activeTabParam = searchParams.get("tab");
  const [expandedOverrides, setExpandedOverrides] = useState<
    Record<string, boolean>
  >({});
  const [flyout, setFlyout] = useState<{
    key: NavKey;
    label: string;
    baseHref: string;
    subItems: NavSubItem[];
    active: boolean;
    top: number;
  } | null>(null);
  const flyoutCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (flyoutCloseTimer.current) clearTimeout(flyoutCloseTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!flyout) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setFlyout(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [flyout]);

  function notifyNavigate(
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    onNavigateStart?.(href);
  }

  function openFlyout(
    el: HTMLElement,
    payload: Omit<NonNullable<typeof flyout>, "top">,
  ) {
    if (!collapsed) return;
    if (flyoutCloseTimer.current) clearTimeout(flyoutCloseTimer.current);
    const rect = el.getBoundingClientRect();
    const maxTop =
      typeof window !== "undefined" ? Math.max(12, window.innerHeight - 260) : rect.top;
    setFlyout({ ...payload, top: Math.min(rect.top, maxTop) });
  }

  function scheduleFlyoutClose() {
    if (flyoutCloseTimer.current) clearTimeout(flyoutCloseTimer.current);
    flyoutCloseTimer.current = setTimeout(() => setFlyout(null), 130);
  }

  function keepFlyoutOpen() {
    if (flyoutCloseTimer.current) clearTimeout(flyoutCloseTimer.current);
  }

  if (!user) return null;

  const navByKey = new Map(navigation.map((item) => [item.key, item]));

  function isRestricted(key: NavKey): boolean {
    if (!user) return true;
    switch (key) {
      case "administration":
        return !canAccessUserAdmin(user, scope.companyId);
      case "operations":
        return !canAccessOperations(user);
      case "rentals":
        return !canAccessRentals(user);
      case "finance":
        return !canAccessFinance(user);
      case "maintenance":
        return !canAccessMaintenance(user);
      case "inventory":
        return !canAccessInventory(user);
      case "procurement":
        return !canAccessProcurement(user);
      case "reports":
        return !canAccessReports(user);
      case "fleet":
        return !can(user, "vehicles.view");
      case "customers":
        return !can(user, "customers.view");
      default:
        return false;
    }
  }

  function toggleGroup(key: NavKey, currentlyExpanded: boolean) {
    setExpandedOverrides((prev) => ({ ...prev, [key]: !currentlyExpanded }));
  }

  return (
    <nav
      aria-label="Main navigation"
      className={collapsed ? "space-y-1 px-2 py-3" : "space-y-5 px-3 py-3"}
    >
      {NAV_SECTIONS.map((section) => {
        const visibleItems = section.keys
          .map((key) => navByKey.get(key))
          .filter(
            (item): item is NavigationItem =>
              Boolean(item) && !isRestricted(item!.key),
          );

        if (visibleItems.length === 0) return null;

        return (
          <div key={section.id} className="space-y-0.5">
            {!collapsed ? (
              <p className="px-2.5 pb-1.5 text-[11px] font-medium text-muted-foreground/80">
                {section.label}
              </p>
            ) : (
              <div
                aria-hidden="true"
                className="mx-auto my-2 h-px w-6 bg-border/60 first:hidden"
              />
            )}

            <ul className="space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = icons[item.icon];
                const target =
                  item.key === "fleet"
                    ? "vehicles"
                    : item.key === "administration"
                      ? "users"
                      : item.key;
                const basePath = `/companies/${scope.companyId}/${target}`;
                const active =
                  path === basePath ||
                  path.startsWith(`${basePath}/`) ||
                  (item.key === "rentals" &&
                    (path.startsWith(
                      `/companies/${scope.companyId}/reservations/`,
                    ) ||
                      path === `/companies/${scope.companyId}/quotations` ||
                      path.startsWith(
                        `/companies/${scope.companyId}/quotations/`,
                      ))) ||
                  (item.key === "administration" &&
                    path === `/companies/${scope.companyId}/setup`);

                const subItems = getSubItems(
                  item.key,
                  user,
                  scope.companyId,
                  scope.branch,
                );
                const hasSubItems = !collapsed && subItems.length > 0;
                const isExpanded =
                  hasSubItems &&
                  (expandedOverrides[item.key] !== undefined
                    ? expandedOverrides[item.key]
                    : active);

                const baseHref = `${basePath}?branch=${encodeURIComponent(scope.branch)}`;
                const isItemPending =
                  pendingHref !== null &&
                  (pendingHref === baseHref ||
                    (collapsed &&
                      subItems.some((sub) => sub.href === pendingHref)));

                return (
                  <li key={item.key}>
                    <div className="relative flex items-center">
                      {active ? (
                        <motion.span
                          layoutId="sidebar-active-indicator"
                          transition={SPRING_SNAPPY}
                          className="pointer-events-none absolute inset-0 rounded-lg border border-border/70 bg-muted/85 dark:bg-muted/60"
                        >
                          <span className="absolute top-1.5 bottom-1.5 left-0 w-[2.5px] rounded-r-full bg-link" />
                        </motion.span>
                      ) : null}

                      <Link
                        href={baseHref}
                        onClick={(e) => {
                          notifyNavigate(e, baseHref);
                          setFlyout(null);
                          close?.();
                        }}
                        onMouseEnter={(e) =>
                          openFlyout(e.currentTarget, {
                            key: item.key,
                            label: item.label,
                            baseHref,
                            subItems,
                            active,
                          })
                        }
                        onMouseLeave={scheduleFlyoutClose}
                        onFocus={(e) =>
                          openFlyout(e.currentTarget, {
                            key: item.key,
                            label: item.label,
                            baseHref,
                            subItems,
                            active,
                          })
                        }
                        onBlur={scheduleFlyoutClose}
                        aria-label={item.label}
                        aria-current={active ? "page" : undefined}
                        className={`relative z-10 flex h-[34px] min-w-0 flex-1 items-center rounded-lg text-[13px] transition-colors transition-transform duration-100 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-ring ${
                          collapsed
                            ? "justify-center px-0"
                            : "gap-2.5 px-2.5"
                        } ${
                          active
                            ? "font-medium text-foreground"
                            : "font-normal text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                        }`}
                      >
                        {collapsed && isItemPending ? (
                          <Loader2
                            aria-hidden="true"
                            className="size-[18px] shrink-0 animate-spin text-link"
                          />
                        ) : (
                          <Icon
                            aria-hidden="true"
                            strokeWidth={1.6}
                            className={`shrink-0 ${collapsed ? "size-[18px]" : "size-4"} ${
                              active
                                ? "text-foreground"
                                : "text-muted-foreground"
                            }`}
                          />
                        )}
                        {!collapsed ? (
                          <>
                            <span className="min-w-0 flex-1 truncate">
                              {item.label}
                            </span>
                            {isItemPending ? (
                              <Loader2
                                aria-hidden="true"
                                className="size-3.5 shrink-0 animate-spin text-link"
                              />
                            ) : null}
                          </>
                        ) : null}
                      </Link>

                      {hasSubItems ? (
                        <button
                          type="button"
                          aria-label={`${isExpanded ? "Collapse" : "Expand"} ${item.label}`}
                          aria-expanded={isExpanded}
                          onClick={() => toggleGroup(item.key, isExpanded)}
                          className="relative z-10 mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/80 transition-colors duration-100 hover:bg-muted/70 hover:text-foreground active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <ChevronRight
                            aria-hidden="true"
                            strokeWidth={1.75}
                            className={`size-3.5 transition-transform duration-200 ${
                              isExpanded ? "rotate-90 text-foreground" : ""
                            }`}
                          />
                        </button>
                      ) : null}
                    </div>

                    <AnimatePresence initial={false}>
                      {isExpanded ? (
                        <motion.ul
                          key={`${item.key}-sub`}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={SPRING_SNAPPY}
                          className="overflow-hidden"
                        >
                          <div className="mt-0.5 ml-[19px] space-y-0.5 border-l border-border/70 pl-3 py-0.5">
                            {subItems.map((sub) => {
                              const subActive = sub.exactPath
                                ? path === sub.exactPath
                                : active &&
                                  (activeTabParam
                                    ? activeTabParam === sub.tabKey
                                    : Boolean(sub.isDefaultTab));

                              const isSubPending = pendingHref === sub.href;

                              return (
                                <li key={sub.href}>
                                  <Link
                                    href={sub.href}
                                    onClick={(e) => {
                                      notifyNavigate(e, sub.href);
                                      close?.();
                                    }}
                                    aria-current={
                                      subActive ? "page" : undefined
                                    }
                                    className={`flex h-[30px] items-center justify-between gap-2 rounded-md px-2 text-[12.5px] transition-colors duration-100 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-ring ${
                                      subActive
                                        ? "bg-muted/70 font-medium text-foreground"
                                        : "font-normal text-muted-foreground hover:bg-muted/45 hover:text-foreground"
                                    }`}
                                  >
                                    <span className="truncate">{sub.label}</span>
                                    {isSubPending ? (
                                      <Loader2
                                        aria-hidden="true"
                                        className="size-3 shrink-0 animate-spin text-link"
                                      />
                                    ) : null}
                                  </Link>
                                </li>
                              );
                            })}
                          </div>
                        </motion.ul>
                      ) : null}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      {/* Custom-Styled Popover for Collapsed 68px Icon Rail (portaled to body so it always floats above page content) */}
      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {collapsed && flyout ? (
                <motion.div
                  key={flyout.key}
                  role="menu"
                  aria-label={`${flyout.label} navigation`}
                  initial={{ opacity: 0, x: -6, scale: 0.97 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -6, scale: 0.97 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.22 }}
                  style={{ top: flyout.top }}
                  onMouseEnter={keepFlyoutOpen}
                  onMouseLeave={scheduleFlyoutClose}
                  className="fixed left-[76px] z-[100] min-w-[208px] max-w-[264px] origin-left rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
                >
                  <Link
                    href={flyout.baseHref}
                    onClick={(e) => {
                      notifyNavigate(e, flyout.baseHref);
                      setFlyout(null);
                      close?.();
                    }}
                    className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-popover-foreground transition-colors hover:bg-muted"
                  >
                    <span className="truncate">{flyout.label}</span>
                  </Link>
                  {flyout.subItems.length > 0 ? (
                    <div className="mt-1 space-y-0.5 border-t border-border/70 pt-1">
                      {flyout.subItems.map((sub) => {
                        const subActive = sub.exactPath
                          ? path === sub.exactPath
                          : flyout.active &&
                            (activeTabParam
                              ? activeTabParam === sub.tabKey
                              : Boolean(sub.isDefaultTab));

                        return (
                          <Link
                            key={sub.href}
                            role="menuitem"
                            href={sub.href}
                            onClick={(e) => {
                              notifyNavigate(e, sub.href);
                              setFlyout(null);
                              close?.();
                            }}
                            className={`flex h-7 items-center rounded-md px-2.5 text-xs transition-colors ${
                              subActive
                                ? "bg-muted font-medium text-foreground"
                                : "font-normal text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                            }`}
                          >
                            <span className="truncate">{sub.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </nav>
  );
}
