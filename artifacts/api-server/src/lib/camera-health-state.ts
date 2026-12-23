import { createHash } from "node:crypto";
import { pool } from "@workspace/db";

export type Observation = {
  observedAt: string;
  connectionState: string | null;
  recordingState: string | null;
  enabled: boolean | null;
  vendorStatus: string | null;
  lastMotion: string | null;
  source: string;
};

export type OutageEpisode = {
  startedAt: string;
  lastConfirmedOffline: string;
  endedAt: string | null;
};

export type Camera = {
  id: string;
  environment: string;
  platform: string;
  sourceSystem: string;
  vendorCameraId: string;
  siteCode: string;
  siteName: string;
  nvrId: string;
  nvrName: string;
  cameraName: string;
  ipAddress: string | null;
  macAddress: string | null;
  observations: Observation[];
  outageHistory: OutageEpisode[];
  nvrCollectionState: string;
};

export type Ticket = {
  id: string;
  cameraIdentifier: string;
  environment: string;
  source: string;
  ticketKey: string;
  status: string;
  openedAt: string | null;
  resolvedAt: string | null;
  url: string | null;
};

export type Source = {
  id: string;
  platform: string;
  environment: string;
  sourceType: string;
  alias: string;
  setupState: string;
  collectionState: string;
  ingestionMethod: string;
  lastAttempt: string | null;
  lastSuccess: string | null;
  recordsReceived: number;
  note: string;
};

export type ImportRecord = {
  id: string;
  type: string;
  filename: string;
  importedAt: string;
  observedAt: string | null;
  accepted: number;
  skipped: number;
  review: number;
  result: string;
};

export type ValidationReview = {
  id: string;
  siteCode: string;
  siteName: string;
  observedAt: string;
  dashboardCount: number;
  securityDeskCount: number;
  match: boolean;
  reviewerNote: string;
  comparisons: Array<Record<string, unknown>>;
};

export type DashboardState = {
  demoMode: true;
  demoObservedAt: string;
  jiraAvailable: boolean;
  cameras: Camera[];
  tickets: Ticket[];
  sources: Source[];
  imports: ImportRecord[];
  validations: ValidationReview[];
};

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const hoursAgo = (hours: number) => minutesAgo(hours * 60);
const daysAgo = (days: number) => hoursAgo(days * 24);

function makeCamera(
  id: string,
  fields: Omit<Camera, "id" | "observations" | "outageHistory" | "nvrCollectionState"> & {
    observedAt: string;
    connectionState: string | null;
    recordingState?: string | null;
    enabled?: boolean | null;
    vendorStatus?: string | null;
    previous?: Observation[];
    nvrCollectionState?: string;
  },
): Camera {
  const { observedAt, connectionState, recordingState, enabled, vendorStatus, previous = [], nvrCollectionState = "Success", ...camera } = fields;
  return {
    id,
    ...camera,
    nvrCollectionState,
    observations: [
      ...previous,
      {
        observedAt,
        connectionState,
        recordingState: recordingState ?? "Recording",
        enabled: enabled ?? true,
        vendorStatus: vendorStatus ?? connectionState,
        lastMotion: null,
        source: camera.platform,
      },
    ],
    outageHistory: [],
  };
}

function initialState(): DashboardState {
  const cameras: Camera[] = [
    makeCamera("cam-pre-001", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-01",
      vendorCameraId: "GSC-PRE-1001", siteCode: "CR-E", siteName: "Cedar Ridge East",
      nvrId: "nvr-cr-east-01", nvrName: "CR-E-ARCH-01", cameraName: "Loading Dock North",
      ipAddress: "10.24.8.41", macAddress: null, observedAt: minutesAgo(18),
      connectionState: "offline", recordingState: "Not recording", vendorStatus: "Disconnected",
    }),
    makeCamera("cam-pre-002", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-01",
      vendorCameraId: "GSC-PRE-1002", siteCode: "CR-E", siteName: "Cedar Ridge East",
      nvrId: "nvr-cr-east-01", nvrName: "CR-E-ARCH-01", cameraName: "South Lobby",
      ipAddress: "10.24.8.42", macAddress: null, observedAt: minutesAgo(24),
      connectionState: "offline", recordingState: "Not recording", vendorStatus: "Connection lost",
    }),
    makeCamera("cam-pre-003", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-01",
      vendorCameraId: "GSC-PRE-1003", siteCode: "CR-E", siteName: "Cedar Ridge East",
      nvrId: "nvr-cr-east-01", nvrName: "CR-E-ARCH-01", cameraName: "Main Entrance",
      ipAddress: "10.24.8.43", macAddress: null, observedAt: minutesAgo(8),
      connectionState: "online", recordingState: "Recording", vendorStatus: "Connected",
    }),
    makeCamera("cam-pre-004", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-01",
      vendorCameraId: "GSC-PRE-1004", siteCode: "CR-E", siteName: "Cedar Ridge East",
      nvrId: "nvr-cr-east-01", nvrName: "CR-E-ARCH-01", cameraName: "Parking Level 2",
      ipAddress: "10.24.8.44", macAddress: null, observedAt: minutesAgo(12),
      connectionState: "offline", recordingState: "Not recording", vendorStatus: "Disconnected",
      previous: [
        { observedAt: daysAgo(5), connectionState: "offline", recordingState: "Not recording", enabled: true, vendorStatus: "Disconnected", lastMotion: null, source: "Genetec Security Center" },
        { observedAt: daysAgo(4.8), connectionState: "offline", recordingState: "Not recording", enabled: true, vendorStatus: "Disconnected", lastMotion: null, source: "Genetec Security Center" },
        { observedAt: daysAgo(4), connectionState: "online", recordingState: "Recording", enabled: true, vendorStatus: "Connected", lastMotion: null, source: "Genetec Security Center" },
      ],
    }),
    makeCamera("cam-pre-005", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-02",
      vendorCameraId: "GSC-PRE-2001", siteCode: "LM-N", siteName: "Lake Meridian North",
      nvrId: "nvr-lm-north-01", nvrName: "LM-N-ARCH-01", cameraName: "Receiving Bay",
      ipAddress: "10.26.12.21", macAddress: null, observedAt: hoursAgo(3),
      connectionState: "offline", recordingState: "Not recording", vendorStatus: "Disconnected",
      nvrCollectionState: "Failed",
    }),
    makeCamera("cam-pre-006", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-02",
      vendorCameraId: "GSC-PRE-2002", siteCode: "LM-N", siteName: "Lake Meridian North",
      nvrId: "nvr-lm-north-01", nvrName: "LM-N-ARCH-01", cameraName: "East Corridor",
      ipAddress: "10.26.12.22", macAddress: null, observedAt: hoursAgo(2.5),
      connectionState: "offline", recordingState: "Not recording", vendorStatus: "Unavailable",
      nvrCollectionState: "Failed",
    }),
    makeCamera("cam-pre-007", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-02",
      vendorCameraId: "GSC-PRE-2003", siteCode: "LM-N", siteName: "Lake Meridian North",
      nvrId: "nvr-lm-north-01", nvrName: "LM-N-ARCH-01", cameraName: "Staff Entrance",
      ipAddress: "10.26.12.23", macAddress: null, observedAt: hoursAgo(2),
      connectionState: "offline", recordingState: "Not recording", vendorStatus: "Disconnected",
      nvrCollectionState: "Failed",
    }),
    makeCamera("cam-pre-008", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-01",
      vendorCameraId: "GSC-PRE-1008", siteCode: "CR-E", siteName: "Cedar Ridge East",
      nvrId: "nvr-cr-east-01", nvrName: "CR-E-ARCH-01", cameraName: "Service Hall",
      ipAddress: "10.24.8.48", macAddress: null, observedAt: minutesAgo(8),
      connectionState: null, recordingState: null, vendorStatus: "Status not supplied",
    }),
    makeCamera("cam-pre-009", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-01",
      vendorCameraId: "GSC-PRE-1009", siteCode: "CR-E", siteName: "Cedar Ridge East",
      nvrId: "nvr-cr-east-01", nvrName: "CR-E-ARCH-01", cameraName: "Legacy West Door",
      ipAddress: "10.24.8.49", macAddress: null, observedAt: minutesAgo(6),
      connectionState: "offline", recordingState: "Not recording", enabled: false, vendorStatus: "Disabled",
    }),
    makeCamera("cam-pre-010", {
      environment: "PRE", platform: "Genetec Security Center", sourceSystem: "PRE-ARCHIVER-01",
      vendorCameraId: "GSC-PRE-1010", siteCode: "CR-E", siteName: "Cedar Ridge East",
      nvrId: "nvr-cr-east-01", nvrName: "CR-E-ARCH-01", cameraName: "Elevator North",
      ipAddress: "10.24.8.50", macAddress: null, observedAt: minutesAgo(14),
      connectionState: "online", recordingState: "Error", vendorStatus: "Connected",
    }),
    makeCamera("cam-pre-011", {
      environment: "PRE", platform: "exacqVision Enterprise", sourceSystem: "EX-CR-EM-01",
      vendorCameraId: "EX-PRE-0301", siteCode: "LM-S", siteName: "Lake Meridian South",
      nvrId: "nvr-lm-south-ex-01", nvrName: "LM-S-EX-01", cameraName: "Loading Dock North",
      ipAddress: "10.27.9.41", macAddress: "02:00:00:00:03:01", observedAt: minutesAgo(22),
      connectionState: "offline", recordingState: "Not recording", vendorStatus: "Camera unreachable",
    }),
    makeCamera("cam-prod-001", {
      environment: "PROD", platform: "Genetec Security Center", sourceSystem: "PROD-ARCHIVER-01",
      vendorCameraId: "GSC-PROD-3001", siteCode: "FW-C", siteName: "Fairwater Central",
      nvrId: "nvr-fw-central-01", nvrName: "FW-C-ARCH-01", cameraName: "Lobby Overview",
      ipAddress: "10.44.4.31", macAddress: null, observedAt: minutesAgo(11),
      connectionState: "online", recordingState: "Recording", vendorStatus: "Connected",
    }),
    makeCamera("cam-prod-002", {
      environment: "PROD", platform: "exacqVision Professional", sourceSystem: "FW-C-EDGE-02",
      vendorCameraId: "EX-PROD-0902", siteCode: "FW-C", siteName: "Fairwater Central",
      nvrId: "nvr-fw-edge-02", nvrName: "FW-C-EDGE-02", cameraName: "Perimeter East",
      ipAddress: "10.44.6.92", macAddress: "02:00:00:00:09:02", observedAt: minutesAgo(16),
      connectionState: "offline", recordingState: "Not recording", vendorStatus: "Disconnected",
    }),
    makeCamera("cam-prod-003", {
      environment: "PROD", platform: "exacqVision Enterprise", sourceSystem: "FW-C-EM-01",
      vendorCameraId: "EX-PROD-0303", siteCode: "FW-C", siteName: "Fairwater Central",
      nvrId: "nvr-fw-enterprise-01", nvrName: "FW-C-ENT-01", cameraName: "North Stairwell",
      ipAddress: "10.44.5.33", macAddress: "02:00:00:00:03:33", observedAt: minutesAgo(17),
      connectionState: "online", recordingState: "Recording", vendorStatus: "Online",
    }),
  ];
  for (const camera of cameras) camera.outageHistory = buildOutageHistory(camera.observations);

  return {
    demoMode: true,
    demoObservedAt: minutesAgo(9),
    jiraAvailable: true,
    cameras,
    tickets: [
      { id: "ticket-1", cameraIdentifier: "GSC-PRE-1001", environment: "PRE", source: "Genetec Security Center", ticketKey: "ESRC-4182", status: "In Progress", openedAt: minutesAgo(14), resolvedAt: null, url: null },
      { id: "ticket-recovered", cameraIdentifier: "GSC-PRE-1003", environment: "PRE", source: "Genetec Security Center", ticketKey: "ESRC-3874", status: "Resolved", openedAt: daysAgo(2), resolvedAt: daysAgo(1), url: null },
      { id: "ticket-2", cameraIdentifier: "GSC-PRE-1004", environment: "PRE", source: "Genetec Security Center", ticketKey: "ESRC-3901", status: "Resolved", openedAt: daysAgo(5), resolvedAt: daysAgo(4), url: null },
      { id: "ticket-3", cameraIdentifier: "GSC-PRE-2001", environment: "PRE", source: "Genetec Security Center", ticketKey: "ESRC-4201", status: "Resolved", openedAt: daysAgo(4), resolvedAt: daysAgo(3), url: null },
    ],
    sources: [
      { id: "genetec-pre-sql", platform: "Genetec Security Center", environment: "PRE", sourceType: "SQL reporting view", alias: "PRE SQL — endpoint pending", setupState: "Demo", collectionState: "Success", ingestionMethod: "Sample Genetec adapter", lastAttempt: minutesAgo(9), lastSuccess: minutesAgo(9), recordsReceived: 11, note: "DBA and Genetec Engineering to confirm approved views for inventory, connection state and event timestamps." },
      { id: "genetec-prod-sql", platform: "Genetec Security Center", environment: "PROD", sourceType: "SQL reporting view", alias: "PROD SQL — access pending", setupState: "Planned", collectionState: "Never run", ingestionMethod: "Read-only SQL adapter (pending)", lastAttempt: null, lastSuccess: null, recordsReceived: 0, note: "Production service account, AD group and reporting views are pending validation." },
      { id: "genetec-nvr-inventory", platform: "Genetec Security Center", environment: "PRE / PROD", sourceType: "NVR inventory", alias: "Fictional demo recorder inventory", setupState: "Demo", collectionState: "Partial", ingestionMethod: "Seeded inventory", lastAttempt: minutesAgo(31), lastSuccess: minutesAgo(31), recordsReceived: 5, note: "One PRE recorder collection failed; camera observations remain unchanged and are marked stale." },
      { id: "exacq-em", platform: "exacqVision Enterprise", environment: "PRE / PROD", sourceType: "Enterprise Manager", alias: "exacq-em.example.invalid", setupState: "Planned", collectionState: "Never run", ingestionMethod: "Pending Engineering validation", lastAttempt: null, lastSuccess: null, recordsReceived: 0, note: "Endpoint, reporting interface, build and NVR coverage are not yet confirmed." },
      { id: "exacq-enterprise-csv", platform: "exacqVision Enterprise", environment: "PRE / PROD", sourceType: "NVR CSV export", alias: "Operator file import", setupState: "Demo", collectionState: "Success", ingestionMethod: "CSV upload", lastAttempt: minutesAgo(28), lastSuccess: minutesAgo(28), recordsReceived: 4, note: "Use the sample export to validate field mapping and timestamps." },
      { id: "exacq-pro-csv", platform: "exacqVision Professional", environment: "PROD", sourceType: "Dated NVR CSV export", alias: "Per-recorder CSV import", setupState: "Demo", collectionState: "Success", ingestionMethod: "CSV upload", lastAttempt: minutesAgo(16), lastSuccess: minutesAgo(16), recordsReceived: 1, note: "Automated collection remains pending build-, license- and interface-specific Engineering approval." },
      { id: "jira-pre", platform: "Jira", environment: "PRE", sourceType: "Incident connector", alias: "ESRC project — demo", setupState: "Demo", collectionState: "Success", ingestionMethod: "Sample incident data / CSV upload", lastAttempt: minutesAgo(12), lastSuccess: minutesAgo(12), recordsReceived: 3, note: "Demo only; this app does not create tickets, send email or call the MM tool." },
      { id: "jira-prod", platform: "Jira", environment: "PROD", sourceType: "Incident connector", alias: "ESRC project — access pending", setupState: "Planned", collectionState: "Never run", ingestionMethod: "Approved read connector (pending)", lastAttempt: null, lastSuccess: null, recordsReceived: 0, note: "PROD Jira access and refresh are not configured; ticket state is shown as unavailable." },
    ],
    imports: [],
    validations: [],
  };
}

export function buildOutageHistory(observations: Observation[]): OutageEpisode[] {
  const history: OutageEpisode[] = [];
  const sorted = [...observations].sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
  let active: OutageEpisode | null = null;
  for (const observation of sorted) {
    const status = observation.connectionState?.toLowerCase();
    if (observation.enabled === false) continue;
    if (status === "offline" || status === "disconnected") {
      if (!active) {
        active = { startedAt: observation.observedAt, lastConfirmedOffline: observation.observedAt, endedAt: null };
        history.push(active);
      } else {
        active.lastConfirmedOffline = observation.observedAt;
      }
    } else if ((status === "online" || status === "connected") && active) {
      active.endedAt = observation.observedAt;
      active = null;
    }
  }
  return history;
}

export function currentObservation(camera: Camera): Observation | undefined {
  return [...camera.observations].sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))[0];
}

function appendMissingById<T extends { id: string }>(current: T[], defaults: T[]): T[] {
  const existingIds = new Set(current.map((row) => row.id));
  return [...current, ...defaults.filter((row) => !existingIds.has(row.id))];
}

const DEMO_CAMERA_OFFSETS_MINUTES: Record<string, number> = {
  "cam-pre-001": 18,
  "cam-pre-002": 24,
  "cam-pre-003": 8,
  "cam-pre-004": 12,
  "cam-pre-008": 8,
  "cam-pre-009": 6,
  "cam-pre-010": 14,
  "cam-pre-011": 22,
  "cam-prod-001": 11,
  "cam-prod-002": 16,
  "cam-prod-003": 17,
};

export function refreshDemoSnapshot(state: DashboardState): void {
  const observedAt = new Date().toISOString();
  state.demoObservedAt = observedAt;
  for (const source of state.sources) {
    if (source.setupState === "Demo" && source.collectionState === "Success") {
      source.lastAttempt = observedAt;
      source.lastSuccess = observedAt;
    }
  }
  for (const camera of state.cameras) {
    const offset = DEMO_CAMERA_OFFSETS_MINUTES[camera.id];
    if (offset === undefined || camera.nvrCollectionState === "Failed") continue;
    const latest = currentObservation(camera);
    if (!latest) continue;
    latest.observedAt = minutesAgo(offset);
    camera.outageHistory = buildOutageHistory(camera.observations);
  }
  const openSeedTicket = state.tickets.find((ticket) => ticket.id === "ticket-1");
  const currentOutage = state.cameras
    .find((camera) => camera.id === "cam-pre-001")
    ?.outageHistory.find((episode) => !episode.endedAt);
  if (openSeedTicket && currentOutage) {
    openSeedTicket.openedAt = minutesAgo(Math.max(1, DEMO_CAMERA_OFFSETS_MINUTES["cam-pre-001"] - 4));
  }
}

export function healthCategory(camera: Camera, freshnessMinutes = 45): string {
  const current = currentObservation(camera);
  if (current?.enabled === false) return "Disabled";
  if (!current) return "Unknown";
  if (Date.now() - Date.parse(current.observedAt) > freshnessMinutes * 60_000) return "Stale";
  if (!current.connectionState) return "Unknown";
  const status = current.connectionState.toLowerCase();
  if (status === "offline" || status === "disconnected") return "Offline";
  if (status === "online" || status === "connected") return "Online";
  return "Unknown";
}

export function makeStableId(identity: string): string {
  return `cam-${createHash("sha256").update(identity).digest("hex").slice(0, 16)}`;
}

export async function getState(): Promise<DashboardState> {
  const selected = await pool.query<{ payload: DashboardState }>(
    "SELECT payload FROM camera_dashboard_state WHERE id = $1",
    ["demo"],
  );
  if (selected.rows[0]) {
    const payload: unknown = selected.rows[0].payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("Camera dashboard state is not a valid object");
    }
    const state = payload as DashboardState;
    let changed = false;
    const ensureArray = <T>(value: unknown, field: string): T[] => {
      if (value === undefined || value === null) {
        changed = true;
        return [];
      }
      if (!Array.isArray(value)) throw new Error(`Camera dashboard state field "${field}" must be an array`);
      return value as T[];
    };
    state.cameras = ensureArray<Camera>(state.cameras, "cameras");
    state.tickets = ensureArray<Ticket>(state.tickets, "tickets");
    state.sources = ensureArray<Source>(state.sources, "sources");
    state.imports = ensureArray<ImportRecord>(state.imports, "imports");
    state.validations = ensureArray<ValidationReview>(state.validations, "validations");
    if (state.demoMode !== true) {
      state.demoMode = true;
      changed = true;
    }
    if (typeof state.demoObservedAt !== "string" || !state.demoObservedAt) {
      state.demoObservedAt = new Date().toISOString();
      changed = true;
    }
    if (typeof state.jiraAvailable !== "boolean") {
      state.jiraAvailable = true;
      changed = true;
    }
    if (state.cameras.length === 0) {
      const demo = initialState();
      state.cameras = appendMissingById(state.cameras, demo.cameras);
      state.tickets = appendMissingById(state.tickets, demo.tickets);
      state.sources = appendMissingById(state.sources, demo.sources);
      changed = true;
    }
    const duplicateNameCamera = state.cameras.find((camera) => camera.id === "cam-pre-011");
    const recoveredCamera = state.cameras.find((camera) => camera.id === "cam-pre-003");
    const failedRecorderCamera = state.cameras.find((camera) => camera.id === "cam-pre-007");
    const legacyJiraSource = state.sources.find((source) =>
      source.platform === "Jira" && source.environment.includes("PRE") && source.environment.includes("PROD"),
    );
    const needsDemoSeedUpgrade = Boolean(duplicateNameCamera && duplicateNameCamera.siteCode !== "LM-S");
    if (needsDemoSeedUpgrade && duplicateNameCamera) {
      duplicateNameCamera.siteCode = "LM-S";
      duplicateNameCamera.siteName = "Lake Meridian South";
      duplicateNameCamera.nvrId = "nvr-lm-south-ex-01";
      duplicateNameCamera.nvrName = "LM-S-EX-01";
      duplicateNameCamera.ipAddress = "10.27.9.41";
      changed = true;
    }
    if (needsDemoSeedUpgrade && recoveredCamera) {
      const current = currentObservation(recoveredCamera);
      if (current && Date.now() - Date.parse(current.observedAt) > 45 * 60_000) {
        const matching = recoveredCamera.observations.find((observation) => observation === current);
        if (matching) matching.observedAt = minutesAgo(8);
        recoveredCamera.outageHistory = buildOutageHistory(recoveredCamera.observations);
        changed = true;
      }
    }
    if (failedRecorderCamera && failedRecorderCamera.nvrCollectionState !== "Failed") {
      failedRecorderCamera.nvrCollectionState = "Failed";
      const latest = currentObservation(failedRecorderCamera);
      if (latest) latest.observedAt = hoursAgo(2);
      failedRecorderCamera.outageHistory = buildOutageHistory(failedRecorderCamera.observations);
      changed = true;
    }
    if (!state.tickets.some((ticket) => ticket.id === "ticket-recovered")) {
      state.tickets.push({
        id: "ticket-recovered",
        cameraIdentifier: "GSC-PRE-1003",
        environment: "PRE",
        source: "Genetec Security Center",
        ticketKey: "ESRC-3874",
        status: "Resolved",
        openedAt: daysAgo(2),
        resolvedAt: daysAgo(1),
        url: null,
      });
      changed = true;
    }
    if (legacyJiraSource) {
      legacyJiraSource.id = "jira-pre";
      legacyJiraSource.environment = "PRE";
      changed = true;
    }
    if (!state.sources.some((source) => source.id === "jira-prod")) {
      state.sources.push({
        id: "jira-prod",
        platform: "Jira",
        environment: "PROD",
        sourceType: "Incident connector",
        alias: "ESRC project — access pending",
        setupState: "Planned",
        collectionState: "Never run",
        ingestionMethod: "Approved read connector (pending)",
        lastAttempt: null,
        lastSuccess: null,
        recordsReceived: 0,
        note: "PROD Jira access and refresh are not configured; ticket state is shown as unavailable.",
      });
      changed = true;
    }
    const openSeedTicket = state.tickets.find((ticket) => ticket.id === "ticket-1");
    const currentOutage = state.cameras.find((camera) => camera.id === "cam-pre-001")?.outageHistory.find((episode) => !episode.endedAt);
    if (openSeedTicket && currentOutage && Date.parse(openSeedTicket.openedAt ?? "0") < Date.parse(currentOutage.startedAt)) {
      openSeedTicket.openedAt = minutesAgo(14);
      changed = true;
    }
    const demoAgeMs = Date.now() - Date.parse(state.demoObservedAt);
    if (!Number.isFinite(demoAgeMs) || demoAgeMs > 45 * 60_000) {
      refreshDemoSnapshot(state);
      changed = true;
    }
    if (changed) await saveState(state);
    return state;
  }

  const seed = initialState();
  await pool.query(
    "INSERT INTO camera_dashboard_state (id, payload) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO NOTHING",
    ["demo", JSON.stringify(seed)],
  );
  const result = await pool.query<{ payload: DashboardState }>(
    "SELECT payload FROM camera_dashboard_state WHERE id = $1",
    ["demo"],
  );
  if (!result.rows[0]) throw new Error("Could not initialize camera dashboard demo state");
  return result.rows[0].payload;
}

export async function saveState(state: DashboardState): Promise<void> {
  await pool.query(
    "UPDATE camera_dashboard_state SET payload = $1::jsonb, updated_at = now() WHERE id = $2",
    [JSON.stringify(state), "demo"],
  );
}

export function idFor(prefix: string): string {
  return `${prefix}-${createHash("sha256").update(`${Date.now()}-${Math.random()}`).digest("hex").slice(0, 12)}`;
}

export function categoryCounts(cameras: Camera[]): Record<string, number> {
  const counts: Record<string, number> = { online: 0, offline: 0, stale: 0, unknown: 0, disabled: 0 };
  for (const camera of cameras) counts[healthCategory(camera).toLowerCase()] += 1;
  return counts;
}

export function getTicketState(state: DashboardState, camera: Camera): {
  ticketState: string;
  ticketKey: string | null;
  ticketStatus: string | null;
  ticketUrl: string | null;
} {
  const jiraSource = state.sources.find((source) =>
    source.platform === "Jira" && (source.environment === camera.environment || source.environment.includes(camera.environment)),
  );
  if (!state.jiraAvailable || !jiraSource || jiraSource.setupState === "Planned" || ["Failed", "Never run"].includes(jiraSource.collectionState)) {
    return { ticketState: "unavailable", ticketKey: null, ticketStatus: null, ticketUrl: null };
  }
  const current = currentObservation(camera);
  const activeOutage = camera.outageHistory.find((episode) => episode.endedAt === null);
  const eligible = ticketsForCamera(state, camera)
    .filter((ticket) => {
      if (activeOutage) return !ticket.openedAt || Date.parse(ticket.openedAt) >= Date.parse(activeOutage.startedAt);
      return ticket.resolvedAt && current && Date.parse(ticket.openedAt ?? "0") <= Date.parse(current.observedAt);
    })
    .sort((a, b) => Date.parse(b.openedAt ?? "0") - Date.parse(a.openedAt ?? "0"));
  const open = eligible.find((ticket) => !ticket.resolvedAt && !/resolved|closed|done/i.test(ticket.status));
  if (open) {
    return {
      ticketState: "open",
      ticketKey: open.ticketKey,
      ticketStatus: open.status,
      ticketUrl: isValidHttpUrl(open.url) ? open.url : null,
    };
  }
  const resolved = eligible.find((ticket) => ticket.resolvedAt || /resolved|closed|done/i.test(ticket.status));
  if (resolved) {
    return {
      ticketState: healthCategory(camera) === "Offline" ? "no_match" : "resolved_history",
      ticketKey: resolved.ticketKey,
      ticketStatus: resolved.status,
      ticketUrl: isValidHttpUrl(resolved.url) ? resolved.url : null,
    };
  }
  return { ticketState: healthCategory(camera) === "Offline" ? "no_match" : "none", ticketKey: null, ticketStatus: null, ticketUrl: null };
}

export function ticketsForCamera(state: DashboardState, camera: Camera): Ticket[] {
  const candidates = state.cameras.filter((candidate) =>
    candidate.environment === camera.environment && candidate.vendorCameraId === camera.vendorCameraId,
  );
  return state.tickets
    .filter((ticket) => ticket.environment === camera.environment && ticket.cameraIdentifier === camera.vendorCameraId)
    .filter((ticket) => {
      const source = ticket.source.trim().toLowerCase();
      const genericEnvironment = /^(pre|prod|environment\s+(pre|prod))$/.test(source);
      const systemMatches = source.includes(camera.sourceSystem.toLowerCase());
      const platformMatches = camera.platform.includes("Genetec")
        ? source.includes("genetec")
        : camera.platform.includes("Professional")
          ? source.includes("exacq") && (source.includes("professional") || source.includes("non-enterprise"))
          : camera.platform.includes("Enterprise")
            ? source.includes("exacq") && source.includes("enterprise")
            : false;
      if (systemMatches || platformMatches) return true;
      return genericEnvironment && candidates.length === 1;
    });
}

export function isValidHttpUrl(value: string | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function presentCamera(state: DashboardState, camera: Camera): Record<string, unknown> {
  const current = currentObservation(camera);
  const activeOutage = camera.outageHistory.find((episode) => episode.endedAt === null);
  const ticket = getTicketState(state, camera);
  const sourceLastSuccess = latestSourceSuccess(state, camera);
  const duration = activeOutage ? Math.max(0, Date.now() - Date.parse(activeOutage.startedAt)) : null;
  return {
    id: camera.id,
    environment: camera.environment,
    platform: camera.platform,
    sourceSystem: camera.sourceSystem,
    vendorCameraId: camera.vendorCameraId,
    siteCode: camera.siteCode,
    siteName: camera.siteName,
    nvrId: camera.nvrId,
    nvrName: camera.nvrName,
    cameraName: camera.cameraName,
    ipAddress: camera.ipAddress,
    category: healthCategory(camera),
    connectionState: current?.connectionState ?? null,
    recordingState: current?.recordingState ?? null,
    enabled: current?.enabled ?? null,
    vendorStatus: current?.vendorStatus ?? null,
    observedAt: current?.observedAt ?? "",
    firstObservedOffline: activeOutage?.startedAt ?? camera.outageHistory.at(-1)?.startedAt ?? null,
    lastConfirmedOffline: activeOutage?.lastConfirmedOffline ?? camera.outageHistory.at(-1)?.lastConfirmedOffline ?? null,
    lastObservedOnline: [...camera.observations]
      .filter((observation) => ["online", "connected"].includes(observation.connectionState?.toLowerCase() ?? ""))
      .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))[0]?.observedAt ?? null,
    outageDuration: duration === null ? null : formatDuration(duration),
    ticketState: ticket.ticketState,
    ticketKey: ticket.ticketKey,
    ticketStatus: ticket.ticketStatus,
    ticketUrl: ticket.ticketUrl,
    nvrCollectionState: camera.nvrCollectionState,
    macAddress: camera.macAddress,
    lastMotion: current?.lastMotion ?? null,
    lastSuccessfulRefresh: sourceLastSuccess,
  };
}

function latestSourceSuccess(state: DashboardState, camera: Camera): string | null {
  const matches = state.sources.filter((source) =>
    (source.environment === camera.environment || source.environment.includes(camera.environment))
    && source.platform === camera.platform,
  );
  return matches.map((source) => source.lastSuccess).filter((value): value is string => Boolean(value))
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;
}

function formatDuration(ms: number): string {
  const totalMinutes = Math.floor(ms / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}
