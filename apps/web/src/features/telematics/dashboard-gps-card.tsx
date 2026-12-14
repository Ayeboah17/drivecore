"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pause, Play, Radio } from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { useLiveContext } from "@/features/live/context";
import {
  can,
  isDriverRole,
  type TelematicsOverview,
  type TelematicsSnapshot,
} from "@/lib/api/contracts";
import { PlateTag, StatusDotBadge } from "@/components/data/data-table";
import { Button } from "@/components/ui/button";
import { AccraGpsMap } from "./accra-map";
import { getTelematicsOverview, ingestTelemetry } from "./service";

const PREVIEW_FALLBACK: TelematicsOverview = {
  snapshots: [
    {
      vehicle_id: 10,
      registration: "GW-4821-24",
      make_model: "Toyota Land Cruiser Prado",
      asset_class: "vehicle",
      gps_device_id: "TLT-352093081144010",
      latitude: 5.644,
      longitude: -0.154,
      speed_kmh: 36,
      heading_deg: 90,
      ignition_on: true,
      engine_hours: 0,
      odometer_km: 28450,
      fuel_level_pct: 92,
      battery_voltage: 13.8,
      ecu_fault_codes: [],
      geofence_status: "inside",
      geofence_name: "East Legon & N1 Corridor",
      provider: "Teltonika-FMB920",
      last_ping_at: "2026-12-14T10:00:00Z",
    },
    {
      vehicle_id: 16,
      registration: "HE-CAT320-25",
      make_model: "CAT 320D Excavator",
      asset_class: "heavy_equipment",
      gps_device_id: "CAT-VL-320D-016",
      latitude: 5.622,
      longitude: -0.114,
      speed_kmh: 0,
      heading_deg: 0,
      ignition_on: true,
      engine_hours: 1245,
      odometer_km: 0,
      fuel_level_pct: 76,
      battery_voltage: 24.4,
      ecu_fault_codes: [],
      geofence_status: "inside",
      geofence_name: "Spintex & Burma Camp Site",
      provider: "CAT-VisionLink",
      last_ping_at: "2026-12-14T10:00:00Z",
    },
    {
      vehicle_id: 11,
      registration: "GE-9104-23",
      make_model: "Toyota Hilux Double Cab 4x4",
      asset_class: "vehicle",
      gps_device_id: "TLT-352093081144011",
      latitude: 5.624,
      longitude: -0.236,
      speed_kmh: 48,
      heading_deg: 215,
      ignition_on: true,
      engine_hours: 0,
      odometer_km: 64210,
      fuel_level_pct: 58,
      battery_voltage: 14.1,
      ecu_fault_codes: [],
      geofence_status: "inside",
      geofence_name: "Achimota & N1 West Zone",
      provider: "Teltonika-FMB920",
      last_ping_at: "2026-12-14T10:00:00Z",
    },
    {
      vehicle_id: 17,
      registration: "HE-GEN150-24",
      make_model: "Perkins 150kVA Generator",
      asset_class: "heavy_equipment",
      gps_device_id: "PRK-TEL-150-017",
      latitude: 5.576,
      longitude: -0.098,
      speed_kmh: 0,
      heading_deg: 0,
      ignition_on: true,
      engine_hours: 980,
      odometer_km: 0,
      fuel_level_pct: 88,
      battery_voltage: 24.2,
      ecu_fault_codes: [],
      geofence_status: "inside",
      geofence_name: "La & Teshie Coastal Yard",
      provider: "Perkins-Telematics",
      last_ping_at: "2026-12-14T10:00:00Z",
    },
  ],
  geofences: [
    {
      id: 980,
      company_id: 1,
      branch_id: 2,
      name: "East Legon & N1 Corridor",
      center_lat: 5.642,
      center_lng: -0.158,
      radius_km: 3.5,
      assigned_vehicle_ids: [10],
      alert_on_exit: true,
      is_active: true,
    },
    {
      id: 981,
      company_id: 1,
      branch_id: 2,
      name: "Spintex & Burma Camp Site",
      center_lat: 5.616,
      center_lng: -0.118,
      radius_km: 3.0,
      assigned_vehicle_ids: [16],
      alert_on_exit: true,
      is_active: true,
    },
    {
      id: 982,
      company_id: 1,
      branch_id: 2,
      name: "Achimota & N1 West Zone",
      center_lat: 5.62,
      center_lng: -0.232,
      radius_km: 3.5,
      assigned_vehicle_ids: [11],
      alert_on_exit: true,
      is_active: true,
    },
  ],
  alerts: [],
};

export function DashboardGpsCard() {
  const { user } = useSession();
  const scope = useLiveContext();
  const client = useQueryClient();
  const branchId = scope.branch !== "all" ? scope.branch : undefined;
  const canView = !!user && !isDriverRole(user) && can(user, "vehicles.view");
  const isSysAdmin =
    !!user &&
    (user.is_platform_admin || user.roles.includes("system-administrator"));

  const [selectedVehId, setSelectedVehId] = useState<number | null>(null);
  const [autoTick, setAutoTick] = useState(false);
  const tickCursorRef = useRef(0);

  const query = useQuery({
    queryKey: [...scope.key, "telematics", "overview", branchId ?? "all"],
    queryFn: ({ signal }) =>
      getTelematicsOverview({ companyId: scope.companyId, branchId }, signal),
    enabled: canView && !!scope.companyId,
    retry: false,
    staleTime: 10_000,
  });

  const isPreviewFallback = Boolean(query.error);
  const data = query.data ?? (isPreviewFallback ? PREVIEW_FALLBACK : null);
  const snapshotsRef = useRef<TelematicsSnapshot[]>([]);

  useEffect(() => {
    snapshotsRef.current = data?.snapshots ?? [];
  }, [data]);

  // SysAdmin quick live auto-tick (every 4s) against real/demo telematics API
  useEffect(() => {
    if (!autoTick || !isSysAdmin || isPreviewFallback) return;
    const timer = setInterval(async () => {
      const list = snapshotsRef.current;
      if (!list.length) return;
      const target = list[tickCursorRef.current % list.length];
      tickCursorRef.current += 1;
      const isHeavy = target.asset_class === "heavy_equipment";
      const nextOdo = isHeavy
        ? target.odometer_km
        : target.odometer_km + Math.max(2, Math.round(target.speed_kmh * 0.08));
      const nextHours = isHeavy
        ? Number((target.engine_hours + 0.5).toFixed(2))
        : target.engine_hours;
      try {
        await ingestTelemetry({
          company_id: Number(scope.companyId),
          vehicle_id: target.vehicle_id,
          gps_device_id: target.gps_device_id ?? undefined,
          latitude: Number((target.latitude + (isHeavy ? 0.0004 : 0.0022)).toFixed(5)),
          longitude: Number((target.longitude + (isHeavy ? -0.0003 : 0.0018)).toFixed(5)),
          speed_kmh: isHeavy ? 0 : Math.max(25, (target.speed_kmh + 5) % 85),
          odometer_km: nextOdo,
          engine_hours: nextHours,
          fuel_level_pct: Math.max(15, target.fuel_level_pct - 1),
          ignition_on: true,
          provider: target.provider ?? "DriveCore-Simulator",
        });
        await Promise.all([
          client.invalidateQueries({ queryKey: [...scope.key, "telematics"] }),
          client.invalidateQueries({ queryKey: [...scope.key, "vehicles"] }),
        ]);
      } catch {
        // Pause silently if backend rejects or becomes unreachable
        setAutoTick(false);
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [autoTick, isSysAdmin, isPreviewFallback, scope.companyId, scope.key, client]);

  if (!canView || !data) return null;

  const { snapshots, geofences, alerts } = data;
  const openAlerts = alerts.filter((a) => a.status === "open").length;
  const selectedSnap: TelematicsSnapshot | null =
    snapshots.find((s) => s.vehicle_id === selectedVehId) ??
    snapshots[0] ??
    null;

  return (
    <article
      aria-label="Live Fleet GPS and Geofence Map"
      className="dc-shadow-card space-y-4 rounded-2xl border bg-surface p-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Live GPS &amp; Automatic Meter Sync
          </p>
          <h3 className="flex items-center gap-2 text-section-heading">
            <Radio className="size-4 text-link" aria-hidden="true" />
            Live Fleet GPS &amp; Geofence Map
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {isPreviewFallback ? (
            <StatusDotBadge tone="warning">Simulated GPS Preview</StatusDotBadge>
          ) : (
            <StatusDotBadge tone="success">
              {snapshots.length} Tracked Assets
            </StatusDotBadge>
          )}
          <StatusDotBadge tone={openAlerts > 0 ? "danger" : "neutral"}>
            {openAlerts} Open Alerts
          </StatusDotBadge>
          {isSysAdmin && !isPreviewFallback ? (
            <Button
              type="button"
              size="sm"
              variant={autoTick ? "default" : "outline"}
              onClick={() => setAutoTick((prev) => !prev)}
              className="h-7 gap-1.5 text-[11px]"
            >
              {autoTick ? (
                <>
                  <Pause className="size-3" aria-hidden="true" />
                  Stop Live Auto-Tick
                </>
              ) : (
                <>
                  <Play className="size-3" aria-hidden="true" />
                  Auto-Tick GPS
                </>
              )}
            </Button>
          ) : null}
          <Link
            href={`/companies/${scope.companyId}/operations?tab=telematics&branch=${encodeURIComponent(scope.branch)}`}
            className="text-[11px] font-semibold text-link hover:underline"
          >
            Open GPS Command Center →
          </Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <AccraGpsMap
            snapshots={snapshots}
            geofences={geofences}
            selectedVehicleId={selectedSnap?.vehicle_id ?? null}
            onSelectVehicle={setSelectedVehId}
            ariaLabel="Dashboard Greater Accra fleet GPS map showing tracked vehicles and heavy equipment"
            heightClass="h-60"
          />
        </div>

        <div className="flex flex-col justify-between space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5 text-xs">
          {selectedSnap ? (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <MapPin className="size-3.5 text-link" aria-hidden="true" />
                    <PlateTag>{selectedSnap.registration}</PlateTag>
                  </span>
                  <StatusDotBadge
                    tone={
                      selectedSnap.geofence_status === "outside"
                        ? "danger"
                        : "success"
                    }
                  >
                    {selectedSnap.geofence_status === "outside"
                      ? "Outside"
                      : "Inside"}
                  </StatusDotBadge>
                </div>
                <p className="font-semibold">{selectedSnap.make_model}</p>
                {selectedSnap.gps_device_id ? (
                  <p className="font-mono text-[11px] text-muted-foreground">
                    GPS ID:{" "}
                    <span className="font-semibold text-foreground">
                      {selectedSnap.gps_device_id}
                    </span>
                  </p>
                ) : null}
                <dl className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                  <div>
                    <dt className="text-muted-foreground">Odometer</dt>
                    <dd className="font-bold">
                      {selectedSnap.odometer_km.toLocaleString()} km
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Work hours</dt>
                    <dd className="font-bold">{selectedSnap.engine_hours} hrs</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Speed / Ign</dt>
                    <dd className="font-bold">
                      {selectedSnap.speed_kmh} km/h ·{" "}
                      {selectedSnap.ignition_on ? "ON" : "OFF"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Fuel</dt>
                    <dd className="font-bold">{selectedSnap.fuel_level_pct}%</dd>
                  </div>
                </dl>
              </div>
              <Link
                href={`/companies/${scope.companyId}/vehicles/${selectedSnap.vehicle_id}?branch=${encodeURIComponent(scope.branch)}`}
                className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold text-link hover:bg-muted/60"
              >
                Open Digital Asset File →
              </Link>
            </>
          ) : (
            <p className="text-muted-foreground">No tracked assets in scope.</p>
          )}
        </div>
      </div>
    </article>
  );
}
