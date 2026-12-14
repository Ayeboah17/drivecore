import { z } from "zod";

export const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const numericId = z.union([
  id,
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform((value) => Number(value))
    .pipe(id),
]);
const nonNegInt = z.union([
  z.number().int().nonnegative(),
  z
    .string()
    .regex(/^\d+$/)
    .transform((value) => Number(value))
    .pipe(z.number().int().nonnegative()),
]);
export const userSchema = z.object({
  id,
  name: z.string(),
  email: z.string(),
  is_platform_admin: z.boolean(),
  must_change_password: z.boolean().optional(),
  two_factor_enabled: z.boolean().optional(),
  two_factor_enrollment_required: z.boolean().optional(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
  companies: z.array(
    z.object({
      id,
      name: z.string(),
      branch_id: id.nullable(),
      currency: z.string().optional(),
    }),
  ),
});
export type User = z.infer<typeof userSchema>;
export const companySchema = z.object({
  id,
  name: z.string(),
  currency: z.string(),
});
export const branchSchema = z.object({ id, company_id: id, name: z.string() });
export type Company = z.infer<typeof companySchema>;
export type Branch = z.infer<typeof branchSchema>;
const ownership = {
  id,
  company_id: id,
  branch_id: id,
  created_at: z.string(),
  updated_at: z.string(),
};
export const MAX_VEHICLE_FUNCTIONS = 20;
export const MAX_VEHICLE_FUNCTION_LENGTH = 50;

export const vehicleFunctionSlugs = [
  "gps_tracker",
  "automatic",
  "awd_4x4",
  "air_conditioning",
  "chauffeur_eligible",
  "bluetooth",
  "child_seat",
] as const;
export type VehicleFunctionSlug = (typeof vehicleFunctionSlugs)[number];
export const vehicleFunctionLabels: Record<VehicleFunctionSlug, string> = {
  gps_tracker: "GPS Tracker",
  automatic: "Automatic",
  awd_4x4: "4x4 / AWD",
  air_conditioning: "A/C",
  chauffeur_eligible: "Chauffeur Eligible",
  bluetooth: "Bluetooth",
  child_seat: "Child Seat",
};
export const defaultVehicleFunctionSuggestions = [
  "GPS Tracker",
  "Automatic",
  "4x4 / AWD",
  "A/C",
  "Chauffeur Eligible",
  "Bluetooth",
  "Child Seat",
] as const;

export function normalizeVehicleFunction(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function formatVehicleFunction(value: string): string {
  const normalized = normalizeVehicleFunction(value);
  return (
    vehicleFunctionLabels[normalized as VehicleFunctionSlug] ?? normalized
  );
}

export function canonicalVehicleFunctionKey(value: string): string {
  return formatVehicleFunction(value).toLowerCase();
}

export function mergeVehicleFunctions(
  existing: readonly string[],
  rawAdditions: string,
): { next: string[]; error?: string } {
  const parts = rawAdditions
    .split(",")
    .map((part) => normalizeVehicleFunction(part))
    .filter(Boolean);
  if (parts.length === 0) return { next: [...existing] };

  const next = [...existing];
  const seen = new Set(next.map((item) => canonicalVehicleFunctionKey(item)));
  let error: string | undefined;

  for (const part of parts) {
    if (part.length > MAX_VEHICLE_FUNCTION_LENGTH) {
      error = `Each function must be at most ${MAX_VEHICLE_FUNCTION_LENGTH} characters.`;
      continue;
    }
    const key = canonicalVehicleFunctionKey(part);
    if (seen.has(key)) {
      error = `"${formatVehicleFunction(part)}" is already added.`;
      continue;
    }
    if (next.length >= MAX_VEHICLE_FUNCTIONS) {
      error = `Maximum ${MAX_VEHICLE_FUNCTIONS} functions per vehicle.`;
      break;
    }
    seen.add(key);
    next.push(part);
  }
  return { next, error };
}

export const assignableRoleNames = [
  "board-member",
  "ceo",
  "coo",
  "general-manager",
  "commercial-manager",
  "business-accounts-manager",
  "legal-compliance",
  "internal-auditor",
  "operations-manager",
  "maintenance-manager",
  "maintenance-planner",
  "finance-manager",
  "credit-control-manager",
  "hr-admin-manager",
  "hse-officer",
  "storekeeper",
  "mechanic-technician",
  "external-dealer-engineer",
  "system-administrator",
  "driver",
] as const;
export type AssignableRoleName = (typeof assignableRoleNames)[number];

export const legacyRoleNames = [
  "company-admin",
  "operations",
  "finance",
  "viewer",
] as const;

export const managedRoleNames = [
  ...assignableRoleNames,
  ...legacyRoleNames,
] as const;
export type ManagedRoleName = (typeof managedRoleNames)[number];

export const privilegedRoleNames: readonly ManagedRoleName[] = [
  "board-member",
  "ceo",
  "coo",
  "general-manager",
  "finance-manager",
  "credit-control-manager",
  "legal-compliance",
  "internal-auditor",
  "system-administrator",
  "company-admin",
  "finance",
];

export const managedRoleLabels: Record<ManagedRoleName, string> = {
  "board-member": "Board of Directors",
  ceo: "CEO",
  coo: "COO",
  "general-manager": "General Manager",
  "commercial-manager": "Commercial Manager",
  "business-accounts-manager": "Business Accounts Manager",
  "legal-compliance": "Legal & Compliance",
  "internal-auditor": "Internal Auditor",
  "operations-manager": "Operations Manager",
  "maintenance-manager": "Maintenance Manager",
  "maintenance-planner": "Maintenance Planner",
  "finance-manager": "Finance Manager",
  "credit-control-manager": "Credit Control Manager",
  "hr-admin-manager": "HR/Admin Manager",
  "hse-officer": "HSE Officer",
  storekeeper: "Storekeeper",
  "mechanic-technician": "Mechanic / Technician",
  "external-dealer-engineer": "External Dealer Engineer",
  "system-administrator": "System Administrator",
  driver: "Driver",
  "company-admin": "Company Admin (Legacy)",
  operations: "Operations (Legacy)",
  finance: "Finance (Legacy)",
  viewer: "Viewer (Legacy)",
};

export function isPrivilegedRole(role: string): boolean {
  return privilegedRoleNames.includes(role as ManagedRoleName);
}

export function isPrivilegedUser(user: User): boolean {
  return user.is_platform_admin || user.roles.some((r) => isPrivilegedRole(r));
}

export function isSystemAdmin(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.roles.includes("system-administrator") ||
    user.roles.includes("company-admin") ||
    (user.permissions.includes("users.manage") &&
      user.permissions.includes("settings.manage"))
  );
}

export function canAssignRole(user: User, role: string): boolean {
  if (isSystemAdmin(user)) return true;
  // HR/Admin Manager can manage non-privileged roles only
  if (user.roles.includes("hr-admin-manager")) {
    return !isPrivilegedRole(role);
  }
  return false;
}

export function canResetUserTwoFactor(user: User): boolean {
  return isSystemAdmin(user);
}

export function canManageRolePermissions(user: User): boolean {
  return isSystemAdmin(user);
}

export function canDeleteUser(
  actor: User,
  target: { id: number; roles?: string[]; role?: string | null },
  companyId: string,
): boolean {
  if (actor.id === target.id) return false;
  if (!canManageUsers(actor, companyId)) return false;
  if (isSystemAdmin(actor)) return true;
  if (actor.roles.includes("hr-admin-manager")) {
    const targetRoles = target.roles?.length
      ? target.roles
      : target.role
        ? [target.role]
        : [];
    return targetRoles.every((r) => !isPrivilegedRole(r));
  }
  return false;
}

export const customerStatsRollupSchema = z.object({
  rental_count: nonNegInt,
  last_rental_at: z.string().nullable().optional().default(null),
  total_spent_minor: nonNegInt.nullable().optional().default(null),
  total_invoiced_minor: nonNegInt.nullable().optional().default(null),
  open_ar_minor: nonNegInt.nullable().optional().default(null),
  avg_rental_value_minor: nonNegInt.nullable().optional().default(null),
});
export type CustomerStatsRollup = z.infer<typeof customerStatsRollupSchema>;

export const vehicleStatsRollupSchema = z.object({
  rental_count: nonNegInt,
  utilization_pct: z.number().min(0).max(100),
  total_km_driven: nonNegInt,
  idle_days: nonNegInt.nullable().optional().default(null),
  revenue_minor: z.number().int().nullable().optional().default(null),
  expense_minor: z.number().int().nullable().optional().default(null),
  net_roi_minor: z.number().int().nullable().optional().default(null),
});
export type VehicleStatsRollup = z.infer<typeof vehicleStatsRollupSchema>;

export const assetClasses = ["vehicle", "heavy_equipment"] as const;
export type AssetClass = (typeof assetClasses)[number];
export const assetClassLabels: Record<AssetClass, string> = {
  vehicle: "Road Vehicle",
  heavy_equipment: "Heavy Equipment",
};

export const primaryMeterTypes = ["km", "hours", "both"] as const;
export type PrimaryMeterType = (typeof primaryMeterTypes)[number];
export const primaryMeterLabels: Record<PrimaryMeterType, string> = {
  km: "Odometer (km)",
  hours: "Operating Hours (hrs)",
  both: "Dual (km + Operating Hours)",
};

export const maintenanceResponsibilities = [
  "internal_workshop",
  "external_dealer",
] as const;
export type MaintenanceResponsibility =
  (typeof maintenanceResponsibilities)[number];
export const maintenanceResponsibilityLabels: Record<
  MaintenanceResponsibility,
  string
> = {
  internal_workshop: "Internal Workshop",
  external_dealer: "External Dealer (OEM Warranty)",
};

export const roadVehicleCategories = [
  "sedan",
  "suv",
  "pickup_4x4",
  "van_minibus",
  "hatchback",
  "luxury",
  "commercial",
  "other",
] as const;

export const heavyEquipmentCategories = [
  "excavator",
  "bulldozer",
  "wheel_loader",
  "grader",
  "compactor",
  "tipper",
  "forklift",
  "generator",
] as const;

export const vehicleCategories = [
  ...roadVehicleCategories,
  ...heavyEquipmentCategories,
] as const;
export type VehicleCategory = (typeof vehicleCategories)[number];
export const vehicleCategoryLabels: Record<VehicleCategory, string> = {
  sedan: "Sedan",
  suv: "SUV",
  pickup_4x4: "Pickup / 4x4",
  van_minibus: "Van / Minibus",
  hatchback: "Hatchback",
  luxury: "Executive / Luxury",
  commercial: "Commercial",
  other: "Other",
  excavator: "Excavator",
  bulldozer: "Bulldozer",
  wheel_loader: "Wheel Loader",
  grader: "Motor Grader",
  compactor: "Compactor / Roller",
  tipper: "Tipper Truck",
  forklift: "Forklift",
  generator: "Power Generator",
};

export function isHeavyEquipmentCategory(
  category?: string | null,
): boolean {
  return Boolean(
    category &&
      (heavyEquipmentCategories as readonly string[]).includes(category),
  );
}

export function getVehicleWarrantyState(
  vehicle: {
    maintenance_responsibility?: string | null;
    warranty_ends_at?: string | null;
  },
  todayIso?: string,
): "active_dealer_warranty" | "expired_dealer_warranty" | "internal" {
  if (vehicle.maintenance_responsibility !== "external_dealer") {
    return "internal";
  }
  const today = (todayIso ?? new Date().toISOString()).slice(0, 10);
  if (vehicle.warranty_ends_at && vehicle.warranty_ends_at.slice(0, 10) < today) {
    return "expired_dealer_warranty";
  }
  return "active_dealer_warranty";
}

export const vehicleFuelTypes = [
  "petrol",
  "diesel",
  "hybrid",
  "electric",
  "lpg",
] as const;
export type VehicleFuelType = (typeof vehicleFuelTypes)[number];
export const vehicleFuelTypeLabels: Record<VehicleFuelType, string> = {
  petrol: "Petrol",
  diesel: "Diesel",
  hybrid: "Hybrid",
  electric: "Electric",
  lpg: "LPG",
};

export const vehicleTransmissions = ["automatic", "manual", "cvt"] as const;
export type VehicleTransmission = (typeof vehicleTransmissions)[number];
export const vehicleTransmissionLabels: Record<VehicleTransmission, string> = {
  automatic: "Automatic",
  manual: "Manual",
  cvt: "CVT",
};

export const vehicleFinancingTypes = [
  "cash_purchase",
  "loan",
  "finance_lease",
  "operating_lease",
] as const;
export type VehicleFinancingType = (typeof vehicleFinancingTypes)[number];
export const vehicleFinancingLabels: Record<VehicleFinancingType, string> = {
  cash_purchase: "Cash purchase",
  loan: "Bank loan",
  finance_lease: "Finance lease",
  operating_lease: "Operating lease",
};

export const kycStatuses = [
  "pending_kyc",
  "under_review",
  "cleared",
  "rejected",
] as const;
export type KycStatus = (typeof kycStatuses)[number];

export const kycStatusLabels: Record<KycStatus, string> = {
  pending_kyc: "Pending KYC",
  under_review: "Under Review",
  cleared: "Cleared for Reservation",
  rejected: "KYC Rejected",
};

export const kycChecklistSchema = z.object({
  national_id_verified: z.boolean().optional().default(false),
  driver_licence_verified: z.boolean().optional().default(false),
  incorporation_cert_verified: z.boolean().optional().default(false),
  tin_verified: z.boolean().optional().default(false),
  bank_reference_verified: z.boolean().optional().default(false),
  credit_registry_checked: z.boolean().optional().default(false),
  guarantor_executed: z.boolean().optional().default(false),
});
export type KycChecklist = z.infer<typeof kycChecklistSchema>;

export const vehicleOperationalReadinessValues = [
  "available",
  "reserved",
  "on_rental",
  "maintenance",
  "expired_compliance",
] as const;
export type VehicleOperationalReadiness =
  (typeof vehicleOperationalReadinessValues)[number];

export const customerSchema = z.object({
  ...ownership,
  name: z.string(),
  type: z.enum(["individual", "corporate"]),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  id_number: z.string().nullable().optional(),
  driver_licence_number: z.string().nullable().optional(),
  driver_licence_expires_at: z.string().nullable().optional(),
  company_registration: z.string().nullable().optional(),
  tin: z.string().nullable().optional(),
  contact_person_name: z.string().nullable().optional(),
  contact_person_phone: z.string().nullable().optional(),
  billing_address: z.string().nullable().optional(),
  credit_limit_minor: nonNegInt.nullable().optional(),
  payment_terms_days: nonNegInt.nullable().optional(),
  is_on_credit_hold: z.boolean().optional(),
  credit_hold_reason: z.string().nullable().optional(),
  kyc_status: z.enum(kycStatuses).optional(),
  kyc_checklist: kycChecklistSchema.optional(),
  required_kyc_checks: z.array(z.string()).optional(),
  guarantor_name: z.string().nullable().optional(),
  guarantor_phone: z.string().nullable().optional(),
  guarantor_id_number: z.string().nullable().optional(),
  kyc_cleared_by_name: z.string().nullable().optional(),
  kyc_cleared_at: z.string().nullable().optional(),
  kyc_notes: z.string().nullable().optional(),
  stats: customerStatsRollupSchema.optional(),
});
export const gpsProviders = [
  "none",
  "teltonika",
  "traccar",
  "cat_visionlink",
  "komatsu_komtrax",
  "generic_webhook",
] as const;
export type GpsProvider = (typeof gpsProviders)[number];
export const gpsProviderLabels: Record<GpsProvider, string> = {
  none: "None / Manual Meters",
  teltonika: "Teltonika Telematics",
  traccar: "Traccar GPS",
  cat_visionlink: "CAT VisionLink",
  komatsu_komtrax: "Komatsu KOMTRAX",
  generic_webhook: "Generic GPS Webhook",
};

export const vehicleSchema = z.object({
  ...ownership,
  registration: z.string(),
  vin: z.string().nullable().optional(),
  make: z.string(),
  model: z.string(),
  year: z.number().int().nullable(),
  category: z.enum(vehicleCategories).nullable().optional(),
  fuel_type: z.enum(vehicleFuelTypes).nullable().optional(),
  transmission: z.enum(vehicleTransmissions).nullable().optional(),
  current_location: z.string().nullable().optional(),
  odometer: z.number().int().nonnegative(),
  odometer_unit: z.literal("km").optional().default("km"),
  daily_rate_minor: z.number().int().nonnegative().optional().default(0),
  functions: z
    .array(z.string().trim().min(1).max(MAX_VEHICLE_FUNCTION_LENGTH))
    .max(MAX_VEHICLE_FUNCTIONS)
    .optional()
    .default([]),
  status: z.enum([
    "available",
    "reserved",
    "rented",
    "maintenance",
    "damaged",
    "accident",
    "awaiting_inspection",
    "awaiting_repair",
    "sold",
    "decommissioned",
  ]),
  operational_readiness: z
    .enum(vehicleOperationalReadinessValues)
    .optional(),
  has_expired_compliance: z.boolean().optional(),
  next_reservation_starts_at: z.string().nullable().optional().default(null),
  next_reservation_ends_at: z.string().nullable().optional().default(null),
  acquisition_date: z.string().nullable().optional(),
  acquisition_cost_minor: nonNegInt.nullable().optional(),
  financing_type: z.enum(vehicleFinancingTypes).nullable().optional(),
  financing_provider: z.string().nullable().optional(),
  financing_monthly_minor: nonNegInt.nullable().optional(),
  financing_end_date: z.string().nullable().optional(),
  current_book_value_minor: nonNegInt.nullable().optional(),
  residual_value_minor: nonNegInt.nullable().optional(),
  insurance_policy_number: z.string().nullable().optional(),
  insurance_provider: z.string().nullable().optional(),
  insurance_expires_at: z.string().nullable().optional(),
  roadworthy_expires_at: z.string().nullable().optional(),
  licence_expires_at: z.string().nullable().optional(),
  asset_class: z.enum(assetClasses).optional(),
  primary_meter: z.enum(primaryMeterTypes).optional(),
  engine_hours: z
    .union([
      z.number().nonnegative(),
      z
        .string()
        .regex(/^\d+(?:\.\d+)?$/)
        .transform((v) => Number(v))
        .pipe(z.number().nonnegative()),
    ])
    .optional(),
  motor_serial_number: z.string().nullable().optional(),
  hydraulic_system_spec: z.string().nullable().optional(),
  electrical_system_voltage: z.string().nullable().optional(),
  maintenance_responsibility: z.enum(maintenanceResponsibilities).optional(),
  dealer_name: z.string().nullable().optional(),
  dealer_contact: z.string().nullable().optional(),
  warranty_starts_at: z.string().nullable().optional(),
  warranty_ends_at: z.string().nullable().optional(),
  ownership_type: z
    .enum(["company_owned", "third_party"])
    .optional()
    .default("company_owned"),
  owner_partner_name: z.string().nullable().optional().default(null),
  replacement_value_minor: nonNegInt.nullable().optional().default(null),
  asset_tag_code: z.string().nullable().optional().default(null),
  gps_device_id: z.string().nullable().optional().default(null),
  gps_provider: z.enum(gpsProviders).optional().default("none"),
  auto_sync_meters: z.boolean().optional().default(true),
  last_telemetry_sync_at: z.string().nullable().optional().default(null),
  stats: vehicleStatsRollupSchema.optional(),
});
export const documentEntityTypes = [
  "vehicle",
  "customer",
  "reservation",
  "rental",
  "quotation",
  "invoice",
  "work_order",
  "purchase_order",
] as const;
export type DocumentEntityType = (typeof documentEntityTypes)[number];
export const documentEntityLabels: Record<DocumentEntityType, string> = {
  vehicle: "Vehicle",
  customer: "Customer",
  reservation: "Reservation",
  rental: "Rental",
  quotation: "Quotation",
  invoice: "Invoice",
  work_order: "Work order",
  purchase_order: "Purchase order",
};

const nonNegNumber = z.union([
  z.number().nonnegative(),
  z
    .string()
    .regex(/^\d+(?:\.\d+)?$/)
    .transform((v) => Number(v))
    .pipe(z.number().nonnegative()),
]);

export const distanceUnits = ["km", "mi"] as const;
export type DistanceUnit = (typeof distanceUnits)[number];
export const volumeUnits = ["l", "gal_us"] as const;
export type VolumeUnit = (typeof volumeUnits)[number];
export const fuelEfficiencyUnits = [
  "l_per_100km",
  "km_per_l",
  "mpg_us",
  "mpg_uk",
] as const;
export type FuelEfficiencyUnit = (typeof fuelEfficiencyUnits)[number];
export const weightUnits = ["kg", "lb"] as const;
export type WeightUnit = (typeof weightUnits)[number];

export const discountApprovalBandSchema = z.object({
  up_to_pct: nonNegNumber.pipe(z.number().max(100)),
  approver_role: z.string().nullable(),
});
export type DiscountApprovalBand = z.infer<typeof discountApprovalBandSchema>;

export const returnSettlementDefaultsSchema = z.object({
  daily_km_limit: nonNegInt.nullable().optional(),
  daily_hours_limit: nonNegNumber.nullable().optional(),
  excess_km_rate_minor: nonNegInt.nullable().optional(),
  excess_hours_rate_minor: nonNegInt.nullable().optional(),
  fuel_shortage_pct_rate_minor: nonNegInt.nullable().optional(),
  late_return_hourly_minor: nonNegInt.nullable().optional(),
});
export type ReturnSettlementDefaults = z.infer<
  typeof returnSettlementDefaultsSchema
>;

export const operationalTargetDefinitionSchema = z.object({
  label: z.string(),
  unit: z.string(),
  min: z.number(),
  max: z.number(),
  integer: z.boolean().optional(),
});
export type OperationalTargetDefinition = z.infer<
  typeof operationalTargetDefinitionSchema
>;

export const companySettingsSchema = z.object({
  company_id: numericId,
  currency: z.string(),
  vat_rate_pct: nonNegNumber.pipe(z.number().max(100)),
  discount_approval_threshold_pct: nonNegNumber.pipe(z.number().max(100)),
  discount_approval_bands: z
    .array(discountApprovalBandSchema)
    .optional()
    .default([]),
  return_settlement_defaults: returnSettlementDefaultsSchema
    .optional()
    .default({}),
  operational_targets: z
    .record(z.string(), z.number().nullable())
    .optional()
    .default({}),
  operational_target_definitions: z
    .record(z.string(), operationalTargetDefinitionSchema)
    .optional()
    .default({}),
  require_inspection_photos: z.boolean().optional().default(false),
  distance_unit: z.enum(distanceUnits).optional().default("km"),
  volume_unit: z.enum(volumeUnits).optional().default("l"),
  fuel_efficiency_unit: z
    .enum(fuelEfficiencyUnits)
    .optional()
    .default("l_per_100km"),
  weight_unit: z.enum(weightUnits).optional().default("kg"),
  require_2fa_for_privileged: z.boolean().optional().default(false),
});

export const quotationVehicleSchema = z.object({
  vehicle_id: numericId,
  registration: z.string(),
  make: z.string(),
  model: z.string(),
  daily_rate_minor: nonNegInt,
  line_subtotal_minor: nonNegInt,
  reservation_id: numericId.nullable().optional().default(null),
});

export const quotationSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  customer_id: numericId,
  created_by: numericId.nullable().optional().default(null),
  customer_name: z.string().nullable().optional().default(null),
  starts_at: z.string(),
  ends_at: z.string(),
  rental_days: numericId,
  status: z.enum([
    "draft",
    "pending_approval",
    "approved",
    "rejected",
    "cancelled",
    "converted",
  ]),
  discount_pct: nonNegNumber.pipe(z.number().max(100)),
  discount_status: z.enum(["not_required", "pending", "approved", "rejected"]),
  discount_decided_by: numericId.nullable().optional().default(null),
  discount_decided_by_name: z.string().nullable().optional().default(null),
  discount_decided_at: z.string().nullable().optional().default(null),
  customer_accepted_at: z.string().nullable().optional().default(null),
  customer_acceptance_ref: z.string().nullable().optional().default(null),
  discount_decision_notes: z.string().nullable().optional().default(null),
  has_custom_terms: z.boolean().optional().default(false),
  custom_terms_notes: z.string().nullable().optional().default(null),
  required_approver_chain: z.array(z.string()).optional(),
  current_approver_role: z.string().nullable().optional().default(null),
  subtotal_minor: nonNegInt,
  discount_minor: nonNegInt,
  vat_rate_pct: nonNegNumber.pipe(z.number().max(100)),
  vat_minor: nonNegInt,
  total_minor: nonNegInt,
  notes: z.string().nullable().optional().default(null),
  converted_at: z.string().nullable().optional().default(null),
  created_at: z.string(),
  updated_at: z.string(),
  vehicles: z.array(quotationVehicleSchema).optional().default([]),
  reservation_ids: z.array(numericId).optional().default([]),
});

export function resolveQuotationApprovalChain(
  discountPct: number,
  hasCustomTerms = false,
): AssignableRoleName[] {
  if (hasCustomTerms || discountPct > 15) {
    return ["legal-compliance", "general-manager"];
  }
  if (discountPct > 5) {
    return ["general-manager"];
  }
  if (discountPct > 0) {
    return ["commercial-manager"];
  }
  return [];
}

export function hasVehicleExpiredCompliance(
  vehicle: {
    has_expired_compliance?: boolean;
    insurance_expires_at?: string | null;
    roadworthy_expires_at?: string | null;
    licence_expires_at?: string | null;
  },
  todayIso?: string,
): boolean {
  if (vehicle.has_expired_compliance === true) return true;
  const today = (todayIso ?? new Date().toISOString()).slice(0, 10);
  return [
    vehicle.insurance_expires_at,
    vehicle.roadworthy_expires_at,
    vehicle.licence_expires_at,
  ].some((d) => Boolean(d && d.slice(0, 10) < today));
}

export function resolveVehicleReadiness(
  vehicle: {
    status: string;
    operational_readiness?: VehicleOperationalReadiness;
    has_expired_compliance?: boolean;
    insurance_expires_at?: string | null;
    roadworthy_expires_at?: string | null;
    licence_expires_at?: string | null;
    next_reservation_starts_at?: string | null;
  },
  todayIso?: string,
): VehicleOperationalReadiness {
  if (vehicle.operational_readiness) return vehicle.operational_readiness;
  if (vehicle.status === "rented") return "on_rental";
  if (
    [
      "maintenance",
      "damaged",
      "accident",
      "awaiting_inspection",
      "awaiting_repair",
    ].includes(vehicle.status)
  ) {
    return "maintenance";
  }
  if (hasVehicleExpiredCompliance(vehicle, todayIso)) {
    return "expired_compliance";
  }
  if (vehicle.status === "reserved") return "reserved";
  if (vehicle.next_reservation_starts_at) {
    const diffMs =
      new Date(vehicle.next_reservation_starts_at).getTime() - Date.now();
    if (!Number.isNaN(diffMs) && diffMs <= 24 * 3_600_000) {
      return "reserved";
    }
  }
  return "available";
}

export const reservationSchema = z.object({
  ...ownership,
  customer_id: id,
  vehicle_id: id,
  created_by: id,
  starts_at: z.string(),
  ends_at: z.string(),
  status: z.enum(["pending_payment", "confirmed", "cancelled", "completed"]),
  customer_name: z.string().nullable().optional(),
  vehicle_registration: z.string().nullable().optional(),
  vehicle_label: z.string().nullable().optional(),
  has_rental: z.boolean().optional(),
  rental_id: id.nullable().optional(),
  payment_gate_reason: z.string().nullable().optional().default(null),
});

export const contractSignaturesSchema = z.object({
  customer_name: z.string(),
  customer_signature_data_url: z.string(),
  customer_signed_at: z.string(),
  guarantor_name: z.string(),
  guarantor_signature_data_url: z.string(),
  guarantor_signed_at: z.string(),
  terms_version: z.string().optional().default("SOP-360-v2"),
});
export type ContractSignatures = z.infer<typeof contractSignaturesSchema>;

export const rentalSchema = z.object({
  ...ownership,
  reservation_id: id,
  vehicle_id: id,
  driver_user_id: id.nullable().optional().default(null),
  status: z.enum(["draft", "active", "returned"]),
  handed_over_at: z.string().nullable(),
  returned_at: z.string().nullable(),
  handover_odometer: z.number().int().nonnegative().nullable(),
  return_odometer: z.number().int().nonnegative().nullable(),
  handover_engine_hours: nonNegNumber.nullable().optional().default(null),
  return_engine_hours: nonNegNumber.nullable().optional().default(null),
  handover_notes: z.string().nullable(),
  return_notes: z.string().nullable(),
  odometer_unit: z.literal("km").optional().default("km"),
  customer_id: id.nullable().optional(),
  customer_name: z.string().nullable().optional(),
  vehicle_registration: z.string().nullable().optional(),
  vehicle_label: z.string().nullable().optional(),
  driver_name: z.string().nullable().optional(),
  starts_at: z.string().nullable().optional(),
  ends_at: z.string().nullable().optional(),
  invoice_id: numericId.nullable().optional().default(null),
  security_deposit_minor: nonNegInt.optional().default(0),
  deposit_status: z
    .enum([
      "none",
      "held",
      "refunded",
      "partially_refunded",
      "retained",
      "forfeited",
    ])
    .optional()
    .default("none"),
  contract_signatures: contractSignaturesSchema.nullable().optional().default(null),
  driver_compliance_status: z
    .enum(["cleared", "expired", "missing", "not_applicable"])
    .optional(),
  driver_compliance_issues: z.array(z.string()).optional(),
});

export const paymentMethods = [
  "cash",
  "card",
  "bank_transfer",
  "mobile_money",
] as const;
export type PaymentMethod = (typeof paymentMethods)[number];

export const expenseCategories = [
  "maintenance",
  "fuel",
  "insurance",
  "tolls_parking",
  "general",
] as const;
export type ExpenseCategory = (typeof expenseCategories)[number];

export const arAgeingBuckets = [
  "current",
  "d1_30",
  "d31_60",
  "d61_90",
  "d90_plus",
] as const;
export type ArAgeingBucketKey = (typeof arAgeingBuckets)[number];

export const invoiceLineSchema = z.object({
  id: numericId.optional(),
  description: z.string(),
  quantity: numericId,
  unit_price_minor: nonNegInt,
  line_total_minor: nonNegInt,
});

export const paymentRecordSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  invoice_id: numericId,
  invoice_number: z.string().nullable().optional().default(null),
  customer_name: z.string().nullable().optional().default(null),
  recorded_by: numericId,
  amount_minor: numericId,
  method: z.enum(paymentMethods),
  reference: z.string(),
  paid_at: z.string(),
  created_at: z.string(),
});

export const refundRecordSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  invoice_id: numericId,
  invoice_number: z.string().nullable().optional().default(null),
  customer_name: z.string().nullable().optional().default(null),
  recorded_by: numericId,
  amount_minor: numericId,
  reason: z.string(),
  refunded_at: z.string(),
  created_at: z.string(),
});

export const invoiceSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  customer_id: numericId.nullable().optional().default(null),
  customer_name: z.string().nullable().optional().default(null),
  custom_customer_name: z.string().nullable().optional().default(null),
  custom_customer_email: z.string().nullable().optional().default(null),
  custom_customer_phone: z.string().nullable().optional().default(null),
  rental_id: numericId.nullable().optional().default(null),
  created_by: numericId,
  invoice_number: z.string(),
  status: z.enum(["draft", "issued", "void"]),
  due_at: z.string(),
  issued_at: z.string().nullable().optional().default(null),
  voided_at: z.string().nullable().optional().default(null),
  discount_pct: nonNegNumber.pipe(z.number().max(100)),
  subtotal_minor: nonNegInt,
  discount_minor: nonNegInt,
  vat_rate_pct: nonNegNumber.pipe(z.number().max(100)),
  vat_minor: nonNegInt,
  total_minor: nonNegInt,
  paid_minor: nonNegInt.optional().default(0),
  refunded_minor: nonNegInt.optional().default(0),
  net_paid_minor: z.coerce.number().int().optional().default(0),
  outstanding_minor: nonNegInt.optional().default(0),
  is_overdue: z.boolean().optional().default(false),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string(),
  updated_at: z.string(),
  lines: z.array(invoiceLineSchema).optional().default([]),
  payments: z.array(paymentRecordSchema).optional().default([]),
  refunds: z.array(refundRecordSchema).optional().default([]),
});

export const expenseRecordSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId.nullable().optional().default(null),
  vehicle_registration: z.string().nullable().optional().default(null),
  recorded_by: numericId,
  category: z.enum(expenseCategories),
  description: z.string(),
  amount_minor: numericId,
  incurred_at: z.string(),
  created_at: z.string(),
});

export const arAgeingBucketSchema = z.object({
  key: z.enum(arAgeingBuckets),
  label: z.string(),
  count: nonNegInt,
  amount_minor: nonNegInt,
});

export const arExposureSchema = z.object({
  customer_id: numericId.nullable().optional().default(null),
  customer_name: z.string(),
  customer_type: z
    .enum(["individual", "corporate", "custom"])
    .optional()
    .default("individual"),
  outstanding_minor: nonNegInt,
  overdue_count: nonNegInt,
});

export const arAgeingSummarySchema = z.object({
  buckets: z.array(arAgeingBucketSchema),
  total_outstanding_minor: nonNegInt,
  exposures: z.array(arExposureSchema).optional().default([]),
});

export const glAccountSchema = z.object({
  id: numericId,
  code: z.string(),
  name: z.string(),
  type: z.enum(["asset", "liability", "equity", "revenue", "expense"]),
  is_system: z.boolean().optional().default(true),
  debit_minor: nonNegInt.optional().default(0),
  credit_minor: nonNegInt.optional().default(0),
  balance_minor: z.coerce.number().int().optional().default(0),
});

export const glTrialBalanceSchema = z.object({
  accounts: z.array(glAccountSchema),
  total_debits_minor: nonNegInt,
  total_credits_minor: nonNegInt,
  is_balanced: z.boolean(),
});

export const journalLineSchema = z.object({
  id: numericId.optional(),
  account_code: z.string(),
  account_name: z.string(),
  debit_minor: nonNegInt,
  credit_minor: nonNegInt,
});

export const journalEntrySchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  created_by: numericId,
  source_type: z.enum([
    "invoice",
    "payment",
    "refund",
    "expense",
    "work_order",
    "purchase_order",
    "stock_adjustment",
  ]),
  source_id: numericId,
  reference: z.string(),
  memo: z.string(),
  posted_at: z.string(),
  lines: z.array(journalLineSchema),
});

export const partConditions = [
  "brand_new_oem",
  "approved_equivalent",
  "used",
  "refurbished",
] as const;
export type PartCondition = (typeof partConditions)[number];
export const partConditionLabels: Record<PartCondition, string> = {
  brand_new_oem: "Brand-New OEM",
  approved_equivalent: "Approved Equivalent",
  used: "Used (Prohibited)",
  refurbished: "Refurbished (Prohibited)",
};

export const partSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  sku: z.string(),
  name: z.string(),
  oem_part_number: z.string().nullable().optional().default(null),
  part_condition: z.enum(partConditions).optional().default("brand_new_oem"),
  unit_cost_minor: nonNegInt,
  min_stock: nonNegInt,
  on_hand: z.coerce.number().int().optional().default(0),
  is_low_stock: z.boolean().optional().default(false),
  created_at: z.string(),
  updated_at: z.string(),
});

export const stockMovementSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  part_id: numericId,
  part_sku: z.string().nullable().optional().default(null),
  part_name: z.string().nullable().optional().default(null),
  recorded_by: numericId,
  quantity: z.coerce.number().int(),
  unit_cost_minor: nonNegInt,
  reason: z.string(),
  work_order_id: numericId.nullable().optional().default(null),
  purchase_order_id: numericId.nullable().optional().default(null),
  created_at: z.string(),
});

export const slaTiers = [
  "tier_1_critical",
  "tier_2_major",
  "tier_3_moderate",
  "tier_4_minor",
] as const;
export type SlaTier = (typeof slaTiers)[number];

export const slaTierSpecs: Record<
  SlaTier,
  {
    label: string;
    shortLabel: string;
    triageMinutes: number;
    diagnosticHours: number;
    partsHours: number | null;
    partsLabel: string;
    mttrHours: number;
    requiresRca: boolean;
  }
> = {
  tier_1_critical: {
    label: "Tier 1 — Critical (Safety / Complete Immobilisation)",
    shortLabel: "Tier 1 Critical",
    triageMinutes: 30,
    diagnosticHours: 2,
    partsHours: 4,
    partsLabel: "4h",
    mttrHours: 8,
    requiresRca: true,
  },
  tier_2_major: {
    label: "Tier 2 — Major (Primary System Degraded)",
    shortLabel: "Tier 2 Major",
    triageMinutes: 60,
    diagnosticHours: 3,
    partsHours: 6,
    partsLabel: "6h",
    mttrHours: 12,
    requiresRca: false,
  },
  tier_3_moderate: {
    label: "Tier 3 — Moderate (Operational with Restrictions)",
    shortLabel: "Tier 3 Moderate",
    triageMinutes: 120,
    diagnosticHours: 4,
    partsHours: 12,
    partsLabel: "12h",
    mttrHours: 24,
    requiresRca: false,
  },
  tier_4_minor: {
    label: "Tier 4 — Minor (Non-Critical / Next PM)",
    shortLabel: "Tier 4 Minor",
    triageMinutes: 240,
    diagnosticHours: 8,
    partsHours: null,
    partsLabel: "Next PM",
    mttrHours: 48,
    requiresRca: false,
  },
};

export const rtsCertificateSchema = z.object({
  hydraulic_pressure_test_passed: z.boolean().default(false),
  electrical_load_test_passed: z.boolean().default(false),
  safety_validation_passed: z.boolean().default(false),
  planner_signed_by: z.string().nullable().optional().default(null),
  manager_signed_by: z.string().nullable().optional().default(null),
  signed_at: z.string().nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
});
export type RtsCertificate = z.infer<typeof rtsCertificateSchema>;

export const workOrderSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId,
  vehicle_registration: z.string().nullable().optional().default(null),
  vehicle_label: z.string().nullable().optional().default(null),
  created_by: numericId,
  title: z.string(),
  status: z.enum(["open", "in_progress", "completed", "cancelled"]),
  due_at: z.string(),
  started_at: z.string().nullable().optional().default(null),
  completed_at: z.string().nullable().optional().default(null),
  labour_cost_minor: nonNegInt,
  parts_cost_minor: nonNegInt,
  total_cost_minor: nonNegInt.optional().default(0),
  notes: z.string().nullable().optional().default(null),
  completion_notes: z.string().nullable().optional().default(null),
  expense_id: numericId.nullable().optional().default(null),
  maintenance_route: z
    .enum(maintenanceResponsibilities)
    .optional()
    .default("internal_workshop"),
  dealer_name: z.string().nullable().optional().default(null),
  warranty_override_reason: z.string().nullable().optional().default(null),
  warranty_override_by: z.string().nullable().optional().default(null),
  requires_ratification: z.boolean().optional().default(false),
  sla_tier: z.enum(slaTiers).nullable().optional().default(null),
  loto_verified: z.boolean().optional().default(false),
  loto_tag_number: z.string().nullable().optional().default(null),
  loto_verified_by: z.string().nullable().optional().default(null),
  loto_verified_at: z.string().nullable().optional().default(null),
  rts_certificate: rtsCertificateSchema.nullable().optional().default(null),
  schedule_id: numericId.nullable().optional().default(null),
  incident_id: numericId.nullable().optional().default(null),
  created_at: z.string(),
  updated_at: z.string(),
  items: z
    .array(
      z.object({
        id: numericId,
        part_id: numericId.optional(),
        sku: z.string().nullable().optional().default(null),
        name: z.string(),
        quantity: nonNegNumber,
        unit_cost_minor: nonNegInt,
        line_total_minor: nonNegInt,
      }),
    )
    .optional()
    .default([]),
  movements: z.array(stockMovementSchema).optional().default([]),
});

export const supplierSchema = z.object({
  id: numericId,
  company_id: numericId,
  name: z.string(),
  email: z.string().nullable().optional().default(null),
  phone: z.string().nullable().optional().default(null),
  is_active: z.boolean().default(true),
  po_count: nonNegInt.optional(),
  total_spend_minor: nonNegInt.nullable().optional(),
  open_ap_minor: nonNegInt.nullable().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const purchaseOrderLineSchema = z.object({
  id: numericId.optional(),
  part_id: numericId,
  part_sku: z.string().nullable().optional().default(null),
  part_name: z.string().nullable().optional().default(null),
  quantity: numericId,
  unit_cost_minor: nonNegInt,
  line_total_minor: nonNegInt,
});

export const purchaseOrderSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  supplier_id: numericId,
  supplier_name: z.string().nullable().optional().default(null),
  created_by: numericId,
  approved_by: numericId.nullable().optional().default(null),
  approved_by_name: z.string().nullable().optional().default(null),
  po_number: z.string(),
  status: z.enum(["draft", "submitted", "approved", "received", "cancelled"]),
  total_minor: nonNegInt,
  notes: z.string().nullable().optional().default(null),
  submitted_at: z.string().nullable().optional().default(null),
  approved_at: z.string().nullable().optional().default(null),
  received_at: z.string().nullable().optional().default(null),
  created_at: z.string(),
  updated_at: z.string(),
  lines: z.array(purchaseOrderLineSchema).optional().default([]),
});

export const vehicleSummarySchema = z.object({
  vehicle_id: numericId,
  work_order_count: nonNegInt,
  open_work_order_count: nonNegInt,
  total_downtime_hours: nonNegNumber,
  cumulative_revenue_minor: z.coerce.number().int().nullable().optional().default(null),
  maintenance_cost_minor: z.coerce.number().int().nullable().optional().default(null),
  other_expenses_minor: z.coerce.number().int().nullable().optional().default(null),
  net_roi_minor: z.coerce.number().int().nullable().optional().default(null),
  recent_work_orders: z.array(workOrderSchema).optional().default([]),
});

export const messageChannels = [
  "dispatch",
  "drivers",
  "customers",
  "support",
] as const;
export type MessageChannel = (typeof messageChannels)[number];

export const liveMessageSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  sender_user_id: numericId,
  sender_name: z.string(),
  channel: z.enum(messageChannels),
  body: z.string(),
  related_entity_type: z.string().nullable().optional().default(null),
  related_entity_id: numericId.nullable().optional().default(null),
  is_read: z.boolean().optional().default(false),
  created_at: z.string(),
});

export const liveNotificationSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  severity: z.enum(["info", "warning", "danger", "success"]).default("info"),
  title: z.string(),
  body: z.string(),
  href: z.string().nullable().optional().default(null),
  read_at: z.string().nullable().optional().default(null),
  created_at: z.string(),
});

export const dashboardSummarySchema = z.object({
  fleet: z.object({
    total: nonNegInt,
    available: nonNegInt,
    reserved: nonNegInt.optional().default(0),
    rented: nonNegInt,
    on_rental: nonNegInt.optional(),
    maintenance: nonNegInt,
    damaged: nonNegInt,
    expired_compliance: nonNegInt.optional().default(0),
    utilization_pct: nonNegNumber,
    physical_availability_pct: nonNegNumber.optional(),
  }),
  pipeline: z.object({
    quotations: nonNegInt,
    reservations: nonNegInt,
    active_rentals: nonNegInt,
    issued_invoices: nonNegInt,
  }),
  approvals: z.object({
    pending_discount_quotes: nonNegInt,
    pending_purchase_orders: nonNegInt,
    low_stock_parts: nonNegInt,
    overdue_invoices: nonNegInt,
  }),
  credit: z
    .object({
      total_receivables_minor: nonNegInt,
      overdue_90_plus_minor: nonNegInt,
      customers_on_hold: nonNegInt,
    })
    .nullable()
    .optional(),
  compliance: z
    .object({
      expired: nonNegInt,
      expiring_30d: nonNegInt,
    })
    .nullable()
    .optional(),
  operations_alerts: z
    .object({
      overdue_returns: nonNegInt,
      awaiting_inspection: nonNegInt,
      accident_or_repair: nonNegInt,
      pending_approvals: nonNegInt,
    })
    .nullable()
    .optional(),
  vehicle_profitability: z
    .array(
      z.object({
        vehicle_id: numericId,
        registration: z.string(),
        make_model: z.string(),
        revenue_minor: z.number().int(),
        cost_minor: z.number().int(),
        profit_minor: z.number().int(),
      }),
    )
    .optional(),
  finance: z
    .object({
      revenue_minor: z.coerce.number().int(),
      vat_minor: nonNegInt,
      receipts_minor: z.coerce.number().int(),
      expenses_minor: nonNegInt,
      outstanding_ar_minor: nonNegInt,
      net_position_minor: z.coerce.number().int(),
    })
    .nullable()
    .optional()
    .default(null),
  driver_summary: z
    .object({
      active_rentals: nonNegInt,
      upcoming_rentals: nonNegInt,
    })
    .nullable()
    .optional()
    .default(null),
});

export const financialReportSchema = z.object({
  summary: z.object({
    invoiced_minor: nonNegInt,
    vat_minor: nonNegInt,
    receipts_minor: nonNegInt,
    refunds_minor: nonNegInt,
    expenses_minor: nonNegInt,
    outstanding_ar_minor: nonNegInt,
    net_position_minor: z.coerce.number().int(),
  }),
  rows: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      type: z.enum(["invoice", "expense"]),
      reference: z.string(),
      counterparty: z.string(),
      amount_minor: z.coerce.number().int(),
      vat_minor: nonNegInt.optional().default(0),
      status: z.string(),
    }),
  ),
});

export const fleetReportRowSchema = z.object({
  vehicle_id: numericId,
  registration: z.string(),
  make_model: z.string(),
  status: z.string(),
  rental_count: nonNegInt,
  work_order_count: nonNegInt,
  downtime_hours: nonNegNumber,
  revenue_minor: z.coerce.number().int().nullable().optional().default(null),
  maintenance_cost_minor: z.coerce.number().int().nullable().optional().default(null),
  net_roi_minor: z.coerce.number().int().nullable().optional().default(null),
});

export const auditEventSchema = z.object({
  id: numericId,
  company_id: numericId.optional().default(1),
  actor_name: z.string().nullable().optional().default(null),
  action: z.string(),
  entity_type: z.string().nullable().optional().default(null),
  entity_id: numericId.nullable().optional().default(null),
  summary: z.string(),
  created_at: z.string(),
});

export const documentSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  created_at: z.string(),
  updated_at: z.string(),
  uploaded_by: numericId,
  original_name: z.string(),
  mime_type: z.string(),
  size: nonNegInt,
  category: z.string().nullable().optional().default(null),
  entity_type: z.enum(documentEntityTypes).nullable().optional().default(null),
  entity_id: numericId.nullable().optional().default(null),
  expires_at: z.string().nullable().optional().default(null),
});

export const managedUserSchema = z.object({
  id,
  name: z.string(),
  email: z.string(),
  is_active: z.boolean(),
  two_factor_enabled: z.boolean().optional().default(false),
  roles: z.array(z.string()),
  company_id: id.nullable(),
  branch_id: id.nullable(),
  driver_licence_class: z.string().nullable().optional(),
  driver_licence_expires_at: z.string().nullable().optional(),
  medical_clearance_expires_at: z.string().nullable().optional(),
  hse_certification_expires_at: z.string().nullable().optional(),
});

export function evaluateDriverCompliance(
  driver: {
    driver_licence_expires_at?: string | null;
    medical_clearance_expires_at?: string | null;
    hse_certification_expires_at?: string | null;
  },
  todayIso?: string,
): { status: "cleared" | "expired" | "missing"; cleared: boolean; issues: string[] } {
  const today = (todayIso ?? new Date().toISOString()).slice(0, 10);
  const issues: string[] = [];
  let hasExpired = false;
  let hasMissing = false;
  const checks: readonly [string, string | null | undefined][] = [
    ["Driver licence", driver.driver_licence_expires_at],
    ["Annual medical clearance", driver.medical_clearance_expires_at],
    ["HSE safety training certification", driver.hse_certification_expires_at],
  ];
  for (const [label, rawDate] of checks) {
    if (!rawDate) {
      hasMissing = true;
      issues.push(`${label} expiry is missing.`);
    } else if (rawDate.slice(0, 10) < today) {
      hasExpired = true;
      issues.push(`${label} expired on ${rawDate.slice(0, 10)}.`);
    }
  }
  const status = hasExpired ? "expired" : hasMissing ? "missing" : "cleared";
  return {
    status,
    cleared: status === "cleared",
    issues,
  };
}
export const roleDefinitionSchema = z.object({
  name: z.enum(managedRoleNames),
  permissions: z.array(z.string()),
});
export type Customer = z.infer<typeof customerSchema>;
export type Vehicle = z.infer<typeof vehicleSchema>;
export type CompanySettings = z.infer<typeof companySettingsSchema>;
export type QuotationVehicle = z.infer<typeof quotationVehicleSchema>;
export type Quotation = z.infer<typeof quotationSchema>;
export type Reservation = z.infer<typeof reservationSchema>;
export type Rental = z.infer<typeof rentalSchema>;
export type InvoiceLine = z.infer<typeof invoiceLineSchema>;
export type PaymentRecord = z.infer<typeof paymentRecordSchema>;
export type RefundRecord = z.infer<typeof refundRecordSchema>;
export type Invoice = z.infer<typeof invoiceSchema>;
export type ExpenseRecord = z.infer<typeof expenseRecordSchema>;
export type ArAgeingBucket = z.infer<typeof arAgeingBucketSchema>;
export type ArExposure = z.infer<typeof arExposureSchema>;
export type ArAgeingSummary = z.infer<typeof arAgeingSummarySchema>;
export type GlAccount = z.infer<typeof glAccountSchema>;
export type GlTrialBalance = z.infer<typeof glTrialBalanceSchema>;
export type JournalLine = z.infer<typeof journalLineSchema>;
export type JournalEntry = z.infer<typeof journalEntrySchema>;
export type PartRecord = z.infer<typeof partSchema>;
export type StockMovementRecord = z.infer<typeof stockMovementSchema>;
export type WorkOrder = z.infer<typeof workOrderSchema>;
export type SupplierRecord = z.infer<typeof supplierSchema>;
export type PurchaseOrderLine = z.infer<typeof purchaseOrderLineSchema>;
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>;
export type VehicleSummary = z.infer<typeof vehicleSummarySchema>;
export type LiveMessage = z.infer<typeof liveMessageSchema>;
export type LiveNotification = z.infer<typeof liveNotificationSchema>;
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
export type FinancialReport = z.infer<typeof financialReportSchema>;
export type FleetReportRow = z.infer<typeof fleetReportRowSchema>;
export type AuditEventRecord = z.infer<typeof auditEventSchema>;
export type DocumentRecord = z.infer<typeof documentSchema>;
export type ManagedUser = z.infer<typeof managedUserSchema>;
export type RoleDefinition = z.infer<typeof roleDefinitionSchema>;
export type Domain = "customers" | "vehicles";
export const can = (user: User, permission: string) =>
  user.is_platform_admin || user.permissions.includes(permission);
export const isDriverRole = (user: User) =>
  !user.is_platform_admin &&
  user.roles.includes("driver") &&
  !user.permissions.includes("rentals.view");
export const canAccessRentals = (user: User) =>
  can(user, "quotations.view") ||
  can(user, "reservations.view") ||
  can(user, "rentals.view") ||
  isDriverRole(user);
export const canAccessOperations = (user: User) =>
  can(user, "rentals.view") ||
  can(user, "documents.view") ||
  can(user, "approvals.decide") ||
  isDriverRole(user);
export const canAccessFinance = (user: User) =>
  can(user, "invoices.view") ||
  can(user, "expenses.view") ||
  can(user, "gl.view");
export const canViewGl = (user: User) => can(user, "gl.view");
export const canAccessMaintenance = (user: User) =>
  can(user, "work_orders.view");
export const canAccessInventory = (user: User) => can(user, "parts.view");
export const canAccessProcurement = (user: User) =>
  can(user, "purchase_orders.view") || can(user, "suppliers.view");
export const canAccessReports = (user: User) =>
  !isDriverRole(user) &&
  (can(user, "reports.view") ||
    can(user, "invoices.view") ||
    can(user, "vehicles.view") ||
    can(user, "audit.view"));
export const canViewAudit = (user: User) => can(user, "audit.view");
export const canAccessMessages = (user: User) =>
  can(user, "messages.view") || isDriverRole(user);
export const canSendMessages = (user: User) =>
  can(user, "messages.send") || isDriverRole(user);
export const canAccessUserAdmin = (user: User, companyId: string) =>
  user.is_platform_admin ||
  (can(user, "users.view") &&
    user.companies.some(
      (c) => String(c.id) === companyId && c.branch_id === null,
    ));
export const canManageUsers = (user: User, companyId: string) =>
  user.is_platform_admin ||
  (can(user, "users.manage") &&
    user.companies.some(
      (c) => String(c.id) === companyId && c.branch_id === null,
    ));
export const canManageCompanySettings = (user: User, companyId: string) =>
  user.is_platform_admin ||
  ((can(user, "settings.manage") || can(user, "users.manage")) &&
    user.companies.some(
      (c) => String(c.id) === companyId && c.branch_id === null,
    ));

/** Exact decimal-string major currency units -> integer minor units (no float drift). */
export function parseMajorToMinor(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [wholePart, fracPart = ""] = trimmed.split(".");
  const minor = Number(wholePart) * 100 + Number(fracPart.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor < 0) return null;
  return minor;
}

export function formatMinorToInput(minor: number): string {
  if (!minor) return "";
  const whole = Math.floor(minor / 100);
  const frac = String(minor % 100).padStart(2, "0");
  return `${whole}.${frac}`;
}

export function formatMinorCurrency(
  minor: number,
  currency?: string,
): string {
  if (!minor) return "Not set";
  const whole = Math.floor(minor / 100);
  const frac = String(minor % 100).padStart(2, "0");
  return `${currency ? `${currency} ` : ""}${whole.toLocaleString()}.${frac}`;
}

/** Formats integer minor units as explicit money (including 0.00 and negative amounts). */
export function formatMoneyMinor(minor: number, currency?: string): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(Math.round(minor));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${currency ? `${currency} ` : ""}${whole.toLocaleString()}.${frac}`;
}
export function pageSchema<T extends z.ZodType>(record: T) {
  return z.object({
    data: z.array(record),
    meta: z
      .object({
        current_page: id,
        last_page: id,
        per_page: id,
        total: z.number().int().nonnegative(),
      })
      .optional(),
    current_page: id.optional(),
    last_page: id.optional(),
    per_page: id.optional(),
    total: z.number().int().nonnegative().optional(),
  });
}
export function normalizePage<T>(page: {
  data: T[];
  meta?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
  current_page?: number;
  last_page?: number;
  per_page?: number;
  total?: number;
}) {
  return {
    items: page.data,
    page: page.meta?.current_page ?? page.current_page ?? 1,
    lastPage: page.meta?.last_page ?? page.last_page ?? 1,
    pageSize: page.meta?.per_page ?? page.per_page ?? 25,
    total: page.meta?.total ?? page.total ?? page.data.length,
  };
}
export const customerSummarySchema = z.object({
  customer_id: numericId,
  rental_count: nonNegInt,
  last_rental_at: z.string().nullable().optional().default(null),
  total_spent_minor: nonNegInt.nullable().optional().default(null),
  total_invoiced_minor: nonNegInt.nullable().optional().default(null),
  open_ar_minor: nonNegInt.nullable().optional().default(null),
  avg_rental_value_minor: nonNegInt.nullable().optional().default(null),
  recent_rentals: z
    .array(
      z.object({
        id: numericId,
        vehicle_registration: z.string().nullable().optional().default(null),
        status: z.string(),
        started_at: z.string().nullable().optional().default(null),
        returned_at: z.string().nullable().optional().default(null),
      }),
    )
    .optional()
    .default([]),
  recent_invoices: z
    .array(
      z.object({
        id: numericId,
        invoice_number: z.string().nullable().optional().default(null),
        status: z.string(),
        total_minor: nonNegInt,
        outstanding_minor: nonNegInt,
        due_at: z.string().nullable().optional().default(null),
      }),
    )
    .optional()
    .default([]),
});
export type CustomerSummary = z.infer<typeof customerSummarySchema>;

export const customerStatsSummaryMetaSchema = z.object({
  total_customers: nonNegInt,
  active_rentals_count: nonNegInt,
  total_spent_minor: nonNegInt.nullable().optional().default(null),
  total_open_ar_minor: nonNegInt.nullable().optional().default(null),
});
export type CustomerStatsSummaryMeta = z.infer<
  typeof customerStatsSummaryMetaSchema
>;

export const vehicleStatsSummaryMetaSchema = z.object({
  total_vehicles: nonNegInt,
  avg_utilization_pct: z.number().min(0).max(100),
  idle_over_14d_count: nonNegInt,
  unpriced_count: nonNegInt,
  total_net_roi_minor: z.number().int().nullable().optional().default(null),
});
export type VehicleStatsSummaryMeta = z.infer<
  typeof vehicleStatsSummaryMetaSchema
>;

export const branchStatsRowSchema = z.object({
  branch_id: numericId,
  branch_name: z.string(),
  fleet_total: nonNegInt,
  utilization_pct: z.number().min(0).max(100),
  rental_count: nonNegInt,
  work_order_count: nonNegInt,
  downtime_hours: z.number().nonnegative(),
  revenue_minor: z.number().int().nullable().optional().default(null),
  expenses_minor: z.number().int().nullable().optional().default(null),
  net_position_minor: z.number().int().nullable().optional().default(null),
  open_ar_minor: nonNegInt.nullable().optional().default(null),
});
export type BranchStatsRow = z.infer<typeof branchStatsRowSchema>;

export const savedFilterModules = [
  "customers",
  "vehicles",
  "stats_customers",
  "stats_vehicles",
  "stats_branches",
] as const;
export type SavedFilterModule = (typeof savedFilterModules)[number];

export const savedFilterSchema = z.object({
  id: numericId,
  company_id: numericId,
  user_id: numericId,
  module: z.enum(savedFilterModules),
  name: z.string().min(1).max(80),
  filters: z.record(z.string(), z.string()),
  is_shared: z.boolean().default(false),
  requires_finance: z.boolean().default(false),
  created_at: z.string().nullable().optional().default(null),
});
export type SavedFilter = z.infer<typeof savedFilterSchema>;

export const invitationStatuses = [
  "pending",
  "accepted",
  "revoked",
  "expired",
] as const;
export type InvitationStatus = (typeof invitationStatuses)[number];

export const invitationSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  branch_name: z.string().nullable().optional().default(null),
  email: z.string(),
  role: z.string(),
  status: z.enum(invitationStatuses),
  invited_by_name: z.string().nullable().optional().default(null),
  expires_at: z.string(),
  accepted_at: z.string().nullable().optional().default(null),
  revoked_at: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type Invitation = z.infer<typeof invitationSchema>;

export const invitationPreviewSchema = z.object({
  email: z.string(),
  company_name: z.string(),
  branch_name: z.string().nullable().optional().default(null),
  role: z.string(),
  expires_at: z.string(),
  account_exists: z.boolean(),
});
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;

export const fuelPolicies = [
  "full_to_full",
  "same_to_same",
  "prepaid",
] as const;
export type FuelPolicy = (typeof fuelPolicies)[number];

export const rateCardSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  customer_id: numericId.nullable().optional().default(null),
  customer_name: z.string().nullable().optional().default(null),
  name: z.string(),
  vehicle_category: z.string().nullable().optional().default(null),
  daily_rate_minor: nonNegInt,
  weekly_rate_minor: nonNegInt.nullable().optional().default(null),
  monthly_rate_minor: nonNegInt.nullable().optional().default(null),
  chauffeur_daily_minor: nonNegInt.nullable().optional().default(null),
  daily_km_limit: nonNegInt.nullable().optional().default(null),
  excess_km_rate_minor: nonNegInt.optional().default(0),
  security_deposit_minor: nonNegInt.optional().default(0),
  late_return_hourly_minor: nonNegInt.optional().default(0),
  fuel_policy: z.enum(fuelPolicies).optional().default("full_to_full"),
  is_active: z.boolean().optional().default(true),
  created_at: z.string().nullable().optional().default(null),
});
export type RateCard = z.infer<typeof rateCardSchema>;

export const inspectionPhotoSlots = [
  "front",
  "rear",
  "left_side",
  "right_side",
  "interior_cab",
  "engine_bay",
] as const;
export type InspectionPhotoSlot = (typeof inspectionPhotoSlots)[number];
export const inspectionPhotoSlotLabels: Record<InspectionPhotoSlot, string> = {
  front: "Front Quadrant",
  rear: "Rear Quadrant",
  left_side: "Left Side",
  right_side: "Right Side",
  interior_cab: "Interior / Operator Cab",
  engine_bay: "Engine Bay / Hydraulics",
};

export const inspectionPhotoSchema = z.object({
  slot: z.enum(inspectionPhotoSlots),
  file_name: z.string().nullable().optional().default(null),
  mime_type: z.string().optional().default("image/jpeg"),
  data_url: z.string().nullable().optional().default(null),
  document_id: numericId.nullable().optional().default(null),
  captured_at: z.string(),
  latitude: z.number().nullable().optional().default(null),
  longitude: z.number().nullable().optional().default(null),
});
export type InspectionPhoto = z.infer<typeof inspectionPhotoSchema>;

export const vehicleInspectionSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  rental_id: numericId,
  vehicle_id: numericId,
  recorded_by_name: z.string().nullable().optional().default(null),
  inspected_by_name: z.string().nullable().optional().default(null),
  type: z.enum(["handover", "return"]),
  odometer: nonNegInt,
  engine_hours: nonNegNumber.nullable().optional().default(null),
  fuel_level_pct: z.number().int().min(0).max(100),
  exterior_ok: z.boolean().optional().default(true),
  interior_ok: z.boolean().optional().default(true),
  tyres_ok: z.boolean().optional().default(true),
  spare_tyre_ok: z.boolean().optional().default(true),
  tools_ok: z.boolean().optional().default(true),
  accessories_ok: z.boolean().optional().default(true),
  documents_ok: z.boolean().optional().default(true),
  engine_oil_coolant_ok: z.boolean().optional().default(true),
  hydraulics_hoses_ok: z.boolean().optional().default(true),
  electrical_24v_ok: z.boolean().optional().default(true),
  brakes_ok: z.boolean().optional().default(true),
  tyres_tracks_ok: z.boolean().optional().default(true),
  safety_gear_ok: z.boolean().optional().default(true),
  gps_tracker_ok: z.boolean().optional().default(true),
  gps_telemetry_ok: z.boolean().optional().default(true),
  driver_licence_verified: z.boolean().optional().default(true),
  driver_medical_hse_verified: z.boolean().optional().default(true),
  tools_spare_ok: z.boolean().optional().default(true),
  damage_notes: z.string().nullable().optional().default(null),
  customer_acknowledged_by: z.string().nullable().optional().default(null),
  customer_acknowledged_at: z.string().nullable().optional().default(null),
  signature_data_url: z.string().nullable().optional().default(null),
  photos: z.array(inspectionPhotoSchema).optional().default([]),
  created_at: z.string().nullable().optional().default(null),
});
export type VehicleInspection = z.infer<typeof vehicleInspectionSchema>;

export const rentalSettlementStatuses = [
  "draft",
  "pending_approval",
  "approved",
  "rejected",
  "finalized",
] as const;
export type RentalSettlementStatus = (typeof rentalSettlementStatuses)[number];

export const rentalSettlementSchema = z.object({
  id: numericId,
  rental_id: numericId,
  company_id: numericId,
  branch_id: numericId,
  status: z.enum(rentalSettlementStatuses),
  handover_odometer: nonNegInt.optional().default(0),
  return_odometer: nonNegInt.optional().default(0),
  actual_km: nonNegInt.optional().default(0),
  allowed_km: nonNegInt.optional().default(0),
  excess_km: nonNegInt.optional().default(0),
  excess_km_rate_minor: nonNegInt.optional().default(0),
  excess_km_fee_minor: nonNegInt.optional().default(0),
  handover_engine_hours: nonNegNumber.optional().default(0),
  return_engine_hours: nonNegNumber.optional().default(0),
  allowed_hours: nonNegNumber.optional().default(0),
  excess_hours: nonNegNumber.optional().default(0),
  excess_hours_rate_minor: nonNegInt.optional().default(0),
  excess_hours_fee_minor: nonNegInt.optional().default(0),
  handover_fuel_pct: z.number().int().min(0).max(100).optional().default(100),
  return_fuel_pct: z.number().int().min(0).max(100).optional().default(100),
  fuel_shortage_pct: nonNegInt.optional().default(0),
  fuel_shortage_fee_minor: nonNegInt.optional().default(0),
  late_hours: nonNegInt.optional().default(0),
  late_return_hourly_minor: nonNegInt.optional().default(0),
  late_return_fee_minor: nonNegInt.optional().default(0),
  damage_repair_estimate_minor: nonNegInt.optional().default(0),
  damage_notes: z.string().nullable().optional().default(null),
  work_order_id: numericId.nullable().optional().default(null),
  total_deductions_minor: nonNegInt.optional().default(0),
  security_deposit_minor: nonNegInt.optional().default(0),
  net_refund_minor: nonNegInt.optional().default(0),
  balance_due_minor: nonNegInt.optional().default(0),
  approval_request_id: numericId.nullable().optional().default(null),
  approval_status: z.string().nullable().optional().default(null),
  approval_steps: z
    .array(
      z.object({
        step_order: nonNegInt,
        role: z.string(),
        status: z.enum(["pending", "approved", "rejected", "skipped"]),
        approver_id: numericId.nullable().optional().default(null),
        approver_name: z.string().nullable().optional().default(null),
        decided_at: z.string().nullable().optional().default(null),
        notes: z.string().nullable().optional().default(null),
      }),
    )
    .optional()
    .default([]),
  gl_journal_entry_id: numericId.nullable().optional().default(null),
  final_invoice_id: numericId.nullable().optional().default(null),
  finalized_by_name: z.string().nullable().optional().default(null),
  finalized_at: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type RentalSettlement = z.infer<typeof rentalSettlementSchema>;

export const pmTiers = [
  "daily",
  "weekly_50h",
  "monthly_250h",
  "quarterly_1000h",
] as const;
export type PmTier = (typeof pmTiers)[number];
export const pmTierLabels: Record<PmTier, string> = {
  daily: "Daily (Operator Pre-Start)",
  weekly_50h: "Weekly / 50 hrs",
  monthly_250h: "Monthly / 250 hrs",
  quarterly_1000h: "Quarterly / 1,000–2,000 hrs",
};

const rawMaintenanceScheduleSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId,
  vehicle_registration: z.string().nullable().optional().default(null),
  vehicle_label: z.string().nullable().optional().default(null),
  current_odometer: nonNegInt.optional().default(0),
  current_engine_hours: nonNegNumber.optional().default(0),
  service_name: z.string(),
  pm_tier: z.enum(pmTiers).nullable().optional().default(null),
  interval_km: nonNegInt.nullable().optional().default(null),
  interval_hours: nonNegInt.nullable().optional().default(null),
  interval_days: nonNegInt.nullable().optional().default(null),
  last_service_odometer: nonNegInt.optional().default(0),
  last_service_hours: nonNegNumber.optional().default(0),
  last_service_at: z.string().nullable().optional().default(null),
  next_due_odometer: nonNegInt.nullable().optional().default(null),
  next_due_hours: nonNegNumber.nullable().optional().default(null),
  next_due_at: z.string().nullable().optional().default(null),
  checklist_notes: z.string().nullable().optional().default(null),
  status: z.enum(["ok", "scheduled", "due_soon", "overdue", "inactive"]).optional(),
  due_status: z.enum(["ok", "scheduled", "due_soon", "overdue", "inactive"]).optional(),
  is_active: z.boolean().optional().default(true),
});

export const maintenanceScheduleSchema = rawMaintenanceScheduleSchema.transform(
  (raw) => {
    const rawStatus = raw.status ?? raw.due_status ?? "ok";
    const normalizedStatus: "ok" | "due_soon" | "overdue" =
      rawStatus === "overdue"
        ? "overdue"
        : rawStatus === "due_soon"
          ? "due_soon"
          : "ok";
    return {
      id: raw.id,
      company_id: raw.company_id,
      branch_id: raw.branch_id,
      vehicle_id: raw.vehicle_id,
      vehicle_registration: raw.vehicle_registration ?? null,
      vehicle_label: raw.vehicle_label ?? null,
      current_odometer: raw.current_odometer ?? 0,
      current_engine_hours: raw.current_engine_hours ?? 0,
      service_name: raw.service_name,
      pm_tier: raw.pm_tier ?? null,
      interval_km: raw.interval_km ?? null,
      interval_hours: raw.interval_hours ?? null,
      interval_days: raw.interval_days ?? null,
      last_service_odometer: raw.last_service_odometer ?? 0,
      last_service_hours: raw.last_service_hours ?? 0,
      last_service_at: raw.last_service_at ?? null,
      next_due_odometer: raw.next_due_odometer ?? null,
      next_due_hours: raw.next_due_hours ?? null,
      next_due_at: raw.next_due_at ?? null,
      checklist_notes: raw.checklist_notes ?? null,
      status: normalizedStatus,
      is_active: raw.is_active ?? true,
    };
  },
);
export type MaintenanceSchedule = z.infer<typeof maintenanceScheduleSchema>;

export const yardPreservationSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId,
  vehicle_registration: z.string().nullable().optional().default(null),
  checked_at: z.string(),
  rust_proofing_ok: z.boolean(),
  shelter_storage_ok: z.boolean(),
  engine_turn_ok: z.boolean(),
  fluid_sampling_ok: z.boolean(),
  engine_hours: nonNegNumber.nullable().optional().default(null),
  inspector_name: z.string().nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type YardPreservation = z.infer<typeof yardPreservationSchema>;

export const dailyInspectionShiftTypes = ["pre_start", "post_shift"] as const;
export type DailyInspectionShiftType =
  (typeof dailyInspectionShiftTypes)[number];

export const dailyInspectionSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId,
  vehicle_registration: z.string().nullable().optional().default(null),
  shift_type: z.enum(dailyInspectionShiftTypes),
  inspected_at: z.string(),
  odometer: nonNegInt.optional().default(0),
  engine_hours: nonNegNumber.nullable().optional().default(null),
  engine_oil_ok: z.boolean(),
  coolant_ok: z.boolean(),
  hydraulic_sight_glass_ok: z.boolean(),
  hose_leaks_none: z.boolean(),
  battery_24v_ok: z.boolean(),
  lights_warnings_ok: z.boolean(),
  brakes_ok: z.boolean(),
  tyres_tracks_ok: z.boolean(),
  safety_gear_ok: z.boolean(),
  overall_passed: z.boolean(),
  supervisor_signed_by: z.string().nullable().optional().default(null),
  supervisor_signed_at: z.string().nullable().optional().default(null),
  recorded_by_name: z.string().nullable().optional().default(null),
  auto_incident_id: numericId.nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type DailyInspection = z.infer<typeof dailyInspectionSchema>;

export const componentPositions = [
  "FL",
  "FR",
  "RL",
  "RR",
  "SPARE",
  "BATTERY",
] as const;
export type ComponentPosition = (typeof componentPositions)[number];

export const vehicleComponentSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId,
  vehicle_registration: z.string().nullable().optional().default(null),
  component_type: z.enum(["tyre", "battery"]),
  serial_number: z.string().nullable().optional().transform((v) => v ?? ""),
  brand_model: z.string().nullable().optional().transform((v) => v ?? ""),
  position: z.string().transform((raw): ComponentPosition => {
    const up = raw.trim().toUpperCase();
    if (
      up === "FL" ||
      up === "FR" ||
      up === "RL" ||
      up === "RR" ||
      up === "SPARE" ||
      up === "BATTERY"
    ) {
      return up;
    }
    return "BATTERY";
  }),
  installed_at: z.string().nullable().optional().transform((v) => v ?? ""),
  installed_odometer: nonNegInt.nullable().optional().transform((v) => v ?? 0),
  warranty_expires_at: z.string().nullable().optional().default(null),
  status: z.enum(["active", "replaced", "scrapped"]).optional().default("active"),
  replaced_at: z.string().nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
});
export type VehicleComponent = z.infer<typeof vehicleComponentSchema>;

export const fuelTransactionSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId,
  vehicle_registration: z.string().nullable().optional().default(null),
  driver_user_id: numericId.nullable().optional().default(null),
  driver_name: z.string().nullable().optional().default(null),
  rental_id: numericId.nullable().optional().default(null),
  expense_id: numericId.nullable().optional().default(null),
  fuel_date: z.string(),
  station: z.string().nullable().optional().default(null),
  litres: nonNegNumber,
  amount_minor: nonNegInt,
  odometer: nonNegInt,
  payment_method: z.string().optional().default("cash"),
  km_since_last: nonNegInt.nullable().optional().default(null),
  litres_per_100km: nonNegNumber.nullable().optional().default(null),
  cost_per_km_minor: nonNegInt.nullable().optional().default(null),
  is_abnormal: z.boolean().optional().default(false),
  created_at: z.string().nullable().optional().default(null),
});
export type FuelTransaction = z.infer<typeof fuelTransactionSchema>;

export const creditAccountSchema = z.object({
  customer_id: numericId,
  company_id: numericId,
  branch_id: numericId,
  customer_name: z.string(),
  customer_type: z.enum(["individual", "corporate"]),
  tin: z.string().nullable().optional().default(null),
  credit_limit_minor: nonNegInt.nullable().optional().default(null),
  payment_terms_days: nonNegInt.optional().default(30),
  open_ar_minor: nonNegInt.optional().default(0),
  overdue_minor: nonNegInt.optional().default(0),
  is_on_credit_hold: z.boolean().optional().default(false),
  credit_hold_reason: z.string().nullable().optional().default(null),
  kyc_status: z.enum(kycStatuses).optional(),
  kyc_checklist: kycChecklistSchema.optional(),
  required_kyc_checks: z.array(z.string()).optional(),
  guarantor_name: z.string().nullable().optional(),
  guarantor_phone: z.string().nullable().optional(),
  guarantor_id_number: z.string().nullable().optional(),
  kyc_cleared_by_name: z.string().nullable().optional(),
  kyc_cleared_at: z.string().nullable().optional(),
  kyc_notes: z.string().nullable().optional(),
});
export type CreditAccount = z.infer<typeof creditAccountSchema>;

export const collectionNoteTypes = [
  "reminder",
  "promise_to_pay",
  "dispute",
  "escalation",
  "general",
] as const;
export type CollectionNoteType = (typeof collectionNoteTypes)[number];

export const collectionNoteStatuses = [
  "open",
  "kept",
  "broken",
  "resolved",
] as const;
export type CollectionNoteStatus = (typeof collectionNoteStatuses)[number];

export const collectionNoteSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  customer_id: numericId,
  customer_name: z.string().nullable().optional().default(null),
  created_by_name: z.string().nullable().optional().default(null),
  note_type: z.enum(collectionNoteTypes),
  promised_amount_minor: nonNegInt.nullable().optional().default(null),
  promised_date: z.string().nullable().optional().default(null),
  status: z.enum(collectionNoteStatuses),
  notes: z.string(),
  created_at: z.string().nullable().optional().default(null),
});
export type CollectionNote = z.infer<typeof collectionNoteSchema>;

export const customerStatementSchema = z.object({
  customer_id: numericId,
  customer_name: z.string(),
  from: z.string().nullable().optional().default(null),
  to: z.string().nullable().optional().default(null),
  opening_balance_minor: z.number().int(),
  closing_balance_minor: z.number().int(),
  rows: z.array(
    z.object({
      date: z.string(),
      type: z.enum(["invoice", "payment", "refund", "credit_note"]),
      reference: z.string(),
      description: z.string(),
      debit_minor: nonNegInt,
      credit_minor: nonNegInt,
      balance_minor: z.number().int(),
    }),
  ),
});
export type CustomerStatement = z.infer<typeof customerStatementSchema>;

export const approvalTypes = [
  "discount",
  "credit_limit",
  "vehicle_repair",
  "purchase",
  "refund_writeoff",
  "contract_amendment",
  "vehicle_disposal",
  "commission_payout",
] as const;
export type ApprovalType = (typeof approvalTypes)[number];

export const approvalTypeLabels: Record<ApprovalType, string> = {
  discount: "Discount",
  credit_limit: "Credit limit / hold",
  vehicle_repair: "Vehicle repair",
  purchase: "Purchase",
  refund_writeoff: "Refund / write-off",
  contract_amendment: "Contract amendment",
  vehicle_disposal: "Vehicle disposal",
  commission_payout: "Commission payout",
};

export const approvalStatuses = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
] as const;
export type ApprovalStatus = (typeof approvalStatuses)[number];

export const approvalStepStatuses = [
  "pending",
  "approved",
  "rejected",
  "skipped",
] as const;
export type ApprovalStepStatus = (typeof approvalStepStatuses)[number];

export const approvalStepSchema = z.object({
  step_order: nonNegInt,
  role: z.string(),
  status: z.enum(approvalStepStatuses),
  approver_id: numericId.nullable().optional().default(null),
  approver_name: z.string().nullable().optional().default(null),
  decided_at: z.string().nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
});
export type ApprovalStep = z.infer<typeof approvalStepSchema>;

export const approvalRequestSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  type: z.enum(approvalTypes),
  entity_type: z.string().nullable().optional().default(null),
  entity_id: numericId.nullable().optional().default(null),
  title: z.string(),
  requester_id: numericId,
  requester_name: z.string().nullable().optional().default(null),
  approver_id: numericId.nullable().optional().default(null),
  approver_name: z.string().nullable().optional().default(null),
  previous_value: z.string().nullable().optional().default(null),
  requested_value: z.string(),
  approved_value: z.string().nullable().optional().default(null),
  reason: z.string(),
  decision_notes: z.string().nullable().optional().default(null),
  status: z.enum(approvalStatuses),
  current_step_order: nonNegInt.optional().default(1),
  required_role: z.string().nullable().optional().default(null),
  steps: z.array(approvalStepSchema).optional().default([]),
  decided_at: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type ApprovalRequest = z.infer<typeof approvalRequestSchema>;

export const complianceCategories = [
  "insurance",
  "roadworthy",
  "vehicle_licence",
  "driver_licence",
  "contract",
  "kyc",
  "other",
] as const;
export type ComplianceCategory = (typeof complianceCategories)[number];
export const complianceCategoryLabels: Record<ComplianceCategory, string> = {
  insurance: "Insurance Policy",
  roadworthy: "Roadworthy Certificate",
  vehicle_licence: "Vehicle Licence",
  driver_licence: "Driver Licence",
  contract: "Lease Contract",
  kyc: "KYC / Identification",
  other: "Other Document",
};

export const complianceBuckets = [
  "expired",
  "d7",
  "d15",
  "d30",
  "valid",
] as const;
export type ComplianceBucket = (typeof complianceBuckets)[number];

const rawComplianceBuckets = [
  "expired",
  "d7",
  "d14",
  "d15",
  "d30",
  "valid",
] as const;

const rawComplianceExpiryRowSchema = z.object({
  document_id: numericId.optional(),
  id: numericId.optional(),
  company_id: numericId,
  branch_id: numericId,
  entity_type: z.string().nullable().optional().default(null),
  entity_id: numericId.nullable().optional().default(null),
  entity_label: z.string().nullable().optional().default(null),
  original_name: z.string(),
  category: z.enum(complianceCategories).nullable().optional().default("other"),
  expires_at: z.string().nullable().optional().default(null),
  days_remaining: z.number().int().optional(),
  bucket: z.enum(rawComplianceBuckets),
});

export const complianceExpiryRowSchema = rawComplianceExpiryRowSchema.transform(
  (raw) => {
    const docId = raw.document_id ?? raw.id ?? 1;
    let daysRemaining = raw.days_remaining;
    if (daysRemaining === undefined) {
      if (raw.expires_at) {
        const diffMs = new Date(raw.expires_at).getTime() - Date.now();
        daysRemaining = Number.isNaN(diffMs)
          ? 0
          : Math.ceil(diffMs / 86_400_000);
      } else {
        daysRemaining = 999;
      }
    }
    const normalizedBucket: ComplianceBucket =
      raw.bucket === "d14" ? "d15" : raw.bucket;
    return {
      document_id: docId,
      company_id: raw.company_id,
      branch_id: raw.branch_id,
      entity_type: raw.entity_type ?? null,
      entity_id: raw.entity_id ?? null,
      entity_label: raw.entity_label ?? null,
      original_name: raw.original_name,
      category: raw.category ?? "other",
      expires_at: raw.expires_at ?? "",
      days_remaining: daysRemaining,
      bucket: normalizedBucket,
    };
  },
);
export type ComplianceExpiryRow = z.infer<typeof complianceExpiryRowSchema>;

export const complianceSummarySchema = z
  .object({
    expired: nonNegInt,
    d7: nonNegInt,
    d15: nonNegInt.optional(),
    d14: nonNegInt.optional(),
    d30: nonNegInt,
    valid: nonNegInt,
  })
  .transform((raw) => ({
    expired: raw.expired,
    d7: raw.d7,
    d15: raw.d15 ?? raw.d14 ?? 0,
    d30: raw.d30,
    valid: raw.valid,
  }));
export type ComplianceSummary = z.infer<typeof complianceSummarySchema>;

export function canDecideApprovals(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("approvals.decide") ||
    user.permissions.includes("quotations.approve_discount") ||
    user.permissions.includes("purchase_orders.approve") ||
    user.permissions.includes("invoices.manage")
  );
}

export function canDecideApprovalRequest(
  user: User,
  req: ApprovalRequest,
): boolean {
  if (req.status !== "pending") return false;
  if (!canDecideApprovals(user)) return false;
  if (req.requester_id === user.id) return false;
  if (!user.is_platform_admin && !user.roles.includes("company-admin")) {
    const alreadySigned = req.steps.some(
      (s) => s.status === "approved" && s.approver_id === user.id,
    );
    if (alreadySigned) return false;
    if (req.required_role && !user.roles.includes(req.required_role)) {
      return false;
    }
  }
  return true;
}

// ---------- Milestone 15: Full Accounting (AP, Credit Notes, Banking, Fixed Assets, Statements) ----------

export const supplierInvoiceMatchStatuses = [
  "matched",
  "variance",
  "non_po",
] as const;
export type SupplierInvoiceMatchStatus =
  (typeof supplierInvoiceMatchStatuses)[number];

export const supplierInvoiceStatuses = [
  "draft",
  "pending_approval",
  "approved",
  "partially_paid",
  "paid",
  "void",
] as const;
export type SupplierInvoiceStatus = (typeof supplierInvoiceStatuses)[number];

export const supplierInvoiceSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  supplier_id: numericId,
  supplier_name: z.string().nullable().optional().default(null),
  purchase_order_id: numericId.nullable().optional().default(null),
  invoice_number: z.string(),
  invoice_date: z.string(),
  due_at: z.string(),
  subtotal_minor: nonNegInt,
  vat_minor: nonNegInt.optional().default(0),
  total_minor: nonNegInt,
  paid_minor: nonNegInt.optional().default(0),
  outstanding_minor: nonNegInt,
  expense_account_code: z.string().nullable().optional().default(null),
  match_status: z.enum(supplierInvoiceMatchStatuses),
  variance_minor: z.number().int().optional().default(0),
  approval_request_id: numericId.nullable().optional().default(null),
  status: z.enum(supplierInvoiceStatuses),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type SupplierInvoice = z.infer<typeof supplierInvoiceSchema>;

const rawApAgeingSchema = z.object({
  total_open_minor: nonNegInt.optional(),
  total_outstanding_minor: nonNegInt.optional(),
  buckets: z.object({
    current: nonNegInt,
    d1_30: nonNegInt,
    d31_60: nonNegInt,
    d61_90: nonNegInt,
    d90_plus: nonNegInt,
  }),
});
export const apAgeingSchema = rawApAgeingSchema.transform((raw) => ({
  total_open_minor:
    raw.total_open_minor ??
    raw.total_outstanding_minor ??
    raw.buckets.current +
      raw.buckets.d1_30 +
      raw.buckets.d31_60 +
      raw.buckets.d61_90 +
      raw.buckets.d90_plus,
  buckets: raw.buckets,
}));
export type ApAgeing = z.infer<typeof apAgeingSchema>;

export const creditNoteStatuses = [
  "pending_approval",
  "posted",
  "rejected",
] as const;
export type CreditNoteStatus = (typeof creditNoteStatuses)[number];

export const creditNoteSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  invoice_id: numericId,
  invoice_number: z.string().nullable().optional().default(null),
  customer_id: numericId,
  customer_name: z.string().nullable().optional().default(null),
  credit_note_number: z.string(),
  subtotal_minor: nonNegInt,
  vat_minor: nonNegInt.optional().default(0),
  total_minor: nonNegInt,
  reason: z.string(),
  status: z.enum(creditNoteStatuses),
  approval_request_id: numericId.nullable().optional().default(null),
  posted_at: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type CreditNote = z.infer<typeof creditNoteSchema>;

export const bankAccountSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  name: z.string(),
  bank_name: z.string(),
  account_number_masked: z.string(),
  currency: z.string(),
  gl_account_code: z.string(),
  opening_balance_minor: z.number().int(),
  ledger_balance_minor: z.number().int(),
  last_reconciled_at: z.string().nullable().optional().default(null),
  is_active: z.boolean().optional().default(true),
});
export type BankAccount = z.infer<typeof bankAccountSchema>;

export const bankMatchCandidateSchema = z.object({
  entity_type: z.enum([
    "payment",
    "supplier_payment",
    "refund",
    "expense",
    "journal_entry",
  ]),
  entity_id: numericId,
  label: z.string(),
  date: z.string(),
  amount_minor: z.number().int(),
});
export type BankMatchCandidate = z.infer<typeof bankMatchCandidateSchema>;

export const bankTransactionSchema = z.object({
  id: numericId,
  bank_account_id: numericId,
  transaction_date: z.string(),
  description: z.string(),
  reference: z.string().nullable().optional().default(null),
  amount_minor: z.number().int(),
  match_status: z.enum(["unmatched", "matched", "adjusted"]),
  matched_entity_type: z.string().nullable().optional().default(null),
  matched_entity_id: numericId.nullable().optional().default(null),
  matched_label: z.string().nullable().optional().default(null),
  reconciliation_id: numericId.nullable().optional().default(null),
  suggested_matches: z.array(bankMatchCandidateSchema).optional().default([]),
});
export type BankTransaction = z.infer<typeof bankTransactionSchema>;

export const bankReconciliationSchema = z.object({
  id: numericId,
  bank_account_id: numericId,
  statement_date: z.string(),
  statement_closing_balance_minor: z.number().int(),
  reconciled_balance_minor: z.number().int(),
  status: z.enum(["open", "closed"]),
  closed_at: z.string().nullable().optional().default(null),
});
export type BankReconciliation = z.infer<typeof bankReconciliationSchema>;

export const fixedAssetCategories = [
  "vehicle",
  "workshop_equipment",
  "office_equipment",
  "other",
] as const;
export type FixedAssetCategory = (typeof fixedAssetCategories)[number];

export const depreciationMethods = [
  "straight_line",
  "reducing_balance",
] as const;
export type DepreciationMethod = (typeof depreciationMethods)[number];

export const fixedAssetSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId.nullable().optional().default(null),
  vehicle_registration: z.string().nullable().optional().default(null),
  asset_code: z.string(),
  name: z.string(),
  category: z.enum(fixedAssetCategories),
  acquisition_cost_minor: nonNegInt,
  residual_value_minor: nonNegInt,
  capitalisation_date: z.string(),
  useful_life_months: id,
  depreciation_method: z.enum(depreciationMethods),
  accumulated_depreciation_minor: nonNegInt,
  net_book_value_minor: nonNegInt,
  status: z.enum(["active", "pending_disposal", "disposed"]),
  disposal_type: z.enum(["sold", "decommissioned"]).nullable().optional().default(null),
  disposal_date: z.string().nullable().optional().default(null),
  disposal_proceeds_minor: nonNegInt.nullable().optional().default(null),
  disposal_gain_loss_minor: z.number().int().nullable().optional().default(null),
  disposal_approval_id: numericId.nullable().optional().default(null),
  disposal_approval_status: z.string().nullable().optional().default(null),
  disposal_method: z
    .enum(["auction", "private_sale", "trade_in", "scrap_decommission"])
    .nullable()
    .optional()
    .default(null),
  reserve_price_minor: nonNegInt.nullable().optional().default(null),
  buyer_or_auction_house: z.string().nullable().optional().default(null),
  disposal_reason: z.string().nullable().optional().default(null),
  disposal_gl_journal_entry_id: numericId.nullable().optional().default(null),
  disposal_approval_steps: z
    .array(
      z.object({
        step_order: nonNegInt,
        role: z.string(),
        status: z.enum(["pending", "approved", "rejected", "skipped"]),
        approver_id: numericId.nullable().optional().default(null),
        approver_name: z.string().nullable().optional().default(null),
        decided_at: z.string().nullable().optional().default(null),
        notes: z.string().nullable().optional().default(null),
      }),
    )
    .optional()
    .default([]),
});
export type FixedAsset = z.infer<typeof fixedAssetSchema>;

export const depreciationRunResultSchema = z.object({
  period_month: z.string(),
  posted_count: nonNegInt,
  skipped_count: nonNegInt,
  total_depreciation_minor: nonNegInt,
});
export type DepreciationRunResult = z.infer<typeof depreciationRunResultSchema>;

export const statementLineSchema = z.object({
  account_code: z.string(),
  account_name: z.string(),
  amount_minor: z.number().int(),
});
export type StatementLine = z.infer<typeof statementLineSchema>;

const laravelStatementRowSchema = z.object({
  code: z.string(),
  name: z.string(),
  type: z.string(),
  debit_minor: z.number().int().optional().default(0),
  credit_minor: z.number().int().optional().default(0),
  balance_minor: z.number().int().optional().default(0),
});

const pnlCoreSchema = z.object({
  from: z.string().nullable().optional().default(null),
  to: z.string().nullable().optional().default(null),
  revenue_lines: z.array(statementLineSchema),
  expense_lines: z.array(statementLineSchema),
  total_revenue_minor: z.number().int(),
  total_expenses_minor: z.number().int(),
  net_profit_minor: z.number().int(),
});

export const pnlStatementSchema = z.preprocess((raw) => {
  if (raw && typeof raw === "object" && "summary" in raw && "rows" in raw) {
    const obj = raw as {
      summary?: Record<string, unknown>;
      rows?: unknown[];
      from?: string | null;
      to?: string | null;
    };
    const rows = z.array(laravelStatementRowSchema).safeParse(obj.rows ?? []);
    const parsedRows = rows.success ? rows.data : [];
    const revenueLines = parsedRows
      .filter((r) => r.type === "revenue")
      .map((r) => ({
        account_code: r.code,
        account_name: r.name,
        amount_minor: -r.balance_minor,
      }));
    const expenseLines = parsedRows
      .filter((r) => r.type === "expense")
      .map((r) => ({
        account_code: r.code,
        account_name: r.name,
        amount_minor: r.balance_minor,
      }));
    const s = obj.summary ?? {};
    return {
      from: obj.from ?? null,
      to: obj.to ?? null,
      revenue_lines: revenueLines,
      expense_lines: expenseLines,
      total_revenue_minor: Number(s.revenue_minor ?? 0),
      total_expenses_minor: Number(s.expenses_minor ?? 0),
      net_profit_minor: Number(s.net_profit_minor ?? 0),
    };
  }
  return raw;
}, pnlCoreSchema);
export type PnlStatement = z.infer<typeof pnlStatementSchema>;

const balanceSheetCoreSchema = z.object({
  as_of: z.string(),
  asset_lines: z.array(statementLineSchema),
  liability_lines: z.array(statementLineSchema),
  equity_lines: z.array(statementLineSchema),
  total_assets_minor: z.number().int(),
  total_liabilities_minor: z.number().int(),
  total_equity_minor: z.number().int(),
  is_balanced: z.boolean(),
});

export const balanceSheetSchema = z.preprocess((raw) => {
  if (raw && typeof raw === "object" && "summary" in raw && "rows" in raw) {
    const obj = raw as {
      summary?: Record<string, unknown>;
      rows?: unknown[];
      as_of?: string;
    };
    const rows = z.array(laravelStatementRowSchema).safeParse(obj.rows ?? []);
    const parsedRows = rows.success ? rows.data : [];
    const assetLines = parsedRows
      .filter((r) => r.type === "asset")
      .map((r) => ({
        account_code: r.code,
        account_name: r.name,
        amount_minor: r.balance_minor,
      }));
    const liabilityLines = parsedRows
      .filter((r) => r.type === "liability")
      .map((r) => ({
        account_code: r.code,
        account_name: r.name,
        amount_minor: -r.balance_minor,
      }));
    const equityLines = parsedRows
      .filter((r) => r.type === "equity")
      .map((r) => ({
        account_code: r.code,
        account_name: r.name,
        amount_minor: -r.balance_minor,
      }));
    const s = obj.summary ?? {};
    const retained = Number(s.retained_profit_minor ?? 0);
    if (retained !== 0) {
      equityLines.push({
        account_code: "3999",
        account_name: "Current Period Net Profit",
        amount_minor: retained,
      });
    }
    const totalEquity = Number(s.equity_minor ?? 0) + retained;
    return {
      as_of: obj.as_of ?? new Date().toISOString().slice(0, 10),
      asset_lines: assetLines,
      liability_lines: liabilityLines,
      equity_lines: equityLines,
      total_assets_minor: Number(s.assets_minor ?? 0),
      total_liabilities_minor: Number(s.liabilities_minor ?? 0),
      total_equity_minor: totalEquity,
      is_balanced: Number(s.balance_difference_minor ?? 0) === 0,
    };
  }
  return raw;
}, balanceSheetCoreSchema);
export type BalanceSheet = z.infer<typeof balanceSheetSchema>;

const cashFlowCoreSchema = z.object({
  from: z.string().nullable().optional().default(null),
  to: z.string().nullable().optional().default(null),
  operating_lines: z.array(statementLineSchema),
  investing_lines: z.array(statementLineSchema),
  financing_lines: z.array(statementLineSchema),
  operating_total_minor: z.number().int(),
  investing_total_minor: z.number().int(),
  financing_total_minor: z.number().int(),
  net_cash_change_minor: z.number().int(),
  opening_cash_minor: z.number().int(),
  closing_cash_minor: z.number().int(),
});

export const cashFlowStatementSchema = z.preprocess((raw) => {
  if (raw && typeof raw === "object" && "summary" in raw && "rows" in raw) {
    const obj = raw as {
      summary?: Record<string, unknown>;
      rows?: unknown[];
      from?: string | null;
      to?: string | null;
    };
    const s = obj.summary ?? {};
    const inflows = Number(s.cash_inflows_minor ?? 0);
    const outflows = Number(s.cash_outflows_minor ?? 0);
    const net = Number(s.net_cash_flow_minor ?? inflows - outflows);
    return {
      from: obj.from ?? null,
      to: obj.to ?? null,
      operating_lines: [
        {
          account_code: "1000-IN",
          account_name: "Cash & Bank Inflows",
          amount_minor: inflows,
        },
        {
          account_code: "1000-OUT",
          account_name: "Cash & Bank Outflows",
          amount_minor: -outflows,
        },
      ],
      investing_lines: [],
      financing_lines: [],
      operating_total_minor: net,
      investing_total_minor: 0,
      financing_total_minor: 0,
      net_cash_change_minor: net,
      opening_cash_minor: 0,
      closing_cash_minor: net,
    };
  }
  return raw;
}, cashFlowCoreSchema);
export type CashFlowStatement = z.infer<typeof cashFlowStatementSchema>;

export function canAccessAp(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("ap.view") ||
    user.permissions.includes("invoices.view") ||
    user.permissions.includes("expenses.view")
  );
}
export function canManageAp(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("ap.manage") ||
    user.permissions.includes("invoices.manage") ||
    user.permissions.includes("expenses.manage")
  );
}
export function canAccessBanking(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("banking.view") ||
    user.permissions.includes("gl.view")
  );
}
export function canManageBanking(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("banking.manage") ||
    user.permissions.includes("expenses.manage") ||
    user.permissions.includes("invoices.manage")
  );
}
export function canAccessAssets(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("assets.view") ||
    user.permissions.includes("gl.view")
  );
}
export function canManageAssets(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("assets.manage") ||
    user.permissions.includes("expenses.manage") ||
    user.permissions.includes("invoices.manage")
  );
}
export function canViewStatements(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("gl.view") ||
    user.permissions.includes("invoices.view")
  );
}

// ---------- Milestone 16: CRM Leads & Privileged TOTP 2FA ----------

export const leadStages = [
  "new",
  "contacted",
  "qualified",
  "proposal_sent",
  "won",
  "lost",
] as const;
export type LeadStage = (typeof leadStages)[number];

export const leadStageLabels: Record<LeadStage, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal_sent: "Proposal sent",
  won: "Won",
  lost: "Lost",
};

export const leadSources = [
  "website",
  "referral",
  "corporate_outreach",
  "walk_in",
  "phone",
  "other",
] as const;
export type LeadSource = (typeof leadSources)[number];

export const leadSourceLabels: Record<LeadSource, string> = {
  website: "Website",
  referral: "Referral",
  corporate_outreach: "Corporate outreach",
  walk_in: "Walk-in",
  phone: "Phone inquiry",
  other: "Other",
};

export const leadSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  contact_name: z.string(),
  company_name: z.string().nullable().optional().default(null),
  customer_type: z.enum(["individual", "corporate"]),
  email: z.string().nullable().optional().default(null),
  phone: z.string().nullable().optional().default(null),
  source: z.enum(leadSources),
  stage: z.enum(leadStages),
  vehicle_requirements: z.string().nullable().optional().default(null),
  expected_start_date: z.string().nullable().optional().default(null),
  expected_days: nonNegInt.nullable().optional().default(null),
  estimated_value_minor: nonNegInt.nullable().optional().default(null),
  assigned_to_user_id: numericId.nullable().optional().default(null),
  assigned_to_name: z.string().nullable().optional().default(null),
  next_follow_up_at: z.string().nullable().optional().default(null),
  lost_reason: z.string().nullable().optional().default(null),
  customer_id: numericId.nullable().optional().default(null),
  quotation_id: numericId.nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
  updated_at: z.string().nullable().optional().default(null),
});
export type Lead = z.infer<typeof leadSchema>;

export const twoFactorSetupSchema = z.object({
  secret: z.string(),
  otpauth_uri: z.string(),
});
export type TwoFactorSetup = z.infer<typeof twoFactorSetupSchema>;

export const twoFactorConfirmSchema = z.object({
  two_factor_enabled: z.boolean(),
  recovery_codes: z.array(z.string()),
});
export type TwoFactorConfirm = z.infer<typeof twoFactorConfirmSchema>;

export function canAccessLeads(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("leads.view") ||
    user.permissions.includes("quotations.view")
  );
}

export function canManageLeads(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("leads.manage") ||
    user.permissions.includes("quotations.manage")
  );
}

// ---------- Milestone 16.5: Complete SRS Parity Schemas ----------

export const incidentTypes = [
  "accident",
  "breakdown",
  "damage",
  "theft_vandalism",
] as const;
export type IncidentType = (typeof incidentTypes)[number];

export const incidentSeverities = [
  "minor",
  "moderate",
  "major",
  "total_loss",
] as const;
export type IncidentSeverity = (typeof incidentSeverities)[number];

export const incidentStatuses = [
  "reported",
  "assessing",
  "repairing",
  "closed",
] as const;
export type IncidentStatus = (typeof incidentStatuses)[number];

export const incidentRcaSchema = z.object({
  why_1: z.string(),
  why_2: z.string(),
  why_3: z.string(),
  why_4: z.string(),
  why_5: z.string(),
  root_cause_summary: z.string().nullable().optional().default(null),
  corrective_action: z.string(),
  preventive_action: z.string(),
  completed_by: z.string().nullable().optional().default(null),
  completed_at: z.string().nullable().optional().default(null),
});
export type IncidentRca = z.infer<typeof incidentRcaSchema>;

export const vehicleIncidentSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  vehicle_id: numericId,
  vehicle_registration: z.string().nullable().optional().default(null),
  rental_id: numericId.nullable().optional().default(null),
  incident_type: z.enum(incidentTypes),
  severity: z.enum(incidentSeverities),
  sla_tier: z.enum(slaTiers).optional().default("tier_3_moderate"),
  loto_required: z.boolean().optional().default(false),
  occurred_at: z.string(),
  triaged_at: z.string().nullable().optional().default(null),
  diagnosed_at: z.string().nullable().optional().default(null),
  parts_issued_at: z.string().nullable().optional().default(null),
  repaired_at: z.string().nullable().optional().default(null),
  gm_escalated_at: z.string().nullable().optional().default(null),
  rca_due_at: z.string().nullable().optional().default(null),
  rca: incidentRcaSchema.nullable().optional().default(null),
  location: z.string().nullable().optional().default(null),
  driver_name: z.string().nullable().optional().default(null),
  insurance_claim_number: z.string().nullable().optional().default(null),
  estimated_cost_minor: nonNegInt.nullable().optional().default(null),
  description: z.string(),
  status: z.enum(incidentStatuses),
  work_order_id: numericId.nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type VehicleIncident = z.infer<typeof vehicleIncidentSchema>;

export function canOverrideWarranty(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.roles.includes("maintenance-manager") ||
    user.roles.includes("system-administrator") ||
    user.roles.includes("company-admin")
  );
}

export function evaluateIncidentSla(
  incident: Pick<
    VehicleIncident,
    "sla_tier" | "occurred_at" | "status" | "repaired_at" | "rca_due_at" | "rca"
  >,
  nowMs = Date.now(),
) {
  const tier = incident.sla_tier ?? "tier_3_moderate";
  const spec = slaTierSpecs[tier];
  const occurredMs = new Date(incident.occurred_at).getTime();
  const endMs =
    incident.status === "closed" && incident.repaired_at
      ? new Date(incident.repaired_at).getTime()
      : nowMs;
  const elapsedHours = Number.isNaN(occurredMs)
    ? 0
    : Math.max(0, (endMs - occurredMs) / 3_600_000);
  const remainingHours = spec.mttrHours - elapsedHours;
  const slaStatus: "resolved" | "breached" | "at_risk" | "on_track" =
    incident.status === "closed"
      ? "resolved"
      : remainingHours < 0
        ? "breached"
        : remainingHours <= spec.mttrHours * 0.25
          ? "at_risk"
          : "on_track";
  const gmEscalationRequired =
    incident.status !== "closed" && elapsedHours > 24;
  const rcaRequired = spec.requiresRca;
  const rcaCompleted = Boolean(
    incident.rca?.why_1 &&
      incident.rca?.why_2 &&
      incident.rca?.why_3 &&
      incident.rca?.why_4 &&
      incident.rca?.why_5 &&
      incident.rca?.preventive_action,
  );
  const rcaDueMs = incident.rca_due_at
    ? new Date(incident.rca_due_at).getTime()
    : Number.isNaN(occurredMs)
      ? NaN
      : occurredMs + 48 * 3_600_000;
  const rcaOverdue =
    rcaRequired &&
    !rcaCompleted &&
    !Number.isNaN(rcaDueMs) &&
    nowMs > rcaDueMs;
  return {
    tier,
    spec,
    elapsedHours,
    remainingHours,
    slaStatus,
    gmEscalationRequired,
    rcaRequired,
    rcaCompleted,
    rcaOverdue,
  };
}

const vehicleComplianceSummarySchema = z.object({
  insurance_policy_number: z.string().nullable().optional().default(null),
  insurance_provider: z.string().nullable().optional().default(null),
  insurance_expires_at: z.string().nullable().optional().default(null),
  roadworthy_expires_at: z.string().nullable().optional().default(null),
  licence_expires_at: z.string().nullable().optional().default(null),
});

export const vehicleComplianceDocumentSchema = z.object({
  id: numericId,
  category: z.string().nullable().optional().default(null),
  original_name: z.string(),
  mime_type: z.string().nullable().optional().default(null),
  size: nonNegInt.nullable().optional().default(null),
  expires_at: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type VehicleComplianceDocument = z.infer<
  typeof vehicleComplianceDocumentSchema
>;

const emptyComplianceSummary = {
  insurance_policy_number: null,
  insurance_provider: null,
  insurance_expires_at: null,
  roadworthy_expires_at: null,
  licence_expires_at: null,
};

export const vehicleHistorySchema = z
  .object({
    vehicle_id: numericId,
    rentals: z
      .array(
        z
          .object({
            id: numericId,
            customer_name: z.string().nullable().optional().default(null),
            status: z.string(),
            started_at: z.string().nullable().optional(),
            handed_over_at: z.string().nullable().optional(),
            starts_at: z.string().nullable().optional(),
            returned_at: z.string().nullable().optional().default(null),
            revenue_minor: nonNegInt.nullable().optional().default(null),
          })
          .transform((r) => ({
            id: r.id,
            customer_name: r.customer_name,
            status: r.status,
            started_at: r.started_at ?? r.handed_over_at ?? r.starts_at ?? null,
            returned_at: r.returned_at,
            revenue_minor: r.revenue_minor,
          })),
      )
      .optional()
      .default([]),
    fuel: z
      .array(
        z
          .object({
            id: numericId,
            filled_at: z.string().nullable().optional(),
            fuel_date: z.string().nullable().optional(),
            litres: nonNegNumber,
            amount_minor: nonNegInt.nullable().optional().default(null),
            odometer_km: nonNegInt.nullable().optional(),
            odometer: nonNegInt.nullable().optional(),
            litres_per_100km: nonNegNumber.nullable().optional().default(null),
            is_abnormal: z.boolean().optional().default(false),
          })
          .transform((f) => ({
            id: f.id,
            filled_at: f.filled_at ?? f.fuel_date ?? "",
            litres: f.litres,
            amount_minor: f.amount_minor,
            odometer_km: f.odometer_km ?? f.odometer ?? null,
            litres_per_100km: f.litres_per_100km,
            is_abnormal: f.is_abnormal,
          })),
      )
      .optional()
      .default([]),
    work_orders: z
      .array(
        z.object({
          id: numericId,
          title: z.string(),
          status: z.string(),
          total_cost_minor: nonNegInt.nullable().optional().default(null),
          created_at: z.string().nullable().optional().default(null),
        }),
      )
      .optional()
      .default([]),
    incidents: z.array(vehicleIncidentSchema).optional().default([]),
    compliance: z
      .union([
        z.array(vehicleComplianceDocumentSchema),
        vehicleComplianceSummarySchema,
      ])
      .optional()
      .default([]),
    compliance_documents: z
      .array(vehicleComplianceDocumentSchema)
      .optional(),
  })
  .transform((raw) => {
    const compliance: z.infer<typeof vehicleComplianceSummarySchema> =
      Array.isArray(raw.compliance) ? emptyComplianceSummary : raw.compliance;
    const compliance_documents: VehicleComplianceDocument[] = Array.isArray(
      raw.compliance,
    )
      ? raw.compliance
      : (raw.compliance_documents ?? []);
    return {
      vehicle_id: raw.vehicle_id,
      rentals: raw.rentals,
      fuel: raw.fuel,
      work_orders: raw.work_orders,
      incidents: raw.incidents,
      compliance,
      compliance_documents,
    };
  });
export type VehicleHistory = z.infer<typeof vehicleHistorySchema>;

export const purchaseRequisitionStatuses = [
  "pending",
  "approved",
  "rejected",
  "converted",
] as const;
export type PurchaseRequisitionStatus =
  (typeof purchaseRequisitionStatuses)[number];

export const purchaseRequisitionSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId,
  requester_id: numericId,
  requester_name: z.string().nullable().optional().default(null),
  approver_id: numericId.nullable().optional().default(null),
  approver_name: z.string().nullable().optional().default(null),
  supplier_id: numericId.nullable().optional().default(null),
  supplier_name: z.string().nullable().optional().default(null),
  requisition_number: z.string(),
  department: z.string(),
  needed_by: z.string(),
  justification: z.string(),
  items: z.array(
    z.object({
      description: z.string(),
      quantity: numericId,
      estimated_unit_minor: nonNegInt,
    }),
  ),
  estimated_total_minor: nonNegInt,
  status: z.enum(purchaseRequisitionStatuses),
  purchase_order_id: numericId.nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
});
export type PurchaseRequisition = z.infer<typeof purchaseRequisitionSchema>;

export const supplierStatementSchema = z.object({
  supplier_id: numericId,
  supplier_name: z.string(),
  from: z.string().nullable().optional().default(null),
  to: z.string().nullable().optional().default(null),
  opening_balance_minor: z.number().int(),
  closing_balance_minor: z.number().int(),
  rows: z.array(
    z.object({
      date: z.string(),
      type: z.enum(["supplier_invoice", "supplier_payment"]),
      reference: z.string(),
      description: z.string(),
      debit_minor: nonNegInt,
      credit_minor: nonNegInt,
      balance_minor: z.number().int(),
    }),
  ),
});
export type SupplierStatement = z.infer<typeof supplierStatementSchema>;

const vatReturnCoreSchema = z.object({
  from: z.string().nullable().optional().default(null),
  to: z.string().nullable().optional().default(null),
  output_vat_minor: nonNegInt,
  credit_note_vat_minor: nonNegInt.optional().default(0),
  net_output_vat_minor: z.number().int(),
  input_vat_minor: nonNegInt,
  net_vat_payable_minor: z.number().int(),
  taxable_sales_minor: nonNegInt.optional().default(0),
  taxable_purchases_minor: nonNegInt.optional().default(0),
});

export const vatReturnSchema = z.preprocess((raw) => {
  if (raw && typeof raw === "object" && "net_vat_minor" in raw && !("net_vat_payable_minor" in raw)) {
    const obj = raw as Record<string, unknown>;
    const output = Number(obj.output_vat_minor ?? 0);
    const input = Number(obj.input_vat_minor ?? 0);
    const net = Number(obj.net_vat_minor ?? output - input);
    return {
      from: (obj.from as string | null) ?? null,
      to: (obj.to as string | null) ?? null,
      output_vat_minor: Math.max(0, output),
      credit_note_vat_minor: 0,
      net_output_vat_minor: output,
      input_vat_minor: Math.max(0, input),
      net_vat_payable_minor: net,
      taxable_sales_minor: 0,
      taxable_purchases_minor: 0,
    };
  }
  return raw;
}, vatReturnCoreSchema);
export type VatReturn = z.infer<typeof vatReturnSchema>;

export const approvalThresholdSchema = z
  .object({
    id: numericId.optional(),
    tier_order: nonNegInt.optional().default(1),
    label: z.string().nullable().optional().default(null),
    type: z.enum(approvalTypes),
    threshold_minor: nonNegInt.nullable().optional().default(null),
    min_minor: nonNegInt.nullable().optional().default(null),
    max_minor: nonNegInt.nullable().optional().default(null),
    threshold_pct: nonNegNumber.nullable().optional().default(null),
    min_pct: nonNegNumber.nullable().optional().default(null),
    max_pct: nonNegNumber.nullable().optional().default(null),
    requires_custom_terms: z.boolean().optional().default(false),
    is_international: z.boolean().optional().default(false),
    approver_role: z.string().optional(),
    approver_chain: z.array(z.string()).optional(),
    is_active: z.boolean().default(true),
  })
  .transform((raw) => {
    const chain =
      raw.approver_chain && raw.approver_chain.length > 0
        ? raw.approver_chain
        : raw.approver_role
          ? [raw.approver_role]
          : ["general-manager"];
    return {
      ...raw,
      approver_role: raw.approver_role ?? chain[0],
      approver_chain: chain,
    };
  });
export type ApprovalThreshold = z.infer<typeof approvalThresholdSchema>;

// ---------- M16.5.5 / M16.5.6 Internal Virtual Meetings & WebRTC ----------

export const meetingProviders = [
  "webrtc_native",
  "jitsi_embedded",
  "zoom",
  "teams",
  "google_meet",
] as const;
export type MeetingProvider = (typeof meetingProviders)[number];

export const selectableMeetingProviders = [
  "webrtc_native",
  "zoom",
  "teams",
  "google_meet",
] as const;

export const meetingProviderLabels: Record<MeetingProvider, string> = {
  webrtc_native: "DriveCore Video (WebRTC)",
  jitsi_embedded: "DriveCore Video (WebRTC)",
  zoom: "Zoom",
  teams: "Microsoft Teams",
  google_meet: "Google Meet",
};

export const rtcIceServerSchema = z.object({
  urls: z.union([z.string(), z.array(z.string())]),
  username: z.string().optional(),
  credential: z.string().optional(),
});
export type RtcIceServer = z.infer<typeof rtcIceServerSchema>;

export const rtcPeerSchema = z.object({
  peer_id: z.string(),
  user_id: numericId,
  name: z.string(),
  audio_enabled: z.boolean().optional().default(true),
  video_enabled: z.boolean().optional().default(true),
  screen_sharing: z.boolean().optional().default(false),
  last_seen_at: z.string(),
});
export type RtcPeer = z.infer<typeof rtcPeerSchema>;

export const rtcSignalSchema = z.object({
  id: numericId,
  from_peer_id: z.string(),
  to_peer_id: z.string(),
  type: z.enum(["offer", "answer", "ice"]),
  payload: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});
export type RtcSignal = z.infer<typeof rtcSignalSchema>;

export const rtcJoinResponseSchema = z.object({
  peer_id: z.string(),
  max_recommended_peers: z.number().int().positive().optional().default(6),
  ice_servers: z.array(rtcIceServerSchema).optional().default([]),
  peers: z.array(rtcPeerSchema).optional().default([]),
});
export type RtcJoinResponse = z.infer<typeof rtcJoinResponseSchema>;

export const rtcSignalsResponseSchema = z.object({
  peers: z.array(rtcPeerSchema).optional().default([]),
  signals: z.array(rtcSignalSchema).optional().default([]),
});
export type RtcSignalsResponse = z.infer<typeof rtcSignalsResponseSchema>;

// ---------- M16.5.6 Company Email / SMTP Settings ----------

export const mailProviders = [
  "google_workspace",
  "microsoft_365",
  "zoho",
  "resend",
  "sendgrid",
  "postmark",
  "custom_smtp",
] as const;
export type MailProvider = (typeof mailProviders)[number];

export const mailEncryptions = ["tls", "ssl", "none"] as const;
export type MailEncryption = (typeof mailEncryptions)[number];

export const companyMailSettingsSchema = z.object({
  company_id: numericId.optional(),
  provider: z.enum(mailProviders).optional().default("google_workspace"),
  host: z.string().optional().default(""),
  port: z.number().int().min(1).max(65535).optional().default(587),
  encryption: z.enum(mailEncryptions).optional().default("tls"),
  username: z.string().nullable().optional().default(null),
  has_password: z.boolean().optional().default(false),
  from_name: z.string().optional().default(""),
  from_address: z.string().optional().default(""),
  is_enabled: z.boolean().optional().default(false),
  last_tested_at: z.string().nullable().optional().default(null),
  last_test_status: z
    .enum(["passed", "failed"])
    .nullable()
    .optional()
    .default(null),
});
export type CompanyMailSettings = z.infer<typeof companyMailSettingsSchema>;

export const companyMailTestResultSchema = z.object({
  ok: z.boolean(),
  message: z.string(),
  tested_at: z.string(),
});
export type CompanyMailTestResult = z.infer<typeof companyMailTestResultSchema>;

export const meetingStatuses = [
  "scheduled",
  "live",
  "ended",
  "cancelled",
] as const;
export type MeetingStatus = (typeof meetingStatuses)[number];

export const meetingRsvpStatuses = [
  "pending",
  "accepted",
  "tentative",
  "declined",
] as const;
export type MeetingRsvpStatus = (typeof meetingRsvpStatuses)[number];

export const meetingRelatedEntityTypes = [
  "rental",
  "work_order",
  "incident",
  "customer",
  "vehicle",
  "quotation",
  "invoice",
] as const;
export type MeetingRelatedEntityType =
  (typeof meetingRelatedEntityTypes)[number];

export const meetingParticipantSchema = z.object({
  user_id: numericId,
  name: z.string(),
  email: z.string(),
  rsvp_status: z.enum(meetingRsvpStatuses),
  responded_at: z.string().nullable().optional().default(null),
});
export type MeetingParticipant = z.infer<typeof meetingParticipantSchema>;

const rawMeetingSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  organizer_user_id: numericId,
  organizer_name: z.string().optional(),
  organizer: z
    .object({ id: numericId, name: z.string() })
    .nullable()
    .optional(),
  title: z.string(),
  agenda: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  provider: z.enum(meetingProviders),
  room_slug: z.string().nullable().optional().default(null),
  join_url: z.string().nullable().optional().default(""),
  starts_at: z.string(),
  ends_at: z.string(),
  status: z.enum(meetingStatuses),
  channel: z.enum(messageChannels).nullable().optional().default(null),
  related_entity_type: z
    .enum(meetingRelatedEntityTypes)
    .nullable()
    .optional()
    .default(null),
  related_entity_id: numericId.nullable().optional().default(null),
  minutes: z.string().nullable().optional().default(null),
  participants: z.array(meetingParticipantSchema).optional(),
  invitees: z
    .array(
      z.object({
        id: numericId,
        name: z.string(),
        email: z.string().optional(),
      }),
    )
    .optional(),
  invitee_ids: z.array(numericId).optional(),
  created_at: z.string(),
  updated_at: z.string().nullable().optional().default(null),
});

export const meetingSchema = rawMeetingSchema.transform((raw) => {
  const participants: MeetingParticipant[] = raw.participants
    ? raw.participants
    : raw.invitees
      ? raw.invitees.map((u) => ({
          user_id: u.id,
          name: u.name,
          email: u.email ?? "",
          rsvp_status: "pending" as const,
          responded_at: null,
        }))
      : (raw.invitee_ids ?? []).map((uid) => ({
          user_id: uid,
          name: `User #${uid}`,
          email: "",
          rsvp_status: "pending" as const,
          responded_at: null,
        }));

  return {
    id: raw.id,
    company_id: raw.company_id,
    branch_id: raw.branch_id ?? null,
    organizer_user_id: raw.organizer_user_id,
    organizer_name:
      raw.organizer_name ??
      raw.organizer?.name ??
      `User #${raw.organizer_user_id}`,
    title: raw.title,
    agenda: raw.agenda ?? raw.description ?? null,
    provider: raw.provider,
    room_slug: raw.room_slug ?? null,
    join_url: raw.join_url ?? "",
    starts_at: raw.starts_at,
    ends_at: raw.ends_at,
    status: raw.status,
    channel: raw.channel ?? null,
    related_entity_type: raw.related_entity_type ?? null,
    related_entity_id: raw.related_entity_id ?? null,
    minutes: raw.minutes ?? null,
    participants,
    created_at: raw.created_at,
    updated_at: raw.updated_at ?? null,
  };
});
export type LiveMeeting = z.infer<typeof meetingSchema>;

export function canAccessMeetings(user: User): boolean {
  return (
    user.is_platform_admin ||
    user.permissions.includes("meetings.view") ||
    user.permissions.includes("meetings.manage") ||
    user.permissions.includes("messages.view") ||
    isDriverRole(user)
  );
}

export function canManageMeetings(user: User): boolean {
  if (isDriverRole(user) && !user.permissions.includes("meetings.manage")) {
    return false;
  }
  return (
    user.is_platform_admin ||
    user.permissions.includes("meetings.manage") ||
    user.permissions.includes("messages.send")
  );
}

export function checkPasswordStrength(password: string) {
  const minLength = password.length >= 10;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  return {
    minLength,
    hasLetter,
    hasNumber,
    valid: minLength && hasLetter && hasNumber,
  };
}

export function safeLoginReturn(raw: string | null) {
  if (!raw || raw.length > 2000 || /[\\\x00-\x20]/.test(raw))
    return "/companies";
  try {
    const url = new URL(raw, "https://drivecore.invalid");
    if (
      url.origin !== "https://drivecore.invalid" ||
      !/^\/companies(?:\/|$)/.test(url.pathname) ||
      /%2f|%5c/i.test(url.pathname)
    )
      return "/companies";
    return url.pathname + url.search;
  } catch {
    return "/companies";
  }
}

// --- Milestone 20: Sales Commissions, Executive Maintenance KPIs, Scheduled Reports, Telematics & QR/Barcode ---

export const salesTargetSchema = z.object({
  id: numericId,
  company_id: numericId,
  user_id: numericId,
  user_name: z.string(),
  role: z.string().optional().default("business-accounts-manager"),
  quarter_label: z.string(),
  target_revenue_minor: nonNegInt,
  collected_revenue_minor: nonNegInt.optional().default(0),
  achievement_pct: z.number().nonnegative().optional().default(0),
  bonus_eligible: z.boolean().optional().default(false),
});
export type SalesTarget = z.infer<typeof salesTargetSchema>;

export const commissionLineSchema = z.object({
  id: numericId,
  invoice_id: numericId,
  invoice_number: z.string(),
  rental_id: numericId.nullable().optional().default(null),
  vehicle_id: numericId,
  vehicle_registration: z.string(),
  asset_class: z.enum(["vehicle", "heavy_equipment"]).default("vehicle"),
  ownership_type: z.enum(["company_owned", "third_party"]).default("company_owned"),
  collected_net_minor: nonNegInt,
  finder_user_id: numericId.nullable().optional().default(null),
  finder_name: z.string().nullable().optional().default(null),
  finder_rate_pct: z.number().nonnegative(),
  finder_amount_minor: nonNegInt,
  manager_user_id: numericId.nullable().optional().default(null),
  manager_name: z.string().nullable().optional().default(null),
  manager_rate_pct: z.number().nonnegative(),
  manager_amount_minor: nonNegInt,
  cap_limit_minor: nonNegInt,
  cap_applied: z.boolean().optional().default(false),
  capped_total_minor: nonNegInt,
  quarterly_bonus_minor: nonNegInt.optional().default(0),
});
export type CommissionLine = z.infer<typeof commissionLineSchema>;

export const commissionRunSchema = z.object({
  id: numericId,
  company_id: numericId,
  period_label: z.string(),
  quarter_label: z.string(),
  status: z.enum([
    "draft",
    "pending_approval",
    "approved",
    "rejected",
    "finalized",
  ]),
  total_eligible_revenue_minor: nonNegInt,
  total_commission_minor: nonNegInt,
  total_bonus_minor: nonNegInt,
  grand_total_minor: nonNegInt,
  approval_request_id: numericId.nullable().optional().default(null),
  approval_status: z.string().nullable().optional().default(null),
  approval_steps: z
    .array(
      z.object({
        step_order: nonNegInt,
        role: z.string(),
        status: z.enum(["pending", "approved", "rejected", "skipped"]),
        approver_id: numericId.nullable().optional().default(null),
        approver_name: z.string().nullable().optional().default(null),
        decided_at: z.string().nullable().optional().default(null),
        notes: z.string().nullable().optional().default(null),
      }),
    )
    .optional()
    .default([]),
  gl_journal_entry_id: numericId.nullable().optional().default(null),
  calculated_by_name: z.string().nullable().optional().default(null),
  finalized_by_name: z.string().nullable().optional().default(null),
  finalized_at: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional().default(null),
  lines: z.array(commissionLineSchema).optional().default([]),
});
export type CommissionRun = z.infer<typeof commissionRunSchema>;

export function calculateSopCommissionDeal(params: {
  collectedNetMinor: number;
  ownershipType: "company_owned" | "third_party";
  assetClass: "vehicle" | "heavy_equipment";
}) {
  const ratePct = params.ownershipType === "third_party" ? 10 : 3;
  const capLimitMinor =
    params.assetClass === "heavy_equipment" ? 10_000_000 : 5_000_000;
  const rawFinder = Math.round((params.collectedNetMinor * ratePct) / 100);
  const rawManager = Math.round((params.collectedNetMinor * ratePct) / 100);
  const rawTotal = rawFinder + rawManager;
  if (rawTotal <= capLimitMinor) {
    return {
      finderRatePct: ratePct,
      managerRatePct: ratePct,
      finderAmountMinor: rawFinder,
      managerAmountMinor: rawManager,
      capLimitMinor,
      capApplied: false,
      cappedTotalMinor: rawTotal,
    };
  }
  const scaledFinder = Math.floor(capLimitMinor / 2);
  const scaledManager = capLimitMinor - scaledFinder;
  return {
    finderRatePct: ratePct,
    managerRatePct: ratePct,
    finderAmountMinor: scaledFinder,
    managerAmountMinor: scaledManager,
    capLimitMinor,
    capApplied: true,
    cappedTotalMinor: capLimitMinor,
  };
}

export const maintenanceKpiScorecardSchema = z.object({
  availability_pct: z.number(),
  pmc_pct: z.number(),
  mtbf_hours: z.number(),
  mttr_hours: z.number(),
  first_pick_spares_pct: z.number(),
  downtime_reduction_pct: z.number(),
  scheduled_pct: z.number(),
  unscheduled_pct: z.number(),
  rav_threshold_pct: z.number().default(50),
  category_availability: z
    .array(
      z.object({
        category: z.string(),
        total: nonNegInt,
        available: nonNegInt,
        availability_pct: z.number(),
      }),
    )
    .default([]),
  asset_economics: z
    .array(
      z.object({
        vehicle_id: numericId,
        registration: z.string(),
        make_model: z.string(),
        asset_class: z.string(),
        replacement_value_minor: nonNegInt,
        cumulative_maintenance_minor: nonNegInt,
        maint_pct_of_rav: z.number(),
        cost_per_km_minor: nonNegInt.nullable().optional().default(null),
        cost_per_hour_minor: nonNegInt.nullable().optional().default(null),
        recommend_replacement: z.boolean(),
        fixed_asset_id: numericId.nullable().optional().default(null),
      }),
    )
    .default([]),
  hydraulic_electrical_watchlist: z
    .array(
      z.object({
        vehicle_id: numericId,
        registration: z.string(),
        make_model: z.string(),
        risk_system: z.enum(["hydraulic", "electrical", "hydraulic_and_electrical"]),
        risk_level: z.enum(["high", "moderate"]),
        open_issues_count: nonNegInt,
        reason: z.string(),
      }),
    )
    .default([]),
  dealer_scorecards: z
    .array(
      z.object({
        dealer_name: z.string(),
        total_work_orders: nonNegInt,
        completed_work_orders: nonNegInt,
        open_work_orders: nonNegInt,
        avg_turnaround_hours: z.number(),
        sla_compliance_pct: z.number(),
        total_spend_minor: nonNegInt,
      }),
    )
    .default([]),
});
export type MaintenanceKpiScorecard = z.infer<
  typeof maintenanceKpiScorecardSchema
>;

export const scheduledReportSchema = z.object({
  id: numericId,
  company_id: numericId,
  report_key: z.enum([
    "daily_handover",
    "daily_maintenance",
    "weekly_exec_maintenance",
    "monthly_exec_kpi_pack",
    "monthly_bank_reconciliation",
    "quarterly_dealer_strategic",
  ]),
  title: z.string(),
  sop_deadline: z.string(),
  cadence: z.enum(["daily", "weekly", "monthly", "quarterly"]),
  recipients: z.array(z.string()).default([]),
  is_active: z.boolean().default(true),
  last_run_at: z.string().nullable().optional().default(null),
  last_status: z.string().nullable().optional().default(null),
  last_dispatched_by_name: z.string().nullable().optional().default(null),
});
export type ScheduledReport = z.infer<typeof scheduledReportSchema>;

export const geofenceSchema = z.object({
  id: numericId,
  company_id: numericId,
  branch_id: numericId.nullable().optional().default(null),
  name: z.string(),
  center_lat: z.number(),
  center_lng: z.number(),
  radius_km: z.number().positive(),
  assigned_vehicle_ids: z.array(numericId).default([]),
  alert_on_exit: z.boolean().default(true),
  is_active: z.boolean().default(true),
});
export type Geofence = z.infer<typeof geofenceSchema>;

export const telematicsSnapshotSchema = z.object({
  vehicle_id: numericId,
  registration: z.string(),
  make_model: z.string(),
  asset_class: z.string().default("vehicle"),
  gps_device_id: z.string().nullable().optional().default(null),
  latitude: z.number(),
  longitude: z.number(),
  speed_kmh: z.number().nonnegative(),
  heading_deg: z.number().nonnegative().default(0),
  ignition_on: z.boolean(),
  odometer_km: nonNegInt,
  engine_hours: nonNegNumber,
  fuel_level_pct: z.number().min(0).max(100),
  battery_voltage: z.number().nonnegative().default(24),
  ecu_fault_codes: z.array(z.string()).default([]),
  geofence_status: z.enum(["inside", "outside", "unassigned"]),
  geofence_name: z.string().nullable().optional().default(null),
  last_ping_at: z.string(),
  provider: z.string().default("Teltonika-FMB920"),
});
export type TelematicsSnapshot = z.infer<typeof telematicsSnapshotSchema>;

export const telematicsAlertSchema = z.object({
  id: numericId,
  company_id: numericId,
  vehicle_id: numericId,
  vehicle_registration: z.string(),
  alert_type: z.enum([
    "geofence_breach",
    "fuel_loss",
    "overspeed",
    "ecu_fault",
  ]),
  severity: z.enum(["critical", "warning"]),
  message: z.string(),
  latitude: z.number().nullable().optional().default(null),
  longitude: z.number().nullable().optional().default(null),
  value_detail: z.string().nullable().optional().default(null),
  status: z.enum(["open", "acknowledged"]),
  incident_id: numericId.nullable().optional().default(null),
  triggered_at: z.string(),
  acknowledged_by_name: z.string().nullable().optional().default(null),
});
export type TelematicsAlert = z.infer<typeof telematicsAlertSchema>;

export const telematicsOverviewSchema = z.object({
  snapshots: z.array(telematicsSnapshotSchema).default([]),
  geofences: z.array(geofenceSchema).default([]),
  alerts: z.array(telematicsAlertSchema).default([]),
});
export type TelematicsOverview = z.infer<typeof telematicsOverviewSchema>;

export const scanResolveResultSchema = z.object({
  entity_type: z.enum(["vehicle", "part"]),
  entity_id: numericId,
  tag_code: z.string(),
  title: z.string(),
  subtitle: z.string(),
  status: z.string(),
  href: z.string(),
  meta: z.record(z.string(), z.string()).optional().default({}),
});
export type ScanResolveResult = z.infer<typeof scanResolveResultSchema>;

export function formatAssetTagCode(
  companyId: number | string,
  vehicleId: number,
  registration: string,
): string {
  const clean = registration.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  return `DC-AST-${companyId}-${vehicleId}-${clean}`;
}

export function formatPartTagCode(
  companyId: number | string,
  partId: number,
  sku: string,
): string {
  const clean = sku.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  return `DC-PRT-${companyId}-${partId}-${clean}`;
}
