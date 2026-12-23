import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  getGetCameraOverviewQueryKey, getListCamerasQueryKey, getListImportsQueryKey,
  getListSourcesQueryKey, getListSitesQueryKey, getListValidationsQueryKey,
  setBaseUrl,
  useCreateValidation, useGetCamera, useGetCameraOverview, useImportCameraCsv,
  useImportJiraCsv, useListCameras, useListImports, useListNvrs, useListSites,
  useListSources, useListValidations, useRefreshDemoData,
  getListNvrsQueryKey, listCameras,
} from '@workspace/api-client-react';
import type { Camera, DataSource, ImportRecord, Nvr, Site, ValidationReview } from '@workspace/api-client-react';
import {
  Activity, AlertCircle, AlertTriangle, ArrowLeft, ArrowRight,
  ArrowUpRight, Building2, Check, ChevronDown, ChevronRight,
  CircleHelp, Clock3, Database, Download, FileDown, FileUp, Filter,
  HardDrive, LayoutDashboard, ListFilter, MapPin, RefreshCw, Search, Shield,
  Ticket, Video, Wifi, X,
} from 'lucide-react';
import { Link, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';

setBaseUrl(import.meta.env.VITE_API_BASE_URL?.trim() || null);

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } });
type Env = 'PRE' | 'PROD';
type CameraSortKey = 'firstObservedOffline' | 'cameraName' | 'siteName' | 'nvrName' | 'category' | 'observedAt' | 'ticketKey';
const cx = (...v: Array<string | false | undefined>) => v.filter(Boolean).join(' ');
const when = (v?: string | null) => v ? new Date(v).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Unavailable';
const dateShort = (v?: string | null) => v ? new Date(v).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Unavailable';
const val = (o: unknown, key: string, fallback = '—') => String((o as Record<string, unknown> | null)?.[key] ?? fallback);
const stateTone = (state?: string | null) => {
  const s = (state ?? '').toLowerCase();
  if (s.includes('offline') || s.includes('error') || s.includes('fail') || s.includes('critical')) return 'red';
  if (s.includes('warning') || s.includes('review') || s.includes('stale') || s.includes('planned') || s.includes('open')) return 'amber';
  if (s.includes('online') || s.includes('healthy') || s.includes('success') || s.includes('configured') || s.includes('closed')) return 'green';
  return 'neutral';
};
function Badge({ children, tone }: { children: React.ReactNode; tone?: string }) {
  const t = tone ?? stateTone(String(children));
  return <span className={`badge badge-${t}`}><i className="status-dot" />{children}</span>;
}
function LoadingRows({ count = 4 }: { count?: number }) { return <div className="loading-rows">{Array.from({ length: count }, (_, i) => <div className="skeleton" key={i} />)}</div>; }
function QueryError({ retry }: { retry: () => void }) { return <div className="error-state"><AlertCircle size={18} /><span>Unable to load this view.</span><button className="text-button" onClick={retry}>Retry</button></div>; }
function Empty({ title, detail }: { title: string; detail: string }) { return <div className="empty-state"><div className="empty-mark"><Video size={20} /></div><b>{title}</b><span>{detail}</span></div>; }
function Header({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description?: string; actions?: React.ReactNode }) {
  return <header className="page-head"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="head-actions">{actions}</div>}</header>;
}
function Button({ children, onClick, kind = 'secondary', disabled, type = 'button', icon }: { children: React.ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'quiet'; disabled?: boolean; type?: 'button' | 'submit'; icon?: React.ReactNode }) {
  return <button type={type} onClick={onClick} disabled={disabled} className={`button button-${kind}`}>{icon}{children}</button>;
}
function Layout({ children }: { children: React.ReactNode }) {
  const [path] = useLocation();
  const [env, setEnv] = useState<Env>(() => (sessionStorage.getItem('camera-env') as Env) || 'PRE');
  const setEnvironment = (e: Env) => { setEnv(e); sessionStorage.setItem('camera-env', e); };
  const nav = [
    { href: '/', label: 'Operations overview', icon: LayoutDashboard },
    { href: '/sites', label: 'Sites & recorders', icon: Building2 },
    { href: '/sources', label: 'Data sources', icon: Database },
    { href: '/validation', label: 'PRE validation', icon: Shield },
  ];
  return <EnvContext.Provider value={env}><div className="app-shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><span className="brand-icon"><Activity size={18} /></span><span><b>ESRC</b><small>CAMERA HEALTH</small></span></Link>
      <div className="side-label">SECURITY OPERATIONS</div>
      <nav className="side-nav">{nav.map(n => <Link key={n.href} href={n.href} className={cx('nav-link', path === n.href || (n.href !== '/' && path.startsWith(n.href)) ? 'active' : '')}><n.icon size={17} /><span>{n.label}</span>{n.href === '/' && <span className="nav-current" />}</Link>)}</nav>
      <div className="sidebar-bottom">
        <div className="demo-note"><div className="demo-note-top"><span className="status-dot" /> DEMO MODE</div><p>Fictional sample data.<br />No live camera connections.</p></div>
        <div className="sidebar-foot"><span className="tiny-shield"><Shield size={14} /></span><span>Internal use only</span><span className="mono">v0.9.4</span></div>
      </div>
    </aside>
    <main className="main-area">
      <div className="topbar">
        <div className="crumb"><span>ESRC</span><ChevronRight size={13} /><b>{path === '/' ? 'Operations overview' : path.split('/')[1]?.replace('-', ' ')}</b></div>
        <div className="top-actions">
          <span className="top-demo"><span className="status-dot" />DEMO DATA</span>
          <label className="env-picker"><span>ENVIRONMENT</span><select value={env} onChange={e => setEnvironment(e.target.value as Env)} aria-label="Environment"><option value="PRE">PRE</option><option value="PROD">PROD</option></select><ChevronDown size={13} /></label>
          <span className="operator"><span className="operator-avatar">OP</span><span>Operator view</span></span>
        </div>
      </div>
      <div className="page-wrap">{children}</div>
      <footer className="page-footer"><span>ESRC CAMERA HEALTH · DEMONSTRATION ENVIRONMENT</span><span>Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}</span></footer>
    </main>
  </div></EnvContext.Provider>;
}
const EnvContext = React.createContext<Env>('PRE');
function useEnv() { return React.useContext(EnvContext); }

function Stat({ label, value, note, icon: Icon, accent }: { label: string; value: React.ReactNode; note?: string; icon: React.ElementType; accent?: string }) {
  return <div className="stat panel"><div className="stat-head"><span className="eyebrow">{label}</span><span className={`stat-icon ${accent ?? ''}`}><Icon size={16} /></span></div><strong>{value}</strong>{note && <small>{note}</small>}</div>;
}
function CameraTable({ cameras, compact = false }: { cameras: Camera[]; compact?: boolean }) {
  const [location] = useLocation();
  if (!cameras.length) return <Empty title="No cameras in this view" detail="Try changing the filters or environment." />;
  return <div className="table-scroll"><table className="data-table"><thead><tr><th>CAMERA / LOCATION</th><th>PLATFORM</th><th>HEALTH / CONNECTION</th><th>RECORDING</th><th>OUTAGE</th><th>JIRA</th><th>OBSERVED</th></tr></thead>
    <tbody>{cameras.map(c => <tr key={c.id} data-testid={`row-camera-${c.id}`}><td><Link href={`/cameras/${encodeURIComponent(c.id)}`} onClick={() => sessionStorage.setItem('camera-return-path', `${location}${window.location.search}`)} className="camera-link"><b>{c.cameraName}</b><small><span className="mono">{c.siteCode}</span> · {c.siteName} / {c.nvrName}</small></Link></td><td><span className="muted-cell">{c.platform}</span></td><td><div className="health-cell"><Badge>{c.category}</Badge><small>{c.connectionState || 'Connection unavailable'}</small></div></td><td><span className="muted-cell">{c.recordingState || 'Unavailable'}</span></td><td><span className="outage-cell">{c.outageDuration || '—'}</span></td><td>{c.ticketKey ? (c.ticketUrl ? <a className="ticket-link" href={c.ticketUrl} target="_blank" rel="noreferrer"><Ticket size={13} />{c.ticketKey}</a> : <span className="ticket-plain">{c.ticketKey}</span>) : <span className="muted-cell">{c.ticketState}</span>}</td><td className="mono time-cell">{dateShort(c.observedAt)}</td></tr>)}</tbody></table>
    {!compact && <div className="table-foot"><span>{cameras.length} records shown</span><span>Click a camera for observation detail <ArrowRight size={13} /></span></div>}
  </div>;
}
function Dashboard() {
  const env = useEnv(); const [search, setSearch] = useState(''); const [ticket, setTicket] = useState(''); const [category, setCategory] = useState('Offline');
  const params = useMemo(() => ({ environment: env, search: search || undefined, ticketState: ticket || undefined, category: category || undefined, page: 1, pageSize: 25 }), [env, search, ticket, category]);
  const overview = useGetCameraOverview({ environment: env });
  const cameraQuery = useListCameras(params);
  const refresh = useRefreshDemoData(); const qc = useQueryClient();
  const ov = overview.data; const counts = ov?.counts ?? {};
  const selectCategory = (value: string) => { setCategory(value); setSearch(''); setTicket(''); };
  const refreshDemo = () => refresh.mutate(undefined, { onSuccess: () => { qc.invalidateQueries({ queryKey: getGetCameraOverviewQueryKey({ environment: env }) }); qc.invalidateQueries({ queryKey: getListCamerasQueryKey() }); } });
  return <div className="fade-in">
    <Header eyebrow="CONTROL ROOM / CAMERA HEALTH" title="Operations overview" description="Camera availability, recorder collection and ticket coverage at a glance."
      actions={<><span className="freshness"><span className="status-dot" />{ov ? `Observed ${when(ov.observedAt)}` : 'Observation pending'}</span><Button onClick={refreshDemo} disabled={refresh.isPending} icon={<RefreshCw size={14} />}>{refresh.isPending ? 'Refreshing…' : 'Refresh demo data'}</Button></>} />
    <div className="demo-ribbon"><AlertCircle size={15} /><b>DEMO SNAPSHOT</b><span>Fictional operational data · No live feeds · Refresh advances the sample observation timestamp only</span></div>
    {overview.isLoading ? <div className="stats-grid"><LoadingRows count={4} /></div> : overview.isError ? <QueryError retry={() => overview.refetch()} /> : <>
      <div className="stats-grid">
        <Stat label="CAMERAS MONITORED" value={counts.totalCameras ?? counts.cameras ?? '—'} note={`${env} environment`} icon={Video} />
        <Stat label="OFFLINE NOW" value={counts.offline ?? ov?.offlineCameras?.length ?? '—'} note="Requires operator attention" icon={AlertTriangle} accent="red-icon" />
        <Stat label="SITES AFFECTED" value={counts.affectedSites ?? '—'} note="Distinct site locations" icon={MapPin} />
        <Stat label="OBSERVATION FRESHNESS" value={ov?.freshness ?? '—'} note={`Snapshot ${dateShort(ov?.observedAt)}`} icon={Clock3} accent="gold-icon" />
      </div>
      <div className="category-grid" aria-label="Filter cameras by health category">
        <button className={cx('category-card', !category && 'selected')} onClick={() => selectCategory('')} aria-pressed={!category}><span>Total cameras</span><b>{counts.totalCameras ?? '—'}</b></button>
        {(['Online', 'Offline', 'Stale', 'Unknown', 'Disabled'] as const).map((item) => <button key={item} className={cx('category-card', `category-${item.toLowerCase()}`, category === item && 'selected')} onClick={() => selectCategory(category === item ? '' : item)} aria-pressed={category === item}><span>{item}</span><b>{counts[item.toLowerCase()] ?? 0}</b></button>)}
      </div>
      <div className="overview-grid">
        <section className="panel health-panel"><div className="section-head"><div><div className="eyebrow">STATUS SIGNAL · DEMO SNAPSHOT</div><h2>Availability signal</h2></div><Badge tone="green">{ov?.freshness || 'Sample'}</Badge></div>
          <div className="health-meter"><div className="meter-big"><strong>{counts.online ?? '—'}</strong><span>online</span></div><div className="meter-track"><i style={{ width: `${Math.min(100, Number(counts.online ?? 0) / Math.max(1, Number(counts.totalCameras ?? counts.cameras ?? 1)) * 100)}%` }} /></div><div className="meter-legend"><span><i className="status-dot green-dot" />Reporting</span><span><i className="status-dot red-dot" />Offline {counts.offline ?? ov?.offlineCameras?.length ?? 0}</span><span><i className="status-dot gray-dot" />Unknown {counts.unknown ?? 0}</span></div></div>
          <div className="platform-strip">{(ov?.platforms ?? []).map((p, i) => <div className="platform-item" key={i}><span className="platform-mark"><Database size={15} /></span><div><b>{val(p, 'platform', val(p, 'name', 'Platform'))}</b><small>{val(p, 'count', val(p, 'cameraCount', '—'))} cameras · {val(p, 'offline', '0')} offline</small></div><Badge>{val(p, 'collectionState', 'Observed')}</Badge></div>)}</div>
        </section>
        <section className="panel site-panel"><div className="section-head"><div><div className="eyebrow">SITE DISTRIBUTION</div><h2>Attention by location</h2></div><Link href="/sites" className="small-link">All sites <ArrowRight size={13} /></Link></div>
          <div className="site-mini-list">{(ov?.sites ?? []).slice(0, 5).map((s, i) => <Link href={`/sites/${encodeURIComponent(val(s, 'siteCode'))}`} key={i} className="site-mini"><div className="site-index">{String(i + 1).padStart(2, '0')}</div><div className="site-mini-name"><b>{val(s, 'siteName', val(s, 'name', 'Site'))}</b><small className="mono">{val(s, 'siteCode')}</small></div><div className="site-mini-n"><strong>{val(s, 'offline', val(s, 'offlineCameras', '0'))}</strong><small>offline</small></div><div className="mini-bar"><i style={{ width: `${Math.max(5, Math.min(100, Number(val(s, 'offline', '0')) * 20))}%` }} /></div></Link>)}
            {!ov?.sites?.length && <Empty title="No site summary available" detail="Site totals will appear with the next response." />}</div>
        </section>
      </div>
    </>}
    <section className="panel queue-panel">
      <div className="section-head queue-head"><div><div className="eyebrow">PRIORITIZED WORKLIST</div><h2>Camera queue <span className="queue-total">{cameraQuery.data?.total ?? '—'}</span></h2></div>
        <div className="queue-filters"><label className="searchbox"><Search size={15} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search camera, site, ticket…" aria-label="Search cameras" /></label><label className="selectbox"><Filter size={14} /><select value={ticket} onChange={e => setTicket(e.target.value)} aria-label="Filter ticket state"><option value="">All ticket states</option><option value="open">Open</option><option value="untracked">No matching ticket</option><option value="closed">Resolved history</option><option value="unavailable">Unavailable</option></select></label><Button kind="quiet" onClick={() => { setCategory(''); setSearch(''); setTicket(''); }}>Clear filters</Button></div>
      </div>
      {cameraQuery.isLoading ? <LoadingRows /> : cameraQuery.isError ? <QueryError retry={() => cameraQuery.refetch()} /> : <CameraTable cameras={cameraQuery.data?.items ?? []} compact />}
      <div className="queue-footer"><span>Showing up to 25 records · filters are applied to the selected environment</span><Link href="/cameras" className="small-link">Open full camera queue <ArrowRight size={13} /></Link></div>
    </section>
  </div>;
}
function CameraDetailPage() {
  const { cameraId = '' } = useParams<{ cameraId: string }>();
  const q = useGetCamera(decodeURIComponent(cameraId));
  if (q.isLoading) return <div className="fade-in"><LoadingRows count={6} /></div>;
  if (q.isError) return <QueryError retry={() => q.refetch()} />;
  const c = q.data;
  if (!c) return <Empty title="Camera record unavailable" detail="The selected camera could not be found in this environment." />;
  const rows = [
    ['Environment', c.environment], ['Platform', c.platform], ['Source system', c.sourceSystem],
    ['Vendor camera ID', c.vendorCameraId], ['IP address', c.ipAddress || 'Unavailable'], ['Category', c.category],
    ['Vendor status', c.vendorStatus || 'Unavailable'], ['Enabled', c.enabled == null ? 'Unavailable' : c.enabled ? 'Yes' : 'No'],
    ['Last motion', val(c, 'lastMotion', 'Unavailable')], ['Last successful source refresh', val(c, 'lastSuccessfulRefresh', 'Unavailable')],
  ];
  return <div className="fade-in"><div className="backline"><Link href={sessionStorage.getItem('camera-return-path') || '/'} className="back-link"><ArrowLeft size={14} />Previous view</Link><span>/</span><span className="mono">{c.id}</span></div>
    <Header eyebrow={`CAMERA RECORD / ${c.siteCode}`} title={c.cameraName} description={`${c.siteName} · ${c.nvrName} · Vendor ID ${c.vendorCameraId}`} actions={<Badge>{c.connectionState || 'Unknown'}</Badge>} />
    <div className="detail-grid">
      <section className="panel detail-main"><div className="section-head"><div><div className="eyebrow">OBSERVATION</div><h2>Current health</h2></div><span className="mono detail-id">{c.id}</span></div>
        <div className="detail-state-line"><div className={`large-status ${stateTone(c.connectionState)}`}><Wifi size={20} /></div><div><Badge>{c.connectionState || 'Unknown'}</Badge><p>Recording status <b>{c.recordingState || 'Unknown'}</b></p></div></div>
        <div className="detail-fields">{rows.map(([k, v]) => <div className="detail-field" key={k}><span>{k}</span><b>{String(v)}</b></div>)}</div>
      </section>
      <section className="panel detail-side"><div className="eyebrow">OUTAGE TIMELINE</div><h2>Freshness & duration</h2><div className="timeline">
        <div className="timeline-item"><i className="timeline-dot red-dot" /><span><b>First observed offline</b><small>{when(c.firstObservedOffline)}</small></span></div>
        <div className="timeline-item"><i className="timeline-dot amber-dot" /><span><b>Last confirmed offline</b><small>{when(c.lastConfirmedOffline)}</small></span></div>
        <div className="timeline-item"><i className="timeline-dot green-dot" /><span><b>Last observed online</b><small>{when(c.lastObservedOnline)}</small></span></div>
        <div className="timeline-item"><i className="timeline-dot blue-dot" /><span><b>Latest observation</b><small>{when(c.observedAt)}</small></span></div>
      </div><div className="outage-duration"><span>OUTAGE DURATION</span><b>{c.outageDuration || '—'}</b></div></section>
    </div>
    <section className="panel ticket-panel"><div className="section-head"><div><div className="eyebrow">TICKET COVERAGE</div><h2>Jira state</h2></div><Ticket size={17} /></div><div className="ticket-detail"><div><span className="eyebrow">TICKET STATE</span><p><Badge>{c.ticketState}</Badge></p></div><div><span className="eyebrow">KEY</span><p>{c.ticketKey ? (c.ticketUrl ? <a className="ticket-link" href={c.ticketUrl} target="_blank" rel="noreferrer">{c.ticketKey} <ArrowUpRight size={13} /></a> : <span className="ticket-plain">{c.ticketKey}</span>) : 'No ticket linked'}</p></div><div><span className="eyebrow">STATUS</span><p>{c.ticketStatus || 'Unavailable'}</p></div><div><span className="eyebrow">NVR COLLECTION</span><p><Badge>{c.nvrCollectionState}</Badge></p></div></div></section>
    {c.outageHistory?.length ? <section className="panel"><div className="section-head"><div><div className="eyebrow">HISTORY</div><h2>Previous outages</h2></div></div><div className="history-list">{c.outageHistory.map((h, i) => <div className="history-row" key={i}><span>{val(h, 'startedAt', val(h, 'firstObservedOffline'))}</span><span>{val(h, 'endedAt', val(h, 'lastObservedOnline'))}</span><b>{val(h, 'duration')}</b><Badge>{val(h, 'state', 'Recorded')}</Badge></div>)}</div></section> : null}
  </div>;
}
function SitesPage() {
  const env = useEnv(); const sites = useListSites({ environment: env });
  return <div className="fade-in"><Header eyebrow="INFRASTRUCTURE / LOCATIONS" title="Sites & recorders" description="Trace health from site to recorder to individual camera." />
    {sites.isLoading ? <LoadingRows count={6} /> : sites.isError ? <QueryError retry={() => sites.refetch()} /> : !sites.data?.length ? <Empty title="No sites returned" detail={`There are no site records for ${env}.`} /> :
      <div className="site-list">{sites.data.map((s: Site, i) => <SiteCard site={s} key={s.siteCode} index={i} env={env} />)}</div>}
  </div>;
}
function SiteCard({ site, index, env }: { site: Site; index: number; env: Env }) {
  const [open, setOpen] = useState(() => sessionStorage.getItem(`camera-site-open-${site.siteCode}`) === 'true');
  const toggle = () => setOpen(current => { sessionStorage.setItem(`camera-site-open-${site.siteCode}`, String(!current)); return !current; });
  const nvrs = useListNvrs({ environment: env, siteCode: open ? site.siteCode : undefined }, { query: { enabled: open, queryKey: getListNvrsQueryKey({ environment: env, siteCode: open ? site.siteCode : undefined }) } });
  const counts = site.counts ?? {};
  return <section className={cx('panel site-card', open && 'site-open')}><button className="site-card-head" onClick={toggle} aria-expanded={open} data-testid={`button-site-${site.siteCode}`}>
    <span className="site-number">{String(index + 1).padStart(2, '0')}</span><span className="site-card-title"><b>{site.siteName}</b><small className="mono">{site.siteCode} · {site.environment}</small></span><span className="site-kpi"><small>CAMERAS</small><b>{site.cameraCount}</b></span><span className="site-kpi"><small>OFFLINE</small><b className="red-text">{counts.offline ?? counts.offlineCameras ?? '—'}</b></span><span className="site-expand">{open ? 'Hide recorders' : 'View recorders'} <ChevronDown size={14} /></span>
  </button>{open && <div className="site-card-body">{nvrs.isLoading ? <LoadingRows count={2} /> : nvrs.isError ? <QueryError retry={() => nvrs.refetch()} /> : !nvrs.data?.length ? <Empty title="No recorders listed" detail="No NVR records are associated with this site." /> : nvrs.data.map((n: Nvr) => <NvrCard nvr={n} key={n.id} env={env} />)}</div>}</section>;
}
function NvrCard({ nvr, env }: { nvr: Nvr; env: Env }) {
  const [open, setOpen] = useState(() => sessionStorage.getItem(`camera-nvr-open-${nvr.id}`) === 'true');
  const toggle = () => setOpen(current => { sessionStorage.setItem(`camera-nvr-open-${nvr.id}`, String(!current)); return !current; });
  const q = useListCameras({ environment: env, site: nvr.siteCode, nvr: nvr.id, page: 1, pageSize: 100 }, { query: { enabled: open, queryKey: getListCamerasQueryKey({ environment: env, site: nvr.siteCode, nvr: nvr.id, page: 1, pageSize: 100 }) } });
  return <div className="nvr-block"><button className="nvr-head" onClick={toggle} aria-expanded={open}><span className="nvr-icon"><HardDrive size={16} /></span><span className="nvr-name"><b>{nvr.hostname}</b><small>{nvr.role} · <span className="mono">{nvr.id}</span></small></span><span className="nvr-cameras">{nvr.cameraCount} cameras</span><Badge>{nvr.collectionState}</Badge><ChevronRight size={15} className={cx('nvr-chevron', open && 'rotate')} /></button>
    {open && <div className="nvr-cameras-list">{q.isLoading ? <LoadingRows count={2} /> : q.isError ? <QueryError retry={() => q.refetch()} /> : <CameraTable cameras={q.data?.items ?? []} compact />}</div>}</div>;
}
function CameraQueuePage() {
  const env = useEnv();
  const [search, setSearch] = useState(() => sessionStorage.getItem('camera-queue-search') ?? '');
  const [platform, setPlatform] = useState(() => sessionStorage.getItem('camera-queue-platform') ?? '');
  const [category, setCategory] = useState(() => sessionStorage.getItem('camera-queue-category') ?? 'Offline');
  const [site, setSite] = useState(() => sessionStorage.getItem('camera-queue-site') ?? '');
  const [nvr, setNvr] = useState(() => sessionStorage.getItem('camera-queue-nvr') ?? '');
  const [ticketState, setTicketState] = useState(() => sessionStorage.getItem('camera-queue-ticket') ?? '');
  const [sortBy, setSortBy] = useState<CameraSortKey>(() => (sessionStorage.getItem('camera-queue-sort') as CameraSortKey) || 'firstObservedOffline');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(() => (sessionStorage.getItem('camera-queue-direction') as 'asc' | 'desc') || 'desc');
  const [page, setPage] = useState(() => Number(sessionStorage.getItem('camera-queue-page') || 1)); const [exportError, setExportError] = useState('');
  useEffect(() => {
    sessionStorage.setItem('camera-queue-search', search); sessionStorage.setItem('camera-queue-platform', platform);
    sessionStorage.setItem('camera-queue-category', category); sessionStorage.setItem('camera-queue-site', site);
    sessionStorage.setItem('camera-queue-nvr', nvr); sessionStorage.setItem('camera-queue-ticket', ticketState);
    sessionStorage.setItem('camera-queue-sort', sortBy); sessionStorage.setItem('camera-queue-direction', sortDirection);
    sessionStorage.setItem('camera-queue-page', String(page));
  }, [search, platform, category, site, nvr, ticketState, sortBy, sortDirection, page]);
  const sites = useListSites({ environment: env });
  const nvrs = useListNvrs({ environment: env, siteCode: site || undefined });
  const params = useMemo(() => ({ environment: env, search: search || undefined, platform: platform || undefined, category: category || undefined, site: site || undefined, nvr: nvr || undefined, ticketState: ticketState || undefined, sortBy, sortDirection, page, pageSize: 25 }), [env, search, platform, category, site, nvr, ticketState, sortBy, sortDirection, page]);
  const q = useListCameras(params);
  const exportCsv = async () => {
    setExportError('');
    try {
      const rows: Camera[] = [];
      let currentPage = 1;
      let total = 0;
      do {
        const result = await listCameras({ ...params, page: currentPage, pageSize: 100 });
        rows.push(...result.items);
        total = result.total;
        currentPage += 1;
      } while (rows.length < total);
      const fields: Array<keyof Camera> = ['environment', 'platform', 'sourceSystem', 'vendorCameraId', 'siteCode', 'siteName', 'nvrName', 'cameraName', 'ipAddress', 'category', 'connectionState', 'recordingState', 'observedAt', 'firstObservedOffline', 'lastConfirmedOffline', 'outageDuration', 'ticketState', 'ticketKey'];
      const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
      const csv = [fields.join(','), ...rows.map(row => fields.map(key => quote(row[key])).join(','))].join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `camera-health-${env.toLowerCase()}-filtered.csv`; anchor.click(); URL.revokeObjectURL(url);
    } catch {
      setExportError('Could not export the current filtered camera results.');
    }
  };
  const clearFilters = () => { setSearch(''); setPlatform(''); setCategory(''); setSite(''); setNvr(''); setTicketState(''); setSortBy('firstObservedOffline'); setSortDirection('desc'); setPage(1); };
  return <div className="fade-in"><Header eyebrow="MONITORING / INVENTORY" title="Camera queue" description="Search the inventory and inspect the most recent camera observations." />
    <div className="panel full-queue"><div className="queue-filters full-filters">
      <label className="searchbox"><Search size={15} /><input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Camera, site, NVR, ticket…" aria-label="Search camera inventory" /></label>
      <label className="selectbox"><ListFilter size={14} /><select value={site} onChange={e => { setSite(e.target.value); setNvr(''); setPage(1); }} aria-label="Filter by site"><option value="">All sites</option>{sites.data?.map(s => <option key={s.siteCode} value={s.siteCode}>{s.siteCode} · {s.siteName}</option>)}</select></label>
      <label className="selectbox"><HardDrive size={14} /><select value={nvr} onChange={e => { setNvr(e.target.value); setPage(1); }} aria-label="Filter by NVR"><option value="">All NVRs</option>{nvrs.data?.map(n => <option key={n.id} value={n.id}>{n.hostname}</option>)}</select></label>
      <label className="selectbox"><Database size={14} /><select value={platform} onChange={e => { setPlatform(e.target.value); setPage(1); }} aria-label="Filter by platform"><option value="">All platforms</option><option value="Genetec Security Center">Genetec Security Center</option><option value="exacqVision Enterprise">exacqVision Enterprise</option><option value="exacqVision Professional">exacqVision Professional</option></select></label>
      <label className="selectbox"><Filter size={14} /><select value={category} onChange={e => { setCategory(e.target.value); setPage(1); }} aria-label="Filter by health category"><option value="">All health categories</option><option value="Offline">Offline</option><option value="Online">Online</option><option value="Stale">Stale</option><option value="Unknown">Unknown</option><option value="Disabled">Disabled</option></select></label>
      <label className="selectbox"><Ticket size={14} /><select value={ticketState} onChange={e => { setTicketState(e.target.value); setPage(1); }} aria-label="Filter by ticket state"><option value="">All ticket states</option><option value="open">Open</option><option value="untracked">No match</option><option value="closed">Resolved history</option><option value="unavailable">Unavailable</option></select></label>
      <label className="selectbox"><ListFilter size={14} /><select value={sortBy} onChange={e => { setSortBy(e.target.value as typeof sortBy); setPage(1); }} aria-label="Sort cameras"><option value="firstObservedOffline">Sort: first offline</option><option value="cameraName">Sort: camera</option><option value="siteName">Sort: site</option><option value="nvrName">Sort: NVR</option><option value="category">Sort: health</option><option value="observedAt">Sort: latest observed</option><option value="ticketKey">Sort: Jira ticket</option></select></label>
      <Button kind="quiet" onClick={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}>{sortDirection === 'asc' ? 'Ascending' : 'Descending'}</Button>
      <Button kind="quiet" onClick={clearFilters}>Clear filters</Button><Button onClick={exportCsv} icon={<Download size={14} />}>Export filtered CSV</Button>
    </div>
      {exportError && <div className="form-message message-error">{exportError}</div>}
      {q.isLoading ? <LoadingRows count={8} /> : q.isError ? <QueryError retry={() => q.refetch()} /> : <><CameraTable cameras={q.data?.items ?? []} /><div className="pagination"><span>{q.data?.total ?? 0} cameras · page {q.data?.page ?? page} of {Math.max(1, Math.ceil((q.data?.total ?? 0) / (q.data?.pageSize ?? 25)))}</span><div><Button kind="quiet" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} icon={<ArrowLeft size={14} />}>Previous</Button><Button kind="quiet" disabled={page >= Math.ceil((q.data?.total ?? 0) / 25)} onClick={() => setPage(p => p + 1)}>Next <ArrowRight size={14} /></Button></div></div></>}</div>
  </div>;
}
function parseCsv(text: string) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const parseLine = (line: string) => {
    const out: string[] = []; let cell = ''; let quoted = false;
    for (let i = 0; i < line.length; i++) { const ch = line[i]; if (ch === '"' && line[i + 1] === '"' && quoted) { cell += '"'; i++; } else if (ch === '"') quoted = !quoted; else if (ch === ',' && !quoted) { out.push(cell.trim()); cell = ''; } else cell += ch; }
    out.push(cell.trim()); return out;
  };
  const keys = parseLine(lines[0]).map(k => k.replace(/^\uFEFF/, '').trim());
  return lines.slice(1).map(line => { const values = parseLine(line); return Object.fromEntries(keys.map((k, i) => [k, values[i] ?? ''])); }).filter(r => Object.values(r).some(Boolean));
}
function localDateTimeValue(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function dateTimeInZoneToIso(local: string, timeZone: string) {
  const intended = Date.parse(`${local.length === 16 ? `${local}:00` : local}Z`);
  if (!Number.isFinite(intended)) throw new Error('Invalid observation date');
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  let instant = intended;
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(part => [part.type, part.value]));
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    instant += intended - represented;
  }
  return new Date(instant).toISOString();
}
function normalizeCsvTimes(rows: Array<Record<string, string>>, timeZone: string) {
  return rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    const isTimestamp = ['observationtimestamp', 'observedat', 'timestamp', 'exporttimestamp'].includes(normalized);
    if (!isTimestamp || !value.trim()) return [key, value];
    if (/(z|[+-]\d{2}:?\d{2})$/i.test(value.trim())) return [key, new Date(value).toISOString()];
    return [key, dateTimeInZoneToIso(value.trim().replace(' ', 'T'), timeZone)];
  })));
}
const cameraMappingFields = [
  { target: 'Camera Name', aliases: ['cameraname', 'name', 'camera'] },
  { target: 'Source Camera ID', aliases: ['sourcecameraid', 'vendorcameraid', 'cameraid', 'cameraidentifier'] },
  { target: 'Dashboard Camera ID', aliases: ['dashboardcameraid', 'existingcameraid', 'mappingcameraid'] },
  { target: 'System/NVR', aliases: ['systemnvr', 'system', 'nvr', 'recorder', 'hostname'] },
  { target: 'Connection Status', aliases: ['connectionstatus', 'connectionstate', 'status', 'camerastatus', 'health'] },
  { target: 'Site Code', aliases: ['sitecode', 'site'] },
  { target: 'Site Name', aliases: ['sitename'] },
  { target: 'Observation Timestamp', aliases: ['observationtimestamp', 'observedat', 'timestamp', 'exporttimestamp'] },
];
function suggestColumnMapping(headers: string[]) {
  return Object.fromEntries(cameraMappingFields.map(({ target, aliases }) => {
    const source = headers.find(header => aliases.includes(header.toLowerCase().replace(/[^a-z0-9]/g, '')));
    return [target, source ?? ''];
  }));
}
function applyColumnMapping(rows: Array<Record<string, string>>, mapping: Record<string, string>) {
  return rows.map(row => ({
    ...row,
    ...Object.fromEntries(Object.entries(mapping).filter(([, source]) => source && row[source] !== undefined).map(([target, source]) => [target, row[source]])),
  }));
}
function SourcesPage() {
  const sources = useListSources(); const imports = useListImports(); const env = useEnv(); const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null); const [previewRows, setPreviewRows] = useState<Array<Record<string, string>>>([]); const [columnMapping, setColumnMapping] = useState<Record<string, string>>({}); const [kind, setKind] = useState<'camera' | 'jira'>('camera'); const [sourceAlias, setSourceAlias] = useState('exacqVision Enterprise'); const [message, setMessage] = useState('');
  const [exportObservedAt, setExportObservedAt] = useState(() => localDateTimeValue());
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const [timeZone, setTimeZone] = useState(localZone);
  const camImport = useImportCameraCsv(); const jiraImport = useImportJiraCsv();
  const refresh = useRefreshDemoData();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMessage('');
    if (!file) { setMessage('Choose a CSV file first.'); return; }
    try {
      const parsed = parseCsv(await file.text());
      const mapped = kind === 'camera' ? applyColumnMapping(parsed, columnMapping) : parsed;
      const records = kind === 'camera' ? normalizeCsvTimes(mapped, timeZone) : mapped;
      if (!records.length) { setMessage('The selected CSV contains no data rows.'); return; }
      const onDone = () => { setFile(null); setPreviewRows([]); qc.invalidateQueries({ queryKey: getListImportsQueryKey() }); qc.invalidateQueries({ queryKey: getListCamerasQueryKey() }); qc.invalidateQueries({ queryKey: getListSourcesQueryKey() }); };
      if (kind === 'camera') camImport.mutate({ data: { filename: file.name, environment: env, source: sourceAlias, observedAt: dateTimeInZoneToIso(exportObservedAt, timeZone), timeZone, records } }, { onSuccess: r => { setMessage(`${r.message} · ${r.accepted} accepted, ${r.skipped} skipped, ${r.review} review`); onDone(); }, onError: () => setMessage('Import failed. Check the CSV columns and try again.') });
      else jiraImport.mutate({ data: { filename: file.name, tickets: records } }, { onSuccess: r => { setMessage(`${r.message} · ${r.accepted} accepted, ${r.skipped} skipped, ${r.review} review`); onDone(); }, onError: () => setMessage('Import failed. Check the CSV columns and try again.') });
    } catch { setMessage('Could not read this file. Choose a valid CSV.'); }
  };
  const demoRefresh = () => refresh.mutate(undefined, { onSuccess: () => { qc.invalidateQueries({ queryKey: getGetCameraOverviewQueryKey({ environment: env }) }); qc.invalidateQueries({ queryKey: getListCamerasQueryKey() }); } });
  return <div className="fade-in"><Header eyebrow="INGESTION / SOURCE HEALTH" title="Data sources" description="Review setup state, collection freshness and recent CSV imports." actions={<Button onClick={demoRefresh} disabled={refresh.isPending} icon={<RefreshCw size={14} />}>{refresh.isPending ? 'Refreshing…' : 'Refresh demo data'}</Button>} />
    <div className="source-note"><CircleHelp size={15} /><span><b>Planned</b> sources are not connected and do not collect data. Demo sample records are clearly labeled and remain separate from planned integrations.</span></div>
    <section className="panel"><div className="section-head"><div><div className="eyebrow">CONNECTOR REGISTER</div><h2>Source setup</h2></div><span className="source-count">{sources.data?.length ?? 0} sources</span></div>
      {sources.isLoading ? <LoadingRows count={5} /> : sources.isError ? <QueryError retry={() => sources.refetch()} /> : !sources.data?.length ? <Empty title="No sources registered" detail="Configured and planned source records will appear here." /> : <div className="table-scroll"><table className="data-table source-table"><thead><tr><th>PLATFORM / ALIAS</th><th>ENVIRONMENT</th><th>SETUP</th><th>COLLECTION</th><th>METHOD</th><th>LAST ATTEMPT</th><th>LAST SUCCESS</th><th>RECORDS</th></tr></thead><tbody>{sources.data.map((s: DataSource) => <tr key={s.id}><td><b>{s.platform}</b><small className="table-sub">{s.alias} · {s.sourceType}</small></td><td><span className="mono">{s.environment}</span></td><td><Badge>{s.setupState}</Badge>{s.note && <small className="table-sub">{s.note}</small>}</td><td><Badge>{s.collectionState}</Badge></td><td>{s.ingestionMethod}</td><td className="mono time-cell">{when(s.lastAttempt)}</td><td className="mono time-cell">{when(s.lastSuccess)}</td><td>{s.recordsReceived.toLocaleString()}</td></tr>)}</tbody></table></div>}
    </section>
    <div className="source-lower">
      <section className="panel import-panel"><div className="section-head"><div><div className="eyebrow">MANUAL INGESTION</div><h2>Import CSV</h2></div><FileUp size={17} /></div><p className="muted-paragraph">Parse a camera inventory or Jira export locally, then submit its rows for demo ingestion.</p>
        <form onSubmit={submit} className="import-form"><label className="field-label">Import type<select value={kind} onChange={e => setKind(e.target.value as 'camera' | 'jira')}><option value="camera">Camera records</option><option value="jira">Jira tickets</option></select></label>
          {kind === 'camera' && <label className="field-label">Platform<select value={sourceAlias} onChange={e => setSourceAlias(e.target.value)}><option>exacqVision Enterprise</option><option>exacqVision Professional</option><option>Genetec Security Center</option></select></label>}
          <div className="sample-links"><span>Sample files</span><a href={`${import.meta.env.BASE_URL}sample-cameras.csv`} download>Camera CSV <Download size={13} /></a><a href={`${import.meta.env.BASE_URL}sample-jira-tickets.csv`} download>Jira CSV <Download size={13} /></a></div>
          {kind === 'camera' && <div className="timestamp-controls"><label className="field-label">Export observation time<input type="datetime-local" value={exportObservedAt} onChange={e => setExportObservedAt(e.target.value)} /></label><label className="field-label">Time zone<select value={timeZone} onChange={e => setTimeZone(e.target.value)}>{[...new Set([localZone, 'UTC', 'America/Chicago', 'America/New_York', 'America/Los_Angeles'])].map(zone => <option key={zone} value={zone}>{zone}</option>)}</select></label><small>Used only when a row does not provide its own timestamp. Upload time is stored separately.</small></div>}
          <label className="file-drop"><input type="file" accept=".csv,text/csv" onChange={async e => { const selected = e.target.files?.[0] ?? null; setFile(selected); const rows = selected ? parseCsv(await selected.text()) : []; setPreviewRows(rows.slice(0, 4)); setColumnMapping(suggestColumnMapping(rows[0] ? Object.keys(rows[0]) : [])); }} /><FileDown size={19} /><b>{file?.name || 'Choose a CSV file'}</b><small>Comma-separated values · Parsed in this browser</small></label>
          {kind === 'camera' && file && previewRows.length > 0 && <div className="column-mapping"><div className="eyebrow">MAP SOURCE COLUMNS</div><div className="mapping-grid">{cameraMappingFields.map(({ target }) => <label className="field-label" key={target}>{target}<select value={columnMapping[target] ?? ''} onChange={e => setColumnMapping(current => ({ ...current, [target]: e.target.value }))}><option value="">Auto / not supplied</option>{Object.keys(previewRows[0]).map(header => <option key={header} value={header}>{header}</option>)}</select></label>)}</div></div>}
          {previewRows.length > 0 && <div className="csv-preview"><b>Preview · first {previewRows.length} rows</b><div className="table-scroll"><table className="data-table"><thead><tr>{Object.keys(previewRows[0]).map(key => <th key={key}>{key}</th>)}</tr></thead><tbody>{previewRows.map((row, index) => <tr key={index}>{Object.keys(previewRows[0]).map(key => <td key={key}>{row[key] || '—'}</td>)}</tr>)}</tbody></table></div></div>}
          <div className="form-foot"><small>No file bytes are stored by this interface.</small><Button type="submit" kind="primary" disabled={!file || camImport.isPending || jiraImport.isPending} icon={<FileUp size={14} />}>{camImport.isPending || jiraImport.isPending ? 'Submitting…' : 'Submit import'}</Button></div>
          {message && <div className={cx('form-message', message.toLowerCase().includes('fail') || message.toLowerCase().includes('choose') ? 'message-error' : '')}>{message}</div>}
        </form>
      </section>
      <section className="panel import-history"><div className="section-head"><div><div className="eyebrow">RECENT ACTIVITY</div><h2>Import history</h2></div><Download size={16} /></div>
        {imports.isLoading ? <LoadingRows count={4} /> : imports.isError ? <QueryError retry={() => imports.refetch()} /> : !imports.data?.length ? <Empty title="No imports yet" detail="Submitted CSV imports will be recorded here." /> : <div className="history-list">{imports.data.map((r: ImportRecord) => <div className="import-row" key={r.id}><span className="import-kind"><FileDown size={15} /></span><div className="import-row-main"><b>{r.filename}</b><small>{r.type} · {when(r.importedAt)}</small></div><div className="import-result"><Badge>{r.result}</Badge><small>{r.accepted} accepted · {r.skipped} skipped · {r.review} review</small></div></div>)}</div>}
      </section>
    </div>
  </div>;
}
function ValidationPage() {
  const [siteCode, setSiteCode] = useState(''); const [observedAt, setObservedAt] = useState(() => localDateTimeValue()); const [deskCount, setDeskCount] = useState(''); const [reviewerNote, setReviewerNote] = useState(''); const [deskStates, setDeskStates] = useState<Record<string, string>>({});
  const sites = useListSites({ environment: 'PRE' }); const cameras = useListCameras({ environment: 'PRE', site: siteCode || undefined, platform: 'Genetec Security Center', page: 1, pageSize: 100 }, { query: { enabled: !!siteCode, queryKey: getListCamerasQueryKey({ environment: 'PRE', site: siteCode || undefined, platform: 'Genetec Security Center', page: 1, pageSize: 100 }) } }); const validations = useListValidations({ siteCode: siteCode || undefined }); const create = useCreateValidation(); const qc = useQueryClient();
  const comparisonRows = cameras.data?.items ?? [];
  const comparisons = comparisonRows.filter(camera => deskStates[camera.id]).map(camera => ({ cameraId: camera.id, cameraName: camera.cameraName, dashboardState: camera.category, securityDeskState: deskStates[camera.id], matched: camera.category.toLowerCase() === deskStates[camera.id].toLowerCase() }));
  const exportReviews = () => {
    const headers = ['Site code', 'Site name', 'Review time', 'Dashboard cameras', 'Security Desk cameras', 'Match', 'Reviewer note', 'Camera comparisons'];
    const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [headers.join(','), ...(validations.data ?? []).map(review => [review.siteCode, review.siteName, review.observedAt, review.dashboardCount, review.securityDeskCount, review.match, review.reviewerNote, JSON.stringify(review.comparisons)].map(quote).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `pre-validation-${siteCode || 'all-sites'}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!siteCode || deskCount === '') return;
    create.mutate({ data: { siteCode, observedAt: new Date(observedAt).toISOString(), securityDeskCount: Number(deskCount), reviewerNote, comparisons } }, { onSuccess: () => { qc.invalidateQueries({ queryKey: getListValidationsQueryKey({ siteCode: siteCode || undefined }) }); setReviewerNote(''); setDeskCount(''); setDeskStates({}); }, });
  };
  return <div className="fade-in"><Header eyebrow="PILOT ASSURANCE / PRE" title="Validation reviews" description="Compare the PRE dashboard snapshot against the security desk count and preserve reviewer notes." actions={<Badge tone="amber">PRE environment only</Badge>} />
    <div className="validation-intro"><div className="validation-icon"><Shield size={21} /></div><div><b>PRE pilot comparison</b><p>Saved reviews document a point-in-time count comparison. This tool does not validate production camera state.</p></div><div className="validation-tag mono">CONTROL / PRE-04</div></div>
    <div className="validation-grid"><section className="panel validation-form"><div className="section-head"><div><div className="eyebrow">NEW REVIEW</div><h2>Record a comparison</h2></div></div>
      <form onSubmit={submit} className="import-form">
        <label className="field-label">PRE site<select required value={siteCode} onChange={e => { setSiteCode(e.target.value); setDeskStates({}); }}><option value="">Select a site</option>{sites.data?.map((s: Site) => <option key={s.siteCode} value={s.siteCode}>{s.siteCode} — {s.siteName}</option>)}</select></label>
        <label className="field-label">Observed at<input type="datetime-local" required value={observedAt} onChange={e => setObservedAt(e.target.value)} /></label>
        <div className="compare-inputs"><div className="compare-number"><span className="eyebrow">DASHBOARD COUNT</span><strong>{siteCode ? cameras.data?.total ?? '…' : 'Select site'}</strong><small>Genetec PRE cameras</small></div><label className="field-label">Security Desk count<input type="number" min="0" required value={deskCount} onChange={e => setDeskCount(e.target.value)} placeholder="Enter count" /></label></div>
        {siteCode && <div className="camera-compare-list"><div className="eyebrow">CAMERA STATE COMPARISON</div>{cameras.isLoading ? <LoadingRows count={3} /> : cameras.isError ? <QueryError retry={() => cameras.refetch()} /> : comparisonRows.map(camera => <label key={camera.id} className="camera-compare-row"><span><b>{camera.cameraName}</b><small>{camera.siteCode} · {camera.nvrName}</small></span><Badge>{camera.category}</Badge><select aria-label={`Security Desk state for ${camera.cameraName}`} value={deskStates[camera.id] ?? ''} onChange={e => setDeskStates(current => ({ ...current, [camera.id]: e.target.value }))}><option value="">Select observed state</option><option>Online</option><option>Offline</option><option>Stale</option><option>Unknown</option><option>Disabled</option></select><span className={deskStates[camera.id] ? (deskStates[camera.id].toLowerCase() === camera.category.toLowerCase() ? 'delta-ok' : 'delta-bad') : 'muted-cell'}>{deskStates[camera.id] ? (deskStates[camera.id].toLowerCase() === camera.category.toLowerCase() ? 'Match' : 'Mismatch') : 'Not compared'}</span></label>)}</div>}
        <label className="field-label">Reviewer note<textarea rows={3} value={reviewerNote} onChange={e => setReviewerNote(e.target.value)} placeholder="Note discrepancies or context…" /></label>
        {create.isError && <div className="form-message message-error">Review could not be saved. Please try again.</div>}
        {create.isSuccess && <div className="form-message">Review saved.</div>}
        <Button type="submit" kind="primary" disabled={!siteCode || deskCount === '' || !comparisonRows.length || comparisons.length !== comparisonRows.length || create.isPending} icon={<Check size={14} />}>{create.isPending ? 'Saving review…' : 'Save review'}</Button>
      </form>
    </section>
    <section className="panel saved-reviews"><div className="section-head"><div><div className="eyebrow">AUDIT TRAIL</div><h2>Saved reviews <span className="queue-total">{validations.data?.length ?? ''}</span></h2></div><div className="head-actions"><label className="selectbox"><Building2 size={14} /><select value={siteCode} onChange={e => setSiteCode(e.target.value)}><option value="">All PRE sites</option>{sites.data?.map((s: Site) => <option key={s.siteCode} value={s.siteCode}>{s.siteCode}</option>)}</select></label><Button onClick={exportReviews} disabled={!validations.data?.length} icon={<Download size={14} />}>Export reviews CSV</Button></div></div>
      {validations.isLoading ? <LoadingRows count={4} /> : validations.isError ? <QueryError retry={() => validations.refetch()} /> : !validations.data?.length ? <Empty title="No saved reviews" detail="Reviews appear here after an operator saves a comparison." /> : <div className="review-list">{validations.data.map((r: ValidationReview) => <ReviewCard key={r.id} review={r} />)}</div>}
    </section></div>
  </div>;
}
function ReviewCard({ review: r }: { review: ValidationReview }) {
  return <article className="review-card"><div className="review-top"><div><b>{r.siteName}</b><small className="mono">{r.siteCode} · {when(r.observedAt)}</small></div><Badge tone={r.match ? 'green' : 'red'}>{r.match ? 'Matched' : 'Difference'}</Badge></div><div className="review-counts"><div><small>DASHBOARD</small><b>{r.dashboardCount}</b></div><ArrowRight size={14} /><div><small>SECURITY DESK</small><b>{r.securityDeskCount}</b></div><span className={r.match ? 'delta-ok' : 'delta-bad'}>{r.match ? '0 difference' : `${Math.abs(r.dashboardCount - r.securityDeskCount)} difference`}</span></div>{r.reviewerNote && <p className="review-note">{r.reviewerNote}</p>}</article>;
}
function SiteDetailPage() {
  const { siteCode = '' } = useParams<{ siteCode: string }>(); const env = useEnv();
  const sites = useListSites({ environment: env }); const nvrs = useListNvrs({ environment: env, siteCode });
  const site = sites.data?.find(s => s.siteCode === decodeURIComponent(siteCode));
  return <div className="fade-in"><div className="backline"><Link href="/sites" className="back-link"><ArrowLeft size={14} />Sites & recorders</Link><span>/</span><span className="mono">{siteCode}</span></div>
    <Header eyebrow="SITE DETAIL / INFRASTRUCTURE" title={site?.siteName ?? siteCode} description={`${siteCode} · ${site?.environment ?? env} environment`} />
    {nvrs.isLoading ? <LoadingRows count={5} /> : nvrs.isError ? <QueryError retry={() => nvrs.refetch()} /> : <><div className="stats-grid site-detail-stats"><Stat label="CAMERAS" value={site?.cameraCount ?? nvrs.data?.reduce((n, v) => n + v.cameraCount, 0) ?? '—'} icon={Video} /><Stat label="RECORDERS" value={nvrs.data?.length ?? '—'} icon={HardDrive} /><Stat label="OFFLINE" value={site?.counts?.offline ?? '—'} icon={AlertTriangle} accent="red-icon" /><Stat label="COLLECTION" value={nvrs.data?.every(n => stateTone(n.collectionState) === 'green') ? 'Healthy' : 'Review'} icon={Activity} /></div><section className="panel"><div className="section-head"><div><div className="eyebrow">RECORDER TREE</div><h2>Assigned NVRs & cameras</h2></div></div>{nvrs.data?.length ? nvrs.data.map(n => <NvrCard nvr={n} env={env} key={n.id} />) : <Empty title="No recorders found" detail="No NVRs are associated with this site." />}</section></>}
  </div>;
}
function NotFound() { return <div className="not-found"><span className="eyebrow">404 / NOT FOUND</span><h1>That view is unavailable.</h1><p>The route may have changed or the record is outside this demo snapshot.</p><Link href="/" className="button button-primary">Return to operations overview</Link></div>; }
function Router() {
  return <ErrorBoundary><Layout><Switch>
    <Route path="/" component={Dashboard} />
    <Route path="/cameras" component={CameraQueuePage} />
    <Route path="/cameras/:cameraId" component={CameraDetailPage} />
    <Route path="/sites" component={SitesPage} />
    <Route path="/sites/:siteCode" component={SiteDetailPage} />
    <Route path="/sources" component={SourcesPage} />
    <Route path="/validation" component={ValidationPage} />
    <Route component={NotFound} />
  </Switch></Layout></ErrorBoundary>;
}
function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}
export default App;
