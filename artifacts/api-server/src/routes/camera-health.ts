import { Router, type IRouter } from "express";
import {
  CreateValidationBody,
  GetCameraOverviewQueryParams,
  GetCameraParams,
  GetCameraResponse,
  ImportCameraCsvBody,
  ImportJiraCsvBody,
  ListCamerasQueryParams,
  ListCamerasResponse,
  ListImportsResponse,
  ListNvrsQueryParams,
  ListNvrsResponse,
  ListSitesQueryParams,
  ListSitesResponse,
  ListSourcesResponse,
  ListValidationsQueryParams,
  ListValidationsResponse,
} from "@workspace/api-zod";
import {
  buildOutageHistory,
  categoryCounts,
  currentObservation,
  getState,
  healthCategory,
  idFor,
  makeStableId,
  presentCamera,
  saveState,
  ticketsForCamera,
  type Camera,
  type DashboardState,
  type ImportRecord,
  type Observation,
  type Source,
  type Ticket,
  type ValidationReview,
  isValidHttpUrl,
} from "../lib/camera-health-state";

const router: IRouter = Router();
const FRESHNESS_MINUTES = 45;

function stringParam(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function envOf(value: unknown): string | undefined {
  const normalized = stringParam(value)?.toUpperCase();
  return normalized === "PRE" || normalized === "PROD" ? normalized : undefined;
}

function normalizedStatus(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const status = value.trim().toLowerCase();
  if (["online", "connected", "up", "true", "available", "ok"].includes(status)) return "online";
  if (["offline", "disconnected", "down", "false", "unavailable", "failed", "not connected"].includes(status)) return "offline";
  return value.trim();
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function field(row: Record<string, unknown>, ...names: string[]): string | null {
  const entries = Object.entries(row);
  for (const name of names) {
    const wanted = normalizeKey(name);
    const match = entries.find(([key]) => normalizeKey(key) === wanted);
    const value = match?.[1];
    if (value !== null && value !== undefined && String(value).trim()) return String(value).trim();
  }
  return null;
}

function categoryCountFor(cameras: Camera[]): Record<string, number> {
  return categoryCounts(cameras);
}

function latestTimestamp(values: Array<string | null | undefined>): string | null {
  const timestamps = values.filter((value): value is string => Boolean(value)).sort((a, b) => Date.parse(b) - Date.parse(a));
  return timestamps[0] ?? null;
}

function sourceFreshness(state: DashboardState, environment: string): { observedAt: string; freshness: string } {
  const scoped = state.sources.filter((source) =>
    source.environment === environment || source.environment.includes(environment),
  );
  const lastSuccess = latestTimestamp(scoped.map((source) => source.lastSuccess));
  const observedAt = lastSuccess ?? state.demoObservedAt;
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - Date.parse(observedAt)) / 60_000));
  const freshness = elapsedMinutes < 1 ? "Just now" : elapsedMinutes < 60 ? `${elapsedMinutes} min ago` : `${Math.floor(elapsedMinutes / 60)} hr ago`;
  return { observedAt, freshness };
}

function overview(state: DashboardState, environment: string) {
  const cameras = state.cameras.filter((camera) => camera.environment === environment);
  const counts = categoryCountFor(cameras);
  const byPlatform = new Map<string, Camera[]>();
  const bySite = new Map<string, Camera[]>();
  for (const camera of cameras) {
    const platformRows = byPlatform.get(camera.platform) ?? [];
    platformRows.push(camera);
    byPlatform.set(camera.platform, platformRows);
    const siteRows = bySite.get(camera.siteCode) ?? [];
    siteRows.push(camera);
    bySite.set(camera.siteCode, siteRows);
  }
  const freshness = sourceFreshness(state, environment);
  return {
    environment,
    ...freshness,
    counts: {
      ...counts,
      totalCameras: cameras.length,
      cameras: cameras.length,
      affectedSites: new Set(cameras.filter((camera) => healthCategory(camera) === "Offline").map((camera) => camera.siteCode)).size,
    },
    platforms: [...byPlatform.entries()].map(([platform, rows]) => ({
      platform,
      count: rows.length,
      cameraCount: rows.length,
      offline: rows.filter((camera) => healthCategory(camera) === "Offline").length,
      collectionState: rows.some((camera) => camera.nvrCollectionState === "Failed") ? "Partial" : "Success",
      counts: categoryCountFor(rows),
    })),
    sites: [...bySite.entries()].map(([siteCode, rows]) => ({
      siteCode,
      siteName: rows[0].siteName,
      cameraCount: rows.length,
      offline: rows.filter((camera) => healthCategory(camera) === "Offline").length,
      offlineCount: rows.filter((camera) => healthCategory(camera) === "Offline").length,
    })),
    offlineCameras: cameras
      .filter((camera) => healthCategory(camera) === "Offline")
      .map((camera) => presentCamera(state, camera)),
  };
}

router.get("/camera-health/overview", async (req, res) => {
  const query = GetCameraOverviewQueryParams.parse(req.query);
  const state = await getState();
  const environment = envOf(query.environment) ?? "PRE";
  res.json(overview(state, environment));
});

router.get("/camera-health/cameras", async (req, res) => {
  const query = ListCamerasQueryParams.parse(req.query);
  const state = await getState();
  const environment = envOf(query.environment);
  const site = stringParam(query.site)?.toLowerCase();
  const nvr = stringParam(query.nvr)?.toLowerCase();
  const platform = stringParam(query.platform)?.toLowerCase();
  const category = stringParam(query.category)?.toLowerCase();
  const ticketState = stringParam(query.ticketState)?.toLowerCase();
  const search = stringParam(query.search)?.toLowerCase();
  const sortBy = query.sortBy ?? "observedAt";
  const sortDirection = query.sortDirection ?? "desc";
  const base = state.cameras.filter((camera) => {
    if (environment && camera.environment !== environment) return false;
    if (site && !`${camera.siteCode} ${camera.siteName}`.toLowerCase().includes(site)) return false;
    if (nvr && !`${camera.nvrId} ${camera.nvrName}`.toLowerCase().includes(nvr)) return false;
    if (platform && camera.platform.toLowerCase() !== platform) return false;
    if (search) {
      const haystack = `${camera.cameraName} ${camera.vendorCameraId} ${camera.siteName} ${camera.siteCode} ${camera.nvrName} ${camera.nvrId} ${camera.ipAddress ?? ""}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
  const counts = categoryCountFor(base);
  const filtered = base.filter((camera) => {
    if (category && healthCategory(camera).toLowerCase() !== category) return false;
    const ticketStateAliases: Record<string, string[]> = {
      untracked: ["no_match", "none"],
      closed: ["resolved_history"],
    };
    const actualTicketState = String(presentCamera(state, camera).ticketState ?? "").toLowerCase();
    if (ticketState && ticketState !== "all" && !(ticketStateAliases[ticketState] ?? [ticketState]).includes(actualTicketState)) return false;
    return true;
  });
  filtered.sort((left, right) => {
    const leftValue = String(presentCamera(state, left)[sortBy] ?? "");
    const rightValue = String(presentCamera(state, right)[sortBy] ?? "");
    const compared = leftValue.localeCompare(rightValue, undefined, { numeric: true, sensitivity: "base" });
    return sortDirection === "asc" ? compared : -compared;
  });
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 25));
  const response = {
    items: filtered.slice((page - 1) * pageSize, page * pageSize).map((camera) => presentCamera(state, camera)),
    total: filtered.length,
    page,
    pageSize,
    counts,
  };
  res.json(ListCamerasResponse.parse(response));
});

router.get("/camera-health/cameras/:cameraId", async (req, res) => {
  const { cameraId } = GetCameraParams.parse(req.params);
  const state = await getState();
  const camera = state.cameras.find((row) => row.id === cameraId);
  if (!camera) return res.status(404).json({ error: "Camera not found" });
  const tickets = ticketsForCamera(state, camera)
    .map((ticket) => ({
      ticketKey: ticket.ticketKey,
      status: ticket.status,
      openedAt: ticket.openedAt,
      resolvedAt: ticket.resolvedAt,
      url: isValidHttpUrl(ticket.url) ? ticket.url : null,
      outageStartedAt: camera.outageHistory.find((episode) =>
        ticket.openedAt && Date.parse(ticket.openedAt) >= Date.parse(episode.startedAt)
          && (!episode.endedAt || Date.parse(ticket.openedAt) <= Date.parse(episode.endedAt)),
      )?.startedAt ?? null,
    }));
  const current = currentObservation(camera);
  const detail = {
    ...presentCamera(state, camera),
    outageHistory: camera.outageHistory.map((episode) => ({
      ...episode,
      duration: Math.max(0, Date.parse(episode.endedAt ?? current?.observedAt ?? episode.lastConfirmedOffline) - Date.parse(episode.startedAt)),
    })),
    tickets,
    observations: [...camera.observations].sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt)),
  };
  return res.json(GetCameraResponse.parse(detail));
});

router.get("/camera-health/sites", async (req, res) => {
  const query = ListSitesQueryParams.parse(req.query);
  const environment = envOf(query.environment);
  const state = await getState();
  const sites = new Map<string, Camera[]>();
  for (const camera of state.cameras) {
    if (environment && camera.environment !== environment) continue;
    const rows = sites.get(`${camera.environment}:${camera.siteCode}`) ?? [];
    rows.push(camera);
    sites.set(`${camera.environment}:${camera.siteCode}`, rows);
  }
  const response = [...sites.values()].map((rows) => ({
    siteCode: rows[0].siteCode,
    siteName: rows[0].siteName,
    environment: rows[0].environment,
    cameraCount: rows.length,
    counts: categoryCountFor(rows),
    lastObservedAt: latestTimestamp(rows.map((camera) => currentObservation(camera)?.observedAt)),
  }));
  return res.json(ListSitesResponse.parse(response));
});

router.get("/camera-health/nvrs", async (req, res) => {
  const query = ListNvrsQueryParams.parse(req.query);
  const environment = envOf(query.environment);
  const siteCode = stringParam(query.siteCode);
  const state = await getState();
  const groups = new Map<string, Camera[]>();
  for (const camera of state.cameras) {
    if (environment && camera.environment !== environment) continue;
    if (siteCode && camera.siteCode !== siteCode) continue;
    const rows = groups.get(camera.nvrId) ?? [];
    rows.push(camera);
    groups.set(camera.nvrId, rows);
  }
  const response = [...groups.entries()].map(([id, rows]) => {
    const sourceState = rows.some((camera) => camera.nvrCollectionState === "Failed") ? "Failed"
      : rows.some((camera) => camera.nvrCollectionState === "Partial") ? "Partial" : "Success";
    return {
      id,
      siteCode: rows[0].siteCode,
      siteName: rows[0].siteName,
      environment: rows[0].environment,
      hostname: rows[0].nvrName,
      role: rows[0].platform.includes("Genetec") ? "Archiver" : "NVR",
      collectionState: sourceState,
      cameraCount: rows.length,
      counts: categoryCountFor(rows),
      cameras: rows.map((camera) => presentCamera(state, camera)),
    };
  });
  return res.json(ListNvrsResponse.parse(response));
});

router.get("/camera-health/sources", async (_req, res) => {
  const state = await getState();
  return res.json(ListSourcesResponse.parse(state.sources));
});

router.get("/camera-health/imports", async (_req, res) => {
  const state = await getState();
  return res.json(ListImportsResponse.parse([...state.imports].sort((a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt))));
});

function cameraImportObservation(row: Record<string, unknown>, defaultObservedAt: string, source: string): Observation | null {
  const observed = field(row, "observation timestamp", "observed at", "observed_at", "timestamp", "export timestamp") ?? defaultObservedAt;
  const parsedTime = Date.parse(observed);
  if (!Number.isFinite(parsedTime)) return null;
  const status = field(row, "connection status", "connection state", "status", "camera status", "health");
  const enabledValue = field(row, "enabled state", "enabled", "is enabled");
  const enabled = enabledValue === null ? null : !["false", "no", "disabled", "0"].includes(enabledValue.toLowerCase());
  const recordingState = field(row, "recording status", "recording state", "recording");
  const lastMotion = field(row, "last motion", "last_motion");
  return {
    observedAt: new Date(parsedTime).toISOString(),
    connectionState: normalizedStatus(status),
    recordingState,
    enabled,
    vendorStatus: status,
    lastMotion: lastMotion && Number.isFinite(Date.parse(lastMotion)) ? new Date(lastMotion).toISOString() : null,
    source,
  };
}

function importSourcePlatform(source: string): string {
  const normalized = source.toLowerCase();
  if (normalized.includes("professional") || normalized.includes("non-enterprise")) return "exacqVision Professional";
  if (normalized.includes("genetec")) return "Genetec Security Center";
  if (normalized.includes("enterprise")) return "exacqVision Enterprise";
  return "exacqVision Enterprise";
}

function sameIdentity(camera: Camera, identity: {
  environment: string;
  platform: string;
  sourceSystem: string;
  vendorCameraId: string;
  nvrId: string;
}): boolean {
  return camera.environment === identity.environment
    && camera.platform === identity.platform
    && camera.sourceSystem === identity.sourceSystem
    && camera.vendorCameraId === identity.vendorCameraId
    && camera.nvrId === identity.nvrId;
}

router.post("/camera-health/imports/cameras", async (req, res) => {
  const input = ImportCameraCsvBody.parse(req.body);
  const state = await getState();
  const environment = envOf(input.environment);
  if (!environment) return res.status(400).json({ error: "Environment must be PRE or PROD" });
  const platform = importSourcePlatform(input.source);
  const observedDefault = new Date(input.observedAt).toISOString();
  let accepted = 0;
  let skipped = 0;
  let review = 0;
  for (const rowValue of input.records as Array<Record<string, unknown>>) {
    const row = rowValue;
    const cameraName = field(row, "camera name", "name", "camera") ?? "Unnamed camera";
    const systemName = field(row, "system/nvr", "system", "nvr", "recorder", "hostname") ?? "Imported NVR";
    const sourceSystem = field(row, "source system", "source system id", "source system identifier", "system id", "nvr id") ?? systemName;
    const siteCode = field(row, "site code", "site") ?? "UNASSIGNED";
    const siteName = field(row, "site name") ?? siteCode;
    const nvrId = field(row, "nvr id", "system id") ?? `${siteCode}-${systemName}`.toUpperCase().replace(/[^A-Z0-9-]/g, "-");
    const vendorCameraId = field(row, "source camera id", "vendor camera id", "camera id", "camera identifier", "camera_id");
    const explicitMapping = field(row, "dashboard camera id", "existing camera id", "mapping camera id");
    const identity = { environment, platform, sourceSystem, vendorCameraId: vendorCameraId ?? "", nvrId };
    let existing: Camera | undefined;
    if (explicitMapping) {
      const candidates = state.cameras.filter((camera) => camera.id === explicitMapping || camera.vendorCameraId === explicitMapping);
      if (candidates.length !== 1) {
        review += 1;
        continue;
      }
      existing = candidates[0];
    } else if (vendorCameraId) {
      existing = state.cameras.find((camera) => sameIdentity(camera, identity));
    } else {
      review += 1;
      continue;
    }
    const observation = cameraImportObservation(row, observedDefault, input.source);
    if (!observation) {
      review += 1;
      continue;
    }
    const connection = observation.connectionState;
    const recording = observation.recordingState?.toLowerCase();
    if (connection === null && !observation.vendorStatus && !recording) {
      review += 1;
      continue;
    }
    if (existing) {
      const alreadyRecorded = existing.observations.some((saved) =>
        saved.observedAt === observation.observedAt
        && saved.connectionState === observation.connectionState
        && saved.recordingState === observation.recordingState
        && saved.enabled === observation.enabled
        && saved.vendorStatus === observation.vendorStatus,
      );
      if (!alreadyRecorded) {
        existing.observations.push(observation);
        existing.observations.sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
        existing.outageHistory = buildOutageHistory(existing.observations);
      }
      existing.siteCode = field(row, "site code") ?? existing.siteCode;
      existing.siteName = field(row, "site name") ?? existing.siteName;
      existing.nvrName = field(row, "system/nvr", "system", "nvr", "recorder", "hostname") ?? existing.nvrName;
      existing.ipAddress = field(row, "ip address", "ip", "address") ?? existing.ipAddress;
      existing.macAddress = field(row, "mac address", "mac") ?? existing.macAddress;
      accepted += 1;
      continue;
    }
    if (!vendorCameraId) {
      review += 1;
      continue;
    }
    const camera: Camera = {
      id: makeStableId(`${environment}|${platform}|${sourceSystem}|${vendorCameraId}|${nvrId}`),
      environment,
      platform,
      sourceSystem,
      vendorCameraId,
      siteCode,
      siteName,
      nvrId,
      nvrName: systemName,
      cameraName,
      ipAddress: field(row, "ip address", "ip", "address"),
      macAddress: field(row, "mac address", "mac"),
      observations: [observation],
      outageHistory: [],
      nvrCollectionState: "Success",
    };
    camera.outageHistory = buildOutageHistory(camera.observations);
    state.cameras.push(camera);
    accepted += 1;
  }
  const importedAt = new Date().toISOString();
  const importRecord: ImportRecord = {
    id: idFor("import"),
    type: `${platform} camera CSV`,
    filename: input.filename,
    importedAt,
    observedAt: observedDefault,
    accepted,
    skipped,
    review,
    result: review ? "Partial" : "Success",
  };
  state.imports.push(importRecord);
  const sourceRecord = state.sources.find((source) =>
    source.platform === platform && source.environment.includes(environment) && source.sourceType.toLowerCase().includes("csv"),
  );
  if (sourceRecord) {
    sourceRecord.lastAttempt = importedAt;
    sourceRecord.lastSuccess = importedAt;
    sourceRecord.collectionState = review ? "Partial" : "Success";
    sourceRecord.recordsReceived = accepted;
  }
  await saveState(state);
  return res.json({ accepted, skipped, review, message: `${accepted} record(s) accepted, ${skipped} skipped, ${review} requiring review.` });
});

router.post("/camera-health/imports/jira", async (req, res) => {
  const input = ImportJiraCsvBody.parse(req.body);
  const state = await getState();
  const importedAt = new Date().toISOString();
  let accepted = 0;
  let skipped = 0;
  let review = 0;
  const acceptedByEnvironment = new Map<string, number>();
  for (const row of input.tickets as Array<Record<string, unknown>>) {
    const ticketKey = field(row, "ticket key", "ticket", "issue key", "key");
    const cameraIdentifier = field(row, "camera identifier", "camera id", "vendor camera id", "camera");
    if (!ticketKey || !cameraIdentifier) {
      review += 1;
      continue;
    }
    const sourceOrEnvironment = field(row, "source or environment", "environment", "source") ?? "PRE";
    const environment = sourceOrEnvironment.toUpperCase().includes("PROD") ? "PROD" : "PRE";
    const openedRaw = field(row, "opened time", "opened at", "created", "created at");
    const resolvedRaw = field(row, "resolved time", "resolved at", "resolution date");
    const openedAt = openedRaw && Number.isFinite(Date.parse(openedRaw)) ? new Date(openedRaw).toISOString() : null;
    const resolvedAt = resolvedRaw && Number.isFinite(Date.parse(resolvedRaw)) ? new Date(resolvedRaw).toISOString() : null;
    const urlRaw = field(row, "ticket url", "url", "browse url");
    const ticket: Ticket = {
      id: idFor("jira"),
      cameraIdentifier,
      environment,
      source: sourceOrEnvironment,
      ticketKey,
      status: field(row, "ticket status", "status", "state") ?? "Unknown",
      openedAt,
      resolvedAt,
      url: isValidHttpUrl(urlRaw) ? urlRaw : null,
    };
    const duplicate = state.tickets.find((saved) =>
      saved.ticketKey === ticket.ticketKey
      && saved.environment === ticket.environment
      && saved.cameraIdentifier === ticket.cameraIdentifier
      && saved.openedAt === ticket.openedAt,
    );
    if (duplicate) {
      Object.assign(duplicate, ticket, { id: duplicate.id });
    } else {
      state.tickets.push(ticket);
    }
    accepted += 1;
    acceptedByEnvironment.set(environment, (acceptedByEnvironment.get(environment) ?? 0) + 1);
  }
  state.jiraAvailable = true;
  state.imports.push({
    id: idFor("import"),
    type: "Jira ticket CSV",
    filename: input.filename,
    importedAt,
    observedAt: null,
    accepted,
    skipped,
    review,
    result: review ? "Partial" : "Success",
  });
  for (const [environment, environmentCount] of acceptedByEnvironment) {
    const jiraSource = state.sources.find((source) => source.platform === "Jira" && source.environment === environment);
    if (jiraSource) {
      jiraSource.setupState = "Demo";
      jiraSource.lastAttempt = importedAt;
      jiraSource.lastSuccess = importedAt;
      jiraSource.collectionState = review ? "Partial" : "Success";
      jiraSource.recordsReceived = environmentCount;
    }
  }
  await saveState(state);
  return res.json({ accepted, skipped, review, message: `${accepted} ticket(s) accepted, ${review} requiring review.` });
});

router.post("/camera-health/demo/refresh", async (_req, res) => {
  const state = await getState();
  const observedAt = new Date().toISOString();
  state.demoObservedAt = observedAt;
  for (const source of state.sources) {
    if (source.setupState === "Demo" && source.collectionState === "Success") {
      source.lastAttempt = observedAt;
      source.lastSuccess = observedAt;
    }
  }
  await saveState(state);
  return res.json(overview(state, "PRE"));
});

router.get("/camera-health/validations", async (req, res) => {
  const query = ListValidationsQueryParams.parse(req.query);
  const siteCode = stringParam(query.siteCode);
  const state = await getState();
  const reviews = siteCode ? state.validations.filter((review) => review.siteCode === siteCode) : state.validations;
  return res.json(ListValidationsResponse.parse([...reviews].sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))));
});

router.post("/camera-health/validations", async (req, res) => {
  const input = CreateValidationBody.parse(req.body);
  const state = await getState();
  const siteCameras = state.cameras.filter((camera) =>
    camera.environment === "PRE"
    && camera.siteCode === input.siteCode
    && camera.platform === "Genetec Security Center",
  );
  if (!siteCameras.length) return res.status(400).json({ error: "Select a Genetec PRE site with cameras" });
  const dashboardCount = siteCameras.length;
  const comparisons = input.comparisons as Array<Record<string, unknown>>;
  const compared = comparisons.filter((row) => typeof row.matched === "boolean");
  const allMatched = compared.length === 0 || compared.every((row) => row.matched === true);
  const review: ValidationReview = {
    id: idFor("validation"),
    siteCode: input.siteCode,
    siteName: siteCameras[0].siteName,
    observedAt: new Date(input.observedAt).toISOString(),
    dashboardCount,
    securityDeskCount: Number(input.securityDeskCount),
    match: dashboardCount === Number(input.securityDeskCount) && allMatched,
    reviewerNote: input.reviewerNote,
    comparisons,
  };
  state.validations.push(review);
  await saveState(state);
  return res.status(201).json(review);
});

export default router;
