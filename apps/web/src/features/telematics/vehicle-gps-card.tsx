"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pause, Play, Radio, Send } from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { useLiveContext } from "@/features/live/context";
import { errorText } from "@/lib/api/client";
import {
  can,
  gpsProviderLabels,
  type Geofence,
  type TelematicsSnapshot,
  type Vehicle,
} from "@/lib/api/contracts";
import { PlateTag, StatusDotBadge } from "@/components/data/data-table";
import { Button } from "@/components/ui/button";
import { AccraGpsMap } from "./accra-map";
import { getTelematicsOverview, ingestTelemetry } from "./service";

function buildFallbackSnapshot(vehicle: Vehicle): TelematicsSnapshot {
  const isHeavy = vehicle.asset_class === "heavy_equipment";
  return {
    vehicle_id: vehicle.id,
    registration: vehicle.registration,
    make_model: `${vehicle.make} ${vehicle.model}`.trim(),
    asset_class: vehicle.asset_class ?? "vehicle",
    gps_device_id: vehicle.gps_device_id ?? null,
    latitude: isHeavy ? 5.622 : 5.642,
    longitude: isHeavy ? -0.114 : -0.158,
    speed_kmh: isHeavy ? 0 : 32,
    heading_deg: 90,
    ignition_on: true,
    odometer_km: vehicle.odometer,
    engine_hours: vehicle.engine_hours ?? 0,
    fuel_level_pct: 74,
    battery_voltage: isHeavy ? 24.4 : 13.8,
    ecu_fault_codes: [],
    geofence_status: "inside",
    geofence_name: isHeavy
      ? "Spintex & Burma Camp Site"
      : "East Legon & N1 Corridor",
    last_ping_at: vehicle.last_telemetry_sync_at ?? new Date().toISOString(),
    provider: gpsProviderLabels[vehicle.gps_provider ?? "none"],
  };
}

export function VehicleGpsCard({ vehicle }: { vehicle: Vehicle }) {
  const { user } = useSession();
  const scope = useLiveContext();
  const client = useQueryClient();
  const branchId = scope.branch !== "all" ? scope.branch : undefined;
  const canView = !!user && can(user, "vehicles.view");
  const canManage = !!user && can(user, "vehicles.manage");
  const isSysAdmin =
    !!user &&
    (user.is_platform_admin || user.roles.includes("system-administrator"));

  const [autoTick, setAutoTick] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: [...scope.key, "telematics", "overview", branchId ?? "all"],
    queryFn: ({ signal }) =>
      getTelematicsOverview({ companyId: scope.companyId, branchId }, signal),
    enabled: canView && !!scope.companyId,
    retry: false,
    staleTime: 10_000,
  });

  const isPreviewFallback = Boolean(query.error);
  const liveSnap =
    query.data?.snapshots.find((s) => s.vehicle_id === vehicle.id) ?? null;
  const hasTracker = Boolean(
    liveSnap ||
      vehicle.gps_device_id ||
      (vehicle.gps_provider && vehicle.gps_provider !== "none"),
  );
  const activeSnap: TelematicsSnapshot | null =
    liveSnap ?? (hasTracker ? buildFallbackSnapshot(vehicle) : null);

  const assignedGeofences: Geofence[] = (query.data?.geofences ?? []).filter(
    (g) => g.assigned_vehicle_ids.includes(vehicle.id),
  );
  const mapGeofences: Geofence[] =
    assignedGeofences.length > 0
      ? assignedGeofences
      : (query.data?.geofences ?? []).slice(0, 2);

  const snapRef = useRef<TelematicsSnapshot | null>(activeSnap);
  useEffect(() => {
    snapRef.current = activeSnap;
  }, [activeSnap]);

  async function sendSinglePing() {
    const current = snapRef.current;
    if (!current || isPreviewFallback) return;
    const isHeavy =
      vehicle.asset_class === "heavy_equipment" ||
      current.asset_class === "heavy_equipment";
    const nextOdo = isHeavy
      ? current.odometer_km
      : Math.max(vehicle.odometer, current.odometer_km) + 5;
    const nextHours = isHeavy
      ? Number(
          (
            Math.max(vehicle.engine_hours ?? 0, current.engine_hours) + 1.5
          ).toFixed(2),
        )
      : current.engine_hours;
    const nextLat = Number(
      Math.min(5.655, Math.max(5.525, current.latitude + (isHeavy ? 0.0006 : 0.0018))).toFixed(5),
    );
    const nextLng = Number(
      Math.min(-0.085, Math.max(-0.295, current.longitude + (isHeavy ? -0.0005 : 0.0015))).toFixed(5),
    );

    const res = await ingestTelemetry({
      company_id: Number(scope.companyId),
      gps_device_id: vehicle.gps_device_id ?? current.gps_device_id ?? undefined,
      vehicle_id:
        vehicle.gps_device_id || current.gps_device_id ? undefined : vehicle.id,
      latitude: nextLat,
      longitude: nextLng,
      speed_kmh: isHeavy ? 0 : 42,
      odometer_km: nextOdo,
      engine_hours: nextHours,
      fuel_level_pct: Math.max(15, current.fuel_level_pct - 1),
      ignition_on: true,
      provider: current.provider ?? "DriveCore-VehiclePing",
    });
    setNotice(
      `Synced ${res.snapshot.registration}: ${res.snapshot.odometer_km.toLocaleString()} km · ${res.snapshot.engine_hours} hrs.`,
    );
    await Promise.all([
      client.invalidateQueries({ queryKey: [...scope.key, "telematics"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "vehicles"] }),
      client.invalidateQueries({
        queryKey: [...scope.key, "maintenance-schedules"],
      }),
    ]);
  }

  useEffect(() => {
    if (!autoTick || !isSysAdmin || isPreviewFallback || !hasTracker) return;
    const timer = setInterval(() => {
      void sendSinglePing().catch((err) => {
        setError(errorText(err));
        setAutoTick(false);
      });
    }, 4000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoTick, isSysAdmin, isPreviewFallback, hasTracker, vehicle.id]);

  if (!canView) return null;

  return (
    <section
      aria-label="Isolated Asset GPS and Telemetry"
      className="dc-shadow-card space-y-4 rounded-2xl border bg-surface p-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Isolated Asset Tracking
          </p>
          <h2 className="flex items-center gap-2 text-section-heading">
            <Radio className="size-4 text-link" aria-hidden="true" />
            Live Asset GPS &amp; Telemetry
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!hasTracker ? (
            <StatusDotBadge tone="neutral">No GPS Tracker Bound</StatusDotBadge>
          ) : isPreviewFallback ? (
            <StatusDotBadge tone="warning">Simulated GPS Preview</StatusDotBadge>
          ) : (
            <StatusDotBadge
              tone={
                activeSnap?.geofence_status === "outside" ? "danger" : "success"
              }
            >
              {activeSnap?.geofence_status === "outside"
                ? "Outside Geofence"
                : activeSnap?.geofence_name ?? "Tracked"}
            </StatusDotBadge>
          )}
          {isSysAdmin && hasTracker && !isPreviewFallback ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await sendSinglePing();
                  } catch (err) {
                    setError(errorText(err));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="h-7 gap-1.5 text-[11px]"
              >
                <Send className="size-3" aria-hidden="true" />
                {busy ? "Pinging…" : "Ping Now"}
              </Button>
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
                    Stop Auto-Tick
                  </>
                ) : (
                  <>
                    <Play className="size-3" aria-hidden="true" />
                    Auto-Tick (4s)
                  </>
                )}
              </Button>
            </>
          ) : null}
          <Link
            href={`/companies/${scope.companyId}/operations?tab=telematics&branch=${encodeURIComponent(scope.branch)}`}
            className="text-[11px] font-semibold text-link hover:underline"
          >
            Open GPS Command Center →
          </Link>
        </div>
      </div>

      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-xs text-success-foreground"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger-foreground"
        >
          {error}
        </p>
      ) : null}

      {!hasTracker || !activeSnap ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/20 p-4 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              No GPS tracker linked to {vehicle.registration}
            </p>
            <p className="text-muted-foreground">
              Assign a GPS tracker code / IMEI (Teltonika, Traccar, CAT VisionLink,
              or Komatsu KOMTRAX) to enable live location tracking and automatic
              odometer / work-hour sync.
            </p>
          </div>
          {canManage && vehicle.status !== "rented" ? (
            <Link
              href={`/companies/${scope.companyId}/vehicles/${vehicle.id}/edit?branch=${encodeURIComponent(scope.branch)}`}
              className="inline-flex items-center rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold text-link hover:bg-muted/60"
            >
              Edit vehicle to bind GPS tracker →
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <AccraGpsMap
              snapshots={[activeSnap]}
              geofences={mapGeofences}
              selectedVehicleId={activeSnap.vehicle_id}
              ariaLabel={`Isolated Greater Accra GPS map for ${vehicle.registration}`}
              heightClass="h-60"
            />
          </div>
          <div className="flex flex-col justify-between space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5 text-xs">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold">
                  <MapPin className="size-3.5 text-link" aria-hidden="true" />
                  <PlateTag>{activeSnap.registration}</PlateTag>
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {activeSnap.provider}
                </span>
              </div>
              <p className="font-mono text-[11px] text-muted-foreground">
                GPS ID:{" "}
                <span className="font-bold text-foreground">
                  {vehicle.gps_device_id || activeSnap.gps_device_id || "—"}
                </span>
              </p>
              <dl className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                <div>
                  <dt className="text-muted-foreground">Coordinates</dt>
                  <dd className="font-bold">
                    {activeSnap.latitude.toFixed(4)},{" "}
                    {activeSnap.longitude.toFixed(4)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Speed / Ign</dt>
                  <dd className="font-bold">
                    {activeSnap.speed_kmh} km/h ·{" "}
                    {activeSnap.ignition_on ? "ON" : "OFF"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Odometer</dt>
                  <dd className="font-bold">
                    {activeSnap.odometer_km.toLocaleString()} km
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Work hours</dt>
                  <dd className="font-bold">{activeSnap.engine_hours} hrs</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Fuel</dt>
                  <dd className="font-bold">{activeSnap.fuel_level_pct}%</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Battery</dt>
                  <dd className="font-bold">{activeSnap.battery_voltage}V</dd>
                </div>
              </dl>
              {activeSnap.ecu_fault_codes.length > 0 ? (
                <div className="rounded-lg border border-danger/40 bg-danger/10 p-2 text-danger-foreground">
                  <strong>Active ECU Faults:</strong>{" "}
                  {activeSnap.ecu_fault_codes.join(", ")}
                </div>
              ) : null}
            </div>
            <p className="font-mono text-[10px] text-muted-foreground">
              Last ping: {new Date(activeSnap.last_ping_at).toLocaleString()}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
