"use client";

import type { Geofence, TelematicsSnapshot } from "@/lib/api/contracts";

// Greater Accra bounding box matching public/images/accra-gps-map.jpg
// (Sowutoum/Ablekuma West -> Teshie/Spintex East, Accra/La Coast South -> Accra Zoo/East Legon North)
const ACCRA_BOUNDS = {
  minLat: 5.515,
  maxLat: 5.665,
  minLng: -0.305,
  maxLng: -0.075,
};

export const ACCRA_BREACH_COORDS = {
  latitude: 5.56,
  longitude: -0.275,
};

export function projectAccraPoint(lat: number, lng: number) {
  const nx = Math.min(
    0.96,
    Math.max(
      0.04,
      (lng - ACCRA_BOUNDS.minLng) /
        (ACCRA_BOUNDS.maxLng - ACCRA_BOUNDS.minLng),
    ),
  );
  const ny = Math.min(
    0.94,
    Math.max(
      0.06,
      (lat - ACCRA_BOUNDS.minLat) /
        (ACCRA_BOUNDS.maxLat - ACCRA_BOUNDS.minLat),
    ),
  );
  return {
    x: nx * 600,
    y: (1 - ny) * 320,
  };
}

export function AccraGpsMap({
  snapshots,
  geofences,
  selectedVehicleId,
  onSelectVehicle,
  ariaLabel,
  heightClass = "h-64",
}: {
  snapshots: TelematicsSnapshot[];
  geofences: Geofence[];
  selectedVehicleId?: number | null;
  onSelectVehicle?: (vehicleId: number) => void;
  ariaLabel: string;
  heightClass?: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-slate-100 dark:bg-slate-900">
      <svg
        viewBox="0 0 600 320"
        className={`${heightClass} w-full select-none`}
        role="img"
        aria-label={ariaLabel}
      >
        {/* Greater Accra Map Background */}
        <image
          href="/images/accra-gps-map.jpg"
          x="0"
          y="0"
          width="600"
          height="320"
          preserveAspectRatio="xMidYMid slice"
        />

        {/* Subtle tint for crisp overlay contrast */}
        <rect
          x="0"
          y="0"
          width="600"
          height="320"
          fill="rgba(15, 23, 42, 0.08)"
          pointerEvents="none"
        />

        {/* Geofence zones */}
        {geofences.map((g) => {
          const pt = projectAccraPoint(g.center_lat, g.center_lng);
          const rPx = Math.min(64, Math.max(24, g.radius_km * 11));
          const labelWidth = Math.min(180, Math.max(76, g.name.length * 5.2 + 14));
          return (
            <g key={g.id} pointerEvents="none">
              <circle
                cx={pt.x}
                cy={pt.y}
                r={rPx}
                fill="rgba(37, 99, 235, 0.14)"
                stroke="#1d4ed8"
                strokeWidth="1.75"
                strokeDasharray="5 3"
              />
              <rect
                x={pt.x - labelWidth / 2}
                y={Math.max(4, pt.y - rPx - 18)}
                width={labelWidth}
                height="15"
                rx="7.5"
                fill="rgba(15, 23, 42, 0.82)"
              />
              <text
                x={pt.x}
                y={Math.max(14, pt.y - rPx - 7.5)}
                textAnchor="middle"
                fill="#e0f2fe"
                fontSize="8.5"
                fontWeight="700"
              >
                {g.name}
              </text>
            </g>
          );
        })}

        {/* Tracked asset GPS pins */}
        {snapshots.map((s) => {
          const pt = projectAccraPoint(s.latitude, s.longitude);
          const isSelected = selectedVehicleId === s.vehicle_id;
          const isBreach =
            s.geofence_status === "outside" || s.ecu_fault_codes.length > 0;
          const fill = isBreach ? "#dc2626" : "#059669";
          const tagWidth = Math.max(66, s.registration.length * 6.2 + 14);
          const placeLeft = pt.x + 12 + tagWidth > 592;
          const tagX = placeLeft ? pt.x - 12 - tagWidth : pt.x + 12;

          return (
            <g
              key={s.vehicle_id}
              onClick={() => onSelectVehicle?.(s.vehicle_id)}
              className={onSelectVehicle ? "cursor-pointer" : undefined}
            >
              {isSelected ? (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={15}
                  fill={isBreach ? "rgba(220,38,38,0.22)" : "rgba(5,150,105,0.22)"}
                  stroke={fill}
                  strokeWidth="2"
                />
              ) : null}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={7.5}
                fill={fill}
                stroke="#ffffff"
                strokeWidth="2.2"
              />
              <rect
                x={tagX}
                y={pt.y - 9}
                width={tagWidth}
                height="18"
                rx="9"
                fill="rgba(15, 23, 42, 0.9)"
                stroke={isSelected ? "#ffffff" : "rgba(255,255,255,0.35)"}
                strokeWidth={isSelected ? "1.4" : "0.9"}
              />
              <text
                x={tagX + tagWidth / 2}
                y={pt.y + 3.2}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="9.5"
                fontFamily="monospace"
                fontWeight="700"
              >
                {s.registration}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
