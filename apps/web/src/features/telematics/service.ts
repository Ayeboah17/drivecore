import { z } from "zod";
import { ApiError, read, request } from "@/lib/api/client";
import {
  geofenceSchema,
  telematicsAlertSchema,
  telematicsOverviewSchema,
  telematicsSnapshotSchema,
  type Geofence,
  type TelematicsAlert,
  type TelematicsOverview,
  type TelematicsSnapshot,
} from "@/lib/api/contracts";

export async function getTelematicsOverview(
  params: { companyId: string; branchId?: string },
  signal?: AbortSignal,
): Promise<TelematicsOverview> {
  const query = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) query.set("branch_id", params.branchId);
  const res = await read(
    `api/v1/telematics/overview?${query.toString()}`,
    z.object({ data: telematicsOverviewSchema }),
    signal,
  );
  return res.data;
}

export async function createGeofence(
  body: {
    company_id: number;
    branch_id?: number | null;
    name: string;
    center_lat: number;
    center_lng: number;
    radius_km: number;
    assigned_vehicle_ids: number[];
    alert_on_exit?: boolean;
  },
  signal?: AbortSignal,
): Promise<Geofence> {
  const payload = await request("api/v1/telematics/geofences", {
    method: "POST",
    body,
    signal,
  });
  const parsed = z.object({ data: geofenceSchema }).safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, "Unexpected geofence creation response.");
  }
  return parsed.data.data;
}

export async function ingestTelemetry(
  body: {
    company_id?: number;
    vehicle_id?: number;
    gps_device_id?: string;
    latitude: number;
    longitude: number;
    speed_kmh: number;
    odometer_km?: number;
    engine_hours?: number;
    fuel_level_pct?: number;
    battery_voltage?: number;
    ecu_fault_codes?: string[];
    ignition_on?: boolean;
    provider?: string;
  },
  signal?: AbortSignal,
): Promise<{
  snapshot: TelematicsSnapshot;
  alerts_triggered: TelematicsAlert[];
}> {
  const payload = await request("api/v1/telematics/ingest", {
    method: "POST",
    body,
    signal,
  });
  const parsed = z
    .object({
      data: z.object({
        snapshot: telematicsSnapshotSchema,
        alerts_triggered: z.array(telematicsAlertSchema),
      }),
    })
    .safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, "Unexpected telemetry ingest response.");
  }
  return parsed.data.data;
}

export async function acknowledgeTelematicsAlert(
  alertId: number,
  signal?: AbortSignal,
): Promise<TelematicsAlert> {
  const payload = await request(
    `api/v1/telematics/alerts/${alertId}/acknowledge`,
    { method: "POST", body: {}, signal },
  );
  return z.object({ data: telematicsAlertSchema }).parse(payload).data;
}

export async function createIncidentFromTelematicsAlert(
  alertId: number,
  signal?: AbortSignal,
): Promise<TelematicsAlert> {
  const payload = await request(
    `api/v1/telematics/alerts/${alertId}/create-incident`,
    { method: "POST", body: {}, signal },
  );
  return z.object({ data: telematicsAlertSchema }).parse(payload).data;
}
