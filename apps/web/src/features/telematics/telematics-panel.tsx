"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Fuel,
  Gauge,
  MapPin,
  Pause,
  Play,
  Plus,
  Radio,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { useLiveContext } from "@/features/live/context";
import { errorText } from "@/lib/api/client";
import {
  can,
  type TelematicsSnapshot,
} from "@/lib/api/contracts";
import { PlateTag, StatusDotBadge } from "@/components/data/data-table";
import { StatePanel } from "@/components/layout/state-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ACCRA_BREACH_COORDS, AccraGpsMap } from "./accra-map";
import {
  acknowledgeTelematicsAlert,
  createGeofence,
  createIncidentFromTelematicsAlert,
  getTelematicsOverview,
  ingestTelemetry,
} from "./service";

export function TelematicsPanel() {
  const { user } = useSession();
  const scope = useLiveContext();
  const client = useQueryClient();
  const branchId = scope.branch !== "all" ? scope.branch : undefined;
  const canManage =
    !!user &&
    (user.is_platform_admin ||
      can(user, "vehicles.manage") ||
      can(user, "work_orders.manage"));
  const isSysAdmin =
    !!user &&
    (user.is_platform_admin || user.roles.includes("system-administrator"));

  const [selectedVehId, setSelectedVehId] = useState<number | null>(null);
  const [fenceName, setFenceName] = useState("");
  const [fenceRadius, setFenceRadius] = useState("15");
  const [simVehicleId, setSimVehicleId] = useState("16");
  const [simDeviceCode, setSimDeviceCode] = useState("CAT-VL-320D-016");
  const [simOdometerKm, setSimOdometerKm] = useState("1265");
  const [simEngineHours, setSimEngineHours] = useState("1265");
  const [simSpeedKmh, setSimSpeedKmh] = useState("18");
  const [simFuelPct, setSimFuelPct] = useState("61");
  const [simEcuCode, setSimEcuCode] = useState("SPN 110 / FMI 0");
  const [simBreach, setSimBreach] = useState(true);
  const [autoTick, setAutoTick] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const snapshotsRef = useRef<TelematicsSnapshot[]>([]);
  const tickCursorRef = useRef(0);

  const overviewQuery = useQuery({
    queryKey: [...scope.key, "telematics", "overview", branchId ?? "all"],
    queryFn: ({ signal }) =>
      getTelematicsOverview({ companyId: scope.companyId, branchId }, signal),
    staleTime: 0,
  });

  async function refreshAll() {
    await Promise.all([
      client.invalidateQueries({ queryKey: [...scope.key, "telematics"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "vehicles"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "incidents"] }),
      client.invalidateQueries({
        queryKey: [...scope.key, "maintenance-schedules"],
      }),
    ]);
  }

  useEffect(() => {
    snapshotsRef.current = overviewQuery.data?.snapshots ?? [];
  }, [overviewQuery.data]);

  // SysAdmin-only Live Auto-Tick Simulator (pings every 4s to advance position, odometer & work hours)
  useEffect(() => {
    if (!autoTick || !isSysAdmin) return;
    const timer = setInterval(async () => {
      const list = snapshotsRef.current;
      if (!list.length) return;
      const target = list[tickCursorRef.current % list.length];
      tickCursorRef.current += 1;
      const isHeavy = target.asset_class === "heavy_equipment";
      const nextOdo = isHeavy
        ? target.odometer_km
        : target.odometer_km + Math.max(3, Math.round(target.speed_kmh * 0.1));
      const nextHours = isHeavy
        ? Number((target.engine_hours + 0.5).toFixed(2))
        : target.engine_hours;
      try {
        const res = await ingestTelemetry({
          company_id: Number(scope.companyId),
          gps_device_id: target.gps_device_id ?? undefined,
          vehicle_id: target.gps_device_id ? undefined : target.vehicle_id,
          latitude: Number((target.latitude + (isHeavy ? 0.0005 : 0.0025)).toFixed(5)),
          longitude: Number((target.longitude + (isHeavy ? -0.0004 : 0.002)).toFixed(5)),
          speed_kmh: isHeavy ? 0 : Math.max(28, (target.speed_kmh + 6) % 88),
          odometer_km: nextOdo,
          engine_hours: nextHours,
          fuel_level_pct: Math.max(12, target.fuel_level_pct - 1),
          ignition_on: true,
          provider: target.provider ?? "DriveCore-AutoTick",
        });
        setNotice(
          `Auto-tick synced ${res.snapshot.registration}${res.snapshot.gps_device_id ? ` (${res.snapshot.gps_device_id})` : ""}: ${res.snapshot.odometer_km.toLocaleString()} km · ${res.snapshot.engine_hours} hrs.`,
        );
        await Promise.all([
          client.invalidateQueries({ queryKey: [...scope.key, "telematics"] }),
          client.invalidateQueries({ queryKey: [...scope.key, "vehicles"] }),
          client.invalidateQueries({
            queryKey: [...scope.key, "maintenance-schedules"],
          }),
        ]);
      } catch (err) {
        setError(errorText(err));
        setAutoTick(false);
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [autoTick, isSysAdmin, scope.companyId, scope.key, client]);

  if (overviewQuery.isPending) {
    return (
      <section className="dc-shadow-card rounded-2xl border bg-surface p-card text-sm text-muted-foreground">
        Loading Live GPS &amp; Telematics Command Center…
      </section>
    );
  }
  if (overviewQuery.error || !overviewQuery.data) {
    return (
      <StatePanel title="Telematics unavailable">
        {errorText(overviewQuery.error)}
      </StatePanel>
    );
  }

  const { snapshots, geofences, alerts } = overviewQuery.data;
  const selectedSnap: TelematicsSnapshot | null =
    snapshots.find((s) => s.vehicle_id === selectedVehId) ??
    snapshots[0] ??
    null;

  async function handleAddGeofence(e: React.FormEvent) {
    e.preventDefault();
    if (!fenceName.trim() || busyKey) return;
    setBusyKey("fence");
    setError(null);
    try {
      await createGeofence({
        company_id: Number(scope.companyId),
        branch_id: branchId ? Number(branchId) : 2,
        name: fenceName.trim(),
        center_lat: 5.58,
        center_lng: -0.22,
        radius_km: Number(fenceRadius) || 15,
        assigned_vehicle_ids: [],
        alert_on_exit: true,
      });
      setFenceName("");
      setNotice(`Created geofence "${fenceName.trim()}".`);
      await refreshAll();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyKey(null);
    }
  }

  function handleSelectSimAsset(vehicleIdStr: string) {
    setSimVehicleId(vehicleIdStr);
    const snap = snapshots.find((s) => String(s.vehicle_id) === vehicleIdStr);
    if (!snap) return;
    setSimDeviceCode(snap.gps_device_id ?? "");
    setSimOdometerKm(String(snap.odometer_km + (snap.asset_class === "heavy_equipment" ? 0 : 12)));
    setSimEngineHours(String(snap.asset_class === "heavy_equipment" ? snap.engine_hours + 20 : snap.engine_hours));
    setSimSpeedKmh(String(snap.speed_kmh || (snap.asset_class === "heavy_equipment" ? 0 : 48)));
    setSimFuelPct(String(snap.fuel_level_pct));
  }

  async function handleSimulateTelemetry() {
    if (busyKey) return;
    setBusyKey("simulate");
    setError(null);
    try {
      const trimmedCode = simDeviceCode.trim();
      const parsedVid = Number(simVehicleId) || undefined;
      const targetSnap =
        snapshots.find(
          (s) =>
            (trimmedCode &&
              s.gps_device_id?.toUpperCase() === trimmedCode.toUpperCase()) ||
            s.vehicle_id === parsedVid,
        ) ?? null;
      const lat = simBreach
        ? ACCRA_BREACH_COORDS.latitude
        : (targetSnap?.latitude ?? 5.642) + 0.0018;
      const lng = simBreach
        ? ACCRA_BREACH_COORDS.longitude
        : (targetSnap?.longitude ?? -0.158) + 0.0015;
      const res = await ingestTelemetry({
        company_id: Number(scope.companyId),
        gps_device_id: trimmedCode || undefined,
        vehicle_id: trimmedCode ? undefined : parsedVid,
        latitude: Number(lat.toFixed(5)),
        longitude: Number(lng.toFixed(5)),
        speed_kmh: Number(simSpeedKmh) || 0,
        odometer_km: simOdometerKm.trim() ? Number(simOdometerKm) : undefined,
        engine_hours: simEngineHours.trim() ? Number(simEngineHours) : undefined,
        fuel_level_pct: Number(simFuelPct) || 60,
        ecu_fault_codes: simEcuCode.trim() ? [simEcuCode.trim()] : [],
        ignition_on: true,
        provider: targetSnap?.provider ?? "SysAdmin-Simulator",
      });
      setSelectedVehId(res.snapshot.vehicle_id);
      setNotice(
        `Ingested telemetry for ${res.snapshot.registration}${res.snapshot.gps_device_id ? ` (${res.snapshot.gps_device_id})` : ""}: ${res.snapshot.odometer_km.toLocaleString()} km · ${res.snapshot.engine_hours} hrs synced, ${res.alerts_triggered.length} alert(s) triggered.`,
      );
      await refreshAll();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-section-heading">
            <Radio className="size-4 text-link" aria-hidden="true" />
            Live GPS &amp; Telematics Command Center
          </h2>
          <p className="text-xs text-muted-foreground">
            Provider-agnostic telemetry adapter (Teltonika / Traccar / CAT
            VisionLink) with live corridor geofencing, automatic engine-hour PM
            sync, fuel intelligence, and ECU diagnostic alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <StatusDotBadge tone="success">
            {snapshots.length} Tracked Assets
          </StatusDotBadge>
          <StatusDotBadge
            tone={
              alerts.some((a) => a.status === "open") ? "danger" : "neutral"
            }
          >
            {alerts.filter((a) => a.status === "open").length} Open Alerts
          </StatusDotBadge>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-success bg-success/10 px-4 py-3 text-sm text-success-foreground"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-danger bg-danger/10 px-4 py-3 text-sm text-danger-foreground"
        >
          {error}
        </div>
      ) : null}

      {/* Interactive Geospatial Corridor & Geofence Map + Selected Asset Drawer */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section
          aria-label="Live GPS Corridor and Geofence Map"
          className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">
              Greater Accra Fleet Corridor &amp; Geofence Zones
            </h3>
            <span className="font-mono text-[11px] text-muted-foreground">
              Click any asset pin to inspect live telemetry
            </span>
          </div>
          <AccraGpsMap
            snapshots={snapshots}
            geofences={geofences}
            selectedVehicleId={selectedSnap?.vehicle_id ?? null}
            onSelectVehicle={setSelectedVehId}
            ariaLabel="Greater Accra geofence map showing tracked fleet vehicles and heavy equipment"
            heightClass="h-72"
          />
        </section>

        {/* Selected Asset Live Telemetry Card */}
        <section className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <MapPin className="size-4 text-link" aria-hidden="true" />
            Selected Asset Telemetry
          </h3>
          {selectedSnap ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <PlateTag>{selectedSnap.registration}</PlateTag>
                <StatusDotBadge
                  tone={
                    selectedSnap.geofence_status === "outside"
                      ? "danger"
                      : "success"
                  }
                >
                  {selectedSnap.geofence_status === "outside"
                    ? "Outside Geofence"
                    : selectedSnap.geofence_name ?? "Tracked"}
                </StatusDotBadge>
              </div>
              <p className="font-semibold">{selectedSnap.make_model}</p>
              {selectedSnap.gps_device_id ? (
                <p className="font-mono text-[11px] text-muted-foreground">
                  GPS Tracker Code:{" "}
                  <span className="font-bold text-foreground">
                    {selectedSnap.gps_device_id}
                  </span>
                </p>
              ) : null}
              <dl className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-muted/20 p-3 font-mono text-[11px]">
                <div>
                  <dt className="text-muted-foreground">Coordinates</dt>
                  <dd className="font-bold">
                    {selectedSnap.latitude.toFixed(4)},{" "}
                    {selectedSnap.longitude.toFixed(4)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Speed / Ignition</dt>
                  <dd className="font-bold">
                    {selectedSnap.speed_kmh} km/h ·{" "}
                    {selectedSnap.ignition_on ? "ON" : "OFF"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Odometer / Hours</dt>
                  <dd className="font-bold">
                    {selectedSnap.odometer_km.toLocaleString()} km ·{" "}
                    {selectedSnap.engine_hours} hrs
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Fuel / Battery</dt>
                  <dd className="font-bold">
                    {selectedSnap.fuel_level_pct}% ·{" "}
                    {selectedSnap.battery_voltage}V
                  </dd>
                </div>
              </dl>
              {selectedSnap.ecu_fault_codes.length > 0 ? (
                <div className="rounded-lg border border-danger/40 bg-danger/10 p-2 text-danger-foreground">
                  <strong>Active ECU Faults:</strong>{" "}
                  {selectedSnap.ecu_fault_codes.join(", ")}
                </div>
              ) : null}
              <Link
                href={`/companies/${scope.companyId}/vehicles/${selectedSnap.vehicle_id}?branch=all`}
                className="inline-flex w-full items-center justify-center rounded-xl border border-border bg-muted/30 px-3 py-2 font-semibold text-link hover:bg-muted/60"
              >
                Open Digital Asset File →
              </Link>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No tracked assets.</p>
          )}
        </section>
      </div>

      {/* Active Alerts Feed + Simulator / Geofence Builder */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-label="Live Telematics Alerts"
          className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card"
        >
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <ShieldAlert className="size-4 text-danger-foreground" aria-hidden="true" />
            Geofence, Fuel Intelligence &amp; ECU Fault Alerts
          </h3>
          {alerts.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No telematics alerts recorded.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {alerts.map((al) => (
                <li
                  key={al.id}
                  className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono font-bold">
                      {al.alert_type === "fuel_loss" ? (
                        <Fuel className="size-3.5 text-warning-foreground" aria-hidden="true" />
                      ) : al.alert_type === "overspeed" ? (
                        <Gauge className="size-3.5 text-warning-foreground" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="size-3.5 text-danger-foreground" aria-hidden="true" />
                      )}
                      {al.vehicle_registration} ·{" "}
                      {al.alert_type.replaceAll("_", " ").toUpperCase()}
                    </span>
                    <StatusDotBadge
                      tone={
                        al.status === "acknowledged"
                          ? "neutral"
                          : al.severity === "critical"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {al.status === "acknowledged" ? "Acknowledged" : "Open"}
                    </StatusDotBadge>
                  </div>
                  <p className="text-muted-foreground">{al.message}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {new Date(al.triggered_at).toLocaleString()}
                      {al.incident_id ? ` · Incident #${al.incident_id}` : ""}
                    </span>
                    {canManage && al.status === "open" ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyKey !== null}
                          onClick={async () => {
                            setBusyKey(`ack-${al.id}`);
                            try {
                              await acknowledgeTelematicsAlert(al.id);
                              setNotice(`Acknowledged alert #${al.id}.`);
                              await refreshAll();
                            } finally {
                              setBusyKey(null);
                            }
                          }}
                        >
                          Acknowledge
                        </Button>
                        {!al.incident_id ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyKey !== null}
                            onClick={async () => {
                              setBusyKey(`inc-${al.id}`);
                              try {
                                const res =
                                  await createIncidentFromTelematicsAlert(al.id);
                                setNotice(
                                  `Created CMMS Incident #${res.incident_id} from Telematics Alert #${al.id}.`,
                                );
                                await refreshAll();
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                            className="gap-1"
                          >
                            <Wrench className="size-3" aria-hidden="true" />
                            Create Incident
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {canManage || isSysAdmin ? (
          <div className="space-y-4">
            {/* SysAdmin-Only Live GPS & Meter Telemetry Simulator */}
            {isSysAdmin ? (
              <section
                aria-label="SysAdmin Telemetry Simulator"
                className="dc-shadow-card space-y-3 rounded-2xl border border-link/30 bg-link/5 p-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">
                    Live GPS &amp; Meter Telemetry Simulator (SysAdmin)
                  </h3>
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
                        Start Live Auto-Tick (4s)
                      </>
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Simulate incoming GPS/VisionLink/Teltonika packets by tracker
                  device code or asset to auto-sync odometer (km), work hours
                  (SMU), geofence breaches, and ECU fault alerts.
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="sim-asset" className="text-[11px] font-semibold">
                      Target Asset
                    </label>
                    <select
                      id="sim-asset"
                      value={simVehicleId}
                      onChange={(e) => handleSelectSimAsset(e.target.value)}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {snapshots.map((s) => (
                        <option key={s.vehicle_id} value={String(s.vehicle_id)}>
                          {s.registration} · {s.make_model}
                          {s.gps_device_id ? ` (${s.gps_device_id})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="sim-device" className="text-[11px] font-semibold">
                      GPS Tracker Code / IMEI
                    </label>
                    <Input
                      id="sim-device"
                      value={simDeviceCode}
                      onChange={(e) => setSimDeviceCode(e.target.value)}
                      placeholder="e.g. CAT-VL-320D-016"
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <div className="space-y-1">
                    <label htmlFor="sim-odo" className="text-[11px] font-semibold">
                      Odometer (km)
                    </label>
                    <Input
                      id="sim-odo"
                      value={simOdometerKm}
                      onChange={(e) => setSimOdometerKm(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="sim-hrs" className="text-[11px] font-semibold">
                      Work Hours (SMU)
                    </label>
                    <Input
                      id="sim-hrs"
                      value={simEngineHours}
                      onChange={(e) => setSimEngineHours(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="sim-spd" className="text-[11px] font-semibold">
                      Speed (km/h)
                    </label>
                    <Input
                      id="sim-spd"
                      value={simSpeedKmh}
                      onChange={(e) => setSimSpeedKmh(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="sim-fuel" className="text-[11px] font-semibold">
                      Fuel (%)
                    </label>
                    <Input
                      id="sim-fuel"
                      value={simFuelPct}
                      onChange={(e) => setSimFuelPct(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="sim-ecu" className="text-[11px] font-semibold">
                      ECU Fault Code (optional)
                    </label>
                    <Input
                      id="sim-ecu"
                      value={simEcuCode}
                      onChange={(e) => setSimEcuCode(e.target.value)}
                      placeholder="Leave blank for healthy ping"
                      className="h-8 text-xs"
                    />
                  </div>
                  <label className="mt-5 flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      id="sim-breach"
                      type="checkbox"
                      checked={simBreach}
                      onChange={(e) => setSimBreach(e.target.checked)}
                      className="h-4 w-4 accent-primary"
                    />
                    <span>Simulate geofence exit breach</span>
                  </label>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyKey !== null}
                  onClick={() => void handleSimulateTelemetry()}
                >
                  {busyKey === "simulate"
                    ? "Ingesting…"
                    : "Send Telemetry Ping & Sync Meters"}
                </Button>
              </section>
            ) : null}

            {/* Quick Create Geofence */}
            {canManage ? (
              <form
                onSubmit={(e) => void handleAddGeofence(e)}
                className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card"
              >
                <h3 className="text-sm font-bold">Add Operational Geofence</h3>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div className="space-y-1 sm:col-span-2">
                    <label
                      htmlFor="geo-name"
                      className="text-[11px] font-semibold"
                    >
                      Site / Corridor Name
                    </label>
                    <Input
                      id="geo-name"
                      placeholder="e.g. Takoradi Harbour Staging Yard"
                      value={fenceName}
                      onChange={(e) => setFenceName(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="geo-radius"
                      className="text-[11px] font-semibold"
                    >
                      Radius (km)
                    </label>
                    <Input
                      id="geo-radius"
                      value={fenceRadius}
                      onChange={(e) => setFenceRadius(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  disabled={busyKey !== null || !fenceName.trim()}
                  className="gap-1.5"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Save geofence
                </Button>
              </form>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
