// TrailLink web app.
import maplibregl, { type GeoJSONSource, type Map as MLMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection, Geometry, Point } from 'geojson';
import './styles.css';
import './looks.css';
import { cleanPhone, dialPhone, showPhone } from './phone.ts';
import { LOOKS, MAP_EXTRAS, extrasFor, lookPic, startLook, type Extras, type Look } from './looks.ts';
import { BASE_MAPS, MVUM_TILES, PUBLAND_LEGEND, PUBLAND_MAXZOOM, PUBLAND_TILES, STREET_STYLE_URL, TRAIL_MAXZOOM, TRAIL_TILES, rasterStyle, type BaseMapId } from './maps.ts';
import { COLORED_LAYERS, OVERVIEW_LAYERS, TRAIL_LAYERS, difficultyLegendHtml, legendHtml, rateSheetHtml, ratingHtml, rigMarkerImage, rigMarkerLayers, trailColor, trailPopupHtml, type ColorBy, type RatingInfo } from './trails.ts';
import { BADGE_COLORS, LIFTS, LOCKERS, TIRE_SIZES, WIDTHS, bandShift, forecast, rigClass, rigScore, vehicleSummary, vehicleTitle, type Vehicle } from './garage.ts';
import { VEHICLE_FIT, lengthMiles, levelOf, LEVELS, stepColor, type RiderTrail, type VehicleFit } from './community.ts';
import { OnlineCommunity, type AdminRider, type GroupMember, type SharedPin } from './online.ts';
import { HILL_CREDIT, HILL_MAXZOOM, HILL_SIZE, HILL_TILES, believable, heights, hillsSaved, joinLines } from './terrain.ts';
import { addHills, askToKeepStorage, clearAllTiles, downloadArea, forgetArea, isSaved, planDownload, savedAreas, storageSummary, type SavedArea } from './offline.ts';
import { DEFAULT_PACE, daylight, dayStage, movingPace, type Daylight, type DayStage } from './daylight.ts';
import { climbLeft, corridor, fetchElevation, planLeg, planMeters, planProfile, planProgress, planRoute, roadMeters, snapTap, legM, type Leg, type Plan } from './plan.ts';
import { shouldKeep, stats, store, toGpx, type Pin, type Pt, type Track } from './track.ts';
import { deletePhoto, hydratePhotos, loadedBlob, savePhoto, saveToLibrary } from './photos.ts';
import { Backup, type Change } from './backup.ts';
import { GroupChat, QUICK, type ChatMessage } from './messages.ts';
import { ROLLING, RollingWatch, STATUS_TEXT, riderStatuses, statusKind, type RiderStatus, type StatusKind } from './status.ts';
import { PhoneCompass, compassHtml, type CompassMark, type HeadingSource } from './compass.ts';
import { buildGraph, loadRoadLines, loadTrailLines, progress, trackRoute, trailRoute, type LL, type Route } from './getout.ts';
import qrcode from 'qrcode-generator';
import { BehindWatch, Breadcrumbs, type Seen } from './groupline.ts';
import { KeepAwake } from './nosleep.ts';
import { RainRadar } from './rain.ts';
import { MAX_SECS, Recorder, canRecord, playClip, playingNow, stopClip } from './voice.ts';
import { alertLevel, fetchAlerts, fetchForecast, hourNow, nextSun, rank, stormSoon, sunTimes, weekDays, wxKind, type Wx, type WxAlert } from './weather.ts';
import { attachCharts, fetchGrid, wxChartsHtml, type DayHead } from './wxcharts.ts';
import { estimateMph, loadTrailFeatures, matchRide, mph, timeFor } from './speeds.ts';
import { PULSE_MS, radarFrame, radarMarks } from './radar.ts';
const awake = new KeepAwake();
const detailsOpen = new Map<string, boolean>();
import jsQR from 'jsqr';
import { PIN_ICONS, REPORTS, REPORT_TYPES, pinIcon, reportIcon, type ReportType } from './reports.ts';
import { FT, GRADES, MI, buildProfile, distAtX, indexAt, indexNear, miniProfileSvg, miniXY, profileSvg, scrubXY, W as PROFILE_W, type Profile, type ProfileMark } from './profile.ts';
// Small line icons for compact buttons.
const ico = (d: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  target: ico('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  move: ico('<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
  camera: ico('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  x: ico('<path d="M6 6l12 12M18 6 6 18"/>'),
  reply: ico('<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6"/>'),
  qr: ico('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><path d="M14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2M16 16h2v2"/>'),
  exit: ico('<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/>'),
  flag: ico('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  speaker: ico('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  chat: ico('<path d="M4 5h16v11H9l-5 4z"/>'),
  send: ico('<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>'),
  // Weather icons in colour: sun amber, moon pale gold, clouds slate with a soft fill, rain sky blue, lightning yellow.
  wx_sun: ico('<circle cx="12" cy="12" r="4.2" fill="#FBBF24" stroke="#F59E0B"/><path stroke="#F59E0B" d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  wx_moon: ico('<path fill="#FDE68A" stroke="#EAB308" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  wx_cloud: ico('<path fill="#CBD5E1" fill-opacity=".55" stroke="#94A3B8" d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.5A3.3 3.3 0 0 0 7 18z"/>'),
  wx_partly: ico('<circle cx="8" cy="9" r="3.2" fill="#FBBF24" stroke="#F59E0B"/><path stroke="#F59E0B" d="M8 3.2v1M3 4.6l.8.8M2.2 9h1M12.8 4.6l-.8.8"/><path fill="#CBD5E1" fill-opacity=".85" stroke="#94A3B8" d="M9 20h8a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.5 1.3A2.9 2.9 0 0 0 9 20z"/>'),
  wx_partlyn: ico('<path fill="#FDE68A" stroke="#EAB308" d="M11 5.2A4.4 4.4 0 0 0 4.6 11a4.4 4.4 0 0 0 2.6 1.6 4.4 4.4 0 0 1 3.8-7.4z"/><path fill="#CBD5E1" fill-opacity=".85" stroke="#94A3B8" d="M9 20h8a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.5 1.3A2.9 2.9 0 0 0 9 20z"/>'),
  wx_rain: ico('<path fill="#CBD5E1" fill-opacity=".55" stroke="#94A3B8" d="M7 15h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.5A3.3 3.3 0 0 0 7 15z"/><path stroke="#38BDF8" d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>'),
  wx_storm: ico('<path fill="#94A3B8" fill-opacity=".55" stroke="#64748B" d="M7 15h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.5A3.3 3.3 0 0 0 7 15z"/><path fill="#FACC15" stroke="#EAB308" stroke-width="1.4" d="M12.8 13.5l-3 4.8h3l-1.6 4.2 4.3-6h-3.1l1.6-3z"/>'),
  wx_snow: ico('<path fill="#E0F2FE" fill-opacity=".7" stroke="#94A3B8" d="M7 15h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.5A3.3 3.3 0 0 0 7 15z"/><path stroke="#7DD3FC" stroke-width="2.6" d="M8 19h.01M12 18h.01M16 19h.01M10 22h.01M14 22h.01"/>'),
  wx_fog: ico('<path stroke="#94A3B8" d="M4 9h16M3 13h18M5 17h14M8 21h8"/>'),
  wx_wind: ico('<path stroke="#7DD3FC" d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>'),
  warn: ico('<path d="M12 3L2 20h20z"/><path d="M12 10v4M12 17h.01"/>'),
  sunset: ico('<path fill="#FDBA74" stroke="#F97316" d="M5 18a7 7 0 0 1 14 0z"/><path stroke="#F97316" d="M2 18h20M12 3v5M9 6l3 3 3-3M4.5 11.5l1.4 1M19.5 11.5l-1.4 1"/><path d="M3 22h18"/>'),
  radar: ico('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12L19 5"/>'),
  mic: ico('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  play: ico('<path d="M8 5v14l11-7z"/>'),
  pause: ico('<path d="M8 5v14M16 5v14"/>'),
  bell: ico('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),
  download: ico('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
  arrowUp: ico('<path d="M12 3l7 10h-4.5v8h-5v-8H5z" fill="currentColor" stroke="none"/>'),
  pencil: ico('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  phone: ico('<path d="M6.5 3h3l1.5 5-2.200 1.600a12 12 0 0 0 5.600 5.600L16 13l5 1.500v3A2.500 2.500 0 0 1 18.500 20C10.500 20 4 13.500 4 5.500A2.500 2.500 0 0 1 6.500 3z"/>'),
  compass: ico('<circle cx="12" cy="12" r="9"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>'),
  tag: ico('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>'),
  gauge: ico('<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><circle cx="12" cy="17" r="1.2"/>'),
  pin: ico('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  thumb: ico('<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7c1.4 0 2.3 1.1 2 2.4L12.4 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>'),
  fuel: ico('<path d="M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M3.5 21h12M5 11h9"/><path d="M14 13h2a1.5 1.5 0 0 1 1.5 1.5V17a1.5 1.5 0 0 0 3 0V9l-3-3"/>'),
  lunch: ico('<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7h-3V8c0-3 1.5-5 3-5z"/>'),
  scenic: ico('<path d="M2.5 19 9 7.5l4 7 2.5-4 6 8.5z"/><circle cx="17.5" cy="5.5" r="2"/>'),
  broke: ico('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-8 8l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 8-8z"/>'),
  check: ico('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>'),
  medal: ico('<path d="M12 2.8l7.5 4.3v8.6L12 20l-7.5-4.3V7.1z"/><path d="M12 7.8l1.3 2.7 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z"/>'),
  back: ico('<path d="M15 5l-7 7 7 7"/>'),
  next: ico('<path d="M9 5l7 7-7 7"/>'),
  gear: ico('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'),
  route: ico('<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8 17c6 0 2-10 8-10"/>'),
  car: ico('<path d="M3 16v-4l3-5h8l4 5h3v4z"/><circle cx="7.5" cy="17" r="2.2"/><circle cx="17" cy="17" r="2.2"/>'),
  chart: ico('<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>'),
  person: ico('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>'),
  chevUp: ico('<path d="M6 15l6-6 6 6"/>'),
  chevDown: ico('<path d="M6 9l6 6 6-6"/>'),
};
/** A line icon sized to sit in a line of text or a button label. */
const inl = (svg: string, size = 18) => svg.replace('width="20" height="20"', `width="${size}" height="${size}" class="inl"`);
import { BADGE_COLORS as BADGE_TRAIL_COLORS, BADGE_ICONS, MILESTONES, badgeSvg, bbox as badgeBbox, coverage, earnedOnRide, rodeIn, type BadgeIcon, type BadgeTrail, type RiderStats } from './badges.ts';
import { bearingDeg, compass, distanceM } from '../../src/core/geo.ts';

// ---------------------------------------------------------------- state
type Tab = 'ride' | 'group' | 'trails' | 'me' | 'plans' | 'offline' | 'colors' | 'settings' | 'stats' | 'badges' | 'garage' | 'pins' | 'account' | 'gmore' | 'admin';
/** Four menus (docs/ideas.md, "Menus"): Ride = what am I doing, Group = who's with me, Trails = where can I go, Me = my
 *  things and Settings. The other pages open from the menu named here. Never a page inside a page inside a page. */
const PAGE_UP: Partial<Record<Tab, Tab>> = { plans: 'ride', offline: 'ride', colors: 'trails', settings: 'me', stats: 'me', badges: 'me', garage: 'me', pins: 'me', account: 'me', gmore: 'group', admin: 'me' };
const MENU_NAMES: Partial<Record<Tab, string>> = { ride: 'Ride', group: 'Group', trails: 'Trails', me: 'Me' };
const groupOf = (t: Tab) => PAGE_UP[t] ?? t;
const pageHead = (t: Tab) => PAGE_UP[t] ? `<div class="pagehead"><button data-sub="${PAGE_UP[t]}">${inl(ICONS.back, 20)} ${MENU_NAMES[PAGE_UP[t]!]}</button></div>` : '';
/** A row that opens a page (navRow) or does something (actRow). */
const navRow = (icon: string, title: string, small: string, page: Tab) => actRow(icon, title, small, `data-sub="${page}"`);
const actRow = (icon: string, title: string, small: string, attr: string) => `<button class="navrow" ${attr}>${icon}<span class="grow"><b>${title}</b>${small ? `<span class="quiet">${small}</span>` : ''}</span>${inl(ICONS.next, 18)}</button>`;
/** "Show on the map": get the menu out of the way and stop following me, so what was asked for can be seen. */
function lookAtMap() {
  if (!$('#sheet').hidden) closeSheet();
  setPanel(false); state.follow = false; $('#btn-center').classList.remove('active');
}
/** Open a page from anywhere: a menu, a sheet over the map, a link in a message. */
function goPage(p: Tab) {
  if (p === 'account' || p === 'gmore') void community.fetchMyPhone();
  if (!$('#sheet').hidden) closeSheet();
  if (state.detail) { state.detail = false; tapMarker.remove(); }
  state.tab = p; setPanel(true);
  if (p === 'pins') void community.fetchSharedPins().then(() => community.onChange());
  render(); $('#pane').scrollTop = 0;
}
let look: Look = startLook(localStorage); // before the switches below are read: a new rider's Simple turns some off
function stampLook() { const d = document.documentElement; d.dataset.look = look; d.classList.toggle('nl', look !== 'orig'); }
stampLook();
const state = {
  tab: 'ride' as Tab,
  base: store.get<BaseMapId>('base', 'topo'),
  mvum: store.get('mvumImage', false),
  publand: store.get('publand', false),
  rainRadar: store.get('rainRadar', false),
  wx: store.get<Wx | null>('wx', null),
  trails: store.get('trails', true),
  colorBy: store.get<ColorBy>('colorBy', 'access'),
  draw: null as null | { coords: [number, number][] },
  detail: false,
  signin: null as null | { email: string; sent: boolean; busy: boolean; error?: string },
  admin: { riders: null as AdminRider[] | null, busy: false, error: '', invited: '' },
  rigMarks: store.get('rigMarks', true),
  panel: null as null | 'basemap' | 'legend',
  openVehicles: new Set<string>(),
  groupBusy: false,
  groupError: '',
  trailMeta: null as null | { built: string; counts: Record<string, number>; states?: string[] },
  follow: true,
  pos: null as null | { lat: number; lon: number; acc: number; alt?: number; speed?: number; heading?: number; t: number },
  recording: null as Track | null,
  tracks: store.tracks(),
  pins: store.pins(),
  download: null as null | { name: string; done: number; total: number; failed: number; ctrl: AbortController },
  online: navigator.onLine,
  keepAwake: store.get('keepAwake', true),
  /** Ride shown in the elevation profile (null: the ride being recorded, else the latest ride). */
  compass: store.get('compass', true),
  groupLine: store.get('groupLine', true),
  myRides: store.get('myRides', true),
  elevLine: store.get('elevLine', true),
  radar: store.get('radar', true),
  theme: store.get<'auto' | 'light' | 'dark'>('theme', 'auto'),
  viewRide: null as string | null,
  scrubI: null as number | null,
  scrubbing: false,
};
// Resume a ride that was recording when the page closed.
const unfinished = state.tracks.find(t => !t.endedAt);
if (unfinished) state.recording = unfinished;

const community = new OnlineCommunity();
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const NO_GPS = 'Waiting for GPS. Step into open sky.';
/** GPS accuracy in feet, to the nearest 5 (the phone gives meters). */
const accFt = (m: number) => `${Math.max(5, Math.round(m * 3.28084 / 5) * 5)} ft`;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

(window as unknown as { __tlStarted?: boolean }).__tlStarted = true;
// iPhone: stop the whole page from pinch-zooming (it made buttons huge and cut off); the map handles its own pinch.
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => { if (!(e.target as HTMLElement).closest?.('.maplibregl-canvas-container')) e.preventDefault(); }, { passive: false }); // the page's load check (index.html) sees the app started
// Dark mode check (defined before the map is created: the first map style depends on it).
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
function isDark() { return state.theme === 'dark' || (state.theme === 'auto' && darkQuery.matches); }

// If something breaks while the app starts, say so on screen instead of showing a blank app.
function showFatal(msg: string) {
  if (document.getElementById('fatal')) return;
  const d = document.createElement('div'); d.id = 'fatal';
  d.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:99;background:#B91C1C;color:#fff;padding:10px 12px;border-radius:12px;font:600 13px/1.3 system-ui;box-shadow:0 4px 14px rgba(0,0,0,.4)';
  d.textContent = `TrailLink hit a problem: ${msg}. Take a screenshot for Claude, then close and reopen the app.`;
  document.body.append(d);
}
window.addEventListener('error', e => { if (/ResizeObserver loop/.test(e.message ?? '')) return; showFatal(e.message || 'unknown error'); }); // the ResizeObserver note is harmless
window.addEventListener('unhandledrejection', e => { const r = e.reason as Error; if (r instanceof ReferenceError || r instanceof TypeError || r instanceof SyntaxError) showFatal(r.message); });

// ---------------------------------------------------------------- map
const start = store.get<{ c: [number, number]; z: number }>('view', { c: [-105.0, 39.1], z: 9 }); // default: Colorado Front Range
const map: MLMap = new maplibregl.Map({
  container: 'map',
  style: styleFor(state.base),
  center: start.c,
  zoom: start.z,
  attributionControl: { compact: true },
  maxPitch: 60,
});
map.addControl(new maplibregl.ScaleControl({ unit: 'imperial' }), 'top-left');
// If the dark street style can't load, fall back to the normal street map.
map.on('error', e => {
  const url = (e as { error?: { url?: string } }).error?.url ?? '';
  if (url.includes('/styles/dark') && state.base === 'street') map.setStyle(STREET_STYLE_URL);
});

// ---------------------------------------------------------------- dark mode (app and map): Auto follows the phone
type Theme = 'auto' | 'light' | 'dark';
function styleFor(id: BaseMapId) { return id === 'street' ? (isDark() ? STREET_STYLE_URL.replace('/liberty', '/dark') : STREET_STYLE_URL) : rasterStyle(id); }
/** Night look for the raster base maps (works offline: it's the same saved tiles, drawn darker). */
function applyMapTheme() {
  // Light theme on a light map (street or topo): the compass switches to dark text.
  const light = !isDark() && (state.base === 'street' || state.base === 'topo');
  $('#mapwrap').classList.toggle('lighthud', light); $('#mapwrap').classList.toggle('lightcomp', light && look === 'orig'); // the other looks put the compass on a dark bar
  if (map.getLayer('riders-dot')) { map.setPaintProperty('riders-dot', 'circle-radius', look === 'big' ? 20 : 14); map.setLayoutProperty('riders-label', 'text-size', look === 'big' ? 17 : 12); }
  if (!map.getLayer('base')) return;
  const d = isDark(), topo = state.base === 'topo';
  const paint: Record<string, number> = d
    ? (topo ? { 'raster-brightness-min': 0.92, 'raster-brightness-max': 0.08, 'raster-hue-rotate': 180, 'raster-saturation': -0.35, 'raster-contrast': 0.1 }
            : { 'raster-brightness-min': 0, 'raster-brightness-max': 0.62, 'raster-hue-rotate': 0, 'raster-saturation': -0.15, 'raster-contrast': 0 })
    : { 'raster-brightness-min': 0, 'raster-brightness-max': 1, 'raster-hue-rotate': 0, 'raster-saturation': 0, 'raster-contrast': 0 };
  if (look === 'big' && !d) { paint['raster-contrast'] = 0.22; paint['raster-saturation'] = 0.25; } // washed out by the sun otherwise
  for (const [k, v] of Object.entries(paint)) map.setPaintProperty('base', k as 'raster-opacity', v);
}
function applyTheme(restyleMap = true) {
  const d = isDark();
  document.documentElement.dataset.theme = d ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', d ? '#121614' : '#1F4D3A');
  if (!restyleMap) return;
  if (state.base === 'street') { map.setStyle(styleFor('street')); render(); } else applyMapTheme();
}
darkQuery.addEventListener('change', () => { if (state.theme === 'auto') applyTheme(); });

/** Our overlays (MVUM, ride track) are re-added after every style change. */
// Weather settings and helpers (used from startup on, so they're set up first).
const wxHidden = new Set(store.get<string[]>('wxHidden', []));
const wxSpoken = new Set(store.get<string[]>('wxSpoken', []));
let wxBusy = false;
const wxIcon = (short: string, day = true, size = 18) => inl(ICONS[`wx_${wxKind(short, day)}` as keyof typeof ICONS] ?? ICONS.wx_sun, size);
function untilText(ms: number) { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; }
// Rain radar sits under the trails (and over the base map and public land).
const rain = new RainRadar(map, () => TRAIL_LAYERS.map(l => l.id).find(id => map.getLayer(id)));
function addOverlays() {
  // Public land underneath everything of ours (who manages it; private land stays clear).
  if (!map.getSource('publand')) map.addSource('publand', { type: 'raster', tiles: [PUBLAND_TILES], tileSize: 256, minzoom: 4, maxzoom: PUBLAND_MAXZOOM, attribution: 'BLM Surface Management Agency' });
  if (!map.getLayer('publand')) map.addLayer({ id: 'publand', type: 'raster', source: 'publand', paint: { 'raster-opacity': 0.5 }, layout: { visibility: state.publand ? 'visible' : 'none' } });
  // Rain radar (RainViewer, smoothed): re-added after a map style change.
  if (state.rainRadar && rain.frames.length) rain.install();
  if (!map.getSource('trails')) map.addSource('trails', { type: 'vector', tiles: [TRAIL_TILES], minzoom: 5, maxzoom: TRAIL_MAXZOOM, promoteId: 'tid', attribution: 'USDA Forest Service MVUM, BLM GTLF, © OpenStreetMap contributors' });
  for (const l of TRAIL_LAYERS) if (!map.getLayer(l.id)) map.addLayer({ ...l, layout: { ...(l.layout ?? {}), visibility: state.trails ? 'visible' : 'none' } } as maplibregl.LayerSpecification);
  // Zoomed-out overview: dots where trails are.
  if (!map.getSource('overview')) map.addSource('overview', {
    type: 'geojson', data: TRAIL_TILES.replace('{z}/{x}/{y}.pbf', 'overview.geojson'),
    cluster: true, clusterRadius: 42, clusterMaxZoom: 7, clusterProperties: { routes: ['+', ['get', 'n']] },
  });
  for (const l of OVERVIEW_LAYERS) if (!map.getLayer(l.id)) map.addLayer({ ...l, layout: { ...(l.layout ?? {}), visibility: state.trails ? 'visible' : 'none' } } as maplibregl.LayerSpecification);
  // OHV parks (states that are mostly private land): a marker per park; tap for the park card.
  if (!map.getSource('ohvparks')) map.addSource('ohvparks', { type: 'geojson', data: TRAIL_TILES.replace('{z}/{x}/{y}.pbf', 'parks.geojson') });
  if (!map.getLayer('parks-dot')) map.addLayer({ id: 'parks-dot', type: 'circle', source: 'ohvparks', minzoom: 5,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 6, 10, 10, 14, 12], 'circle-color': ['case', ['==', ['get', 'utv'], 1], '#15803D', '#B45309'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 },
    layout: { visibility: state.trails ? 'visible' : 'none' } });
  if (!map.getLayer('parks-label')) map.addLayer({ id: 'parks-label', type: 'symbol', source: 'ohvparks', minzoom: 8,
    layout: { 'text-field': ['get', 'name'], 'text-size': 12.5, 'text-font': ['Noto Sans Regular'], 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-max-width': 9, visibility: state.trails ? 'visible' : 'none' },
    paint: { 'text-color': '#14532D', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } });
  // Trails riders created (shown dashed until verified), and the line being drawn right now.
  if (!map.getSource('rider-trails')) map.addSource('rider-trails', { type: 'geojson', data: riderTrailsGeo(), promoteId: 'tid' });
  if (!map.getLayer('rider-trails-casing')) map.addLayer({ id: 'rider-trails-casing', type: 'line', source: 'rider-trails', paint: { 'line-color': '#fff', 'line-width': 7, 'line-opacity': 0.85 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  if (!map.getLayer('rider-trails')) map.addLayer({ id: 'rider-trails', type: 'line', source: 'rider-trails', paint: { 'line-color': riderColor() as never, 'line-width': 4.5, 'line-dasharray': [3, 1.5] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  if (!map.getSource('draw')) map.addSource('draw', { type: 'geojson', data: drawGeo() });
  if (!map.getLayer('draw-line')) map.addLayer({ id: 'draw-line', type: 'line', source: 'draw', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#E8501A', 'line-width': 4 } });
  if (!map.getLayer('draw-pts')) map.addLayer({ id: 'draw-pts', type: 'circle', source: 'draw', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#E8501A', 'circle-stroke-width': 3 } });
  // ▲ / ▼ markers where your rig changes a trail's difficulty colour.
  for (const kind of ['harder', 'easier'] as const) if (!map.hasImage(`rig-${kind}`)) map.addImage(`rig-${kind}`, rigMarkerImage(kind), { pixelRatio: 2 });
  for (const l of [...rigMarkerLayers('trails', 'trails'), ...rigMarkerLayers('rider-trails')]) if (!map.getLayer(l.id)) map.addLayer({ ...l, layout: { ...(l.layout ?? {}), visibility: rigMarksVisible() ? 'visible' : 'none' } } as maplibregl.LayerSpecification);
  applyColorBy();
  applyRatingStates();
  if (!map.getSource('mvum')) map.addSource('mvum', { type: 'raster', tiles: [MVUM_TILES], tileSize: 256, minzoom: 7, maxzoom: 17, attribution: 'USDA Forest Service MVUM' });
  if (!map.getLayer('mvum')) map.addLayer({ id: 'mvum', type: 'raster', source: 'mvum', paint: { 'raster-opacity': 0.9 }, layout: { visibility: state.mvum ? 'visible' : 'none' } });
  // Your finished rides, always on the map (thin purple lines). Tap one to open it in the Ride tab.
  if (!map.getSource('myrides')) map.addSource('myrides', { type: 'geojson', data: myRidesGeo() });
  if (!map.getLayer('myrides-casing')) map.addLayer({ id: 'myrides-casing', type: 'line', source: 'myrides', paint: { 'line-color': '#fff', 'line-width': 5, 'line-opacity': 0.55 }, layout: { 'line-cap': 'round', 'line-join': 'round', visibility: state.myRides ? 'visible' : 'none' } });
  if (!map.getLayer('myrides-line')) map.addLayer({ id: 'myrides-line', type: 'line', source: 'myrides', paint: { 'line-color': '#8B5CF6', 'line-width': 3, 'line-opacity': 0.85 }, layout: { 'line-cap': 'round', 'line-join': 'round', visibility: state.myRides ? 'visible' : 'none' } });
  // The ride picked (from the list or by tapping it on the map), drawn bold on top.
  if (!map.getSource('viewride')) map.addSource('viewride', { type: 'geojson', data: viewRideGeo() });
  if (!map.getLayer('viewride-casing')) map.addLayer({ id: 'viewride-casing', type: 'line', source: 'viewride', paint: { 'line-color': '#fff', 'line-width': 9, 'line-opacity': 0.9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  if (!map.getLayer('viewride-line')) map.addLayer({ id: 'viewride-line', type: 'line', source: 'viewride', paint: { 'line-color': '#7C3AED', 'line-width': 5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  // A ride plan being made or looked at.
  if (!map.getSource('plan')) map.addSource('plan', { type: 'geojson', data: planGeo() });
  if (!map.getLayer('plan-casing')) map.addLayer({ id: 'plan-casing', type: 'line', source: 'plan', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#fff', 'line-width': 9, 'line-opacity': 0.9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  if (!map.getLayer('plan-line')) map.addLayer({ id: 'plan-line', type: 'line', source: 'plan', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['!=', ['get', 'k'], 'straight']], paint: { 'line-color': ['case', ['==', ['get', 'k'], 'road'], '#D97706', '#DB2777'], 'line-width': 5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  if (!map.getLayer('plan-gap')) map.addLayer({ id: 'plan-gap', type: 'line', source: 'plan', filter: ['==', ['get', 'k'], 'straight'], paint: { 'line-color': '#DB2777', 'line-width': 4, 'line-dasharray': [1.5, 1.5] } });
  if (!map.getLayer('plan-pts')) map.addLayer({ id: 'plan-pts', type: 'circle', source: 'plan', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['case', ['==', ['get', 'k'], 'mid'], 5, 8], 'circle-color': ['match', ['get', 'k'], 'start', '#16A34A', 'end', '#DC2626', '#fff'], 'circle-stroke-color': ['case', ['==', ['get', 'k'], 'mid'], '#DB2777', '#fff'], 'circle-stroke-width': 3 } });
  if (!map.getSource('track')) map.addSource('track', { type: 'geojson', data: trackGeo() });
  if (!map.getLayer('track-casing')) map.addLayer({ id: 'track-casing', type: 'line', source: 'track', paint: { 'line-color': '#fff', 'line-width': 7, 'line-opacity': 0.9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  if (!map.getLayer('track')) map.addLayer({ id: 'track', type: 'line', source: 'track', paint: { 'line-color': '#0EA5E9', 'line-width': 4 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  // Group riders who are sharing their location.
  if (!map.getSource('riders')) map.addSource('riders', { type: 'geojson', data: ridersGeo() });
  // Direction arrows just outside each moving rider's dot (drawn under the dot).
  if (!map.hasImage('rider-arrow')) map.addImage('rider-arrow', riderArrowImage(), { pixelRatio: 2 });
  if (!map.getLayer('riders-arrow')) map.addLayer({ id: 'riders-arrow', type: 'symbol', source: 'riders', filter: ['has', 'heading'],
    layout: { 'icon-image': 'rider-arrow', 'icon-rotate': ['get', 'heading'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
  if (!map.getLayer('riders-dot')) map.addLayer({ id: 'riders-dot', type: 'circle', source: 'riders', paint: {
    'circle-radius': 14, 'circle-color': '#2563EB', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3, 'circle-opacity': ['case', ['get', 'stale'], 0.45, 1], 'circle-stroke-opacity': ['case', ['get', 'stale'], 0.6, 1] } });
  if (!map.getLayer('riders-label')) map.addLayer({ id: 'riders-label', type: 'symbol', source: 'riders',
    layout: { 'text-field': ['get', 'initials'], 'text-size': 12, 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': '#fff' } });
  // Names only when zoomed right in (initials are in the dots; tap a dot for who and when).
  if (!map.getLayer('riders-name')) map.addLayer({ id: 'riders-name', type: 'symbol', source: 'riders', minzoom: 16,
    layout: { 'text-field': ['get', 'label'], 'text-size': 13, 'text-font': ['Noto Sans Regular'], 'text-offset': [0, 1.9], 'text-anchor': 'top', 'text-allow-overlap': true },
    paint: { 'text-color': '#1E3A8A', 'text-halo-color': '#fff', 'text-halo-width': 2 } });
}
map.on('style.load', () => { addOverlays(); applyMapTheme(); if (three) drawTerrain(); });
applyTheme(false);

// Tap a trail to see who manages it, which vehicles may use it, and when. A generous tap area for gloves.
const popup = new maplibregl.Popup({ closeButton: true, maxWidth: '300px', className: 'trail-popup' });
let popupProps: Record<string, string> | null = null;
function ratingInfo(tid?: string): RatingInfo {
  const score = tid ? community.scores().get(tid) : undefined, v = community.activeVehicle();
  let rig: RatingInfo['rig'] = null;
  if (v && score) { const value = forecast(score.avg, score.rig, rigScore(v), community.rigSlope()); rig = { name: v.nickname, value, shift: bandShift(score.avg, value), widthIn: v.widthIn }; }
  return { mine: tid ? community.myRatings().get(tid) : undefined, score, online: community.mode === 'online', rig };
}
function popupHtml(p: Record<string, string>) {
  if (p.src === 'RIDER') {
    const t = community.trails().find(x => `RIDER:${x.id}` === p.tid);
    if (t) return badgeRowHtml(p.tid) + riderTrailHtml(t);
  }
  const first = community.firstMapped(p.tid);
  const credit = first ? `<p class="quiet">${inl(ICONS.pin, 14)} First mapped by <b>${esc(first.createdBy)}</b> on ${new Date(first.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} as "${esc(first.name)}". Ratings from both are combined.</p>` : '';
  return badgeRowHtml(p.tid) + trailPopupHtml(p, ratingInfo(p.tid)) + credit + trailExtrasHtml();
}
// The tapped trail's shape on screen (for its length, reports along it, Navigate here and Save offline).
let popupGeom: [number, number][][] = [];
// ---------------------------------------------------------------- trail speeds
// After each ride (and, for older rides, a few seconds after launch), match the ride to the trail sections it
// followed and save the moving speed on each. Redone when the trail data is rebuilt (e.g. a new state added), so
// rides from places without trail data yet count once it arrives.
async function matchRideSpeeds(t: Track) {
  const ver = state.trailMeta?.built; if (!ver || t.points.length < 2 || !t.endedAt) return;
  let w = 180, e = -180, so = 90, n = -90;
  for (const p of t.points) { w = Math.min(w, p.lon); e = Math.max(e, p.lon); so = Math.min(so, p.lat); n = Math.max(n, p.lat); }
  const { feats, complete } = await loadTrailFeatures(TRAIL_TILES, w, so, e, n);
  if (!complete) return; // no signal and the area isn't saved: try again next launch
  const rows = matchRide(t.points, feats), had = t.spd?.rows.length ?? 0;
  t.spd = { v: ver, rows };
  if (state.tracks.includes(t)) store.saveTracks(state.tracks);
  if (rows.length || had) community.putSpeeds(t.id, t.startedAt, rows);
}
async function backfillSpeeds() {
  const ver = state.trailMeta?.built; if (!ver) return;
  for (const t of state.tracks.filter(t => t.endedAt && t.points.length > 1 && t.spd?.v !== ver)) {
    await matchRideSpeeds(t);
    await new Promise(r => setTimeout(r, 400));
  }
}
/** Speed lines for a trail's details: riders' typical speed (or an estimate), your own, and time for what's on screen. */
function trailSpeedHtml(meters: number): string {
  const p = popupProps, tid = p?.tid; if (!p || !tid) return '';
  const st = community.speedStats.get(tid);
  let m = 0, sec = 0, rides = 0;
  for (const t of state.tracks) { const rs = t.spd?.rows.filter(r => r.tid === tid) ?? []; if (rs.length) { rides++; for (const r of rs) { m += r.m; sec += r.s; } } }
  const est = estimateMph(p, community.scores().get(tid)?.avg ?? null);
  const mps = st?.mps ?? (sec ? m / sec : est.mph / 2.236936);
  const ways = st?.fwd && st.rev && Math.abs(st.fwd - st.rev) / Math.max(st.fwd, st.rev) > 0.25
    ? ` · ${Math.round(mph(Math.max(st.fwd, st.rev)))} one way, ${Math.round(mph(Math.min(st.fwd, st.rev)))} the other` : '';
  const main = st ? `<b>Typical speed ${Math.round(mph(st.mps))} mph</b> <span class="quiet">· ${st.rides} rides by ${st.riders} riders${ways}</span>`
    : `<b>About ${est.mph} mph</b> <span class="quiet">· estimate (${esc(est.why.join(', '))}); measured once 2+ riders record it</span>`;
  return `<p class="tspeed">${inl(ICONS.gauge)} ${main}${rides ? `<br><span class="quiet">Your rides: ${Math.round(mph(m / sec))} mph (${rides})</span>` : ''}${meters >= 80 ? `<br><span class="quiet">About ${timeFor(meters, mps)} for the ${(meters / 1609.344).toFixed(1)} mi on screen, moving</span>` : ''}</p>`;
}
const STATE_NAMES: Record<string, string> = { CO: 'Colorado', UT: 'Utah', TX: 'Texas', AZ: 'Arizona', NV: 'Nevada', NM: 'New Mexico', WY: 'Wyoming', ID: 'Idaho' };
function stateList(st?: string[]) {
  const n = (st ?? ['CO', 'UT']).map(s => STATE_NAMES[s] ?? s);
  return n.length < 3 ? n.join(' and ') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
function trailExtrasHtml(): string {
  if (!popupGeom.length) return '';
  const len = popupGeom.reduce((a, l) => a + lengthMiles(l), 0);
  const pts = popupGeom.flat();
  const near = (lat: number, lon: number) => pts.some(([x, y]) => distanceM({ lat, lon }, { lat: y, lon: x }) < 60);
  const reports = community.sharedPins.filter(sp => REPORT_KINDS.has(sp.kind) && sp.status === 'active' && near(sp.lat, sp.lon));
  return `<div class="trailx">
    ${trailSpeedHtml(len * 1609.344)}
    <p class="quiet">${len >= 0.05 ? `About ${len.toFixed(1)} mi of it on screen` : ''}${state.pos ? ` · nearest point ${(Math.min(...pts.map(([x, y]) => distanceM(state.pos!, { lat: y, lon: x }))) / 1609.344).toFixed(1)} mi away` : ''}</p>
    ${reports.length ? `<p><b>${reports.length} problem${reports.length > 1 ? 's' : ''} on this trail</b></p>${reports.slice(0, 4).map(r => `<div class="row">${pinIcon(r.kind, r.report, 26)}<div class="grow">${esc(sharedTitle(r))}<div class="quiet">${ago(r.createdAt)}</div></div></div>`).join('')}` : '<p class="quiet">No problems marked on it.</p>'}
    <div class="btns"><button data-trailnav>${inl(ICONS.exit)} Navigate here</button><button data-trailsave>${inl(ICONS.download)} Save for offline</button><button data-trailfly>${inl(ICONS.play)} Fly it in 3D</button></div></div>`;
}
// Phones: details go in the bottom panel (more room); tablets and desktops: a popup on the map.
const useSheetDetails = () => window.matchMedia('(max-width: 899px), (orientation: portrait)').matches;
const tapMarkerEl = document.createElement('div');
tapMarkerEl.className = 'tapmark';
const tapMarker = new maplibregl.Marker({ element: tapMarkerEl });
function closeDetails() { state.detail = false; popupProps = null; tapMarker.remove(); popup.remove(); renderPane(); }
function refreshPopup() {
  if (!popupProps) return;
  if (state.detail) renderPane();
  else if (popup.isOpen()) popup.setHTML(popupHtml(popupProps));
}
map.on('click', e => {
  if (state.draw) { addDrawPoint([e.lngLat.lng, e.lngLat.lat]); return; }
  if (planning) { addPlanPoint([e.lngLat.lng, e.lngLat.lat]); return; }
  if (rideEdit) { editTap(e.point); return; }
  // Tapping an overview dot zooms in to its trails.
  const dot = state.trails && map.getLayer('overview-dots') ? map.queryRenderedFeatures([[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]], { layers: ['overview-dots'] })[0] : undefined;
  if (dot) {
    state.follow = false;
    const center = (dot.geometry as Point).coordinates as [number, number];
    const cid = dot.properties.cluster_id as number | undefined;
    const go = (z: number) => map.easeTo({ center, zoom: Math.max(z, map.getZoom() + 1.5), duration: 600 });
    if (cid != null) (map.getSource('overview') as GeoJSONSource).getClusterExpansionZoom(cid).then(z => go(Math.min(z + 0.5, 9.5)), () => go(map.getZoom() + 2));
    else go(9.5);
    return;
  }
  // Tapping an OHV park marker opens its card.
  const park = state.trails && map.getLayer('parks-dot') ? map.queryRenderedFeatures([[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]], { layers: ['parks-dot'] })[0] : undefined;
  if (park) { parkCard(park.properties as ParkProps, (park.geometry as Point).coordinates as [number, number]); return; }
  // Tapping a group rider shows who it is and when they were last seen.
  const rider = map.getLayer('riders-dot') ? map.queryRenderedFeatures([[e.point.x - 16, e.point.y - 16], [e.point.x + 16, e.point.y + 16]], { layers: ['riders-dot'] })[0] : undefined;
  if (rider) {
    const m = community.members.find(x => x.riderId === rider.properties.id);
    if (m) riderCard(m.riderId);
    return;
  }
  // Tapping one of your rides opens it in the Ride tab (chart, stats) and keeps it highlighted.
  const ride = state.myRides && map.getLayer('myrides-line') ? map.queryRenderedFeatures([[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]], { layers: ['myrides-line'] })[0] : undefined;
  if (ride?.properties.id) { pickRide(String(ride.properties.id)); return; }
  const r = 14;
  const layers = [...(state.trails ? TRAIL_LAYERS.map(l => l.id) : []), 'rider-trails'].filter(id => map.getLayer(id) && id !== 'trails-labels' && id !== 'trails-casing');
  const hits = map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers });
  if (!hits.length) { if (state.viewRide && state.tab !== 'ride') { state.viewRide = null; afterRidePane(); } return; }
  // Prefer rider-made trails, then agency data, then OpenStreetMap.
  const rank = (f: maplibregl.MapGeoJSONFeature) => (f.layer.id === 'rider-trails' ? 0 : f.properties.src === 'OSM' ? 2 : 1);
  const best = hits.sort((a, b) => rank(a) - rank(b))[0];
  state.follow = false;
  popupProps = { ...(best.properties as Record<string, string>) };
  { const g = best.geometry as Geometry; popupGeom = g.type === 'LineString' ? [g.coordinates as [number, number][]] : g.type === 'MultiLineString' ? (g.coordinates as [number, number][][]) : []; }
  if (useSheetDetails()) {
    state.detail = true; setPanel(true);
    tapMarker.setLngLat(e.lngLat).addTo(map);
    renderPane();
    $('#pane').scrollTop = 0;
  } else {
    popup.setLngLat(e.lngLat).setHTML(popupHtml(popupProps)).addTo(map);
  }
});
// Buttons inside the popup.
for (const el of ['#map', '#pane']) $(el).addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-rate], button[data-closedetail], button[data-confirm], button[data-act="garage"], button[data-makebadge], button[data-badgeinfo], button[data-trailnav], button[data-trailsave], button[data-trailfly]'); if (!b) return;
  if (b.dataset.trailfly !== undefined && popupGeom.length) { const p = popupProps!, line = wholeTrail(p); if (state.detail) { state.detail = false; tapMarker.remove(); } popup.remove(); void fly(p.name || p.num || 'Trail', line); return; }
  if (b.dataset.trailnav !== undefined && popupGeom.length) {
    const pts = popupGeom.flat(), me = state.pos;
    const best = me ? pts.reduce((a, c) => (distanceM(me, { lat: c[1], lon: c[0] }) < distanceM(me, { lat: a[1], lon: a[0] }) ? c : a)) : pts[Math.floor(pts.length / 2)];
    if (state.detail) { state.detail = false; tapMarker.remove(); } popup.remove(); setPanel(false);
    void startGetOut({ name: popupProps?.name || popupProps?.num || 'Trail', at: { lat: best[1], lon: best[0] }, kind: 'pin' });
    return;
  }
  if (b.dataset.trailsave !== undefined && popupGeom.length) {
    const pts = popupGeom.flat();
    if (state.detail) { state.detail = false; tapMarker.remove(); } popup.remove();
    void saveOffline(popupProps?.name || popupProps?.num || 'Trail', [padBox({ w: Math.min(...pts.map(p => p[0])), s: Math.min(...pts.map(p => p[1])), e: Math.max(...pts.map(p => p[0])), n: Math.max(...pts.map(p => p[1])) }, 3200)]);
    return;
  }
  if (b.dataset.makebadge) { badgeTrailForm(b.dataset.makebadge); return; }
  if (b.dataset.badgeinfo) { badgeSheet(b.dataset.badgeinfo); return; }
  if (b.dataset.act === 'garage') { popup.remove(); if (state.detail) { state.detail = false; tapMarker.remove(); } state.tab = 'garage'; setPanel(true); render(); $('#pane').scrollTop = 0; return; }
  if (b.dataset.rate) openRateSheet(b.dataset.rate);
  if (b.dataset.confirm) { void community.confirmTrail(b.dataset.confirm).then(() => { refreshPopup(); toast('Thanks! Once 3 riders say so, it shows as confirmed.'); }); }
  if (b.dataset.closedetail != null) closeDetails();
});
map.on('mousemove', e => {
  if (!state.trails) return;
  const hit = map.queryRenderedFeatures(e.point, { layers: TRAIL_LAYERS.map(l => l.id).filter(id => map.getLayer(id)) }).length;
  map.getCanvas().style.cursor = hit ? 'pointer' : '';
});
// ---------------------------------------------------------------- difficulty colours and ratings
function applyColorBy() {
  for (const id of COLORED_LAYERS) if (map.getLayer(id)) map.setPaintProperty(id, 'line-color', trailColor(state.colorBy) as never);
  if (map.getLayer('rider-trails')) map.setPaintProperty('rider-trails', 'line-color', riderColor() as never);
}
function riderColor(): unknown {
  if (state.colorBy === 'access') return '#E8501A';
  const own = ['coalesce', ['feature-state', 'comm'], ['get', 'difficulty']];
  if (state.colorBy === 'rig') return stepColor(['coalesce', ['feature-state', 'rig'], own]);
  return state.colorBy === 'mine' ? ['case', ['!=', ['feature-state', 'mine'], null], stepColor(['feature-state', 'mine']), stepColor(own)] : stepColor(own);
}
/** Push every known rating into the map as feature state, keyed by trail id. */
function applyRatingStates() {
  const mine = community.myRatings(), scores = community.scores();
  const v = community.activeVehicle(), my = v ? rigScore(v) : 0, slope = community.rigSlope();
  const ids = new Set([...mine.keys(), ...scores.keys()]);
  for (const tid of ids) {
    const target = tid.startsWith('RIDER:') ? { source: 'rider-trails', id: tid } : { source: 'trails', sourceLayer: 'trails', id: tid };
    if (!map.getSource(target.source)) continue;
    const sc = scores.get(tid), rig = v && sc ? forecast(sc.avg, sc.rig, my, slope) : null;
    map.setFeatureState(target, { mine: mine.get(tid) ?? null, comm: sc?.avg ?? null, rig, shift: rig != null && sc ? bandShift(sc.avg, rig) : 0 });
  }
}
const rigMarksVisible = () => state.trails && state.rigMarks && !!community.activeVehicle();
function applyRigMarks() {
  for (const id of ['trails-rig-harder', 'trails-rig-easier', 'rider-trails-rig-harder', 'rider-trails-rig-easier']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', rigMarksVisible() ? 'visible' : 'none');
}
function openRateSheet(tid: string) {
  const title = popupProps?.name || (popupProps?.num ? `route ${popupProps.num}` : community.trails().find(t => `RIDER:${t.id}` === tid)?.name) || 'this trail';
  const vs = community.garage(), v = community.activeVehicle();
  const rigLine = !v ? '<p class="quiet">Tip: add your vehicle in Me › My garage so your rating helps riders with a similar setup.</p>'
    : vs.length > 1 ? `<label class="rigpick">Rode it in <select id="ratevehicle">${vs.map(x => `<option value="${x.id}" ${x.id === v.id ? 'selected' : ''}>${esc(x.nickname)} (${rigClass(rigScore(x)).toLowerCase()})</option>`).join('')}</select></label>`
    : `<p class="quiet">Rode it in your ${badge(v.color)}<b>${esc(v.nickname)}</b> (${rigClass(rigScore(v)).toLowerCase()}, ${rigScore(v)}/10).</p>`;
  sheet(rateSheetHtml(tid, title, community.myRatings().get(tid), rigLine));
}
async function vote(tid: string, n: number | null) {
  if (n == null) await community.clearRating(tid); else await community.rate(tid, n);
  const target = tid.startsWith('RIDER:') ? { source: 'rider-trails', id: tid } : { source: 'trails', sourceLayer: 'trails', id: tid };
  map.setFeatureState(target, { mine: n, comm: community.scores().get(tid)?.avg ?? null });
  closeSheet(); refreshPopup();
  const rode = community.activeVehicle();
  toast(n == null ? 'Rating removed.' : `Rated ${n} (${levelOf(n).band})${rode ? ` in your ${rode.nickname}` : ''}.${state.colorBy === 'access' ? ' To color trails by difficulty, tap Map.' : ''}`);
  if (n != null) checkBadges();
}

// ---------------------------------------------------------------- rider account (share trails and ratings)
function accountHtml(): string {
  const pending = community.pendingCount();
  const status = { offline: 'No signal: your changes go out when you have it.', syncing: 'Updating…', 'up-to-date': 'Up to date.', error: "Couldn't connect. It will try again by itself." }[community.syncState];
  if (community.signedIn) {
    return `<h2>Account</h2>
      <div class="card"><b>${esc(community.me()?.name ?? 'Rider')}</b><div class="quiet">${esc(community.email ?? '')}</div>
      <p class="quiet">${pending ? `${pending} change${pending === 1 ? '' : 's'} waiting to upload. ` : ''}${status}${community.lastSynced ? ` Last updated ${new Date(community.lastSynced).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''}</p>
      <div class="btns"><button data-act="sync">Update now</button><button data-act="rename">Change name</button><button data-act="signout">Sign out</button></div>
      ${community.isAdmin ? '<div class="btns"><button data-act="admin">Manage riders</button></div>' : ''}</div>
      ${phoneHtml()}
      ${backupHtml()}`;
  }
  const si = state.signin;
  return `<h2>Sign in</h2>
    <p class="quiet">Sign in to share your trails and ratings and see everyone else's. No password: we email you a 6-digit code.${pending ? ` ${pending} change${pending === 1 ? '' : 's'} on this phone will upload when you sign in.` : ''}</p>
    ${si?.sent ? `<form id="codeform" class="form">
        <p><b>We emailed a 6-digit code to ${esc(si.email)}.</b> Type it here. You don't need to tap anything in the email.</p>
        <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required placeholder="123456" class="codeinput"></label>
        ${si.error ? `<p class="quiet" style="color:var(--red)">${esc(si.error)}</p>` : ''}
        <div class="btns"><button type="button" data-act="signin-back">Back</button><button class="primary" ${si.busy ? 'disabled' : ''}>Sign in</button></div>
      </form>`
    : `<form id="signinform" class="form">
        <label>Your name (shown as "created by")<input name="name" required maxlength="40" value="${esc(community.me()?.name ?? '')}" placeholder="e.g. Jason"></label>
        <label>Email<input name="email" type="email" autocomplete="email" required value="${esc(si?.email ?? '')}" placeholder="you@example.com"></label>
        ${si?.error ? `<p class="quiet" style="color:var(--red)">${esc(si.error)}</p>` : ''}
        <div class="btns"><button class="primary" ${si?.busy ? 'disabled' : ''}>Email me a code</button></div>
      </form>`}
    <p class="quiet">${community.mode === 'online' ? 'You can already see other riders\' ratings and trails.' : status}</p>`;
}

/** Me › Account: my number, and whether my group may call it. */
function phoneHtml(): string {
  const p = community.myPhone;
  return `<h2>Phone number</h2>${p ? `<div class="row"><div class="grow"><b>${esc(showPhone(p.phone))}</b><div class="quiet">${p.shared ? 'Your group can call you' : 'Only you see it'}</div></div><button data-act="phone">Change</button></div>
      <label class="tg"><span><b>Let my group call me</b><br><span class="quiet">Shows Call and Text on your card. Anyone who joins with the group's code can see your number.</span></span><input type="checkbox" data-set="phoneShared" ${p.shared ? 'checked' : ''}></label>`
    : '<p class="quiet">Add your number if you want your ride group to be able to call you. It\'s optional.</p><div class="btns"><button data-act="phone">Add my number</button></div>'}`;
}
function phoneSheet() {
  const p = community.myPhone;
  sheet(`<h3 class="withicon">${inl(ICONS.phone, 24)} ${p ? 'Change your number' : 'Add your number'}</h3>
    <form id="phoneform" class="form"><label>Phone number<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="24" value="${p ? esc(showPhone(p.phone)) : ''}" placeholder="(512) 555-0100"></label>
    <label class="tg"><span><b>Let my group call me</b><br><span class="quiet">Only your current ride group sees it. Anyone who joins with the code is in the group.</span></span><input type="checkbox" name="shared" ${p?.shared ? 'checked' : ''}></label>
    <div class="btns"><button class="primary">Save</button>${p ? '<button type="button" class="danger" data-act2="phoneask">Remove</button>' : ''}</div></form>`);
}
/** Call and Text for someone who lets the group call them. The phone's own app opens and asks first. */
const callBtns = (m: GroupMember) => m.phone && m.riderId !== community.uid ? `<div class="btns"><a class="btnlink callbtn" data-call="${m.riderId}" href="tel:${dialPhone(m.phone)}">${inl(ICONS.phone)} Call</a><a class="btnlink" data-call="${m.riderId}" href="sms:${dialPhone(m.phone)}">${inl(ICONS.chat)} Text</a></div>` : '';
/** The round Call button on alerts and beside someone in trouble. */
const callIcon = (id: string, cls = '') => { const m = community.members.find(x => x.riderId === id); return m?.phone && id !== community.uid ? `<a class="callicon ${cls}" data-call="${id}" href="tel:${dialPhone(m.phone)}" aria-label="Call ${esc(m.name)}">${ICONS.phone}</a>` : ''; };
if (import.meta.env.DEV) document.addEventListener('click', e => { // the pretend riders' numbers belong to nobody: don't dial them
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-call]'); if (!a || !pretending) return;
  e.preventDefault(); toast(`Pretend: your phone would ${a.href.startsWith('sms') ? 'text' : 'call'} ${(community.members.find(m => m.riderId === a.dataset.call)?.name ?? '').replace(/\s*\(test\)/, '')} now.`);
}, true);

// ---------------------------------------------------------------- map panels (layers button and base map button)
function layersPanelHtml(): string {
  const v = community.activeVehicle();
  const modeNote = state.colorBy === 'mine' ? 'Trails you rated show your rating; the rest show the riders\' rating.'
    : state.colorBy === 'rig' ? (v ? `How hard each trail should be in your <b>${esc(v.nickname)}</b>, worked out from the riders' ratings.` : 'Add your vehicle in Me › My garage to see how hard trails are for it.')
    : state.colorBy === 'community' ? 'The riders\' rating. Gray trails aren\'t rated yet.' : 'Which vehicles are allowed on each trail.';
  return `<h2>Show</h2>
      <label class="tg">Trails and roads <input type="checkbox" data-set="trails" ${state.trails ? 'checked' : ''}></label>
      <label class="tg">Official Forest Service map <input type="checkbox" data-set="mvum" ${state.mvum ? 'checked' : ''}></label>
      <label class="tg">Public land <input type="checkbox" data-set="publand" ${state.publand ? 'checked' : ''}></label>
      <label class="tg">Rain radar <input type="checkbox" data-set="rainradar" ${state.rainRadar ? 'checked' : ''}></label>
      ${state.publand ? `<div class="landkey">${PUBLAND_LEGEND.map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div><p class="quiet">Land with no color is private or unknown. Public land isn't always open to vehicles: ride only on routes open to you. Saved with offline areas when on.</p>` : ''}
      <h2>Color trails by</h2>
      <div class="seg seg4" role="group" aria-label="Color trails by">
        <button data-colorby="access" aria-pressed="${state.colorBy === 'access'}">Who can ride</button>
        <button data-colorby="community" aria-pressed="${state.colorBy === 'community'}">Difficulty</button>
        <button data-colorby="rig" aria-pressed="${state.colorBy === 'rig'}">For my vehicle</button>
        <button data-colorby="mine" aria-pressed="${state.colorBy === 'mine'}">My ratings</button>
      </div>
      <p class="quiet">${modeNote}</p>
      <label class="tg"><span><span class="mk harder">▲</span><span class="mk easier">▼</span> Mark trails that are harder or easier for my vehicle</span> <input type="checkbox" data-set="rigMarks" ${state.rigMarks ? 'checked' : ''}></label>
      ${state.rigMarks && !v ? '<p class="quiet">Shows once you add a vehicle in Me › My garage.</p>' : ''}
      <details class="about"><summary>${inl(ICONS.info, 16)} About the trail data</summary><p class="quiet">Tap any trail for details and to rate it. Sources: Forest Service and BLM maps (official rules), plus OpenStreetMap (mapped by volunteers, not official). Covers ${state.trailMeta ? `${state.trailMeta.counts ? Object.values(state.trailMeta.counts).reduce((a, b) => a + b, 0).toLocaleString() : ''} routes in ${stateList(state.trailMeta.states)}, updated ${new Date(state.trailMeta.built).toLocaleDateString()}` : 'the states loaded so far'}. Always follow posted signs.</p></details>
`;
}
function legendPanelHtml(page = false): string {
  const mode = { access: 'Who can ride', community: 'Difficulty', rig: 'For my vehicle', mine: 'My ratings' }[state.colorBy];
  const sw = (svg: string, label: string) => `<span class="lg">${svg}${label}</span>`;
  const line = (c: string, dash = '') => `<svg viewBox="0 0 34 8" aria-hidden="true"><line x1="2" y1="4" x2="32" y2="4" stroke="${c}" stroke-width="4" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/></svg>`;
  return `${page ? '' : `<div class="pagehead"><button data-panel="basemap">${inl(ICONS.back, 20)} Map</button></div>`}<h2>What the colors mean</h2>
      <p class="quiet" style="margin-bottom:4px">Trails are colored by <b>${mode}</b>${state.trails ? '' : ' (trails are turned off)'}.</p>
      ${state.colorBy === 'access' ? legendHtml() : difficultyLegendHtml()}
      <p class="quiet" style="margin:12px 0 4px"><b>Also on the map</b></p>
      <div class="legend">
        ${sw(line('#E8501A', '6 3'), 'Trail added by a rider (dashed until others confirm it)')}
        ${sw(`<span class="lgpin">${pinIcon('report', 'tree', 26)}</span>`, 'Pin or trail problem (tap it for details)')}
        ${sw(`<span class="lgpin shared">${pinIcon('report', 'water', 26)}</span>`, 'Dashed ring: from another rider')}
        ${sw(`<span class="lgpin">${pinIcon('regroup', undefined, 26)}<i class="hasphoto">${ICONS.camera}</i></span>`, 'Camera badge: pin has photos')}
        ${sw(`<span class="lgpin">${pinIcon('camp', undefined, 26)}</span>`, 'Campsite')}
        ${sw('<span class="mk harder">▲</span>', 'Harder for your vehicle')}
        ${sw('<span class="mk easier">▼</span>', 'Easier for your vehicle')}
        ${sw('<span class="lgdot">12</span>', 'Zoomed out: number of trails nearby (tap to zoom in)')}
        ${sw(line('#0EA5E9'), 'The ride you are recording now')}
        ${sw(line('#8B5CF6'), 'Your past rides (tap one to see its climb chart)')}
        ${sw('<span class="lgdot rider">JC</span>', 'Someone in your group (faded: not seen for 10+ min)')}
      </div>
      ${page ? '<div class="btns"><button data-panel="basemap">Change trail colors</button></div>' : ''}`;
}
function basemapPanelHtml(): string {
  return `<h3>Map</h3>
      <div class="seg seg2" role="group" aria-label="Flat or 3D"><button data-three="flat" aria-pressed="${!three}">Flat</button><button data-three="3d" aria-pressed="${three}">3D</button></div>
      ${three ? `<p class="quiet">Two fingers up or down tilts the map. Twist to turn it.</p><label class="tg">Make the hills taller <input type="checkbox" data-set="tallHills" ${store.get('tallHills', false) ? 'checked' : ''}></label>` : ''}
      <h2>Map type</h2>
      <div class="seg" role="group" aria-label="Map type">${(Object.keys(BASE_MAPS) as BaseMapId[]).map(id => `<button data-base="${id}" aria-pressed="${state.base === id}">${BASE_MAPS[id].label}</button>`).join('')}</div>
      ${layersPanelHtml()}
      <h2>More</h2>
      <button class="navrow" data-panel="legend">${ICONS.info}<span class="grow"><b>What the colors mean</b></span>${inl(ICONS.next, 18)}</button>
      ${navRow(ICONS.download, 'Offline maps', 'Save the map before you lose signal', 'offline')}
      ${navRow(ICONS.gear, 'Settings', 'Compass, radar and what else shows', 'settings')}`;
}
/** Ride › Offline maps. */
function offlineHtml(): string {
  const areas = savedAreas(), d = state.download;
  return `<h2>Offline maps</h2>
      <p class="quiet">Save the map before you lose signal. It keeps working out there, with 3D and climb charts.</p>
      ${d ? `<div class="card"><b>Saving ${esc(d.name)}… ${d.done} of ${d.total}</b><div class="bar"><i style="width:${Math.round((d.done / Math.max(1, d.total)) * 100)}%"></i></div><div class="btns"><button data-act="cancel-dl">Cancel</button></div></div>`
          : `<div class="btns">${state.pos ? '<button class="primary" data-act="save-around">Save 10 miles around me</button>' : ''}<button data-act="save-area">Save the area on the map</button></div>
            <p class="quiet">Going to a park, a trail or a planned ride? Open it and tap <b>Save for offline</b>.</p>`}
      <h2>Saved</h2>
      ${areas.map(a => `<div class="row"><div class="grow"><b>${esc(a.name)}</b><div class="quiet">Saved ${new Date(a.savedAt).toLocaleDateString()}${a.hills ? ' · with 3D' : ''}</div></div>
        ${a.hills || d ? '' : `<button data-addhills="${a.id}">Add 3D</button>`}        <button class="ibtn" data-showarea="${a.id}" aria-label="Show on map">${ICONS.target}</button><button data-forget="${a.id}" aria-label="Remove from list" class="ibtn">${ICONS.x}</button></div>`).join('') || '<p class="quiet">Nothing saved yet.</p>'}
      <p class="quiet" id="storage"></p>
      ${areas.length ? '<div class="btns"><button data-act="clear-tiles">Delete all saved maps</button></div>' : ''}`;
}
/** Me › Settings: every setting that's set once, on one page. What you do on a ride stays on the map and in Ride and Group. */
function settingsHtml(): string {
  const sw = (key: string, on: boolean, title: string, small = '') => `<label class="tg"><span>${title}${small ? `<br><span class="quiet">${small}</span>` : ''}</span><input type="checkbox" data-set="${key}" ${on ? 'checked' : ''}></label>`;
  return `<h2>Settings</h2>
      <h3 class="sethead">Look</h3>
      <div class="lookcards" role="group" aria-label="Look">${LOOKS.map(l => `<button data-look="${l.key}" aria-pressed="${look === l.key}">${lookPic(l.key)}${l.name}</button>`).join('')}</div>
      <p class="quiet">${LOOKS.find(l => l.key === look)!.about} Every look has the same buttons, and they do the same jobs.</p>
      <h3 class="sethead">Show on the map</h3>
      ${sw('compass', state.compass, 'Compass at the top')}
      ${sw('radar', state.radar, 'Radar', 'Riders around you')}
      ${sw('groupLine', state.groupLine, 'Group line', 'Who\'s ahead and who\'s falling behind')}
      ${sw('elevLine', state.elevLine, 'Climb chart', 'For the ride you\'re recording or looking at')}
      ${sw('myRides', state.myRides, 'My past rides', 'Purple lines')}
      <h3 class="sethead">Dark mode</h3>
      <div class="seg seg3" role="group" aria-label="Dark mode">${(['auto', 'light', 'dark'] as Theme[]).map(t => `<button data-theme="${t}" aria-pressed="${state.theme === t}">${t === 'auto' ? 'Auto' : t === 'light' ? 'Light' : 'Dark'}</button>`).join('')}</div>
      <p class="quiet">Auto follows your phone. Dark also dims the map for night riding.</p>
      <h3 class="sethead">While riding</h3>
      ${sw('cleanRide', store.get('cleanRide', true), 'Clear the screen', 'Buttons fade once you\'re moving. Tap the map to bring them back.')}
      ${sw('dashRide', store.get('dashRide', true), 'Dashboard when sideways', 'Big speed, heading, elevation and nearest rider')}
      ${sw('keepAwake', state.keepAwake, 'Keep the screen on')}
      <p class="tghead">Bigger buttons<br><span class="quiet">Large compass, radar and chat buttons. Now ${rideMode ? 'on' : 'off'}.</span></p>
      <div class="seg seg3" role="group" aria-label="Bigger buttons">${(['auto', 'riding', 'planning'] as const).map(m => `<button data-mode="${m}" aria-pressed="${modeLock === m}">${m === 'auto' ? 'Automatic' : m === 'riding' ? 'Always on' : 'Always off'}</button>`).join('')}</div>
      <p class="quiet">Automatic: on when you ride, off when you stop.</p>
      <h3 class="sethead">Alerts and sound</h3>
      ${alertSwitches()}
      ${sw('dayWarn', store.get('dayWarn', true), 'Tell me when it\'s time to turn back', 'So you\'re out before dark, at your group\'s pace')}
      ${sw('readAloud', readAloud, 'Read messages aloud', 'While TrailLink is open')}
      <h3 class="sethead">Sharing and backup</h3>
      ${sw('shareNewPins', store.get('shareNewPins', false), 'Share my new pins with my group', 'Trail problems always go to all riders')}
      ${sw('photoBackup', store.get('photoBackup', true), 'Back up photos', 'Uses mobile data')}
      <div class="btns"><button data-act="welcome">Show the welcome again</button></div>`;
}
/** OHV parks, nearest first (the same list as the park markers). */
let parks: { p: ParkProps; at: [number, number] }[] | null = null, parksAsked = false;
function nearParks(): string {
  if (!parks && !parksAsked) { parksAsked = true;
    void fetch(TRAIL_TILES.replace('{z}/{x}/{y}.pbf', 'parks.geojson')).then(x => x.json()).then((g: FeatureCollection) => { parks = g.features.map(f => ({ p: f.properties as ParkProps, at: (f.geometry as Point).coordinates as [number, number] })); if (state.tab === 'trails' && !typingIn('#pane')) renderPane(); }, () => { parksAsked = false; }); }
  const me = state.pos ?? { lat: map.getCenter().lat, lon: map.getCenter().lng };
  const near = (parks ?? []).map(k => ({ ...k, d: distanceM(me, { lat: k.at[1], lon: k.at[0] }) })).filter(k => k.d < 150 * 1609).sort((a, b) => a.d - b.d).slice(0, 5);
  return near.length ? `<h2>Parks near ${state.pos ? 'you' : 'the map'}</h2>${near.map(k => `<button class="navrow" data-nearpark="${esc(String(k.p.id))}">${ICONS.flag}<span class="grow"><b>${esc(k.p.name)}</b><span class="quiet">${Math.round(k.d / 1609.344).toLocaleString()} mi</span></span>${inl(ICONS.next, 18)}</button>`).join('')}` : '';
}
/** The Map sheet: map type and trail layers; the legend is its second page. */
type MapPanel = 'basemap' | 'legend';
function panelHtml() {
  return state.panel === 'legend' ? legendPanelHtml() : basemapPanelHtml();
}
function openPanel(p: MapPanel) {
  if ($('#sheet').hidden || state.panel === null) sheet('', 'panel');
  state.panel = p; refreshPanel(); $('#sheet-body').scrollTop = 0;
}
/** Keep an open panel current (download progress, toggles). */
function refreshPanel() {
  if (!state.panel || $('#sheet').hidden || typingIn('#sheet')) return;
  const body = $('#sheet-body'), top = body.scrollTop;
  const open = [...body.querySelectorAll('details')].map(d => d.open); // unfolded sections stay unfolded
  body.innerHTML = framed(panelHtml()); body.querySelectorAll('details').forEach((d, i) => { d.open = open[i] ?? d.open; });
  body.scrollTop = top; afterChat();
}
function fillStorage() { if (state.tab === 'offline') void storageSummary().then(s => { const el = document.getElementById('storage'); if (el) el.textContent = s; }); }

// ---------------------------------------------------------------- garage: your vehicles and their setup
function garageHtml(): string {
  const vs = community.garage(), active = community.activeVehicle();
  return `<h2>My garage</h2>
    ${vs.map(v => { const sc = rigScore(v), on = v.id === active?.id, open = state.openVehicles.has(v.id); return `<div class="vehicle${on ? ' on' : ''}">
      <button class="vhead" data-togglevehicle="${v.id}" aria-expanded="${open}">${badge(v.color)}<b>${esc(v.nickname)}</b>${on ? ' <span class="tag">Riding</span>' : ''}<span class="chev" aria-hidden="true">${open ? ICONS.chevUp : ICONS.chevDown}</span></button>
      ${open ? `<div class="vbody">
        ${vehicleTitle(v) !== v.nickname ? `<div><b>${esc(vehicleTitle(v).slice(v.nickname.length + 3))}</b></div>` : ''}
        <div class="quiet">${esc(vehicleSummary(v))}</div>
        <div class="quiet"><b>${rigClass(sc)}</b> · build score ${sc}/10</div>
        <div class="btns">${on || vs.length < 2 ? '' : `<button data-ridevehicle="${v.id}">Ride this</button>`}<button data-editvehicle="${v.id}">Edit</button><button data-delvehicle="${v.id}">Remove</button></div>
      </div>` : ''}</div>`; }).join('')}
    <div class="btns"><button class="${vs.length ? '' : 'primary'}" data-act="addvehicle">Add a vehicle</button></div>`;
}

/** A round color badge for a vehicle (nothing if no color was picked). */
const badge = (color?: string) => (color ? `<span class="vbadge" style="--c:${color}" aria-hidden="true"></span>` : '');
function vehicleForm(v?: Vehicle) {
  const opt = <T,>(items: { v: T; label: string }[], cur: T) => items.map(i => `<option value="${i.v}" ${i.v === cur ? 'selected' : ''}>${i.label}</option>`).join('');
  const x: Vehicle = v ?? { id: '', nickname: '', make: '', model: '', widthIn: 64, tireIn: 28, liftIn: 0, lockers: 'none', winch: false, skids: false, sliders: false, updatedAt: '' };
  sheet(`<h3>${v ? `Edit ${esc(v.nickname)}` : 'Add a vehicle'}</h3>
    <form id="vehicleform" class="form">
      ${v ? `<input type="hidden" name="vid" value="${v.id}">` : ''}
      <label>Nickname<input name="nickname" required maxlength="40" value="${esc(x.nickname)}" placeholder="e.g. The Turbo"></label>
      <div class="cols3">
        <label>Year<input name="year" inputmode="numeric" maxlength="4" pattern="(19|20)[0-9]{2}" value="${x.year ?? ''}" placeholder="2024"></label>
        <label>Make<input name="make" maxlength="40" value="${esc(x.make)}" placeholder="Polaris"></label>
        <label>Model<input name="model" maxlength="60" value="${esc(x.model)}" placeholder="RZR Pro R"></label>
      </div>
      <fieldset class="colors"><legend>Badge color</legend>
        ${BADGE_COLORS.map(c => `<label class="swatch" style="--c:${c}" title="${c}"><input type="radio" name="color" value="${c}" ${(x.color ?? '').toUpperCase() === c ? 'checked' : ''}><span></span></label>`).join('')}
        <label class="swatch custom" title="Pick any color"><input type="radio" name="color" value="custom" ${x.color && !BADGE_COLORS.includes(x.color.toUpperCase()) ? 'checked' : ''}><input type="color" name="customColor" value="${x.color && !BADGE_COLORS.includes(x.color.toUpperCase()) ? x.color : '#E8501A'}" aria-label="Any color"></label>
        <label class="swatch none" title="No badge"><input type="radio" name="color" value="" ${x.color ? '' : 'checked'}><span>${ICONS.x}</span></label>
      </fieldset>
      <label>Width<select name="widthIn">${opt(WIDTHS, x.widthIn)}</select></label>
      <div class="cols2">
        <label>Tire size<select name="tireIn">${opt(TIRE_SIZES.map(n => ({ v: n, label: `${n}"` })), x.tireIn)}</select></label>
        <label>Lift<select name="liftIn">${opt(LIFTS.map(n => ({ v: n, label: n ? `${n}"${n === 6 ? ' or more' : ''}` : 'Stock height' })), x.liftIn)}</select></label>
      </div>
      <label>Lockers<select name="lockers">${opt(LOCKERS, x.lockers)}</select></label>
      <label class="tg">Skid plates <input type="checkbox" name="skids" ${x.skids ? 'checked' : ''}></label>
      <label class="tg">Rock sliders <input type="checkbox" name="sliders" ${x.sliders ? 'checked' : ''}></label>
      <label class="tg">Winch <input type="checkbox" name="winch" ${x.winch ? 'checked' : ''}></label>
      <p class="quiet" id="rigpreview"></p>
      <div class="btns"><button type="button" data-close>Cancel</button><button class="primary">Save</button></div>
    </form>`);
  updateRigPreview();
}
function vehicleFromForm(f: FormData): Omit<Vehicle, 'id' | 'updatedAt'> & { id?: string } {
  const year = Number(f.get('year'));
  return {
    id: String(f.get('vid') ?? '') || undefined, nickname: String(f.get('nickname') ?? '').trim() || 'My vehicle',
    make: String(f.get('make') ?? '').trim(), model: String(f.get('model') ?? '').trim(), year: year >= 1980 && year <= 2100 ? year : undefined,
    widthIn: Number(f.get('widthIn')) as Vehicle['widthIn'], tireIn: Number(f.get('tireIn')), liftIn: Number(f.get('liftIn')),
    lockers: f.get('lockers') as Vehicle['lockers'], winch: f.has('winch'), skids: f.has('skids'), sliders: f.has('sliders'),
    color: (() => { const c = String(f.get('color') ?? ''); const v = c === 'custom' ? String(f.get('customColor') ?? '') : c; return /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : undefined; })(),
  };
}
function updateRigPreview() {
  const form = document.getElementById('vehicleform') as HTMLFormElement | null, out = document.getElementById('rigpreview');
  if (!form || !out) return;
  const sc = rigScore(vehicleFromForm(new FormData(form)));
  out.innerHTML = `Build score <b>${sc}/10 · ${rigClass(sc)}</b>. Tires and lift count most, then lockers, then armor.`;
}
function afterGarageChange() { applyRatingStates(); applyRigMarks(); refreshPopup(); if (!state.detail) renderPane(); }

// ---------------------------------------------------------------- ride groups: riders on the map
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} d ago`;
};
const STALE_MIN = 10;
const initials = (name: string) => name.replace(/\(.*?\)/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';

function ridersGeo(): FeatureCollection {
  const me = community.session?.user.id;
  return { type: 'FeatureCollection', features: community.members.filter(m => m.pos && m.sharing && m.riderId !== me).map(m => {
    const stale = Date.now() - Date.parse(m.pos!.at) > STALE_MIN * 60000;
    const moving = !stale && m.pos!.heading != null && Number.isFinite(m.pos!.heading) && (m.pos!.speed ?? 0) > 0.5;
    return { type: 'Feature', properties: { id: m.riderId, initials: initials(m.name), label: stale ? `${m.name} · ${ago(m.pos!.at)}` : m.name, stale, ...(moving ? { heading: m.pos!.heading } : {}) },
      geometry: { type: 'Point', coordinates: [m.pos!.lon, m.pos!.lat] } };
  }) };
}
function drawRiders() { (map.getSource('riders') as GeoJSONSource | undefined)?.setData(ridersGeo()); refreshPanel(); drawHeading(); drawGroupLine(); drawStatus(); }

// ---------------------------------------------------------------- group line: who's ahead, who's falling behind
// A slim line above the chat bar: the leader on the right, everyone placed by how far along the trail they are.
let crumbs: Breadcrumbs | null = null, crumbsGroup = '', behindWatch = new BehindWatch(), lineAt = 0;
const lineEl = Object.assign(document.createElement('div'), { id: 'groupline', hidden: true });
// Strips stacked above the chat bar: the elevation strip, then the group line.
const stripsEl = Object.assign(document.createElement('div'), { id: 'mapstrips' });
const elevEl = Object.assign(document.createElement('div'), { id: 'elevline', hidden: true });
/** The week's weather, the third strip in the Full look. */
const wxStrip = Object.assign(document.createElement('button'), { id: 'wxstrip', hidden: true });
wxStrip.dataset.wx = ''; wxStrip.setAttribute('aria-label', 'Weather this week'); 
for (const el of [elevEl, lineEl, wxStrip]) el.classList.add('strip');
stripsEl.append(elevEl, lineEl, wxStrip);
let elevCache: { id: string; n: number; pr: Profile | null } | null = null, elevAt: number | null = null, elevDrag = false, elevDrawnAt = 0, elevTimer = 0;

$('#mapwrap').append(stripsEl);
let behindSpokenAt = 0;
/** "Maria", "You and Maria", "Maria, Dean and Kim". */
function behindNames(names: string[]): string {
  const n = [...names].sort((a, b) => (b === 'You' ? 1 : 0) - (a === 'You' ? 1 : 0));
  return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
function drawGroupLine() {
  const g = community.signedIn ? community.group : null;
  if (!g || !state.groupLine) { lineEl.hidden = true; return; }
  if (crumbsGroup !== g.id) { crumbs = new Breadcrumbs(`traillink.crumbs.${g.id}`); crumbsGroup = g.id; behindWatch = new BehindWatch(); lineAt = 0; }
  if (!lineEl.hidden && Date.now() - lineAt < 2000) return; // my own position arrives every second: every 2 s is plenty
  lineAt = Date.now();
  const now: Record<string, Seen> = {};
  for (const m of community.members) {
    if (m.riderId === community.uid || !m.pos || !m.sharing || Date.now() - Date.parse(m.pos.at) > 10 * 60e3) continue;
    const at: Seen = { lat: m.pos.lat, lon: m.pos.lon, t: Date.parse(m.pos.at) }; if (crumbs!.add(m.riderId, at)) now[m.riderId] = at;
  }
  if (state.pos && community.uid) { const at: Seen = { lat: state.pos.lat, lon: state.pos.lon, t: state.pos.t }; if (crumbs!.add(community.uid, at)) now[community.uid] = at; }
  crumbs!.save();
  const sorted = crumbs!.places(now);
  if (!sorted) { lineEl.hidden = true; return; }
  // Spaced by the real gaps along the trail, last rider at 0.
  let sum = 0; const x0 = sorted.map(p => (sum += p.gap)), span = Math.max(sum, 50);
  const name = (id: string) => id === community.uid ? 'You' : (community.members.find(m => m.riderId === id)?.name ?? 'Rider').replace(/\s*\(test\)/, '');
  // The biggest gap between neighbours: over half a mile for 30 s, that rider (and everyone behind) is "falling behind".
  const { behind, gap, below, ahead, settled } = behindWatch.check(sorted, Date.now());
  const quiet = (p: { t: number }) => Date.now() - p.t > 150e3; // no word for 2.5 min (parked riders report every minute)
  // Remember the biggest gap of this group ride for its recap.
  if (below.length && settled) { const key = `traillink.maxgap.${g.id}`, prev = store.get<{ m: number } | null>(key, null);
    if (!prev || gap > prev.m) store.set(key, { m: gap, behind: behindNames(below.map(p => name(p.riderId))), at: Date.now() }); }
  const dots = sorted.map((p, i) => {
    const x = (x0[i] / span) * 100, me = p.riderId === community.uid, late = behind.includes(p);
    return `<span class="gl-dot${me ? ' me' : ''}${late ? ' late' : ''}${quiet(p) ? ' quiet' : ''}" style="left:${x.toFixed(1)}%" title="${esc(name(p.riderId))}">${me ? '' : esc(initials(name(p.riderId)))}</span>`;
  }).join('');
  const why = behind.length === 1 ? statusOf(behind[0].riderId) : undefined; // a stop explains the gap
  // Without signal, the gap is from when that rider (or the one ahead) was last heard: say how long ago, and don't speak it.
  const old = Math.min(ahead?.t ?? Infinity, ...behind.map(p => p.t)), seen = behind.length && quiet({ t: old }) ? `, ${ago(new Date(old).toISOString())}` : '';
  lineEl.innerHTML = `<div class="gl-track">${dots}</div><div class="gl-text">${behind.length ? `<b class="late">${esc(behindNames(behind.map(p => name(p.riderId))))} ${(gap / 1609.344).toFixed(1)} mi behind${why ? ` · ${why.text}` : ''}${seen}</b>` : `Group spread ${fmtDistShort(sum)}`}${behind.length ? '' : `<span>Leader: ${esc(name(sorted[sorted.length - 1].riderId))}</span>`}</div>`;
  lineEl.hidden = false; lineEl.classList.toggle('behind', behind.length > 0);
  if (behind.length && !seen && Date.now() - behindSpokenAt > 10 * 60e3) {
    behindSpokenAt = Date.now();
    speak(`${behindNames(behind.map(p => name(p.riderId)))} ${behind.length > 1 || behind[0].riderId === community.uid ? 'are' : 'is'} ${(gap / 1609.344).toFixed(1)} miles behind the group${why ? `: ${why.text}` : ''}.`);
  }
}
function fmtDistShort(m: number) { const mi = m / 1609.344; return mi < 0.1 ? `${Math.round(m * 3.28084 / 10) * 10} ft` : `${mi.toFixed(1)} mi`; }
lineEl.addEventListener('click', () => { goPage('group'); });

let lastShare = 0, lastSharedAt: { lat: number; lon: number } | null = null;
/** While sharing: send my position every 15 s when moving, at least once a minute when parked. */
function maybeSharePosition() {
  const p = state.pos;
  if (!p || !community.sharing || !navigator.onLine) return;
  const since = Date.now() - lastShare, moved = lastSharedAt ? distanceM(lastSharedAt, p) : Infinity;
  if (since < 15000 || (moved < 20 && since < 60000)) return;
  lastShare = Date.now(); lastSharedAt = { lat: p.lat, lon: p.lon };
  void community.postPosition({ lat: p.lat, lon: p.lon, acc: p.acc, speed: p.speed, heading: p.heading });
}
setInterval(maybeSharePosition, 30000);

/** Where a rider is, in one line. */
function riderWhere(m: GroupMember): string {
  const me = m.riderId === community.session?.user.id;
  return m.watching ? 'Following from home' : me ? (m.sharing ? 'Sharing your location' : 'Not sharing')
    : !m.sharing ? 'Not sharing location'
    : !m.pos ? 'Sharing, waiting for a position'
    : `${state.pos ? `${(distanceM(state.pos, m.pos) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(state.pos, m.pos))} · ` : ''}seen ${ago(m.pos.at)}`;
}
/** A rider in the group: tapped on the map or in the list. */
function riderCard(id: string) {
  const m = community.members.find(x => x.riderId === id); if (!m) return;
  const st = statusOf(id), at = m.sharing && m.pos ? m.pos : m.back?.late ? lastPlace(m) : null;
  sheet(`<h3>${shortName(m.name)}</h3>${st ? `<div class="rstat ${st.kind}">${inl(ICONS[st.kind], 15)} ${st.text} · ${ago(st.msg.sentAt)}</div>` : ''}${backLine(m)}<p class="quiet">${riderWhere(m)}</p>
    ${at ? `<div class="btns"><button data-act2="ridershow" data-id="${id}">${inl(ICONS.target)} Show on map</button><button data-act2="ridernav" data-id="${id}">${inl(ICONS.exit)} Navigate here</button></div>` : ''}
    ${callBtns(m)}
    <div class="btns"><button data-openchat>${inl(ICONS.chat)} Group chat</button></div>`);
}
function memberRow(m: GroupMember): string {
  const me = m.riderId === community.session?.user.id, where = riderWhere(m);
  const st = statusOf(m.riderId);
  const stale = m.pos && Date.now() - Date.parse(m.pos.at) > STALE_MIN * 60000;
  return `<div class="row member"><span class="avatar${m.sharing && m.pos && !stale ? ' live' : ''}">${esc(initials(m.name))}</span>
    ${me ? '<div class="grow">' : `<button class="pinmain grow" data-ridercard="${m.riderId}">`}<b>${me ? 'You' : esc(m.name)}</b>${st ? `<div class="rstat ${st.kind}">${inl(ICONS[st.kind], 15)} ${st.text} · ${ago(st.msg.sentAt)}</div>` : ''}${backLine(m)}<div class="quiet">${where}</div>${me ? '</div>' : '</button>'}
    ${st?.kind === 'broke' || m.back?.late ? callIcon(m.riderId) : ''}${!me && !m.sharing && m.back?.late && m.back.spot ? `<button class="ibtn" data-bbgo="${m.riderId}" aria-label="Show where ${esc(m.name)} was last">${ICONS.target}</button>` : ''}${!me && m.sharing && m.pos ? `<button class="ibtn" data-rider="${m.riderId}" aria-label="Show ${esc(m.name)} on map">${ICONS.target}</button>` : ''}</div>`;
}

const pretendButton = () => import.meta.env.DEV ? '<div class="btns"><button data-pretend>Use the pretend group (test version only)</button></div>' : '';
function groupHtml(): string {
  if (!community.signedIn) return `<h2>Ride group</h2><p class="quiet">Sign in (Me › Account) to ride with a group.</p>${pretendButton()}`;
  const g = community.group, err = state.groupError ? `<p class="quiet" style="color:var(--red)">${esc(plain(state.groupError))}</p>` : '';
  if (!g) return `<h2>Ride group</h2>
    <p class="quiet">Start a group for a ride and share its code, or join one. You choose when the group can see your location.</p>
    <form id="groupstart" class="form"><label>Start a group<input name="name" required maxlength="40" placeholder="e.g. Saturday at Taylor Park"></label>
      <div class="btns"><button class="primary" ${state.groupBusy ? 'disabled' : ''}>Start group</button></div></form>
    <div class="btns"><button data-act="groupscan">${inl(ICONS.qr)} Scan a group's QR code</button></div>
    <form id="groupjoin" class="form"><label>Or type the code<input name="code" required maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="6-letter code" style="text-transform:uppercase;letter-spacing:3px"></label>
      <label class="tg small"><span>I'm not riding, just following from home</span><input type="checkbox" name="follow"></label>
      <div class="btns"><button ${state.groupBusy ? 'disabled' : ''}>Join group</button></div></form>${err}${pretendButton()}${rideLogHtml()}`;
  const me = community.session?.user.id;
  const members = [...community.members].sort((a, b) => (a.riderId === me ? -1 : b.riderId === me ? 1 : a.name.localeCompare(b.name)));
  const home = members.filter(m => m.watching), riding = members.filter(m => !m.watching), watching = community.watching;
  // Who needs looking at first, then the nearest; you last.
  const trouble = (m: GroupMember) => (m.back?.late ? 2 : 0) + (statusOf(m.riderId)?.kind === 'broke' ? 1 : 0), far = (m: GroupMember) => state.pos && m.pos && m.sharing ? distanceM(state.pos, m.pos) : 1e9;
  riding.sort((a, b) => (a.riderId === me ? 1 : 0) - (b.riderId === me ? 1 : 0) || trouble(b) - trouble(a) || far(a) - far(b) || a.name.localeCompare(b.name));
  const mine = statusOf(community.uid);
  return `<h2>${esc(g.name)}</h2>
    ${watching ? followHtml() : `<label class="tg"><span><b>Share my location</b><br><span class="quiet">${community.sharing ? 'The group can see where you are.' : 'Off: the group can\'t see you.'}</span></span>
      <input type="checkbox" data-set="sharing" ${community.sharing ? 'checked' : ''} ${state.groupBusy ? 'disabled' : ''}></label>`}
    ${err}${watching ? '' : alertNudge()}${mine ? statusPicker() : ''}
    <h2>Riders (${riding.length})</h2>${navigator.onLine ? '' : '<p class="quiet">No signal: these are the last known spots.</p>'}
    ${riding.map(memberRow).join('') || (home.length ? '<p class="quiet">Nobody is riding yet.</p>' : '<p class="quiet">Loading…</p>')}
    ${home.length ? `<h2>Following from home (${home.length})</h2>${home.map(memberRow).join('')}` : ''}
    <h2>With the group</h2>
    ${actRow(ICONS.chat, 'Group chat', '', 'data-openchat')}
    ${watching || mine ? '' : actRow(ICONS.fuel, 'Stopped? Tell the group', 'Fuel, lunch, scenic or broke down', 'data-stopped')}
    ${actRow(ICONS.qr, 'Invite someone', `Code ${esc(g.code)}`, 'data-act="groupqr"')}
    ${navRow(ICONS.info, 'More', watching ? 'Ride recap, leave the group' : 'Ride recap, follow from home, leave', 'gmore')}`;
}
/** Group › More: what you need once in a while. */
function groupMoreHtml(): string {
  const g = community.signedIn ? community.group : null;
  if (!g) return rideLogHtml() || '<p class="quiet">You\'re not in a group.</p>';
  return `<h2>${esc(g.name)}</h2>
    ${actRow(ICONS.chart, 'Ride recap', 'Miles, stops and messages from this ride', `data-grouprecap="${g.id}"`)}
    <label class="tg"><span><b>I'm not riding, just following from home</b><br><span class="quiet">You see the riders and the chat. You're not on the map.</span></span><input type="checkbox" data-set="watching" ${community.watching ? 'checked' : ''} ${state.groupBusy ? 'disabled' : ''}></label>
    ${navRow(ICONS.phone, 'Let the group call me', community.myPhone?.shared ? `On: ${showPhone(community.myPhone.phone)}` : community.myPhone ? 'Off: only you see your number' : 'Add your phone number', 'account')}
    ${rideLogHtml()}
    <details class="about"><summary>${inl(ICONS.info, 16)} No signal?</summary><p class="quiet">Positions update when a phone has cell signal. Out of range, the map shows each rider's last known spot and how long ago it was. Agree on a regroup point (Mark button) before you split up.</p></details>
    ${testRidersHtml()}
    <div class="btns"><button class="danger" data-act="groupleave">Leave group</button></div>`;
}

// ---------------------------------------------------------------- group messages (kept as a ride log)
const chat = new GroupChat(community);
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const isSos = (m: ChatMessage) => m.kind === 'help' && /SOS/.test(m.body ?? '');
const isUrgent = (m: ChatMessage) => m.kind === 'help' || (m.kind === 'quick' && m.body === 'Need help') || (m.kind === 'text' && m.body.startsWith('Weather alert:'));
const snippet = (m: ChatMessage) => (m.kind === 'location' ? 'Location' : m.kind === 'voice' ? 'Voice message' : m.body.length > 50 ? `${m.body.slice(0, 47)}…` : m.body);
/** My newest sent message carries the "Seen by" line. */
let lastMineId: string | null = null;
const riderName = (id: string) => (community.members.find(x => x.riderId === id)?.name ?? 'Rider').replace(/\s*\(test\)/, '');
function msgHtml(m: ChatMessage): string {
  const mine = m.riderId === community.uid;
  const seenNames = mine && m.id === lastMineId && !m.pending ? chat.seenBy(m).map(riderName) : null;
  const seen = seenNames ? `<div class="msgseen">${seenNames.length ? `Seen by ${esc(seenNames.join(', '))}` : 'Delivered'}</div>` : '';
  const orig = m.replyTo ? chat.thread(m.groupId).find(x => x.id === m.replyTo) : undefined;
  const quote = m.replyTo ? `<button class="msgquote" data-jump="${m.replyTo}">${inl(ICONS.reply, 13)} ${orig ? `${orig.riderId === community.uid ? 'You' : esc(orig.by)}: ${esc(snippet(orig))}` : 'an earlier message'}</button>` : '';
  const when = m.pending ? 'waiting for signal' : timeOf(m.createdAt ?? m.sentAt);
  if (m.kind === 'spotclear') { const o = chat.thread(m.groupId).find(x => x.id === m.replyTo); return `<div class="msgsys gray" data-msg="${m.id}">${mine ? 'You' : esc(m.by)} took “${esc(o?.body ?? 'a spot')}” off the map · ${when}</div>`; }
  if (m.kind === 'helpclear') return `<div class="msgsys" data-msg="${m.id}">${inl(ICONS.check, 14)} ${mine ? 'You are' : `${esc(m.by)} is`} OK now · ${when}</div>`;
  const body = m.kind === 'help'
    ? `<span class="msgtext urgent${isSos(m) ? ' sos' : ''}">${isSos(m) ? 'EMERGENCY · SOS' : 'Need help'}</span>${m.lat != null ? `<button class="msgloc" data-chatgo="${m.id}">${inl(ICONS.pin, 16)} ${state.pos ? `${(distanceM(state.pos, { lat: m.lat, lon: m.lon! }) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(state.pos, { lat: m.lat, lon: m.lon! }))}` : 'Where'}</button>` : ''}`
    : m.kind === 'location'
    ? `<button class="msgloc" data-chatgo="${m.id}">${inl(ICONS.pin, 16)} ${m.body ? esc(m.body) : mine ? 'My location' : 'Location'}${state.pos && m.lat != null ? ` · ${(distanceM(state.pos, { lat: m.lat, lon: m.lon! }) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(state.pos, { lat: m.lat, lon: m.lon! }))}` : ''}</button>`
    : m.kind === 'voice'
    ? `<button class="msgvoice${playingNow() === m.id ? ' playing' : ''}" data-voice="${m.id}" aria-label="Play voice message">${playingNow() === m.id ? ICONS.pause : ICONS.play}<i class="vwave" aria-hidden="true"></i><span>${esc(m.body.replace('Voice message · ', ''))}</span></button>`
    : `<span class="msgtext${m.kind === 'quick' ? ' quick' : ''}${isUrgent(m) ? ' urgent' : ''}">${statusKind(m) ? `${inl(ICONS[statusKind(m)!], 15)} ` : ''}${esc(m.body)}</span>${m.lat != null ? `<button class="msgloc" data-chatgo="${m.id}">${inl(ICONS.pin, 16)} ${state.pos ? `${(distanceM(state.pos, { lat: m.lat, lon: m.lon! }) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(state.pos, { lat: m.lat, lon: m.lon! }))}` : 'Where'}</button>` : ''}`;
  return `<div class="msg${mine ? ' mine' : ''}${m.pending ? ' pending' : ''}${replyTo === m.id ? ' replying' : ''}" data-msg="${m.id}"><div class="msgmeta">${mine ? 'You' : esc(m.by)} · ${when}</div>${quote}${body}${seen}</div>`;
}
function chatHtml(groupId: string, readonly: boolean): string {
  const msgs = chat.thread(groupId);
  return `<div class="chatwrap"><div class="chat" data-chat="${groupId}">${msgs.length ? msgs.map(msgHtml).join('') : '<p class="quiet chatempty">No messages yet. Tap a quick message or type one below.</p>'}</div>
    ${readonly ? '' : `<div class="quickrow">${QUICK.map(q => `<button class="qchip${q === 'Need help' ? ' urgent' : ''}" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <form id="chatform" class="chatform"><input name="msg" maxlength="500" autocomplete="off" enterkeyhint="send" placeholder="Message the group">
      <button type="button" class="ibtn" data-chatloc aria-label="Send my location" title="Send my location">${ICONS.pin}</button>
      <button class="ibtn sendbtn" aria-label="Send">${ICONS.send}</button></form>
    `}</div>`;
}
function rideLogHtml(): string {
  const past = chat.log.filter(l => l.id !== community.group?.id);
  if (!past.length) return '';
  return `<details class="about"><summary>${inl(ICONS.info, 16)} Past groups (${past.length})</summary>
    ${past.map(l => `<div class="row"><button class="pinmain" data-grouprecap="${l.id}"><b>${esc(l.name)}</b><span class="quiet">${new Date(l.joinedAt).toLocaleDateString()}</span></button></div>`).join('')}</details>`;
}
/** After the chat is drawn: scroll to the newest message and count it as read. */
function afterChat() {
  for (const el of document.querySelectorAll<HTMLElement>('.chat')) {
    el.scrollTop = el.scrollHeight;
    if (el.offsetParent) chat.markRead(el.dataset.chat!);
  }
}
/** Unread messages are shown only on the chat bar on the map (owner: the Riders button and Group tab don't open the chat). */
function updateUnread() {
  document.querySelector('#tabs button[data-tab="group"]')?.removeAttribute('data-unread');
}
// ---- Chat on the map: a slim pill between SOS and Report shows the latest message; tap it for a short drawer
// over the bottom of the map (the map stays visible and usable above it). New messages also pop up as a speech
// bubble over the sender's dot on the map for a few seconds.
const chatPill = Object.assign(document.createElement('button'), { id: 'chatpill', hidden: true });
chatPill.setAttribute('aria-label', 'Group chat');
const drawer = Object.assign(document.createElement('section'), { id: 'chatdrawer', hidden: true });
drawer.setAttribute('aria-label', 'Group chat');
drawer.innerHTML = `<div class="cdhead"><b id="cdtitle"></b><span class="grow"></span>
    <button class="ibtn" id="cdspeak" aria-label="Read messages aloud" title="Read messages aloud">${ICONS.speaker}</button>
    <button class="ibtn" id="cdbell" aria-label="Notifications for new messages" title="Notifications">${ICONS.bell}</button>
    <button class="ibtn" id="cdclose" aria-label="Close chat">${ICONS.chevDown}</button></div>
  <div class="chat" id="cdlist"></div>
  <div class="quickrow smart" id="cdsmart" hidden></div>
  <div class="quickrow">${QUICK.map(q => `<button class="qchip${q === 'Need help' ? ' urgent' : ''}" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <div class="quickrow" id="cdstatus"></div>
  <div class="bigbtns">${['Stopping', 'Wait for me', 'Go ahead', 'All good'].map(q => `<button data-quick="${q}">${q}</button>`).join('')}<button class="urgent" data-quick="Need help">Need help</button>
    ${canRecord() ? `<button class="ptt big" data-ptt>${ICONS.mic}<span>Hold to talk</span></button>` : ''}
    <button class="fullchat" id="cdfull">Full chat</button></div>
  <div id="cdreply" hidden></div>
  <form id="chatform" class="chatform"><input name="msg" maxlength="500" autocomplete="off" enterkeyhint="send" placeholder="Message the group">
    <button type="button" class="ibtn" data-chatloc aria-label="Send my location" title="Send my location">${ICONS.pin}</button>
    ${canRecord() ? `<button type="button" class="ibtn ptt" data-ptt aria-label="Hold to talk" title="Hold to talk">${ICONS.mic}</button>` : ''}
    <button class="ibtn sendbtn" aria-label="Send">${ICONS.send}</button></form>
  <div id="pttbar" hidden></div>`;
$('#mapwrap').append(chatPill, drawer);
// SOS and Report sit right above the chat, however tall it is.
new ResizeObserver(() => { if (drawer.offsetHeight) $('#mapwrap').style.setProperty('--cd-h', `${drawer.offsetHeight}px`); }).observe(drawer);
/** The message being answered (tap a message in the chat to reply to it). */
let replyTo: string | null = null;
function setReply(id: string | null) {
  const g = community.group, m = id && g ? chat.thread(g.id).find(x => x.id === id) : undefined;
  replyTo = m ? m.id : null;
  const bar = $('#cdreply'), input = drawer.querySelector<HTMLInputElement>('input[name=msg]')!;
  bar.hidden = !m;
  if (m) {
    const who = m.riderId === community.uid ? 'yourself' : esc(m.by);
    bar.innerHTML = `${inl(ICONS.reply, 16)}<span>Replying to <b>${who}</b>: ${esc(snippet(m))}</span><button class="ibtn" data-cancelreply aria-label="Cancel reply">${ICONS.x}</button>`;
    input.placeholder = `Reply to ${m.riderId === community.uid ? 'your message' : m.by}`;
    input.focus();
  } else input.placeholder = 'Message the group';
  for (const el of drawer.querySelectorAll('.msg.replying')) el.classList.remove('replying');
  if (m) drawer.querySelector(`.msg[data-msg="${m.id}"]`)?.classList.add('replying');
}
drawer.addEventListener('click', e => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-cancelreply]')) { setReply(null); return; }
  const jump = t.closest<HTMLElement>('[data-jump]');
  if (jump) { const el = drawer.querySelector<HTMLElement>(`.msg[data-msg="${jump.dataset.jump}"]`); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } return; }
  if (t.closest('button, a, input')) return;
  const msg = t.closest<HTMLElement>('.msg[data-msg]');
  if (msg && !msg.classList.contains('pending')) setReply(replyTo === msg.dataset.msg ? null : msg.dataset.msg!);
});
let chatOpen = false;
const chatViewOpen = () => chatOpen;
function renderMapChat() {
  const g = community.signedIn ? community.group : null;
  if (!g) { chatPill.hidden = true; if (chatOpen) setChatOpen(false); return; }
  const msgs = chat.thread(g.id), n = chat.unread(g.id);
  // With unread messages, the pill shows the newest one from someone else.
  const last = (n ? [...msgs].reverse().find(m => m.riderId !== community.uid) : undefined) ?? msgs[msgs.length - 1];
  chatPill.hidden = chatOpen;
  chatPill.classList.toggle('unread', n > 0);
  chatPill.innerHTML = `${ICONS.chat}<span class="cptext">${last ? `<b>${last.riderId === community.uid ? 'You' : esc(last.by)}:</b> ${last.kind === 'location' ? 'shared a location' : last.kind === 'voice' ? 'voice message' : last.kind === 'help' ? (isSos(last) ? 'EMERGENCY (SOS)' : 'needs help') : last.kind === 'helpclear' ? 'is OK now' : last.kind === 'spotclear' ? 'removed a spot' : esc(last.body)}` : 'Group chat'}</span>${n ? `<i class="cpcount">${n > 9 ? '9+' : n}</i>` : ''}`;
  if (!chatOpen) return;
  $('#cdtitle').textContent = g.name;
  $('#cdbell').classList.toggle('on', chat.pushOn && !!community.mySelf?.chatAlerts); $('#cdbell').hidden = !chat.pushSupported;
  $('#cdspeak').classList.toggle('on', readAloud);
  { const h = statusChips(), el = $('#cdstatus'); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } }
  drawer.classList.toggle('ridemode', rideMode && !fullChat);
  const sm = smartReplies(msgs), smEl = $('#cdsmart');
  smEl.hidden = !sm.replies.length;
  smEl.innerHTML = sm.replies.map(r => r === '📍' ? `<button class="qchip smart" data-chatloc data-smartto="${sm.to}">${inl(ICONS.pin, 14)} My location</button>` : `<button class="qchip smart" data-quick="${esc(r)}" data-smartto="${sm.to}">${esc(r)}</button>`).join('');
  lastMineId = [...msgs].reverse().find(m => m.riderId === community.uid && !m.pending && m.kind !== 'helpclear')?.id ?? null;
  const list = $('#cdlist'), atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  list.innerHTML = msgs.length ? msgs.map(msgHtml).join('') : '<p class="quiet chatempty">No messages yet. Tap a quick message or type one. Tap any message to reply to it.</p>';
  if (atBottom || list.dataset.fresh !== '1') { list.scrollTop = list.scrollHeight; list.dataset.fresh = '1'; }
  if (replyTo) list.querySelector(`.msg[data-msg="${replyTo}"]`)?.classList.add('replying');
  if (!drawer.classList.contains('ridemode')) chat.markRead(g.id); // the big riding buttons don't show the messages: still unread
}
function setChatOpen(open: boolean) {
  chatOpen = open && !!community.group;
  drawer.hidden = !chatOpen; $('#mapwrap').classList.toggle('chatopen', chatOpen);
  $('#cdlist').dataset.fresh = '';
  renderMapChat(); updateUnread();
  if (chatOpen) { void chat.refresh(); }
}
function freshPill() { chatPill.classList.remove('fresh'); void chatPill.offsetWidth; chatPill.classList.add('fresh'); }
// With unread messages, open the messages themselves, also while riding (otherwise riding opens the big buttons).
chatPill.addEventListener('click', () => { if (chat.unread(community.group?.id)) fullChat = true; setChatOpen(true); });
$('#cdclose').addEventListener('click', () => { setReply(null); fullChat = false; setChatOpen(false); });
$('#cdfull').addEventListener('click', () => { fullChat = true; renderMapChat(); });
$('#cdspeak').addEventListener('click', () => {
  readAloud = !readAloud; store.set('readAloud', readAloud); renderMapChat();
  if (readAloud) speak('Reading messages aloud.'); else { speechSynthesis?.cancel(); toast('Messages won\'t be read aloud.'); }
});
$('#cdbell').addEventListener('click', () => {
  // The chat's bell is about chat messages only: safety alerts stay on.
  const want = !(chat.pushOn && community.mySelf?.chatAlerts);
  (chat.pushOn ? Promise.resolve() : chat.enablePush()).then(() => community.setChatAlerts(want)).then(() => toast(want ? 'You\'ll be notified of chat messages.' : 'Chat notifications off. Safety alerts still come.'))
    .catch((err: Error) => toast(err.message)).finally(renderMapChat);
});
drawer.addEventListener('submit', e => { e.preventDefault(); chatSubmit(e.target as HTMLFormElement); });
// ---- "Need help" alert: a red banner on every rider's map and a flashing SOS marker where they are, plus a red mark
// on the compass bar, until the rider who asked sends "I'm OK".
function sendHelp() {
  if (chat.activeHelps(community.group?.id).some(h => h.riderId === community.uid)) { toast('Your help alert is already showing for the group.'); return; }
  chat.send('help', 'Need help', state.pos ?? undefined);
  toast(state.pos ? 'Help alert sent with your location.' : 'Help alert sent. Waiting for GPS to share where you are.');
}
/** Where a rider who asked for help is now: their live shared position if newer, else where they asked from. */
function helpSpot(h: ChatMessage): { lat: number; lon: number } | null {
  const live = community.members.find(m => m.riderId === h.riderId)?.pos;
  if (live && Date.parse(live.at) > Date.parse(h.createdAt ?? h.sentAt)) return live;
  if (h.riderId === community.uid && state.pos) return state.pos;
  return h.lat != null ? { lat: h.lat, lon: h.lon! } : live ?? null;
}
const helpBanner = Object.assign(document.createElement('div'), { id: 'helpbanner', hidden: true });
helpBanner.setAttribute('role', 'alert');
$('#mapwrap').append(helpBanner);
// Things stacked under the banner go by its real height (it changes with the text and when the phone turns).
new ResizeObserver(() => { if (helpBanner.offsetHeight) $('#mapwrap').style.setProperty('--hb-h', `${helpBanner.offsetHeight}px`); }).observe(helpBanner);
const helpMarkers = new Map<string, maplibregl.Marker>();
function drawHelp() {
  const helps = community.signedIn ? chat.activeHelps(community.group?.id) : [];
  const bb = helps.length ? null : backBanner();
  const wa = helps.length || bb ? null : bannerAlert();
  $('#mapwrap').classList.toggle('helpon', helps.length > 0 || !!bb || !!wa);
  helpBanner.classList.toggle('bb', !!bb);
  helpBanner.classList.toggle('wx', !!wa);
  helpBanner.classList.remove('warn', 'watch', 'advisory');
  if (wa) {
    helpBanner.hidden = false; helpBanner.classList.remove('mine'); helpBanner.classList.add(alertLevel(wa));
    helpBanner.innerHTML = `<span class="hbbeacon wxb" aria-hidden="true">${ICONS.warn}</span><span class="hbtext"><b>${esc(wa.event)}</b><small>${wa.ends ? `until ${timeOf(new Date(wa.ends).toISOString())}` : 'in effect'} · tap for details</small></span>
      <button class="hbgo" data-wxclose="${esc(wa.id)}" aria-label="Hide this alert">${ICONS.x}</button>`;
  }
  // My alert was cleared (I'm OK, maybe on another phone): my SOS pins stop strobing.
  if (sosStrobing && !myHelpActive()) sosOkAll();
  sosStrobing = myHelpActive();
  if (!wa) helpBanner.hidden = !helps.length && !bb;
  if (bb) { helpBanner.classList.toggle('mine', bb.mine); if (helpBanner.dataset.bb !== bb.html || !helpBanner.querySelector('.bbt')) { helpBanner.dataset.bb = bb.html; helpBanner.innerHTML = bb.html; } }
  if (helps.length) {
    const h = helps[0], mine = h.riderId === community.uid, at = helpSpot(h);
    const where = !mine && at && state.pos ? ` · ${(distanceM(state.pos, at) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(state.pos, at))}` : '';
    const detail = `${where ? where.slice(3) + ' · ' : ''}${ago(h.createdAt ?? h.sentAt)}${helps.length > 1 ? ` · +${helps.length - 1} more` : ''}`;
    helpBanner.classList.toggle('mine', mine);
    helpBanner.innerHTML = `<span class="hbbeacon" aria-hidden="true"><i></i><em>SOS</em></span><span class="hbtext"><b>${mine ? (isSos(h) ? 'You pressed SOS' : 'You asked for help') : `${esc(h.by.replace(/\s*\(test\)/, ''))} ${isSos(h) ? 'pressed SOS' : 'needs help'}`}</b><small>${mine ? `Your group can see where you are · ${detail}` : detail}</small></span>
      ${mine ? `<button class="hbok" data-helpok="${h.id}">${inl(ICONS.check, 16)} I'm OK</button>` : `${callIcon(h.riderId)}${at ? `<button class="hbgo" data-helpgo="${h.id}">${inl(ICONS.target, 16)} Show</button>` : ''}`}`;
  }
  // Flashing SOS markers.
  const live = new Set(helps.map(h => h.id));
  for (const [id, mk] of helpMarkers) if (!live.has(id)) { mk.remove(); helpMarkers.delete(id); }
  for (const h of helps) {
    const at = helpSpot(h); if (!at || h.riderId === community.uid) continue;
    let mk = helpMarkers.get(h.id);
    if (!mk) {
      const el = document.createElement('button'); el.className = 'helpmark';
      el.innerHTML = `<i class="flash" aria-hidden="true"></i><span>${esc(initials(h.by))}</span><b>SOS · ${esc(h.by.replace(/\s*\(.*?\)/g, ''))}</b>`;
      el.setAttribute('aria-label', `${h.by} needs help`);
      el.addEventListener('click', ev => { ev.stopPropagation(); setChatOpen(true); });
      mk = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([at.lon, at.lat]).addTo(map); helpMarkers.set(h.id, mk);
    } else mk.setLngLat([at.lon, at.lat]);
  }
}
helpBanner.addEventListener('click', e => {
  const t = e.target as HTMLElement;
  if (t.closest('a') || helpBanner.classList.contains('bb')) return; // Call, and the overdue buttons, work by themselves
  if (helpBanner.classList.contains('wx')) {
    const x = t.closest<HTMLElement>('[data-wxclose]');
    if (x) { wxHidden.add(x.dataset.wxclose!); store.set('wxHidden', [...wxHidden].slice(-30)); drawHelp(); return; }
    wxSheet(); return;
  }
  const ok = t.closest<HTMLElement>('[data-helpok]');
  if (ok) { try { chat.send('helpclear', "I'm OK", undefined, ok.dataset.helpok); toast('Help alert cleared for everyone.'); } catch (err) { toast((err as Error).message); } sosOkAll(); return; }
  const id = t.closest<HTMLElement>('[data-helpgo]')?.dataset.helpgo ?? chat.activeHelps(community.group?.id)[0]?.id;
  const h = id ? chat.activeHelps(community.group?.id).find(x => x.id === id) : undefined, at = h && helpSpot(h);
  if (at) { state.follow = false; $('#btn-center').classList.remove('active'); map.flyTo({ center: [at.lon, at.lat], zoom: Math.max(map.getZoom(), 15) }); }
});

// ---- Read messages aloud (phone speaker or a Bluetooth helmet headset). iPhone only allows speech after a tap,
// so the first tap anywhere in the app quietly unlocks it.
let readAloud = store.get('readAloud', true);
let speechReady = false;
document.addEventListener('pointerdown', () => {
  if (speechReady || !('speechSynthesis' in window)) return;
  speechReady = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u);
}, { capture: true });
function speak(text: string, urgent = false) {
  if (!('speechSynthesis' in window) || !text) return;
  if (urgent) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.lang = 'en-US';
  speechSynthesis.speak(u);
}
function speakMessage(m: ChatMessage) {
  if (!readAloud || document.visibilityState !== 'visible') return;
  const who = m.by.replace(/\s*\(test\)/, '');
  const at = m.lat != null && state.pos ? `, ${(distanceM(state.pos, { lat: m.lat, lon: m.lon! }) / 1609.344).toFixed(1)} miles ${({ N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' } as Record<string, string>)[compass(bearingDeg(state.pos, { lat: m.lat, lon: m.lon! }))] ?? ''}` : '';
  if (m.kind === 'help') speak(isSos(m) ? `Emergency. ${who} pressed S O S${at}.` : `Alert. ${who} needs help${at}.`, true);
  else if (m.kind === 'helpclear') speak(`${who} is OK now.`);
  else if (m.kind === 'spotclear' || m.kind === 'voice') return;
  else if (m.kind === 'location') speak(m.body ? `${who} marked a spot: ${m.body}${at}.` : `${who} shared a location${at}.`);
  else speak(`${who}: ${m.body}`);
}

// ---- Ride mode: while moving, the chat drawer becomes a few big buttons and new messages show large for a few
// seconds. The full chat comes back when you stop (or tap "Full chat").
// Riding / Planning: moving faster than ~5 mph for 20 s → Riding (big compass, radar and SOS; chat as big buttons;
// extras hidden). Stopped or slow for 30 s → Planning (everything back). The rider can lock either from the status pill.
let rideMode = false, fullChat = false, slowSince = 0, fastSince = 0;
type ModeLock = 'auto' | 'riding' | 'planning';
let modeLock: ModeLock = store.get('modeLock', 'auto') as ModeLock;
function setRideMode(on: boolean) {
  if (on === rideMode) return;
  rideMode = on; if (on) { fullChat = false; if (three) void set3d(false); } // easier to read while riding, and easier on the battery
  $('#mapwrap').classList.toggle('riding', on);
  renderMapChat(); renderChips(); drawHeading();
  if (on && !clean) toast('Bigger buttons while you ride. Everything comes back when you stop.');
}
function updateRideMode() {
  if (modeLock !== 'auto') { setRideMode(modeLock === 'riding'); return; }
  const v = state.pos?.speed ?? 0, now = Date.now();
  if (v > 2.2) { slowSince = 0; if (!fastSince) fastSince = now; if (!rideMode && now - fastSince > 20000) setRideMode(true); }
  else { fastSince = 0; if (rideMode) { if (!slowSince) slowSince = now; else if (now - slowSince > 30000) setRideMode(false); } }
}
function setModeLock(m: ModeLock) { modeLock = m; store.set('modeLock', m); fastSince = slowSince = 0; if (m !== 'auto') setRideMode(m === 'riding'); else setRideMode((state.pos?.speed ?? 0) > 2.2); }
// ---- Clean ride screen: 5 s after you start moving (and 5 s after your last touch) the buttons, strips and bottom bar
// fade, leaving the map, your speed, SOS, Mark, alerts and directions. A tap on the map brings everything back; so does
// stopping for 10 s, so a short pause at a gate or a rock doesn't make the screen flicker.
const CLEAN_AFTER = 5000, CLEAN_STOP = 10000;
let clean = false, movingSince = 0, stoppedSince = 0, lastTouch = Date.now(), swallowUntil = 0, pressing = false;
const speedEl = Object.assign(document.createElement('div'), { id: 'ridespeed' });
speedEl.setAttribute('aria-hidden', 'true');
$('#mapwrap').append(speedEl);
/** Something open that the rider is using: leave the screen alone. */
const screenBusy = () => !$('#sheet').hidden || !$('#app').classList.contains('collapsed') || !$('#gate').hidden || chatOpen || !!place || popup.isOpen()
  || !!document.querySelector('#drawbar, #editbar') || !!planning || !!pttBtn;
function setClean(on: boolean) {
  if (on === clean) return;
  clean = on; $('#app').classList.toggle('clean', on);
  updateDash();
  if (on) { const n = store.get('cleanTold', 0); if (n < 3) { store.set('cleanTold', n + 1); toast('Screen cleared for riding. Tap the map to bring the buttons back.'); } }
}
function updateClean() {
  if (pressing) return; // SOS cancels if the finger slides off it: nothing may move during the press
  const now = Date.now(), v = state.pos?.speed ?? 0;
  if (v > 2.2) { stoppedSince = 0; movingSince ||= now; }              // about 5 mph: riding
  else if (v > 0.7) stoppedSince = 0;                                  // crawling over rocks still counts, once under way
  else { stoppedSince ||= now; if (now - stoppedSince > CLEAN_STOP) movingSince = 0; }
  // No GPS for a while: the speed would be wrong, and the rider should see the GPS status.
  const lost = !state.pos || now - state.pos.t > 20000;
  const riding = modeLock === 'riding' || (modeLock === 'auto' && !lost && movingSince > 0 && now - movingSince >= CLEAN_AFTER);
  setClean(riding && store.get('cleanRide', true) && !screenBusy() && now - lastTouch >= CLEAN_AFTER);
  if (!clean) return;
  updateDash(lost);
  const sleepy = state.recording && (!state.keepAwake || !awake.held);
  const html = `${lost ? '<b>–</b>' : `<b>${Math.round(v * 2.23694)}</b>`}<span>mph</span>${state.recording ? `<i class="sd rec"></i>${sleepy ? '<em>!</em>' : ''}` : ''}${dayNote('small')}`;
  if (speedEl.dataset.h !== html) { speedEl.dataset.h = html; speedEl.innerHTML = html; }
}
setInterval(updateClean, 500);
setInterval(watchRolling, 1000);

// ---- Dashboard: on a phone or tablet mounted sideways, the clean ride screen gets a big panel on the left (speed, route,
// heading, elevation, nearest rider), and the map centers you in the part that's left.
const dashEl = Object.assign(document.createElement('div'), { id: 'dash' });
dashEl.setAttribute('aria-hidden', 'true');
$('#mapwrap').append(dashEl);
const sideways = window.matchMedia('(orientation: landscape)');
let dashOn = false, dashPad = 0, fingerDown = false;
function updateDash(lost = false) {
  const on = clean && sideways.matches && store.get('dashRide', true);
  if (on !== dashOn) { dashOn = on; $('#app').classList.toggle('dash', on); }
  if (on) {
    const html = dashHtml(lost);
    if (dashEl.dataset.h !== html) { dashEl.dataset.h = html; dashEl.innerHTML = html; }
  }
  dashPadding();
}
/** Center the map in the open part. Not while a finger is on it: that would cut off a drag. */
function dashPadding() {
  const left = dashOn ? Math.round(dashEl.offsetWidth) : 0;
  if (left === dashPad || fingerDown) return;
  dashPad = left; map.setPadding({ top: 0, right: 0, bottom: 0, left });
}
function dashHtml(lost: boolean): string {
  const p = state.pos, h = myHeading(), real = h.source !== 'map' && !lost;
  const row = (cls: string, label: string, big: string, small = '', arrow: number | null = null) => `<div class="dr ${cls}">${arrow == null ? '' : `<span class="da" style="rotate:${Math.round(arrow)}deg">${ICONS.arrowUp}</span>`}<span class="dt"><small>${label}</small><b>${big}</b></span>${small ? `<i>${small}</i>` : ''}</div>`;
  /** Arrow to a spot: which way to look from the seat (or on the map, when the heading isn't known). */
  const toward = (b: number) => b - (real ? h.deg : map.getBearing());
  let rows = '';
  if (goRoute && goDest && p) {
    const pr = routeSpot()!, mi = pr.remaining / 1609.344, mph = Math.max(p.speed ?? 0, 0) > 2 ? p.speed! * 2.23694 : 10;
    const mins = Math.max(1, Math.round(mi / mph * 60)), off = goPlan && pr.off > 75;
    rows += row('go', off ? 'Back to the route' : goPlan ? esc(goDest.name) : `To ${esc(goDest.name)}`, off ? fmtDistShort(pr.off) : `${mi.toFixed(1)} mi`, off ? '' : mins < 60 ? `~${mins} min` : `~${untilText(mins * 60000)}`, toward(bearingDeg(p, pr.ahead)));
  } else if (goBusy && goDest) rows += row('go none', `To ${esc(goDest.name)}`, 'Finding a route…');
  const near = p && community.signedIn && community.group ? community.members
    .filter(m => m.riderId !== community.uid && m.sharing && m.pos && Date.now() - Date.parse(m.pos.at) < 10 * 60e3)
    .map(m => ({ m, d: distanceM(p, m.pos!) })).sort((a, b) => a.d - b.d)[0] : undefined;
  if (near) {
    const old = Math.floor((Date.now() - Date.parse(near.m.pos!.at)) / 60e3);
    rows += row('rider', `Nearest · ${esc(near.m.name.replace(/\s*\(test\)/, ''))}`, fmtDistShort(near.d), statusOf(near.m.riderId)?.text ?? (old >= 2 ? `${old} min ago` : ''), toward(bearingDeg(p!, near.m.pos!)));
  } else if (community.signedIn && community.group) rows += row('rider none', 'Nearest rider', 'No one in range');
  if (!lineEl.hidden) rows += `<div class="dl${lineEl.classList.contains('behind') ? ' behind' : ''}">${lineEl.innerHTML}</div>`; // the group line, moved in from the map
  rows += `<div class="d2">${row('', 'Heading', real ? `${compass(h.deg)} ${Math.round(h.deg) % 360}°` : '–')}${row('', 'Elevation', p?.alt != null && !lost ? `${(Math.round(p.alt * 3.28084 / 10) * 10).toLocaleString()} ft` : '–')}</div>`;
  rows += dashClimb();
  const sleepy = state.recording && (!state.keepAwake || !awake.held);
  return `<div class="ds"><b>${lost || !p ? '–' : Math.round(Math.max(p.speed ?? 0, 0) * 2.23694)}</b><span>mph${state.recording ? `<i class="sd rec"></i>${sleepy ? '<em>!</em>' : ''}` : ''}</span></div>${dayNote('dn')}${rows}`;
}
/** Tablets have room for a climb chart: the plan's (with you on it, so you see what's ahead), or the ride being recorded. */
let climbCache = { key: '', at: 0, html: '' };
function dashClimb(): string {
  if (innerHeight < 600) return '';
  const box = (pr: Profile, at: number, text: string) => { const xy = miniXY(pr, at); return `<div class="dc"><div class="el-chart">${miniProfileSvg(pr, at)}<i class="el-dot" style="left:${xy.x.toFixed(1)}%;top:${xy.y.toFixed(1)}%"></i></div><small>${text}</small></div>`; };
  const key = goPlan?.pr ? `p${goPlan.plan.id}` : state.recording ? `r${state.recording.id}` : ''; if (!key) return '';
  if (climbCache.key === key && Date.now() - climbCache.at < 5000) return climbCache.html;
  let html = '';
  if (goPlan?.pr) { const done = routeSpot()?.done ?? 0; html = box(goPlan.pr, indexAt(goPlan.pr, done), `Climb ahead ▲ ${Math.round(climbLeft(goPlan.pr, done) * FT).toLocaleString()} ft`); }
  else { const pr = buildProfile(state.recording!.points); if (pr && pr.total > 150) html = box(pr, pr.d.length - 1, `This ride ▲ ${Math.round(pr.climb * FT).toLocaleString()} ft · ${(pr.total / MI).toFixed(1)} mi`); }
  climbCache = { key, at: Date.now(), html };
  return html;
}
for (const ev of ['pointerup', 'pointercancel'] as const) document.addEventListener(ev, () => { fingerDown = false; dashPadding(); }, { capture: true });
// The tap that brings the buttons back does only that: it must not also press a button that just appeared under the finger.
document.addEventListener('pointerdown', e => {
  lastTouch = Date.now(); fingerDown = true;
  if (!clean) return;
  // What stays on the clean screen works on the first tap. The rest comes back only after that tap, so nothing moves under the finger.
  if ((e.target as HTMLElement).closest('#btn-sos, #btn-report, #chatpill.unread, #helpbanner, #guide, #headsup, .helpmark')) { pressing = true; return; }
  setClean(false); swallowUntil = Date.now() + 700;
}, { capture: true });
for (const ev of ['pointerup', 'pointercancel'] as const) document.addEventListener(ev, () => {
  if (pressing) setTimeout(() => { pressing = false; lastTouch = Date.now(); setClean(false); }, 400);
}, { capture: true });
document.addEventListener('click', e => { if (Date.now() < swallowUntil) { e.stopPropagation(); e.preventDefault(); } }, { capture: true });
const headsUpEl = Object.assign(document.createElement('div'), { id: 'headsup', hidden: true });
$('#mapwrap').append(headsUpEl);
let headsUpTimer = 0;
function headsUp(m: ChatMessage) {
  const text = m.kind === 'location' ? (m.body ? `📍 ${m.body}` : 'Shared a location') : m.body;
  headsUpEl.innerHTML = `<b>${esc(m.by.replace(/\s*\(test\)/, ''))}</b><span>${esc(text)}</span>`;
  headsUpEl.hidden = false; headsUpEl.classList.remove('in'); void headsUpEl.offsetWidth; headsUpEl.classList.add('in');
  clearTimeout(headsUpTimer); headsUpTimer = window.setTimeout(() => { headsUpEl.hidden = true; }, 7000);
}
headsUpEl.addEventListener('click', () => { headsUpEl.hidden = true; setChatOpen(true); });

// ---- Message a spot: long-press the map (or right-click on a computer) → "Message here".
let pressTimer = 0, pressAt: { x: number; y: number } | null = null;
function spotSheet(lngLat: { lng: number; lat: number }) {
  if (planning || state.draw) return; // drawing: a slow tap is still a tap
  if (!community.group) { toast('Join a group first (Group tab).'); return; }
  pendingSpot = { lat: lngLat.lat, lon: lngLat.lng };
  const far = state.pos ? ` · ${(distanceM(state.pos, pendingSpot) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(state.pos, pendingSpot))} of you` : '';
  sheet(`<h3 class="withicon">${inl(ICONS.pin, 26)} Message this spot</h3><p class="quiet">The group sees it in the chat and on the map${far}.</p>
    <div class="quickrow wrap">${['Turn here', 'Meet here', 'Go around', 'Danger here', 'Camp here', 'Gas / water'].map(q => `<button class="qchip" data-spotquick="${q}">${q}</button>`).join('')}</div>
    <form id="spotform" class="chatform"><input name="msg" maxlength="120" autocomplete="off" enterkeyhint="send" placeholder="e.g. Turn left at this fork"><button class="ibtn sendbtn" aria-label="Send">${ICONS.send}</button></form>`);
}
let pendingSpot: { lat: number; lon: number } | null = null;
function sendSpot(text: string) {
  if (!pendingSpot || !text.trim()) return;
  try { chat.send('location', text, pendingSpot); toast('Sent to the group.'); } catch (err) { toast((err as Error).message); }
  pendingSpot = null; closeSheet();
}
map.on('touchstart', e => {
  clearTimeout(pressTimer);
  if ((e.originalEvent as TouchEvent).touches.length !== 1) return;
  pressAt = { x: e.point.x, y: e.point.y };
  const ll = e.lngLat;
  pressTimer = window.setTimeout(() => { navigator.vibrate?.(30); spotSheet(ll); }, 600);
});
map.on('touchmove', e => { if (pressAt && Math.hypot(e.point.x - pressAt.x, e.point.y - pressAt.y) > 10) clearTimeout(pressTimer); });
for (const ev of ['touchend', 'touchcancel', 'dragstart', 'zoomstart', 'rotatestart'] as const) map.on(ev, () => clearTimeout(pressTimer));
map.on('contextmenu', e => spotSheet(e.lngLat));
document.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-spotquick]'); if (b) sendSpot(b.dataset.spotquick!); });
document.addEventListener('submit', e => {
  const f = e.target as HTMLFormElement; if (f.id !== 'spotform') return;
  e.preventDefault(); sendSpot(f.querySelector<HTMLInputElement>('input')!.value);
}, true);
/** Spots hidden on this phone only ("Hide on my map"). */
const hiddenSpots = new Set<string>(store.get<string[]>('hiddenSpots', []));
function spotCard(m: ChatMessage) {
  const mine = m.riderId === community.uid;
  const far = state.pos && m.lat != null ? ` · ${(distanceM(state.pos, { lat: m.lat, lon: m.lon! }) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(state.pos, { lat: m.lat, lon: m.lon! }))}` : '';
  sheet(`<h3 class="withicon">${inl(ICONS.chat, 24)} ${esc(m.body)}</h3><p class="quiet">${mine ? 'You' : esc(m.by)} · ${ago(m.createdAt ?? m.sentAt)}${far}</p>
    <div class="btns">${mine ? `<button class="danger" data-spotdel="${m.id}">Remove for everyone</button>` : `<button data-spothide="${m.id}">Hide on my map</button>`}<button data-spotchat="${m.id}">Show in chat</button></div>
    <p class="quiet">Spot messages also disappear on their own after 12 hours.</p>`);
}
document.addEventListener('click', e => {
  const t = e.target as HTMLElement;
  const del = t.closest<HTMLElement>('[data-spotdel]'), hide = t.closest<HTMLElement>('[data-spothide]'), show = t.closest<HTMLElement>('[data-spotchat]');
  if (del) { try { chat.send('spotclear', '', undefined, del.dataset.spotdel); toast('Removed from everyone\'s map.'); } catch (err) { toast((err as Error).message); } closeSheet(); drawSpots(); }
  if (hide) { hiddenSpots.add(hide.dataset.spothide!); store.set('hiddenSpots', [...hiddenSpots].slice(-200)); closeSheet(); drawSpots(); toast('Hidden on your map.'); }
  if (show) { closeSheet(); setChatOpen(true); }
});
/** Spots the group marked (last 12 hours) stay on the map as small labels. */
const spotMarkers = new Map<string, maplibregl.Marker>();
function drawSpots() {
  const g = community.signedIn ? community.group : null;
  const t = g ? chat.thread(g.id) : [];
  const cleared = new Set(t.filter(m => m.kind === 'spotclear').map(m => m.replyTo));
  const spots = t.filter(m => m.kind === 'location' && m.body && m.lat != null && !cleared.has(m.id) && !hiddenSpots.has(m.id) && Date.now() - Date.parse(m.createdAt ?? m.sentAt) < 12 * 3600e3);
  const keep = new Set(spots.map(m => m.id));
  for (const [id, mk] of spotMarkers) if (!keep.has(id)) { mk.remove(); spotMarkers.delete(id); }
  for (const m of spots) {
    if (spotMarkers.has(m.id)) continue;
    const el = document.createElement('button'); el.className = 'spotmark';
    el.innerHTML = `${inl(ICONS.chat, 13)}<span>${esc(m.body.length > 26 ? `${m.body.slice(0, 24)}…` : m.body)}</span><i>${esc((m.riderId === community.uid ? 'You' : m.by).replace(/\s*\(test\)/, ''))}</i>`;
    el.addEventListener('click', ev => { ev.stopPropagation(); spotCard(m); });
    // The note's pointed lower-left corner sits exactly on the spot.
    spotMarkers.set(m.id, new maplibregl.Marker({ element: el, anchor: 'bottom-left' }).setLngLat([m.lon!, m.lat!]).addTo(map));
  }
}

// ---- Rider status: Fuel stop / Lunch stop / Broke down, one tap, seen on the map, in the rider list and on the group line.
const statusOf = (riderId: string | null | undefined): RiderStatus | undefined => community.signedIn && community.group && riderId ? riderStatuses(chat.thread(community.group.id)).get(riderId) : undefined;
const STATUS_KINDS = Object.keys(STATUS_TEXT) as StatusKind[];
function statusChips(): string {
  const mine = statusOf(community.uid);
  return `${mine ? `<button class="qchip rolling" data-rstat="rolling">${inl(ICONS.check, 15)} ${ROLLING}</button>` : ''}${STATUS_KINDS.filter(k => k !== mine?.kind).map(k => `<button class="qchip st ${k}" data-rstat="${k}">${inl(ICONS[k], 15)} ${STATUS_TEXT[k]}</button>`).join('')}`;
}
/** In the group panel: my status, or the three buttons. */
function statusPicker(): string {
  const mine = statusOf(community.uid);
  if (mine) return `<div class="mystat ${mine.kind}">${inl(ICONS[mine.kind], 22)}<div class="grow"><b>You: ${mine.text}</b><span class="quiet">${mine.msg.pending ? 'Waiting for signal to tell the group' : `Your group sees this · ${ago(mine.msg.sentAt)}`}</span></div><button data-rstat="rolling">${ROLLING}</button></div>`;
  return `<p class="quiet" style="margin:10px 0 4px"><b>Stopped? Tell the group</b></p><div class="statrow four">${STATUS_KINDS.map(k => `<button class="st ${k}" data-rstat="${k}">${inl(ICONS[k], 24)}${STATUS_TEXT[k]}</button>`).join('')}</div>`;
}
function setStatus(k: StatusKind | 'rolling') {
  const mine = statusOf(community.uid);
  if (k === 'rolling' ? !mine : mine?.kind === k) { if (mine) toast(`Your group already sees "${mine.text}".`); return; }
  // Broke down always says where, even if you don't share your location: someone has to find you.
  try { chat.send('quick', k === 'rolling' ? ROLLING : STATUS_TEXT[k], k === 'broke' ? state.pos ?? undefined : undefined); } catch (err) { toast((err as Error).message); return; }
  const wait = navigator.onLine ? '' : ' It goes out when you have signal.';
  toast(k === 'rolling' ? `You're rolling again. Status cleared.${wait}` : k === 'broke' ? `Told the group you broke down${state.pos ? ' and where you are' : ''}.${wait} In danger? Hold SOS.` : `Told the group: ${STATUS_TEXT[k]}.${wait}`);
}
document.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rstat]'); if (!b) return; setStatus(b.dataset.rstat as StatusKind | 'rolling'); if (b.closest('.stopsheet')) closeSheet(); });
document.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-stopped]')) sheet(`<div class="stopsheet"><h3>${statusOf(community.uid) ? 'Your status' : 'Stopped?'}</h3>${statusPicker()}<p class="quiet">Your group gets a message and sees it on the map. Fuel, lunch and scenic stops clear by themselves when you ride off.</p></div>`); });
const rolling = new RollingWatch();
/** Back on the trail after fuel or lunch: clear it for the rider. */
function watchRolling() {
  if (!state.pos || Date.now() - state.pos.t > 20000) return;
  if (rolling.check(statusOf(community.uid), state.pos.speed ?? 0, Date.now())) setStatus('rolling');
}
const statusMarkers = new Map<string, maplibregl.Marker>();
/** A label over each stopped rider: where they are now, or where they broke down if they don't share their location. */
function drawStatus() {
  const g = community.signedIn ? community.group : null, all = g ? riderStatuses(chat.thread(g.id)) : new Map<string, RiderStatus>();
  const asking = new Set(chat.activeHelps(g?.id).map(h => h.riderId)), placed: LL[] = [], keep = new Set<string>();
  for (const [id, s] of all) {
    const me = id === community.uid, m = community.members.find(x => x.riderId === id); if (!m || (asking.has(id) && !me)) continue; // SOS has its own marker
    const at = me ? state.pos : m.sharing && m.pos ? m.pos : s.msg.lat != null ? { lat: s.msg.lat, lon: s.msg.lon! } : null; if (!at) continue;
    const up = placed.filter(p => distanceM(p, at) < 150).length; placed.push(at); keep.add(id); // together at one stop: labels stack
    const html = `${inl(ICONS[s.kind], 15)}<span>${me ? 'You' : esc(m.name.replace(/\s*\(.*?\)/g, '').split(' ')[0])} · ${s.text}</span>`;
    let mk = statusMarkers.get(id);
    if (!mk) {
      const el = document.createElement('button');
      el.addEventListener('click', ev => { ev.stopPropagation(); if (me) goPage('group'); else riderCard(id); });
      mk = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([at.lon, at.lat]).addTo(map); statusMarkers.set(id, mk);
    }
    const el = mk.getElement(); for (const k of STATUS_KINDS) el.classList.toggle(k, k === s.kind); el.classList.add('statmark');
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
    mk.setLngLat([at.lon, at.lat]).setOffset([0, (me ? -36 : -20) - up * 30]); // mine clears the heading arrow
  }
  for (const [id, mk] of statusMarkers) if (!keep.has(id)) { mk.remove(); statusMarkers.delete(id); }
}

// ---- Back by: a rider says when they expect to be back. At that time the app asks; 30 minutes later whoever follows from
// home gets an alert. The clock runs in the database (027-back-by.sql), so it works with a dead phone or no signal.
const LATE_AFTER = 30 * 60e3;
const dayTime = (iso: string) => { const d = new Date(iso), days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return `${timeOf(iso)}${days === 1 ? ' tomorrow' : days > 1 ? ` ${d.toLocaleDateString([], { weekday: 'short' })}` : ''}`; };
const shortName = (n: string) => esc(n.replace(/\s*\(test\)/, ''));
const names = (l: GroupMember[]) => { const n = l.map(m => shortName(m.name)); return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`; };
function backLine(m: GroupMember): string {
  const b = m.riderId === community.uid ? community.myBack : m.back; if (!b) return '';
  return b.late ? `<div class="rstat broke">${inl(ICONS.warn, 15)} Overdue: said back by ${dayTime(b.by)}</div>` : `<div class="rstat back">${inl(ICONS.flag, 15)} Back by ${dayTime(b.by)}</div>`;
}
/** Who would be told, and whether their phones can hear it. */
function whoIsTold(): string {
  const others = community.members.filter(m => m.riderId !== community.uid), home = others.filter(m => m.watching), to = home.length ? home : others;
  const ok = to.filter(m => community.alertReady.includes(m.riderId)), not = to.filter(m => !community.alertReady.includes(m.riderId));
  if (!to.length) return '<p class="bbwarn">Nobody else is in this group yet, so nobody would be alerted. Share the code with someone at home.</p>';
  return `${ok.length ? `<p class="quiet">${names(ok)} ${ok.length > 1 ? 'get' : 'gets'} an alert if you haven't tapped "I'm back" 30 minutes after your time.</p>` : ''}${not.length && (home.length || !ok.length) ? `<p class="bbwarn">${names(not)} ${not.length > 1 ? 'haven\'t' : 'hasn\'t'} turned on safety alerts, so an alert can't reach them. Ask them to turn on safety alerts in the Group tab.</p>` : ''}${home.length ? '' : '<p class="quiet">Nobody is following from home, so the other riders would be told.</p>'}`;
}
function backHtml(): string {
  const b = community.myBack, wait = community.backWaiting;
  if (!b) return `${wait ? '<p class="bbwarn">"I\'m back" is waiting for signal. Until it gets through, an overdue alert can still go out.</p>' : ''}<button class="wide" data-bbset>${inl(ICONS.flag, 18)} Set a back-by time</button>`;
  return `<div class="mystat ${b.late ? 'broke' : 'back'}">${inl(ICONS.flag, 22)}<div class="grow"><b>Back by ${dayTime(b.by)}</b><span class="quiet">${b.late ? 'Overdue alert sent' : wait ? 'Not on yet: waiting for signal' : 'Tap when you\'re off the trail'}</span></div><button data-bbback>I'm back</button></div>
    <div class="btns"><button data-bbset>Change the time</button></div>${wait ? '<p class="bbwarn">Nobody will be alerted by this time until your phone has signal.</p>' : whoIsTold()}`;
}
/** In the group: nothing when alerts are on; one tap to turn them on when they're off. */
function alertNudge(): string {
  if (chat.pushOn) return community.watching ? navRow(ICONS.bell, 'Alerts are on', 'Overdue, SOS and breakdowns. Chat messages: see Settings', 'settings') : '';
  return `<div class="bbwarn"><b>Safety alerts are off on this phone.</b> You won't hear an SOS, a breakdown or an overdue rider with the app closed.<div class="btns">${chat.pushSupported ? '<button class="primary" data-act="pushon">Turn on</button>' : '<button data-act="installhelp">Add TrailLink to the Home Screen first</button>'}</div></div>`;
}
/** Two switches: safety alerts always come once this phone allows them; chat notifications only if wanted. */
function alertSwitches(): string {
  if (!chat.pushSupported) return '<p class="bbwarn">This browser can\'t get alerts. On iPhone, add TrailLink to the Home Screen and open it from there.</p>';
  if (!community.signedIn) return '<p class="quiet">Sign in (Me › Account) to get alerts on this phone.</p>';
  const on = chat.pushOn, group = !!community.group;
  return `<label class="tg"><span>Safety alerts on this phone<br><span class="quiet">${community.watching ? 'SOS, breakdowns, and when someone is overdue.' : 'SOS, breakdowns, "Are you back?" and overdue riders.'} Works with the app closed.</span></span><input type="checkbox" data-set="pushOn" ${on ? 'checked' : ''}></label>
    <label class="tg"><span>Chat notifications<br><span class="quiet">${!group ? 'Join a group first (Group tab).' : on ? (community.mySelf?.chatAlerts ? 'On: your phone buzzes for every message.' : 'Off: read them in the chat when you like.') : 'Turn on safety alerts first.'}</span></span><input type="checkbox" data-set="chatAlerts" ${on && community.mySelf?.chatAlerts ? 'checked' : ''} ${on && group && !state.groupBusy ? '' : 'disabled'}></label>`;
}
/** For someone following from home. */
function followHtml(): string {
  return `<div class="mystat back">${inl(ICONS.bell, 22)}<div class="grow"><b>You're following from home</b><span class="quiet">You see the riders who share their location, and the chat. You're not on the map.</span></div></div>
    ${alertNudge()}
    <div class="btns"><button class="primary" data-bball>${inl(ICONS.target)} Show everyone on the map</button></div>`;
}
function backChip(): string {
  const b = community.signedIn && community.group && !rideMode ? community.myBack : undefined;
  return b ? `<button class="statpill backchip${b.late ? ' late' : ''}" data-bbset>${inl(ICONS.flag, 15)}<span>Back by ${timeOf(b.by)}</span></button>` : '';
}
function backSheet() {
  if (!community.group) { toast('Join a group first (Group tab).'); return; }
  const b = community.myBack, sun = state.pos ? nextSun(state.pos.lat, state.pos.lon) : null, t = b ? new Date(b.by) : new Date(Date.now() + 4 * 3600e3);
  const set = sun && !sun.dark && sun.set ? sun.set : null;
  sheet(`<h3 class="withicon">${inl(ICONS.flag, 26)} ${b ? 'Change your back-by time' : 'When will you be back?'}</h3>
    <div class="statrow">${[2, 4, 6].map(h => `<button data-bbat="${Date.now() + h * 3600e3}">In ${h} hours<span class="quiet">${timeOf(new Date(Date.now() + h * 3600e3).toISOString())}</span></button>`).join('')}</div>
    ${set || pretending ? `<div class="btns">${set ? `<button data-bbat="${set}">${inl(ICONS.sunset, 18)} At sunset, ${timeOf(new Date(set).toISOString())}</button>` : ''}${pretending ? `<button data-bbat="${Date.now() + 60e3}">In 1 minute (test)</button>` : ''}</div>` : ''}
    <form id="bbform" class="form"><label>Or pick a time<input type="time" name="t" required value="${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}"></label><div class="btns"><button class="primary">Set</button>${b ? '<button type="button" data-bbback>I\'m back</button>' : ''}</div></form>
    ${whoIsTold()}<p class="quiet">Your last known location goes with the alert, even if you don't share it now.</p>`);
}
function setBack(ms: number) {
  if (!community.group) return;
  const d = new Date(ms); closeSheet();
  void community.setBackBy(d, state.pos).then(() => { const wait = community.backWaiting; toast(wait ? 'No signal: your back-by time is NOT on yet. It turns on by itself when you have signal.' : `Back by ${dayTime(d.toISOString())}. Tap "I'm back" when you're off the trail.`); renderChips(); drawHelp(); }, (err: Error) => { toast(`Your back-by time was NOT set. ${err.message}`); renderChips(); drawHelp(); renderPane(); });
}
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-bbset],[data-bbback],[data-bbat],[data-bbgo],[data-bball]'); if (!b) return;
  const d = b.dataset;
  if (d.bbset != null) backSheet();
  else if (d.bbat) setBack(Number(d.bbat));
  else if (d.bbback != null) { if (state.panel == null) closeSheet(); void community.imBack().then(() => { toast(community.backWaiting ? 'No signal: your group hears you\'re back when you have signal.' : 'Welcome back! Nobody will be alerted.'); renderChips(); drawHelp(); }); }
  else if (d.bbgo) { const m = community.members.find(x => x.riderId === d.bbgo), at = m && lastPlace(m); if (at) { closeSheet(); setPanel(false); state.follow = false; $('#btn-center').classList.remove('active'); chatMarker.setLngLat([at.lon, at.lat]).addTo(map); map.flyTo({ center: [at.lon, at.lat], zoom: Math.max(map.getZoom(), 14) }); toast(`${m!.name}'s last known location, ${ago(at.at)}.`); } }
  else if (d.bball != null) {
    const at = community.members.flatMap(m => m.pos && m.sharing ? [m.pos] : []);
    if (!at.length) { toast('Nobody is sharing their location right now.'); return; }
    closeSheet(); setPanel(false); state.follow = false; $('#btn-center').classList.remove('active');
    map.fitBounds([[Math.min(...at.map(p => p.lon)), Math.min(...at.map(p => p.lat))], [Math.max(...at.map(p => p.lon)), Math.max(...at.map(p => p.lat))]], { padding: viewPad(60), maxZoom: 14.5, duration: 600 });
  }
});
document.addEventListener('submit', e => {
  const f = e.target as HTMLFormElement; if (f.id !== 'bbform') return;
  e.preventDefault(); e.stopPropagation();
  const [h, m] = String(new FormData(f).get('t')).split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1); // earlier than now: tomorrow
  setBack(d.getTime());
}, true);
/** Where a rider was last: shared position or the one kept with their back-by time, whichever is newer. */
function lastPlace(m: GroupMember): { lat: number; lon: number; at: string } | null {
  const p = m.sharing ? m.pos : undefined, s = m.back?.spot;
  return p && s ? (Date.parse(p.at) >= Date.parse(s.at) ? p : s) : p ?? s ?? null;
}
function backBanner(): { html: string; mine: boolean } | null {
  if (!community.signedIn || !community.group) return null;
  const btn = (b: string, small: string, act: string) => `<span class="hbbeacon wxb" aria-hidden="true">${ICONS.flag}</span><span class="hbtext bbt"><b>${b}</b><small>${small}</small></span>${act}`;
  const mine = community.myBack;
  if (mine && Date.now() >= Date.parse(mine.by)) return { mine: true, html: btn('Are you back?', mine.late ? 'Your people got an overdue alert' : community.backWaiting ? 'Waiting for signal' : `Alert goes out at ${timeOf(new Date(Date.parse(mine.by) + LATE_AFTER).toISOString())}`, '<button class="hbok" data-bbset>Later</button><button class="hbok" data-bbback>I\'m back</button>') };
  const late = community.members.filter(m => m.riderId !== community.uid && m.back?.late); if (!late.length) return null;
  const m = late[0], at = lastPlace(m);
  return { mine: false, html: btn(`${shortName(m.name)} is overdue${late.length > 1 ? ` +${late.length - 1}` : ''}`, `Said back by ${dayTime(m.back!.by)}${at ? ` · seen ${ago(at.at)}` : ''}`, `${callIcon(m.riderId)}${at ? `<button class="hbgo" data-bbgo="${m.riderId}">${inl(ICONS.target, 16)} Show</button>` : ''}`) };
}
let backSaid = '', lateSeen: Set<string> | null = null, backSpotAt = 0;
/** Reminders on this phone (the database sends its own notification too), and news about others. */
function watchBack() {
  if (!community.signedIn || !community.group) { lateSeen = null; return; }
  const b = community.myBack, now = Date.now();
  if (b) {
    const left = Date.parse(b.by) - now, stage = left <= 0 ? 'due' : left <= 15 * 60e3 && !pretending ? 'soon' : '', key = `${b.by}${stage}`;
    if (stage && backSaid !== key) { backSaid = key; const say = stage === 'due' ? 'It\'s your back-by time. If you\'re back, tap I\'m back.' : `You said you'd be back by ${timeOf(b.by)}. That's in ${Math.max(1, Math.round(left / 60e3))} minutes.`; speak(say); toast(say); navigator.vibrate?.([200, 100, 200]); }
    if (state.pos && now - state.pos.t < 60e3 && now - backSpotAt > 120e3) { backSpotAt = now; void community.postBackSpot(state.pos); }
  }
  const late = community.members.filter(m => m.riderId !== community.uid && m.back?.late), seen = lateSeen;
  if (seen) for (const m of late) if (!seen.has(m.riderId)) { const say = `${m.name.replace(/\s*\(test\)/, '')} is overdue. They haven't checked in.`; speak(say, true); toast(say); navigator.vibrate?.([300, 120, 300]); }
  if (community.members.length) lateSeen = new Set(late.map(m => m.riderId));
  drawHelp();
}
setInterval(watchBack, 5000);
window.addEventListener('online', () => { void community.flushBack().then(() => { renderChips(); drawHelp(); }); });

/** A speech bubble over the sender's dot on the map for a few seconds. */
function riderBubble(m: ChatMessage) {
  const pos = m.kind === 'location' && m.lat != null ? { lat: m.lat, lon: m.lon! } : community.members.find(x => x.riderId === m.riderId)?.pos;
  if (!pos) return;
  const el = document.createElement('div'); el.className = 'rbubble';
  el.innerHTML = `<b>${esc(m.by)}</b> ${m.kind === 'location' ? 'is here' : esc(m.body.length > 60 ? `${m.body.slice(0, 57)}…` : m.body)}`;
  el.addEventListener('click', () => setChatOpen(true));
  const mk = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -20] }).setLngLat([pos.lon, pos.lat]).addTo(map);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => mk.remove(), 600); }, 12000);
}
chat.onChange = () => {
  { const el = document.getElementById('sosline'), t = el ? sosLine() : ''; if (el && t) el.innerHTML = t; }
  updateUnread(); renderMapChat(); drawHelp(); drawHeading(); drawSpots(); drawStatus(); renderChips();
  if (typingIn('#pane') || typingIn('#sheet')) { afterChat(); return; }
  if (state.tab === 'group' && !state.detail) renderPane();
  afterChat();
};
// ---- Smart quick replies: suggestions that fit the newest message from someone else (last 15 min), sent as a
// reply to it. "Where are you?" offers your location; a help call offers "Coming to you"; a question offers yes/no.
function smartReplies(msgs: ChatMessage[]): { to: string; replies: string[] } {
  const m = [...msgs].reverse().find(x => x.riderId !== community.uid && !x.pending && x.kind !== 'helpclear' && x.kind !== 'spotclear');
  if (!m || Date.now() - Date.parse(m.createdAt ?? m.sentAt) > 15 * 60000) return { to: '', replies: [] };
  if (msgs.some(x => x.replyTo === m.id && x.riderId === community.uid)) return { to: '', replies: [] }; // already answered
  const b = m.body.toLowerCase();
  const r = m.kind === 'help' ? ['Coming to you', '📍', 'Calling for help']
    : m.kind === 'location' ? ['On my way', 'Got it', 'Wait there']
    : m.kind === 'voice' ? ['Got it', 'On my way', 'Say again?']
    : /where (are|r) (you|u)|location|where.*at\b/.test(b) ? ['📍', 'Almost there', 'Wait there']
    : b === 'broke down' ? ['Coming to you', 'Need a tow?', 'What broke?']
    : /wait for me|hold up|slow down|stop(ping)?\b/.test(b) ? ['Waiting', 'OK', 'Take your time']
    : /meet|regroup|camp here|turn here/.test(b) ? ['On my way', 'Be there in 5', 'OK']
    : /go ahead|go on|keep going/.test(b) ? ['Going', 'OK', 'Wait for me']
    : /gas|water|fuel|food|lunch|break/.test(b) ? ['OK', 'Me too', 'Keep going']
    : /\?\s*$/.test(b) ? ['Yes', 'No', 'Not sure']
    : /all good|ok\b|okay|thanks|👍/.test(b) ? ['👍', 'All good']
    : ['OK', 'On my way', '👍'];
  return { to: m.id, replies: r };
}

// ---- Push-to-talk: hold the mic button to record (up to 30 s), let go to send; slide off the button to cancel.
const rec = new Recorder();
let pttBtn: HTMLElement | null = null, pttCancel = false, pttPress = 0, pttBarTimer = 0;
/** The line under the chat box. With ms, it goes away by itself. */
function pttBar(text: string, cls = '', ms = 0) {
  const b = $('#pttbar'); b.hidden = !text; b.className = cls; b.textContent = text;
  clearTimeout(pttBarTimer); if (ms) pttBarTimer = window.setTimeout(() => pttBar(''), ms);
}
rec.onTick = s => { if (!pttCancel) pttBar(`● ${Math.floor(s)} s · let go to send · slide away to cancel${s > MAX_SECS - 5 ? ` · ${Math.ceil(MAX_SECS - s)} s left` : ''}`, 'live'); };
rec.onLimit = () => void endPtt(false);
async function startPtt(btn: HTMLElement) {
  if (pttBtn || rec.recording || !community.group) { if (!community.group) toast('Join a group first (Group tab).'); return; }
  const press = ++pttPress; // this hold; the iPhone's "Allow microphone?" question ends it before the microphone is on
  pttBtn = btn; pttCancel = false; btn.classList.add('rec'); stopClip(); speechSynthesis?.cancel();
  pttBar('Starting the microphone…');
  try {
    if (await rec.start(() => !!pttBtn && press === pttPress)) navigator.vibrate?.(30);
    else if (press === pttPress) pttBar('Microphone is ready. Hold the button while you talk.', 'gone', 5000);
  } catch (err) {
    if (press !== pttPress) return;
    btn.classList.remove('rec'); pttBtn = null; pttBar('');
    toast((err as Error).name === 'NotAllowedError' ? 'Microphone is blocked. Allow it for TrailLink (or Safari) in the phone\'s settings, then reopen the app.' : 'Couldn\'t start the microphone. Close other apps that use it and try again.');
  }
}
async function endPtt(cancel: boolean) {
  if (!pttBtn) return;
  pttBtn.classList.remove('rec'); pttBtn = null;
  if (!rec.recording) return; // let go before the microphone was on: startPtt turns it off again and says so
  if (cancel || pttCancel) { rec.cancel(); pttBar('Cancelled', 'gone', 1200); return; }
  const clip = await rec.stop();
  if (!clip) { pttBar('Hold the button while you talk', 'gone', 1600); return; }
  pttBar('');
  try { await chat.sendVoice(clip.blob, clip.secs, replyTo ?? undefined); setReply(null); navigator.vibrate?.(20); } catch (err) { toast((err as Error).message); }
}
drawer.addEventListener('pointerdown', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ptt]'); if (!b) return;
  e.preventDefault(); b.setPointerCapture?.(e.pointerId); void startPtt(b);
});
drawer.addEventListener('pointermove', e => {
  if (!pttBtn) return;
  const r = pttBtn.getBoundingClientRect(), off = e.clientX < r.left - 40 || e.clientX > r.right + 40 || e.clientY < r.top - 60 || e.clientY > r.bottom + 40;
  if (off !== pttCancel) { pttCancel = off; if (off) pttBar('Let go to cancel', 'cancel'); }
});
for (const ev of ['pointerup', 'pointercancel'] as const) drawer.addEventListener(ev, e => { if (pttBtn) void endPtt(ev === 'pointercancel' || pttCancel || (e as PointerEvent).type === 'pointercancel'); });
drawer.addEventListener('contextmenu', e => { if ((e.target as HTMLElement).closest('[data-ptt]')) e.preventDefault(); });
// Leaving the app or locking the phone: never keep the microphone on.
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') void endPtt(true); });
// Play a clip (tap again to stop).
async function playVoice(m: ChatMessage) {
  if (playingNow() === m.id) { stopClip(); renderMapChat(); return; }
  const blob = await chat.clip(m);
  if (!blob) { toast(navigator.onLine ? 'Couldn\'t load that voice message.' : 'Voice message will play once there\'s signal.'); return; }
  try { await playClip(m.id, blob, () => renderMapChat()); } catch { toast('Tap play again to hear it.'); }
  renderMapChat();
}
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-voice]'); if (!b) return;
  const id = b.dataset.voice!, m = [community.group?.id, ...chat.log.map(l => l.id)].filter(Boolean).flatMap(g => chat.thread(g!)).find(x => x.id === id);
  if (m) void playVoice(m);
});

chat.onIncoming = m => {
  if (m.kind === 'voice' && readAloud && document.visibilityState === 'visible') {
    // Read aloud plays voice messages too: the name first, then the clip.
    speak(`${m.by.replace(/\s*\(test\)/, '')}:`);
    setTimeout(() => void playVoice(m), 900);
    riderBubble(m); freshPill(); if (rideMode || clean) headsUp(m); return;
  }
  if (m.body.startsWith('Shared a ride plan:')) void community.fetchPlans(true);
  speakMessage(m);
  if (m.kind === 'help') { navigator.vibrate?.([300, 120, 300, 120, 600]); toast(isSos(m) ? `EMERGENCY: ${m.by} pressed SOS!` : `${m.by} needs help!`); drawHelp(); return; }
  if (m.kind === 'helpclear') { toast(`${m.by} is OK now.`); return; }
  if (m.kind === 'spotclear') { drawSpots(); return; }
  if (statusKind(m) === 'broke') { navigator.vibrate?.([200, 100, 200]); toast(`${m.by} broke down.`); }
  riderBubble(m); freshPill();
  if (rideMode || clean) headsUp(m);
};
const chatMarker = new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'tapmark' }) });
document.addEventListener('click', e => {
  if ((e.target as HTMLElement).closest('[data-openchat]')) { if (!$('#sheet').hidden) closeSheet(); setPanel(false); setChatOpen(true); return; }
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-quick],[data-chatloc],[data-chatgo],[data-chatlog],[data-grouprecap]');
  if (!b) return;
  try {
    const to = b.dataset.smartto || replyTo || undefined;
    if (b.dataset.quick === 'Need help') { sendHelp(); setReply(null); }
    else if (b.dataset.quick) { chat.send('quick', b.dataset.quick, undefined, to); setReply(null); }
    if (b.hasAttribute('data-chatloc')) { if (!state.pos) { toast(NO_GPS); return; } chat.send('location', '', state.pos, to); setReply(null); }
  } catch (err) { toast((err as Error).message); return; }
  if (b.dataset.chatgo) {
    const m = Object.values(community.group ? [chat.thread(community.group.id)] : []).flat().find(x => x.id === b.dataset.chatgo)
      ?? chat.log.flatMap(l => chat.thread(l.id)).find(x => x.id === b.dataset.chatgo);
    if (m?.lat != null) { chatMarker.setLngLat([m.lon!, m.lat]).addTo(map); state.follow = false; $('#btn-center').classList.remove('active'); map.flyTo({ center: [m.lon!, m.lat], zoom: Math.max(map.getZoom(), 15), offset: chatOpen && drawer.offsetWidth < $('#mapwrap').offsetWidth * 0.6 ? [drawer.offsetWidth / 2, 0] : [0, chatOpen ? -drawer.offsetHeight / 2 : 0] /* not "padding": the map would keep it after the chat closes */ }); if (state.panel) closeSheet(); }
  }
  if (b.dataset.grouprecap) { groupRecap(b.dataset.grouprecap); return; }
  if (b.dataset.chatlog) {
    const l = chat.log.find(x => x.id === b.dataset.chatlog); if (!l) return;
    const show = () => sheet(`<h3>${esc(l.name)}</h3><p class="quiet">Ride log · ${new Date(l.joinedAt).toLocaleDateString()}</p>${chatHtml(l.id, true)}`);
    show(); afterChat(); void chat.refresh(l.id).then(() => { if (!$('#sheet').hidden) { show(); afterChat(); } });
  }
});
/** The message box (Group tab or the Riders panel). */
function chatSubmit(form: HTMLFormElement): boolean {
  if (form.id !== 'chatform') return false;
  const input = form.querySelector<HTMLInputElement>('input[name=msg]')!;
  try { chat.send('text', input.value, undefined, replyTo ?? undefined); input.value = ''; setReply(null); input.focus(); } catch (err) { toast((err as Error).message); }
  return true;
}
document.addEventListener('change', e => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.set !== 'pushOn') return;
  (t.checked ? chat.enablePush().then(() => toast('Safety alerts are on for this phone.')) : chat.disablePush().then(() => toast('All alerts are off on this phone, SOS too.')))
    .catch((err: Error) => { t.checked = false; toast(err.message); }).finally(renderPane);
});

// ---------------------------------------------------------------- test riders (admin): try the group features alone
let testRiders = store.get('testRiders', false), testBusy = false;
function testRidersHtml(): string {
  if (!community.isAdmin) return '';
  return `<details class="about"${testRiders ? ' open' : ''}><summary>${inl(ICONS.info, 16)} Test riders (admin)</summary>
    <p class="quiet">Three pretend riders (Kim, Dean and Maria, marked "test") join this group, ride slow loops around you, chat now and then, and answer your messages. Only you can turn them on.</p>
    <div class="btns">${testRiders ? '<button data-act="teststop">Stop test riders</button><button data-act="testnotify">Test notification in 20 s</button><button data-act="testhelp">Test help alert</button>' : `<button data-act="teststart" ${testBusy ? 'disabled' : ''}>Start test riders</button>`}</div>
    ${testRiders ? '<p class="quiet">Test help alert: Maria asks for help, then sends "I\'m OK" by herself after about 90 seconds.</p>' : ''}</details>`;
}
async function demo(action: string, extra: Record<string, unknown> = {}) {
  const c = map.getCenter(), at = state.pos ?? { lat: c.lat, lon: c.lng };
  const { data, error } = await community.client.functions.invoke('demo', { body: { action, lat: at.lat, lon: at.lon, ...extra } });
  if (error) { let msg = error.message; try { msg = (await (error as { context?: Response }).context?.json())?.error ?? msg; } catch { /* keep */ } throw new Error(msg); }
  return data as { running?: boolean; inSeconds?: number };
}
async function testAction(act: string) {
  testBusy = true; renderPane();
  try {
    if (act === 'teststart') { await demo('start'); testRiders = true; toast('Test riders joined. Watch the map and the chat.'); }
    if (act === 'teststop') { await demo('stop'); testRiders = false; toast('Test riders left the group.'); }
    if (act === 'testhelp') { await demo('help'); toast('Maria asked for help. Watch the banner, the map and the compass.'); }
    if (act === 'testnotify') { const r = await demo('later', { seconds: 20 }); toast(`Dean will message in ${r.inSeconds ?? 20} s. Close TrailLink now to see the notification.`); }
    store.set('testRiders', testRiders);
    await community.refreshGroup(); await chat.refresh();
  } catch (err) { toast((err as Error).message); }
  finally { testBusy = false; renderPane(); }
}
setInterval(() => {
  if (!testRiders || document.visibilityState !== 'visible' || !community.group || !navigator.onLine) return;
  void demo('tick').then(r => { if (r?.running === false) { testRiders = false; store.set('testRiders', false); } return community.refreshGroup(); }).then(() => chat.refresh()).catch(() => {});
}, 10_000);

// ---------------------------------------------------------------- join by QR code
const joinLink = (code: string) => `${APP_URL}#join=${code}`;
function qrSvg(text: string): string {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
function showGroupQr() {
  const g = community.group!;
  sheet(`<h3>Invite to ${esc(g.name)}</h3><p class="quiet">They scan this with the phone's camera, or type the code in TrailLink under Group. Someone at home can join too, just to follow.</p>
    <div class="qrbox">${qrSvg(joinLink(g.code))}</div><p class="bigcode">${esc(g.code)}</p>
    <div class="btns"><button class="primary" data-act="groupshare">Send the code</button></div>`);
}
/** A join code from a scanned QR (our link) or plain text. */
function codeFrom(text: string): string | null {
  const m = text.match(/#join=([A-Za-z0-9]{4,10})/) ?? text.trim().match(/^([A-Za-z0-9]{6})$/);
  return m ? m[1].toUpperCase() : null;
}
let scanStream: MediaStream | null = null;
function stopScan() { scanStream?.getTracks().forEach(t => t.stop()); scanStream = null; }
async function scanQr() {
  if (!community.signedIn) { toast('Sign in first (Me › Account).'); return; }
  if (!navigator.mediaDevices?.getUserMedia) { toast('This browser can\'t use the camera. Type the code instead.'); return; }
  sheet(`<h3>Scan to join</h3><p class="quiet">Point the camera at the QR code on the other rider's phone.</p><div class="scanbox"><video playsinline muted></video><i class="scanframe"></i></div>`);
  const video = document.querySelector<HTMLVideoElement>('#sheet-body video')!;
  try { scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
  catch { closeSheet(); toast('Camera not allowed. Type the code instead.'); return; }
  video.srcObject = scanStream; await video.play().catch(() => {});
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const tick = () => {
    if (!scanStream || $('#sheet').hidden || !video.isConnected) { stopScan(); return; }
    if (video.videoWidth) {
      const w = Math.min(640, video.videoWidth), h = Math.round(w * video.videoHeight / video.videoWidth);
      canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
      const hit = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
      const code = hit && codeFrom(hit.data);
      if (code) { stopScan(); navigator.vibrate?.(60); closeSheet(); if (welcomeOpen()) welcomeJoin(code); else joinByCode(code); return; }
    }
    setTimeout(tick, 200);
  };
  tick();
}
function joinByCode(code: string, follow = false) {
  if (!community.signedIn) { store.set('pendingJoin', code); toast('Sign in, and you\'ll join the group right after.'); return; }
  if (community.group?.code === code) { toast('You\'re already in this group.'); return; }
  state.groupBusy = true; renderPane();
  community.joinGroup(code).then(() => follow ? community.setWatching(true) : undefined).then(() => { toast(follow ? `You're following ${community.group?.name ?? 'the group'} from home.` : `You joined ${community.group?.name ?? 'the group'}.`); state.tab = 'group'; setPanel(true); render(); void chat.refresh(); },
    (err: Error) => toast(err.message)).finally(() => { state.groupBusy = false; renderPane(); });
}
// Opened from a join link (QR code scanned with the phone's camera, or a shared text).
{
  const m = location.hash.match(/#join=([A-Za-z0-9]{4,10})/);
  if (m) { store.set('pendingJoin', m[1].toUpperCase()); history.replaceState(null, '', location.pathname); }
}
function maybePendingJoin() {
  const code = store.get<string | null>('pendingJoin', null);
  if (!code || !community.signedIn || needWelcome()) return; // the welcome asks about the group itself
  store.set('pendingJoin', null);
  sheet(`<h3>Join this ride group?</h3><p>Group code <b class="code">${esc(code)}</b></p><div class="btns"><button data-close>Not now</button><button class="primary" data-joinnow="${esc(code)}">Join group</button></div><div class="btns"><button data-joinnow="${esc(code)}" data-follow>I'm not riding: follow from home</button></div>`);
}
document.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-joinnow]'); if (b) { closeSheet(); joinByCode(b.dataset.joinnow!, b.hasAttribute('data-follow')); } });

// ---------------------------------------------------------------- first-ride checklist
function checklistHtml(): string {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches;
  const me = community.members.find(m => m.riderId === community.uid);
  const items: [boolean, string, string][] = [
    [standalone, 'Opened from the Home Screen icon', standalone ? '' : '<button data-act="installhelp">How</button>'],
    [community.signedIn, 'Signed in', community.signedIn ? '' : '<button data-sub="account">Sign in</button>'],
    [!!state.pos, 'GPS location on', state.pos ? '' : '<span class="quiet">Allow location</span>'],
    ...(phoneCompass.asks ? [[phoneCompass.started, 'Compass on', phoneCompass.started ? '' : '<button data-act="compasson">Turn on</button>'] as [boolean, string, string]] : []),
    [!!community.group && !!me?.sharing, 'In a group, sharing location', community.group && me?.sharing ? '' : '<button data-sub="group">Open</button>'],
    [chat.pushOn, 'Safety alerts on', chat.pushOn || !chat.pushSupported ? '' : '<button data-act="pushon">Turn on</button>'],
    [savedAreas().length > 0, 'Offline map saved for the ride area', savedAreas().length ? '' : '<button data-act="offlinehelp">Save</button>'],
    [community.garage().length > 0, 'Vehicle in My garage (optional)', community.garage().length ? '' : '<button data-sub="garage">Add</button>'],
  ];
  const done = items.filter(i => i[0]).length;
  return `<details class="about checklist"><summary>${inl(ICONS.check, 16)} Ready to ride? ${done}/${items.length}</summary>
    ${items.map(([ok, label, fix]) => `<div class="ckrow${ok ? ' ok' : ''}"><i>${ok ? ICONS.check : ''}</i><span>${label}</span>${ok ? '' : fix}</div>`).join('')}
    <div class="btns"><button data-act="sharesetup">Send setup steps to a rider</button></div></details>`;
}

async function shareSetup() {
  const g = community.group;
  const text = `TrailLink setup for our ride:
1. Open ${APP_URL} in Safari (iPhone) or Chrome (Android).
2. Add it to your Home Screen (Share › Add to Home Screen) and open it from there.
3. Sign in with the 6-digit code that's emailed to you (I approve your email first: tell me which one).
4. Allow location${g ? `, then join our group: ${joinLink(g.code)} (code ${g.code})` : ', then join our group with the code I send'}.
5. In Group, turn on safety alerts.
6. Before we lose signal: Ride › Offline maps, and save the ride area.`;
  if (navigator.share) { try { await navigator.share({ title: 'TrailLink setup', text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  location.href = `sms:?&body=${encodeURIComponent(text)}`;
}

// ---------------------------------------------------------------- Get me out
interface Dest { name: string; at: LL; kind: 'start' | 'pin' | 'rider' }
function getOutDests(): Dest[] {
  const out: Dest[] = [];
  const rec = state.recording?.points[0];
  const last = state.tracks.find(t => t.endedAt && t.points.length > 1 && Date.now() - t.startedAt < 36 * 3600e3);
  if (rec) out.push({ name: 'Where this ride started', at: rec, kind: 'start' });
  else if (last) out.push({ name: `Start of ${last.name}`, at: last.points[0], kind: 'start' });
  for (const p of state.pins) if (p.kind === 'regroup' || p.kind === 'camp' || p.note) out.push({ name: pinTitle(p), at: p, kind: 'pin' });
  for (const m of community.members) if (m.pos && m.sharing && m.riderId !== community.uid) out.push({ name: m.name.replace(/\s*\(test\)/, ''), at: m.pos, kind: 'rider' });
  const here = state.pos;
  return here ? out.sort((a, b) => (a.kind === 'start' ? -1 : 0) - (b.kind === 'start' ? -1 : 0) || distanceM(here, a.at) - distanceM(here, b.at)) : out;
}
function getOutSheet() {
  if (!state.pos) { toast(NO_GPS); return; }
  const here = state.pos, dests = getOutDests();
  sheet(`<h3 class="withicon">${inl(ICONS.exit, 26)} Get me out</h3>
    <p class="quiet">Pick where to go. The route uses the trails saved on your phone and your recorded ride, so it works with no signal.</p>
    ${dests.length ? dests.slice(0, 12).map((d, i) => `<div class="row"><button class="pinmain" data-getout="${i}"><b>${esc(d.name)}</b><span class="quiet">${(distanceM(here, d.at) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(here, d.at))} · ${d.kind === 'start' ? 'where you started' : d.kind === 'rider' ? 'in your group' : 'your pin'}</span></button></div>`).join('')
      : '<p>Nowhere to go yet. Record your ride (Ride tab) so TrailLink knows where you started, or mark a regroup point at camp or the trailhead (Mark button).</p>'}`);
  getOutChoices = dests;
}
let getOutChoices: Dest[] = [];
document.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-getout]'); if (b) { const d = getOutChoices[Number(b.dataset.getout)]; closeSheet(); if (d) void startGetOut(d); } });

/** The plan being ridden (goRoute is its route), with its climb chart. */
let goPlan: { plan: Plan; pr: Profile | null } | null = null;
/** Where I am on the route I'm following. */
function routeSpot() { return goRoute && state.pos ? { done: 0, ...(goPlan ? planProgress(goRoute, state.pos, goIdx, (state.pos.speed ?? 0) > 1.5 && Number.isFinite(state.pos.heading) ? state.pos.heading! : null) : progress(goRoute, state.pos, goIdx)) } : null; }
let goRoute: Route | null = null, goDest: Dest | null = null, goIdx = 0, goRerouteAt = 0, goBusy = false;
const goFlag = new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'goflag', innerHTML: ICONS.flag }), anchor: 'bottom-left', offset: [-7, 4] /* the foot of the pole */ });
const guideEl = Object.assign(document.createElement('div'), { id: 'guide', hidden: true });
$('#mapwrap').append(guideEl);
// The guidance bar lives on the map (outside the panel), so it handles its own Stop button.
guideEl.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-act="getoutstop"]')) { e.stopPropagation(); stopGetOut(); toast('Route stopped.'); renderPane(); } });
/** Trail lines currently on the phone (saved/loaded map tiles), as [lon, lat] arrays. Closed trails are left out. */
function trailLines(): number[][][] {
  const out: number[][][] = [];
  for (const f of map.querySourceFeatures('trails', { sourceLayer: 'trails' })) {
    if (f.properties?.utv === 'closed') continue;
    const g = f.geometry;
    if (g.type === 'LineString') out.push(g.coordinates as number[][]);
    else if (g.type === 'MultiLineString') out.push(...(g.coordinates as number[][][]));
  }
  return out;
}
async function computeRoute(from: LL, to: LL): Promise<Route> {
  // Make sure the trail tiles between here and there are loaded: show both ends, wait for the map to settle.
  const b = new maplibregl.LngLatBounds([from.lon, from.lat], [from.lon, from.lat]).extend([to.lon, to.lat]);
  map.fitBounds(b, { padding: viewPad(40), maxZoom: 15, duration: 0 });
  if (map.getZoom() < 10) map.setZoom(10);
  await new Promise<void>(r => { const t = setTimeout(r, 5000); map.once('idle', () => { clearTimeout(t); r(); }); });
  const tracks = [state.recording, ...state.tracks].filter(Boolean).map(t => t!.points as LL[]);
  // Full-detail trail tiles (saved ones work offline); if none load, use what's drawn on the map.
  let [lines, roads] = await Promise.all([loadTrailLines(TRAIL_TILES, from, to), loadRoadLines(TRAIL_TILES, from, to)]);
  if (!lines.length) lines = trailLines();
  // Roads join trail systems that the trail data alone can't connect (a highway between two forests).
  const viaTrails = trailRoute(buildGraph(lines, roads), from, to);
  const viaTrack = trackRoute(tracks, from, to);
  const best = [viaTrails, viaTrack].filter((r): r is Route => !!r).sort((x, y) => x.length - y.length)[0];
  return best ?? { coords: [from, to], length: distanceM(from, to), via: 'straight' };
}
function routeGeo(): FeatureCollection {
  if (!goRoute) return { type: 'FeatureCollection', features: [] };
  const c = goRoute.coords.map(p => [p.lon, p.lat]);
  const cut = goRoute.via === 'straight' ? 0 : goRoute.straightFrom ?? c.length;
  // Split into stretches: trail (green), road (amber), straight line (dashed).
  const parts: [string, number[][]][] = [];
  for (let i = 1; i < c.length; i++) {
    const kind = i > cut || goRoute.straight?.[i] ? 'straight' : goRoute.road?.[i] ? 'road' : 'trail';
    const last = parts[parts.length - 1];
    if (last && last[0] === kind) last[1].push(c[i]); else parts.push([kind, [c[i - 1], c[i]]]);
  }
  return { type: 'FeatureCollection', features: parts.map(([via, coordinates]) => ({ type: 'Feature', properties: { via }, geometry: { type: 'LineString', coordinates } })) };
}
function drawRoute() {
  if (!map.getSource('goroute')) {
    map.addSource('goroute', { type: 'geojson', data: routeGeo() });
    map.addLayer({ id: 'goroute-casing', type: 'line', source: 'goroute', paint: { 'line-color': '#fff', 'line-width': 10, 'line-opacity': 0.9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
    map.addLayer({ id: 'goroute-line', type: 'line', source: 'goroute', paint: { 'line-color': ['case', ['==', ['get', 'via'], 'road'], '#D97706', '#16A34A'], 'line-width': 6, 'line-dasharray': ['case', ['==', ['get', 'via'], 'straight'], ['literal', [1, 1.5]], ['literal', [1, 0]]] as never }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  } else (map.getSource('goroute') as GeoJSONSource).setData(routeGeo());
}
map.on('style.load', () => { if (goRoute) setTimeout(drawRoute, 0); });
async function startGetOut(d: Dest, quiet = false) {
  if (!state.pos || goBusy) return;
  goBusy = true; goDest = d; goPlan = null;
  guideEl.hidden = false; $('#mapwrap').classList.add('guideon'); guideEl.innerHTML = '<span class="gtext"><b>Finding a route…</b></span>';
  try {
    goRoute = await computeRoute(state.pos, d.at); goIdx = 0; goRerouteAt = Date.now();
    drawRoute(); goFlag.setLngLat([d.at.lon, d.at.lat]).addTo(map);
    const mi = (goRoute.length / 1609.344).toFixed(1);
    if (!quiet) speak(`Route to ${d.name}: ${mi} miles${goRoute.via === 'straight' ? ', straight line. No trail connects, so watch the terrain' : goRoute.via === 'track' ? ', back the way you came' : goRoute.via === 'mixed' ? '. The trails don\'t connect all the way: the last part is a straight line, so look for a road' : ''}${goRoute.roadM && goRoute.roadM > 50 ? `. Includes ${(goRoute.roadM / 1609.344).toFixed(1)} miles of road, shown in orange. Check your vehicle is allowed on it` : ''}.`, true);
    state.follow = true; $('#btn-center').classList.add('active');
    map.easeTo({ center: [state.pos.lon, state.pos.lat], zoom: 15 });
    updateGuide();
  } finally { goBusy = false; }
}
function stopGetOut() {
  goRoute = null; goDest = null; goPlan = null; guideEl.hidden = true; $('#mapwrap').classList.remove('guideon'); goFlag.remove();
  (map.getSource('goroute') as GeoJSONSource | undefined)?.setData(routeGeo());
  drawHeading();
}
function updateGuide() {
  if (!goRoute || !goDest || !state.pos) return;
  const pr = routeSpot()!; goIdx = pr.index;
  if (goPlan ? pr.remaining < 40 : distanceM(state.pos, goDest.at) < 40) {
    const done = goPlan ? `That's the end of ${goDest.name}.` : `You've arrived at ${goDest.name}.`;
    speak(done, true); toast(done); stopGetOut(); return;
  }
  if (goPlan && pr.off > 150 && pr.index > 0 && Date.now() - goRerouteAt > 120000) { goRerouteAt = Date.now(); speak('You\'ve left the planned route.'); } // a plan is never replaced by a shorter way
  if (!goPlan && pr.off > 75 && Date.now() - goRerouteAt > 20000 && !goBusy) {
    goRerouteAt = Date.now(); speak('Off route. Finding a new route.'); void startGetOut(goDest, true); return;
  }
  const h = myHeading(), b = bearingDeg(state.pos, pr.ahead);
  const turn = h.source === 'map' ? b - map.getBearing() : b - h.deg;
  const mph = Math.max(state.pos.speed ?? 0, 0) > 2 ? (state.pos.speed! * 2.23694) : 10;
  const mins = Math.max(1, Math.round((pr.remaining / 1609.344) / mph * 60));
  guideEl.innerHTML = `<span class="garrow" style="rotate:${turn.toFixed(0)}deg">${ICONS.arrowUp}</span>
    <span class="gtext"><b>${goPlan && pr.off > 75 ? `${fmtDistShort(pr.off)} to the route` : `${(pr.remaining / 1609.344).toFixed(1)} mi · ${mins < 60 ? `~${mins} min` : `~${untilText(mins * 60000)}`}`}</b><span>${esc(goDest.name)} · ${goPlan ? `${goRoute.straight?.[Math.min(pr.index + 1, goRoute.coords.length - 1)] ? 'no trail on the map here: pick your own way' : 'ride plan'}${goPlan.pr ? ` · ▲ ${Math.round(climbLeft(goPlan.pr, pr.done) * FT).toLocaleString()} ft to go` : ''}` : goRoute.via === 'trails' ? (goRoute.roadM && goRoute.roadM > 50 ? `trails + ${(goRoute.roadM / 1609.344).toFixed(1)} mi road (orange)` : 'on trails') : goRoute.via === 'track' ? 'back the way you came' : goRoute.via === 'mixed' ? `trails${goRoute.roadM && goRoute.roadM > 50 ? ` + ${(goRoute.roadM / 1609.344).toFixed(1)} mi road (orange)` : ''}, then straight (dashed)` : 'straight line, no trail connects'}${pr.off > 40 ? ' · off route' : ''}</span></span>
    <button class="ibtn" data-act="getoutstop" aria-label="Stop route">${ICONS.x}</button>`;
  drawHeading();
}

async function shareGroupCode() {
  const g = community.group!;
  const text = `Join my TrailLink ride group "${g.name}": ${joinLink(g.code)} (or open TrailLink, tap Group and enter code ${g.code}).`;
  if (navigator.share) { try { await navigator.share({ title: 'TrailLink ride group', text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  location.href = `sms:?&body=${encodeURIComponent(text)}`;
}

/** Start / join forms (in the Group tab or the Riders panel). Returns true if it handled the form. */
function groupSubmit(form: HTMLFormElement): boolean {
  if (form.id !== 'groupstart' && form.id !== 'groupjoin') return false;
  const f = new FormData(form);
  state.groupBusy = true; state.groupError = ''; renderPane();
  const job = form.id === 'groupstart' ? community.createGroup(String(f.get('name') ?? '').trim()) : community.joinGroup(String(f.get('code') ?? '')).then(() => f.get('follow') ? community.setWatching(true) : undefined);
  job.then(() => toast(form.id === 'groupstart' ? 'Group started. Share the code with your riders.' : `Joined ${community.group?.name}.`),
    (err: Error) => { state.groupError = err.message; })
    .finally(() => { state.groupBusy = false; renderPane(); });
  return true;
}

// ---------------------------------------------------------------- trail badges: the badge wall
function riderStats(): RiderStats {
  const rides = state.tracks.filter(t => t.endedAt && t.points.length > 1);
  let miles = 0, climbFt = 0;
  for (const r of rides) { const st = stats(r.points); miles += st.miles; climbFt += st.gainFt; }
  return {
    rides: rides.length, miles, climbFt,
    maxRated: Math.max(0, ...community.myRatings().values()),
    trailsAdded: community.trails().filter(t => community.isMine(t)).length,
    reports: state.pins.filter(p => p.kind === 'report' || p.kind === 'hazard').length,
    clears: Object.values(community.myVotes).filter(v => v === 'cleared').length,
    groupRides: store.get('groupRides', 0),
    inColorado: rodeIn(rides, 'CO'), inUtah: rodeIn(rides, 'UT'), inTexas: rodeIn(rides, 'TX'),
    badgeTrails: Object.keys(community.awards).filter(k => k.startsWith('trail:')).length,
  };
}
/** Award anything newly earned: badge trails covered by these rides, and milestones. Shows a celebration. */
function checkBadges(rides: Track[] = [], quietIfNone = false): number {
  const fresh: { key: string; name: string; icon: BadgeIcon; color: string }[] = [];
  for (const ride of rides) for (const { trail, coverage: c } of earnedOnRide(community.badgeTrails, ride)) {
    if (community.award(`trail:${trail.id}`, { coverage: Math.round(c * 100) / 100, ride: ride.name })) fresh.push({ key: `trail:${trail.id}`, name: trail.name, icon: trail.icon, color: trail.color });
  }
  const st = riderStats();
  for (const m of MILESTONES) if (m.value(st) >= m.goal && community.award(`m:${m.key}`)) fresh.push({ key: `m:${m.key}`, name: m.name, icon: m.icon, color: m.color });
  if (fresh.length) {
    sheet(`<div class="earned"><h3>Badge${fresh.length > 1 ? 's' : ''} earned!</h3>
      <div class="earnedrow">${fresh.slice(0, 6).map(f => `<div>${badgeSvg(f.icon, f.color, 110, false, f.name)}<b>${esc(f.name)}</b></div>`).join('')}</div>
      ${fresh.length > 6 ? `<p class="quiet">…and ${fresh.length - 6} more.</p>` : ''}
      <div class="btns"><button data-close>Nice!</button><button class="primary" data-act2="seebadges">See my badges</button></div></div>`);
    if (state.tab === 'badges') renderPane();
  } else if (quietIfNone) return 0;
  return fresh.length;
}
function badgeTile(key: string, name: string, icon: BadgeIcon, color: string, sub: string, progress?: number) {
  const got = community.hasBadge(key);
  return `<button class="badge${got ? ' got' : ''}" data-badge="${esc(key)}" aria-label="${esc(name)}${got ? ', earned' : ', not earned yet'}">
    ${badgeSvg(icon, color, 76, !got)}<b>${esc(name)}</b><span>${sub}</span>
    ${!got && progress != null ? `<i class="prog"><i style="width:${Math.min(100, Math.round(progress * 100))}%"></i></i>` : ''}</button>`;
}
function badgesHtml(): string {
  const st = riderStats(), trails = community.badgeTrails;
  const earned = Object.keys(community.awards).length, total = trails.length + MILESTONES.length;
  const fmt = (n: number) => Math.floor(n).toLocaleString();
  const trailTiles = trails.map(t => {
    const a = community.awards[`trail:${t.id}`];
    return badgeTile(`trail:${t.id}`, t.name, t.icon, t.color, a ? `Earned ${new Date(a.at).toLocaleDateString()}` : t.difficulty ? `${levelOf(t.difficulty).band} · ${t.difficulty}` : 'Badge trail');
  }).join('');
  const msTiles = MILESTONES.map(m => {
    const v = m.value(st), a = community.awards[`m:${m.key}`];
    const sub = a ? `Earned ${new Date(a.at).toLocaleDateString()}` : m.goal > 1 && m.unit ? `${fmt(v)} / ${fmt(m.goal)} ${m.unit}` : m.how;
    return badgeTile(`m:${m.key}`, m.name, m.icon, m.color, sub, m.goal > 1 && m.unit ? v / m.goal : undefined);
  }).join('');
  return `<h2>Badges</h2>
    <p class="quiet"><b>${earned} of ${total}</b> badges earned</p><details class="about"><summary>${inl(ICONS.info, 16)} How to earn badge trails</summary><p class="quiet">Ride a badge trail with recording on: cover most of it and the badge is yours. Works with no signal.</p></details>
    <h2>Badge trails</h2>
    ${trails.length ? `<div class="badgegrid">${trailTiles}</div>` : `<p class="quiet">${community.signedIn ? 'No badge trails yet.' : 'Sign in (Me › Account) to see the badge trails.'}</p>`}
    ${community.isAdmin ? '<p class="quiet">Admin: to add a badge trail, tap a trail on the map, then <b>Make this a badge trail</b>.</p>' : ''}
    <h2>Milestones</h2>
    <div class="badgegrid">${msTiles}</div>
    <div class="btns"><button data-act="checkrides">Check my past rides for badges</button></div>
    <p class="quiet">Printable badges for your vehicle are coming later.</p>`;
}
function badgeSheet(key: string) {
  const a = community.awards[key];
  const earned = a ? `<p class="quiet">Earned ${new Date(a.at).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}${a.detail?.ride ? ` on ${esc(String(a.detail.ride))}` : ''}${a.detail?.coverage ? ` · rode ${Math.round(Number(a.detail.coverage) * 100)}% of it` : ''}</p>` : '';
  if (key.startsWith('trail:')) {
    const t = community.badgeTrails.find(x => `trail:${x.id}` === key); if (!t) return;
    // Best effort on rides already recorded, so riders know how close they got.
    const best = Math.max(0, ...state.tracks.filter(r => r.points.length > 1).map(r => coverage(t, r.points)));
    sheet(`<div class="earned">${badgeSvg(t.icon, t.color, 140, !a, t.name)}<h3>${esc(t.name)}</h3>
      ${t.difficulty ? `<p><span class="dchip" style="--c:${levelOf(t.difficulty).color}">${t.difficulty} · ${levelOf(t.difficulty).band}</span></p>` : ''}
      ${t.description ? `<p>${esc(t.description)}</p>` : ''}
      ${earned || `<p class="quiet">Not earned yet. Record a ride that covers at least ${t.minCoverage}% of the trail.${best > 0.02 ? ` Your best so far: ${Math.round(best * 100)}%.` : ''}</p>`}
      <div class="btns"><button data-act2="badgemap" data-id="${t.id}">Show on map</button>${community.isAdmin ? `<button data-act2="badgeedit" data-id="${t.id}">Edit</button><button class="danger" data-act2="badgeask" data-id="${t.id}">Remove</button>` : ''}<button class="primary" data-close>Done</button></div></div>`);
    return;
  }
  const m = MILESTONES.find(x => `m:${x.key}` === key); if (!m) return;
  const v = m.value(riderStats());
  sheet(`<div class="earned">${badgeSvg(m.icon, m.color, 140, !a, m.name)}<h3>${esc(m.name)}</h3><p>${esc(m.how)}.</p>
    ${earned || (m.goal > 1 && m.unit ? `<p class="quiet">So far: ${Math.floor(v).toLocaleString()} of ${m.goal.toLocaleString()} ${m.unit}.</p>` : '<p class="quiet">Not earned yet.</p>')}
    <div class="btns"><button class="primary" data-close>Done</button></div></div>`);
}
/** In trail details: is this part of a badge trail? */
function badgeRowHtml(tid?: string): string {
  if (!tid) return '';
  const t = community.badgeTrails.find(b => b.tids.includes(tid));
  if (t) {
    const got = community.hasBadge(`trail:${t.id}`);
    return `<button class="badgerow" data-badgeinfo="trail:${t.id}">${badgeSvg(t.icon, t.color, 34, !got)}<span><b>Badge trail: ${esc(t.name)}</b><br><span class="quiet">${got ? 'You earned this badge' : 'Ride it with recording on to earn the badge'}</span></span></button>`;
  }
  return community.isAdmin ? `<button class="small" data-makebadge="${esc(tid)}">${inl(ICONS.medal)} Make this a badge trail</button>` : '';
}
/** Admin: turn the tapped trail into a badge trail (its shape comes from the map data on screen). */
let badgeDraft: { id?: string; tids: string[]; geom: BadgeTrail['geom'] } | null = null;
function trailShape(tid: string): BadgeTrail['geom'] | null {
  if (tid.startsWith('RIDER:')) { const t = community.trails().find(x => `RIDER:${x.id}` === tid); return t ? { type: 'MultiLineString', coordinates: [t.coords] } : null; }
  const lines: [number, number][][] = [];
  for (const f of map.querySourceFeatures('trails', { sourceLayer: 'trails', filter: ['==', ['get', 'tid'], tid] })) {
    const g = f.geometry;
    if (g.type === 'LineString') lines.push(g.coordinates as [number, number][]);
    else if (g.type === 'MultiLineString') lines.push(...(g.coordinates as [number, number][][]));
  }
  return lines.length ? { type: 'MultiLineString', coordinates: lines } : null;
}
function badgeTrailForm(tid: string, existing?: BadgeTrail) {
  const geom = existing ? existing.geom : trailShape(tid);
  if (!geom) { toast('Zoom in on the trail so the whole route is on screen, then try again.'); return; }
  badgeDraft = { id: existing?.id, tids: existing?.tids ?? [tid], geom };
  const name = existing?.name ?? popupProps?.name ?? community.trails().find(x => `RIDER:${x.id}` === tid)?.name ?? '';
  const diff = existing?.difficulty ?? Math.round(community.scores().get(tid)?.avg ?? 0);
  const color = existing?.color ?? BADGE_TRAIL_COLORS[0], icon = existing?.icon ?? 'peak';
  sheet(`<h3>${existing ? 'Edit badge trail' : 'New badge trail'}</h3>
    <form id="badgeform" class="form">
      <label>Badge name<input name="name" required maxlength="60" value="${esc(name)}" placeholder="e.g. Black Bear Pass"></label>
      <label>Short description<textarea name="description" rows="2" maxlength="300" placeholder="What makes this trail worth a badge">${esc(existing?.description ?? '')}</textarea></label>
      <label>Difficulty<select name="difficulty"><option value="">Not set</option>${LEVELS.map(l => `<option value="${l.n}" ${l.n === diff ? 'selected' : ''}>${l.n} · ${l.band}</option>`).join('')}</select></label>
      <fieldset class="colors"><legend>Badge color</legend>${BADGE_TRAIL_COLORS.map(c => `<label class="swatch" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === color ? 'checked' : ''}><span></span></label>`).join('')}</fieldset>
      <fieldset class="colors"><legend>Badge icon</legend>${BADGE_ICONS.map(i => `<label class="iconpick"><input type="radio" name="icon" value="${i}" ${i === icon ? 'checked' : ''}>${badgeSvg(i, '#4F564C', 44)}</label>`).join('')}</fieldset>
      <label>Must ride at least<select name="min">${[60, 70, 75, 80, 90].map(n => `<option value="${n}" ${n === (existing?.minCoverage ?? 75) ? 'selected' : ''}>${n}% of the trail</option>`).join('')}</select></label>
      <p class="quiet">${geom.coordinates.length} map piece${geom.coordinates.length === 1 ? '' : 's'} · about ${(geom.coordinates.reduce((m, l) => m + lengthMiles(l), 0)).toFixed(1)} mi. If the trail continues off screen, zoom out so all of it is visible and open this again.</p>
      <div class="btns"><button type="button" data-close>Cancel</button><button class="primary">${existing ? 'Save' : 'Create badge'}</button></div>
    </form>`);
}

// ---------------------------------------------------------------- admin: approve and manage riders
const APP_URL = `${location.origin}${location.pathname}`;
const inviteText = (email: string) =>
  `You're invited to TrailLink, our group's off-road trail map. Open ${APP_URL} on your phone (Safari on an iPhone) and add it to your Home Screen. Open it from there, enter ${email}, tap "Email me a code" and type the 6-digit code from the email.`;
const shortDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '');

function loadRiders() {
  const a = state.admin; a.busy = true; a.error = '';
  community.adminRiders().then(r => { a.riders = r; }, (e: Error) => { a.error = e.message; })
    .finally(() => { a.busy = false; if (state.tab === 'admin' && !state.detail) renderPane(); });
}

function adminHtml(): string {
  const a = state.admin;
  if (!a.riders && !a.busy && !a.error) loadRiders();
  const joined = (a.riders ?? []).filter(r => r.joined_at), pending = (a.riders ?? []).filter(r => !r.joined_at);
  const row = (r: AdminRider) => {
    const tags = [r.is_admin ? 'Admin' : r.is_reviewer ? 'Reviewer' : ''].filter(Boolean).map(t => `<span class="tag">${t}</span>`).join('');
    const info = r.joined_at
      ? `Joined ${shortDate(r.joined_at)}${r.last_seen ? ` · last signed in ${shortDate(r.last_seen)}` : ''} · ${r.ratings} rating${r.ratings === 1 ? '' : 's'} · ${r.trails} trail${r.trails === 1 ? '' : 's'}`
      : `Approved ${shortDate(r.invited_at)} · hasn't signed in yet`;
    const me = r.rider_id === community.session?.user.id;
    const btns = !r.joined_at ? `<button data-invitesend="${esc(r.email)}">Send invite</button>`
      : me || r.is_admin ? ''
      : `<button data-role="${r.rider_id}" data-reviewer="${!r.is_reviewer}">${r.is_reviewer ? 'Remove reviewer' : 'Make reviewer'}</button>`;
    return `<div class="row"><div class="grow"><b>${esc(r.display_name ?? r.email)}</b> ${tags}
      <div class="quiet">${r.display_name ? `${esc(r.email)} · ` : ''}${info}</div></div>
      ${btns}${me ? '' : `<button data-removerider="${esc(r.email)}" aria-label="Remove ${esc(r.display_name ?? r.email)}" class="ibtn">${ICONS.x}</button>`}</div>`;
  };
  return `<h2>Riders <span class="tag">Admin</span></h2>
    <p class="quiet">Only people you approve here can sign in to TrailLink.</p>
    <form id="inviteform" class="form">
      <label>Approve a rider's email<input name="email" type="email" autocomplete="off" required placeholder="rider@example.com"></label>
      <div class="btns"><button class="primary" ${a.busy ? 'disabled' : ''}>Approve</button></div>
    </form>
    ${a.invited ? `<div class="card"><b>${esc(a.invited)} is approved.</b><p class="quiet">Send them the app link so they can sign in.</p>
      <div class="btns"><button class="primary" data-invitesend="${esc(a.invited)}">Send invite</button><button data-invitecopy="${esc(a.invited)}">Copy message</button></div></div>` : ''}
    ${a.error ? `<p class="quiet" style="color:var(--red)">${esc(a.error)}</p>` : ''}
    ${a.riders ? `<p class="quiet" style="margin-bottom:4px"><b>Signed up (${joined.length})</b></p>${joined.map(row).join('') || '<p class="quiet">Nobody yet.</p>'}
      ${pending.length ? `<p class="quiet" style="margin:12px 0 4px"><b>Approved, waiting to sign in (${pending.length})</b></p>${pending.map(row).join('')}` : ''}`
      : a.busy ? '<p class="quiet">Loading riders…</p>' : ''}
    <div class="btns"><button data-act="admin-refresh">Refresh list</button></div>
    <p class="quiet">Reviewers can verify or hide rider-created trails.</p>`;
}

async function sendInvite(email: string) {
  const text = inviteText(email);
  if (navigator.share) { try { await navigator.share({ title: 'TrailLink invite', text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
  location.href = `sms:?&body=${encodeURIComponent(text)}`;
}

// ---------------------------------------------------------------- rider-created trails
function riderTrailsGeo(): FeatureCollection {
  // Rider trails that are now in the official data are hidden (the official line carries their ratings and credit).
  return { type: 'FeatureCollection', features: community.trails().filter(t => !community.matches[t.id]).map(t => ({ type: 'Feature', properties: { tid: `RIDER:${t.id}`, src: 'RIDER', name: t.name, difficulty: t.difficulty }, geometry: { type: 'LineString', coordinates: t.coords } })) };
}
function refreshRiderTrails() { (map.getSource('rider-trails') as GeoJSONSource | undefined)?.setData(riderTrailsGeo()); applyRatingStates(); }
function riderTrailHtml(t: RiderTrail) {
  const l = levelOf(t.difficulty);
  const when = new Date(t.createdAt).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `<div class="tp-title">${esc(t.name)}</div>
    <div class="tp-status" style="--c:${l.color}">${l.band} · ${t.difficulty} of 10 (creator's rating)</div>
    <dl><dt>Vehicles</dt><dd>${esc(VEHICLE_FIT[t.vehicles])}</dd><dt>Length</dt><dd>${lengthMiles(t.coords).toFixed(1)} mi</dd>
      <dt>Created by</dt><dd>${esc(t.createdBy)}</dd><dt>When</dt><dd>${esc(when)}</dd>${t.notes ? `<dt>Notes</dt><dd>${esc(t.notes)}</dd>` : ''}</dl>
    ${ratingHtml(`RIDER:${t.id}`, ratingInfo(`RIDER:${t.id}`))}
    ${t.verified ? '<div class="tp-status" style="--c:#15803D">Confirmed by riders</div>' : ''}
    ${!community.isMine(t) && !t.verified ? (community.hasConfirmed(t.id) ? '<p class="quiet">You confirmed this trail. Thanks!</p>' : community.signedIn ? `<button data-confirm="${t.id}">I rode this, it's real</button>` : '<p class="quiet">Sign in (Me › Account) to confirm this trail.</p>') : ''}
    <div class="tp-src">${t.verified ? 'Added by a rider and confirmed by others.' : `Added by a rider. Not confirmed yet${t.confirmations ? ` (${t.confirmations} of 3 riders)` : ''}.`} Check that it's legal to ride before you go.</div>`;
}
function drawGeo(): FeatureCollection {
  const c = state.draw?.coords ?? [];
  return { type: 'FeatureCollection', features: [
    ...(c.length > 1 ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: c } }] : []),
    ...c.map(p => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: p } })),
  ] };
}
function refreshDraw() {
  (map.getSource('draw') as GeoJSONSource | undefined)?.setData(drawGeo());
  const bar = document.getElementById('drawbar');
  if (!state.draw) { bar?.remove(); return; }
  const html = `<b>Tap the map along the trail</b><span>${state.draw.coords.length} points · ${lengthMiles(state.draw.coords).toFixed(2)} mi</span>
    <div class="btns"><button data-draw="undo" ${state.draw.coords.length ? '' : 'disabled'}>Undo</button><button data-draw="cancel">Cancel</button><button class="primary" data-draw="done" ${state.draw.coords.length > 1 ? '' : 'disabled'}>Done</button></div>`;
  if (bar) bar.innerHTML = html;
  else { const d = document.createElement('div'); d.id = 'drawbar'; d.innerHTML = html; $('#mapwrap').appendChild(d); }
}
function addDrawPoint(p: [number, number]) { state.draw?.coords.push(p); refreshDraw(); }
function startDrawing() { popup.remove(); state.follow = false; state.draw = { coords: [] }; refreshDraw(); toast('Tap along the trail to draw it. Zoom in for accuracy.'); }
$('#mapwrap').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('#drawbar button');
  const draw = state.draw;
  if (!b || !draw) return;
  if (b.dataset.draw === 'undo') { draw.coords.pop(); refreshDraw(); }
  else if (b.dataset.draw === 'cancel') { state.draw = null; refreshDraw(); }
  else if (b.dataset.draw === 'done') { state.draw = null; refreshDraw(); newTrailForm(draw.coords); }
});

/** The new-trail form: name, difficulty, vehicles, notes. Created by and date/time are filled in automatically. */
function newTrailForm(coords: [number, number][]) {
  const me = community.me();
  const now = new Date().toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  sheet(`<h3>New trail</h3>
    <form id="trailform" class="form">
      <label>Trail name<input name="name" required maxlength="60" placeholder="e.g. Cougar Ridge connector"></label>
      <label>Difficulty
        <select name="difficulty">${LEVELS.map(l => `<option value="${l.n}" ${l.n === 3 ? 'selected' : ''}>${l.n} · ${l.band}: ${esc(l.text)}</option>`).join('')}</select></label>
      <label>Vehicles that fit<select name="vehicles">${(Object.keys(VEHICLE_FIT) as VehicleFit[]).map(k => `<option value="${k}">${VEHICLE_FIT[k]}</option>`).join('')}</select></label>
      <label>Notes<textarea name="notes" rows="3" maxlength="500" placeholder="Conditions, obstacles, gates, best direction…"></textarea></label>
      <label>Created by<input name="by" required maxlength="40" value="${esc(me?.name ?? '')}" placeholder="Your name or trail name"></label>
      <p class="quiet">${lengthMiles(coords).toFixed(1)} miles · ${coords.length} points · ${esc(now)}</p>
      <div class="btns"><button type="button" data-close>Cancel</button><button class="primary">Save trail</button></div>
    </form>`);
  pendingCoords = coords;
}
let pendingCoords: [number, number][] | null = null;

fetch(TRAIL_TILES.replace('{z}/{x}/{y}.pbf', 'meta.json')).then(r => (r.ok ? r.json() : null)).then(m => { state.trailMeta = m; refreshPanel(); setTimeout(() => void backfillSpeeds(), 8000); }).catch(() => {});
map.on('dragstart', () => { state.follow = false; $('#btn-center').classList.remove('active'); });
map.on('moveend', () => { const c = map.getCenter(); store.set('view', { c: [c.lng, c.lat], z: map.getZoom() }); });

function setBase(id: BaseMapId) {
  state.base = id; store.set('base', id);
  map.setStyle(styleFor(id));
  render();
}

function trackGeo(): FeatureCollection {
  const t = state.recording;
  return { type: 'FeatureCollection', features: t && t.points.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: t.points.map(p => [p.lon, p.lat]) } }] : [] };
}
function refreshTrack() { (map.getSource('track') as GeoJSONSource | undefined)?.setData(trackGeo()); drawElevLine(); }

// ---------------------------------------------------------------- heading arrows and the compass bar
/** A blue pointer drawn just outside a rider's dot, pointing up (the map rotates it to their heading). */
function riderArrowImage(): ImageData {
  const S = 112, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, mid = S / 2;
  g.beginPath(); g.moveTo(mid, 2); g.lineTo(mid + 15, 22); g.lineTo(mid, 17); g.lineTo(mid - 15, 22); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#2563EB'; g.fill();
  return g.getImageData(0, 0, S, S);
}
const phoneCompass = new PhoneCompass();
let headingUp = store.get('headingUp', false); // remembered between launches
/** Which way I'm heading: GPS course when moving (best on a moving vehicle), else the phone's compass, else the map. */
function myHeading(): { deg: number; source: HeadingSource } {
  const p = state.pos;
  if (p && p.heading != null && Number.isFinite(p.heading) && (p.speed ?? 0) > 1.5) return { deg: p.heading, source: 'gps' };
  if (phoneCompass.live) return { deg: phoneCompass.heading!, source: 'compass' };
  return { deg: map.getBearing(), source: 'map' };
}
const compassEl = document.createElement('div');
compassEl.id = 'compass';
compassEl.setAttribute('role', 'button');
compassEl.setAttribute('aria-label', 'Compass. Tap to turn the map with your heading.');
$('#mapwrap').append(compassEl);
let compassFrame = 0, shownDeg: number | null = null, shownAt = 0;
function drawHeading() {
  if (compassFrame) return;
  compassFrame = requestAnimationFrame(() => {
    compassFrame = 0;
    // Ease the shown heading toward the sensor (or GPS course) every frame, so the bar and the
    // heading-up map glide instead of stepping. Slower easing for GPS, which only updates once a second.
    const target = myHeading(), now = performance.now(), dt = Math.min(100, now - shownAt || 16);
    shownAt = now;
    if (shownDeg == null || target.source === 'map') shownDeg = target.deg;
    else {
      const d = ((target.deg - shownDeg + 540) % 360) - 180;
      shownDeg = (shownDeg + d * (1 - Math.exp(-dt / (target.source === 'gps' ? 450 : 160))) + 360) % 360;
      if (Math.abs(d) > 0.15) drawHeading(); else shownDeg = target.deg; // keep gliding until settled
    }
    const h = { deg: shownDeg, source: target.source };
    if (headingUp && h.source !== 'map' && Math.abs(((h.deg - map.getBearing() + 540) % 360) - 180) > 0.2) map.setBearing(h.deg);
    // My arrow: shown whenever the heading is real (GPS course or phone compass).
    const arrow = meEl.querySelector<HTMLElement>('.arrow')!;
    arrow.hidden = h.source === 'map';
    arrow.style.rotate = `${h.deg - map.getBearing()}deg`;
    arrow.classList.toggle('compass', h.source === 'compass');
    const marks: CompassMark[] = [];
    const me = state.pos;
    if (me) {
      const asking = new Set(chat.activeHelps(community.group?.id).map(h => h.riderId));
      for (const m of community.members) if (m.pos && m.sharing && m.riderId !== community.uid && !asking.has(m.riderId)) marks.push({ bearing: bearingDeg(me, m.pos), meters: distanceM(me, m.pos), label: esc(initials(m.name)), kind: 'rider', title: `${esc(m.name)} · ${(distanceM(me, m.pos) / 1609.344).toFixed(1)} mi` });
      if (goDest) marks.push({ bearing: bearingDeg(me, goDest.at), meters: distanceM(me, goDest.at), label: '', kind: 'dest', title: goDest.name });
      const spots = [...state.pins.filter(p => !isCleared(p)).map(p => ({ kind: p.kind, at: p as LL, name: pinTitle(p) })),
        ...othersPins().filter(p => p.status === 'active').map(p => ({ kind: p.kind, at: p as LL, name: sharedTitle(p) }))];
      for (const sp of spots) if (sp.kind === 'regroup' || sp.kind === 'camp') marks.push({ bearing: bearingDeg(me, sp.at), meters: distanceM(me, sp.at), label: '', kind: sp.kind, title: esc(sp.name) });
      for (const h of chat.activeHelps(community.group?.id)) { const at = h.riderId === community.uid ? null : helpSpot(h); if (at) marks.push({ bearing: bearingDeg(me, at), meters: distanceM(me, at), label: `SOS ${esc(initials(h.by))}`, kind: 'hazard', title: `${esc(h.by)} needs help` }); }
    }
    drawRadar(marks, h.deg);
    // The compass bar.
    compassEl.hidden = !state.compass;
    if (!state.compass) return;
    compassEl.innerHTML = compassHtml(h.deg, h.source, marks, compassEl.clientWidth || 260, headingUp)
      + (h.source === 'map' && phoneCompass.needsPermission ? '<span class="chint">Tap for compass</span>' : '');
  });
}
// ---------------------------------------------------------------- radar (Halo-style motion tracker)
const radarEl = Object.assign(document.createElement('div'), { id: 'radar', hidden: true });
radarEl.setAttribute('role', 'button'); radarEl.setAttribute('aria-label', 'Radar: riders around you. Tap to make it bigger or smaller.');
radarEl.innerHTML = radarFrame();
$('#mapwrap').append(radarEl);
const radarPulseStart = performance.now();
radarEl.style.setProperty('--pulse', `${PULSE_MS}ms`);
radarEl.classList.toggle('big', store.get('radarBig', false));
function drawRadar(marks: CompassMark[], heading: number) {
  // Shown when there's something to track: group riders, a regroup point, a Get-me-out destination, a help alert.
  const show = state.radar && !!state.pos && marks.length > 0;
  if (radarEl.hidden === show) { radarEl.hidden = !show; if (show) requestAnimationFrame(fitFabs); }
  if (!show) return;
  const { html, range } = radarMarks(marks, heading, radarPulseStart);
  radarEl.querySelector('.rd-marks')!.innerHTML = html;
  radarEl.querySelector('.rd-range')!.textContent = range;
}
radarEl.addEventListener('click', () => { const big = !radarEl.classList.contains('big'); radarEl.classList.toggle('big', big); store.set('radarBig', big); });
// The closed panel is a see-through ribbon over the map's edge: the map extends under it by its size.
new ResizeObserver(() => requestAnimationFrame(() => {
  const app = $('#app'), r = $('#panel').getBoundingClientRect(), m = $('#mapwrap').getBoundingClientRect();
  // Upright, the panel is a pull-up sheet over the map (always); sideways on a wide screen it's a rail beside it.
  const sheetMode = getComputedStyle($('#panel')).position === 'absolute';
  const below = sheetMode || (app.classList.contains('collapsed') && r.top >= m.bottom - 1), beside = app.classList.contains('collapsed') && r.left >= m.right - 1;
  app.style.setProperty('--rib-h', below ? `${r.height}px` : '0px');
  app.style.setProperty('--rib-w', beside && !below ? `${r.width}px` : '0px');
  map.resize();
})).observe($('#panel'));
$('#chips').addEventListener('click', e => {
  if ((e.target as HTMLElement).closest('[data-rainplay]')) { if (rain.playing) rain.stop(); else rain.play(); return; }
  if ((e.target as HTMLElement).closest('[data-flat]')) { void set3d(false); return; }
  if ((e.target as HTMLElement).closest('[data-compasson]')) { void compassOn(); return; }
  if ((e.target as HTMLElement).closest('[data-status]')) statusSheet();
});
setInterval(() => { if (state.recording) renderChips(); }, 30000);
// The scale shows only while zooming, then fades.
let scaleTimer = 0;
map.on('zoomstart', () => { clearTimeout(scaleTimer); $('#mapwrap').classList.add('zooming'); });
map.on('zoomend', () => { clearTimeout(scaleTimer); scaleTimer = window.setTimeout(() => $('#mapwrap').classList.remove('zooming'), 3000); });
if (modeLock !== 'auto') setTimeout(() => setRideMode(modeLock === 'riding'), 0);
phoneCompass.onChange = drawHeading;
map.on('rotate', drawHeading);
map.on('rotatestart', e => { if ((e as { originalEvent?: Event }).originalEvent && headingUp) { headingUp = false; store.set('headingUp', false); drawHeading(); } });
// iPhone only lets a web app read the compass after a tap, every time it opens. If you allowed it before, the first tap
// anywhere in the app turns it back on (no need to find the compass bar).
// Both events: some iPhone versions only count a finished tap.
for (const ev of ['pointerdown', 'click'] as const) document.addEventListener(ev, () => {
  if (store.get('compassAllowed', false) && !phoneCompass.started && !welcomeOpen()) void phoneCompass.start().then(ok => {
    if (ok) { drawHeading(); renderChips(); }
    else if (phoneCompass.problem === 'denied') { store.set('compassAllowed', false); renderChips(); } // not allowed anymore: say so on the map
  });
}, { capture: true });
/** Turn on the phone's compass. Only works straight from a tap. */
async function askCompass(): Promise<boolean> {
  const ok = await phoneCompass.start();
  if (ok) { store.set('compassAllowed', true); drawHeading(); }
  compassNo = phoneCompass.problem === 'denied'; renderChips();
  return ok;
}
/** Turn it on from the map, the GPS sheet or the checklist, and say how it went. */
const compassOn = async () => { const yes = await askCompass(); toast(!yes ? compassWhy() : await phoneCompass.working() ? 'Compass is on. The arrow on your dot shows which way you\'re facing.' : COMPASS_SILENT); };
compassEl.addEventListener('click', async () => {
  if (phoneCompass.needsPermission || !phoneCompass.started) {
    const ok = await askCompass();
    if (!ok) toast(`${compassWhy()} Until then the bar follows your GPS direction while you move.`);
    else if (!headingUp) { toast('Compass on. Tap the bar again to turn the map with your heading.'); drawHeading(); return; }
  }
  headingUp = !headingUp; store.set('headingUp', headingUp);
  if (!headingUp) map.rotateTo(0, { duration: 400 });
  toast(headingUp ? 'Map turns with your heading. Tap the bar again for north up.' : 'North up.');
  drawHeading();
});
// Android and desktop don't need a tap to read the compass.
if (!phoneCompass.needsPermission) void phoneCompass.start();
setInterval(drawHeading, 5000); // riders' bearings change as everyone moves

// ---------------------------------------------------------------- my position
const meEl = document.createElement('div');
meEl.className = 'me';
meEl.innerHTML = '<div class="arrow" hidden></div>';
meEl.setAttribute('aria-label', 'Your position');
const meMarker = new maplibregl.Marker({ element: meEl });

// Smooth movement, like car navigation: GPS fixes arrive about once a second, so instead of jumping the dot to each
// fix and then easing the map after it (which looked like an inchworm), the dot glides from where it is to the new
// fix over the time between fixes, and while following, the map moves with it every frame (the dot stays put on
// screen and the map scrolls under it). Big jumps (first fix, GPS catching up after a gap) snap.
const glide = { from: null as LL | null, to: null as LL | null, t0: 0, dur: 1000, lastFix: 0, raf: 0 };
function shownLL(): LL | null {
  const { from, to, t0, dur } = glide;
  if (!to) return null; if (!from) return to;
  const k = Math.min(1, (performance.now() - t0) / dur);
  return { lat: from.lat + (to.lat - from.lat) * k, lon: from.lon + (to.lon - from.lon) * k };
}
function glideFrame() {
  glide.raf = 0;
  const at = shownLL(); if (!at) return;
  meMarker.setLngLat([at.lon, at.lat]);
  if (!meMarker.getElement().isConnected) meMarker.addTo(map);
  if (state.follow && !map.isEasing() && performance.now() > tiltUntil) { map.jumpTo({ center: [at.lon, at.lat] }); if (three && !flying) hugGround(); }
  if (performance.now() - glide.t0 < glide.dur) glide.raf = requestAnimationFrame(glideFrame);
}
function glideTo(to: LL) {
  const now = performance.now(), cur = shownLL();
  const gap = glide.lastFix ? now - glide.lastFix : 0; glide.lastFix = now;
  const snap = !cur || !gap || gap > 5000 || distanceM(cur, to) > 300 || document.visibilityState !== 'visible';
  glide.from = snap ? null : cur; glide.to = to; glide.t0 = now;
  glide.dur = Math.min(Math.max(gap, 300), 2000); // end about when the next fix is due
  if (!glide.raf) glide.raf = requestAnimationFrame(glideFrame);
}
function onPosition(p: GeolocationPosition) {
  const c = p.coords;
  const wasFollowingFar = state.follow && map.getZoom() < 13;
  state.pos = { lat: c.latitude, lon: c.longitude, acc: Math.round(c.accuracy), alt: c.altitude ?? undefined, speed: c.speed ?? undefined, heading: c.heading ?? undefined, t: p.timestamp };
  glideTo({ lat: c.latitude, lon: c.longitude });
  if (!state.wx || Date.now() - state.wx.alertsAt > 5 * 60000) void refreshWx();
  drawHeading(); updateRideMode(); updateGuide(); drawGroupLine();
  if (wasFollowingFar) map.easeTo({ center: [c.longitude, c.latitude], zoom: 13, duration: 600 });
  if (state.recording) {
    const pt: Pt = { lat: c.latitude, lon: c.longitude, t: p.timestamp, alt: c.altitude ?? undefined };
    const last = state.recording.points[state.recording.points.length - 1];
    if (c.accuracy <= 50 && shouldKeep(last, pt)) { state.recording.points.push(pt); store.saveTracks(state.tracks); refreshTrack(); }
  }
  renderChips();
  if (state.tab === 'ride' && !state.scrubbing) renderPane();
  maybeSharePosition();
}

let gpsOn = false;
/** Starts watching the location; the phone asks for permission the first time. A new rider is asked in the welcome, where it's explained. */
function startGps(refused?: () => void) {
  if (gpsOn) return; gpsOn = true;
  if (!('geolocation' in navigator)) { toast('This browser has no GPS access.'); return; }
  navigator.geolocation.watchPosition(onPosition, err => {
    if (err.code === err.PERMISSION_DENIED && refused) { gpsOn = false; refused(); }
    else if (err.code === err.PERMISSION_DENIED) sheet(`<h3>Location is off</h3><p>TrailLink needs your location to show you on the map.</p><p class="quiet">iPhone: Settings › Privacy &amp; Security › Location Services › Safari Websites (or TrailLink) › While Using. Android: tap the lock icon by the address, then Permissions › Location.</p><div class="btns"><button class="primary" data-close>OK</button></div>`);
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
}

// Keep the screen on during a ride: on a phone browser, sharing and recording stop when the screen sleeps.
awake.onChange = () => renderChips();
async function applyWakeLock() {
  if (state.keepAwake && document.visibilityState === 'visible') await awake.on(); else await awake.off();
}
// iPhone can refuse the wake lock until the app has been tapped, and drops it now and then: retry on every
// tap and every 15 s while it isn't held.
document.addEventListener('pointerdown', () => { if (state.keepAwake && !awake.held) void applyWakeLock(); }, { capture: true });
setInterval(() => { if (state.keepAwake && document.visibilityState === 'visible' && !(awake.viaLock && awake.held)) void applyWakeLock(); }, 15000);
window.addEventListener('pageshow', () => { void applyWakeLock(); });
window.addEventListener('focus', () => { void applyWakeLock(); });
document.addEventListener('visibilitychange', () => { void applyWakeLock(); });

// ---------------------------------------------------------------- pins
const pinMarkers = new Map<string, maplibregl.Marker>();
function myHelpActive() { return community.signedIn && chat.activeHelps(community.group?.id).some(h => h.riderId === community.uid); }
let sosStrobing = false;
function sosOkAll() { let n = 0; for (const p of state.pins) if (p.sos && !p.sosOk) { p.sosOk = true; n++; } if (n) { store.savePins(state.pins); drawPins(); } }
function drawPins() {
  drawHeading(); // regroup points and campsites on the compass and radar
  setTimeout(clusterPins, 0);
  for (const [id, m] of pinMarkers) if (!state.pins.find(p => p.id === id)) { m.remove(); pinMarkers.delete(id); }
  for (const p of state.pins) {
    if (isCleared(p)) { pinMarkers.get(p.id)?.remove(); pinMarkers.delete(p.id); continue; }
    // Icon only on the map (names overlap); tap for details.
    const strobe = !!p.sos && !p.sosOk;
    const key = `${p.kind}:${p.report ?? ''}:${p.photos?.length ? 1 : 0}:${p.sos ? 1 : 0}${strobe ? 's' : ''}`;
    const old = pinMarkers.get(p.id);
    if (old) { old.setLngLat([p.lon, p.lat]); if (old.getElement().dataset.key === key) continue; old.remove(); }
    const el = document.createElement('button');
    el.className = `mpin ${p.kind}${p.sos ? ' sos' : ''}${strobe ? ' strobe' : ''}`;
    el.dataset.key = key;
    el.setAttribute('aria-label', pinTitle(p));
    el.innerHTML = `${strobe ? '<i class="flash" aria-hidden="true"></i>' : ''}${p.sos ? '<span class="ricon sosicon" style="--c:#EF4444;width:34px;height:34px">SOS</span>' : pinIcon(p.kind, p.report, 34)}${p.photos?.length ? `<i class="hasphoto" aria-hidden="true">${ICONS.camera}</i>` : ''}`;
    el.addEventListener('click', ev => { ev.stopPropagation(); pinSheet(p.id); });
    pinMarkers.set(p.id, new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map));
  }
}
const PIN_NAMES = { camp: 'Campsite', regroup: 'Regroup point', hazard: 'Trail problem', note: 'Note', photo: 'Photo', report: 'Trail problem' } as const;
/** Pin name; with icon=true, report pins start with their icon (for the map). */
function pinTitle(p: Pin) {
  const r = p.kind === 'report' && p.report ? REPORTS[p.report as ReportType] : null;
  return p.note || (r ? r.label : PIN_NAMES[p.kind]);
}
/** Drop a pin where you are, or at a spot picked on the map. */
function addPin(kind: Pin['kind'], note?: string, photos?: string[], at?: { lat: number; lon: number }, report?: ReportType) {
  const where = at ?? state.pos;
  if (!where) { toast(NO_GPS); return null; }
  const pin: Pin = { id: String(Date.now()), kind, lat: where.lat, lon: where.lon, t: Date.now(), note: note?.trim() || undefined, photos, report };
  state.pins.unshift(pin);
  // Hazard reports are shared with all riders. Other pins go to the ride group only if the rider turned that on.
  if (kind === 'report' || kind === 'hazard') shareOwnPin(pin, 'all');
  else if (store.get('shareNewPins', false) && community.group) shareOwnPin(pin, 'group');
  store.savePins(state.pins); drawPins(); renderPane();
  toast(`${pinTitle(pin)} pinned${at ? '' : ' here'}${pin.share === 'all' ? ' and shared with riders' : pin.share === 'group' ? ' and shared with your group' : ''}`);
  return pin;
}

// ---------------------------------------------------------------- sharing pins (hazards: all riders; others: the group, if chosen)
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`.padEnd(36, '0'));
function shareOwnPin(pin: Pin, to: 'all' | 'group') {
  if (to === 'group' && !community.group) { toast('Join a group first (Group tab).'); return; }
  pin.sid ??= newId(); pin.share = to; pin.groupId = to === 'group' ? community.group!.id : undefined;
  pushPin(pin);
}
/** Upload the pin's current spot and note (after sharing, moving or editing). Queued until there's signal. */
function pushPin(pin: Pin) {
  if (!pin.sid || !pin.share) return;
  community.sharePin({ id: pin.sid, audience: pin.share, groupId: pin.groupId ?? null, kind: pin.kind, report: pin.report, note: pin.note, lat: pin.lat, lon: pin.lon, createdAt: new Date(pin.t).toISOString(), photos: pin.photos ?? [] });
}
function unshareOwnPin(pin: Pin) { if (pin.sid) community.unsharePin(pin.sid); pin.sid = undefined; pin.share = undefined; pin.groupId = undefined; }
/** The shared copy of one of my pins (to show "cleared by ..." etc.). */
/** Hazard reports must reach other riders. Fix any of mine that never made it: made before signing in or before
 * sharing existed (no shared id), or whose upload waited in another browser (Safari vs the Home Screen app). */
const repushed = new Set<string>();
function repairHazards() {
  if (!community.signedIn || !community.sharedFetchedAt) return;
  const pending = community.pendingPinIds();
  let changed = false;
  for (const pin of state.pins) {
    const hazard = REPORT_KINDS.has(pin.kind), groupPin = pin.share === 'group' && !!pin.groupId && pin.groupId === community.group?.id;
    if (!hazard && !groupPin) continue;
    const sp = sharedOf(pin);
    if (sp) {
      if (!pin.up) { pin.up = true; changed = true; }
      const c = sp.status === 'cleared' ? (sp.clearedAt ?? new Date().toISOString()) : undefined;
      if (c !== pin.cleared) { pin.cleared = c; changed = true; }
      continue;
    }
    if (pin.sid && pending.has(pin.sid)) continue;
    if (!pin.sid) { if (hazard && !(pin.kind === 'hazard' && pin.note === 'Emergency')) { shareOwnPin(pin, 'all'); changed = true; } continue; } // old SOS pins stay private
    if (!pin.up && !repushed.has(pin.sid)) { repushed.add(pin.sid); pin.share ??= 'all'; pushPin(pin); }
  }
  if (changed) { store.savePins(state.pins); drawPins(); }
}
const isCleared = (pin: Pin) => (sharedOf(pin)?.status ?? (pin.cleared ? 'cleared' : 'active')) === 'cleared';
const sharedOf = (pin: Pin) => (pin.sid ? community.sharedPins.find(x => x.id === pin.sid) : undefined);
const myId = () => community.session?.user.id;
/** Others' pins I can see: hazard reports from all riders and pins shared with my group. */
const othersPins = () => community.sharedPins.filter(p => p.riderId !== myId());
const REPORT_KINDS = new Set(['report', 'hazard']);
function sharedTitle(p: SharedPin) {
  const r = p.report ? REPORTS[p.report as ReportType] : null;
  return p.note || (r ? r.label : PIN_NAMES[p.kind as Pin['kind']] ?? 'Pin');
}
function hazardStatus(p: SharedPin): string {
  if (p.status === 'cleared') return `Cleared by ${esc(community.nameOf(p.clearedBy))} ${p.clearedAt ? ago(p.clearedAt) : ''}`;
  const reported = `Marked by ${esc(p.riderId === myId() ? 'you' : p.by)} ${ago(p.createdAt)}`;
  return p.confirmations ? `${reported} · still there ${ago(p.lastConfirmed)} (${p.confirmations} rider${p.confirmations === 1 ? '' : 's'})` : reported;
}
function voteButtons(p: SharedPin) {
  const v = community.myVotes[p.id];
  return `<div class="btns"><button data-act2="pinvote" data-id="${p.id}" data-v="there" aria-pressed="${v === 'there'}" class="${v === 'there' ? 'on' : ''}">${inl(ICONS.thumb)} Still there</button>
    <button data-act2="pinvote" data-id="${p.id}" data-v="cleared" aria-pressed="${v === 'cleared'}" class="${v === 'cleared' ? 'on' : ''}">${inl(ICONS.check)} Cleared</button></div>`;
}
/** Someone else's pin: who shared it, when, and (for hazards) still there / cleared. */
function remotePinSheet(id: string) {
  const p = community.sharedPins.find(x => x.id === id); if (!p) return;
  const hazard = REPORT_KINDS.has(p.kind);
  sheet(`<h3 class="withicon">${pinIcon(p.kind, p.report, 36)}${esc(sharedTitle(p))}</h3>
    <p class="quiet">${hazard ? hazardStatus(p) : `Shared with your group by ${esc(p.by)} ${ago(p.createdAt)}`}${state.pos ? ` · ${(distanceM(state.pos, p) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(state.pos, p))}` : ''}</p>
    ${(p.photos ?? []).map(ph => `<figure class="pinphoto"><img data-photo="sp:${p.id}/${ph}" alt="Photo from ${esc(p.by)}"></figure>`).join('')}
    ${hazard ? `<p class="quiet">Rode past it? Let other riders know.</p>${voteButtons(p)}` : ''}
    <div class="btns"><button data-act2="gotoshared" data-id="${p.id}">Show on map</button>${community.isReviewer ? `<button class="danger" data-act2="sharedask" data-id="${p.id}">Remove for everyone</button>` : ''}<button class="primary" data-close>Done</button></div>`);
  hydratePhotos($('#sheet-body'));
}
const remoteMarkers = new Map<string, maplibregl.Marker>();
function drawRemotePins() {
  setTimeout(clusterPins, 0);
  const show = othersPins().filter(p => p.status === 'active');
  for (const [id, m] of remoteMarkers) if (!show.some(p => p.id === id)) { m.remove(); remoteMarkers.delete(id); }
  for (const p of show) {
    const key = `${p.kind}:${p.report ?? ''}:${p.photos?.length ? 1 : 0}`;
    const old = remoteMarkers.get(p.id);
    if (old) { old.setLngLat([p.lon, p.lat]); if (old.getElement().dataset.key === key) continue; old.remove(); }
    const el = document.createElement('button');
    const strobe = false;
    el.className = `mpin ${p.kind} shared${strobe ? ' strobe' : ''}`;
    el.dataset.key = key;
    el.setAttribute('aria-label', `${sharedTitle(p)}, from ${p.by}`);
    el.innerHTML = `${strobe ? '<i class="flash" aria-hidden="true"></i>' : ''}${pinIcon(p.kind, p.report, 34)}${p.photos?.length ? `<i class="hasphoto" aria-hidden="true">${ICONS.camera}</i>` : ''}`;
    el.addEventListener('click', ev => { ev.stopPropagation(); remotePinSheet(p.id); });
    remoteMarkers.set(p.id, new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map));
  }
}

// ---------------------------------------------------------------- placing and moving pins: slide the map under a crosshair
/** Anything the Mark button makes. Every kind works the same: it goes where you are (or, with no GPS, where you put the
 *  crosshair), then a card offers to move it. */
interface Mark { kind?: 'regroup' | 'camp' | 'note' | 'photo'; report?: ReportType; note?: string; photos?: string[] }
function dropMark(m: Mark, at?: { lat: number; lon: number }) {
  if (!at && !state.pos) { startPlacing({ mode: 'new', ...m }); return; }
  closeSheet(); reported(addPin(m.report ? 'report' : m.kind ?? 'note', m.note, m.photos, at, m.report));
}
type Place = ({ mode: 'new' } & Mark) | { mode: 'move'; pinId: string };
let place: Place | null = null;
function startPlacing(p: Place, center?: [number, number]) {
  closeSheet(); popup.remove(); place = p; state.follow = false;
  refreshPlaceBar();
  const at = crosshairPoint();
  if (center && at) { const mid = map.project(map.getCenter()); map.easeTo({ center, zoom: Math.max(map.getZoom(), 15), offset: [at[0] - mid.x, at[1] - mid.y] }); }
}
/** Where the crosshair's middle is on the map, in map pixels. Not the same as the map's own center: the map runs on
 *  behind the bottom bar, and the crosshair sits in the middle of the part you can see. */
function crosshairPoint(): [number, number] | null {
  const c = document.querySelector('#crosshair')?.getBoundingClientRect(), m = $('#map').getBoundingClientRect();
  return c ? [c.left + c.width / 2 - m.left, c.top + c.height / 2 - m.top] : null;
}
function refreshPlaceBar() {
  $('#placebar')?.remove(); $('#crosshair')?.remove();
  if (!place) return;
  const pin = place.mode === 'move' ? state.pins.find(x => x.id === (place as { pinId: string }).pinId) : null;
  const what = pin ? pinTitle(pin) : place.mode === 'new' && place.report ? REPORTS[place.report].label : place.mode === 'new' && place.kind ? PIN_NAMES[place.kind] : 'pin';
  $('#mapwrap').insertAdjacentHTML('beforeend', `<div id="crosshair" aria-hidden="true"></div>
    <div id="placebar"><b>${place.mode === 'move' ? `Move ${esc(what)}` : `Place ${esc(what)}`}</b><span>Slide the map until the crosshair is on the spot.</span>
    <div class="btns"><button data-place="cancel">Cancel</button><button class="primary" data-place="ok">${place.mode === 'move' ? 'Save new spot' : 'Drop pin here'}</button></div></div>`);
}
$('#mapwrap').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('#placebar button'); if (!b || !place) return;
  const p = place, spot = crosshairPoint(); place = null; refreshPlaceBar();
  if (b.dataset.place !== 'ok' || !spot) return;
  const c = map.unproject(spot), at = { lat: c.lat, lon: c.lng }; // exactly what is under the crosshair
  if (p.mode === 'move') {
    const pin = state.pins.find(x => x.id === p.pinId); if (!pin) return;
    pin.lat = at.lat; pin.lon = at.lon; pushPin(pin); store.savePins(state.pins); drawPins(); renderPane(); toast('Pin moved.');
  } else if (p.report || p.kind) dropMark(p, at);
  else pinChooser(at);
});

/** What kind of pin to drop at a picked spot. */
function pinChooser(at: { lat: number; lon: number }) {
  pendingAt = at;
  sheet(`<h3>What's here?</h3>${markGrid()}`, 'report');
}
let pendingAt: { lat: number; lon: number } | null = null;
let pendingNoteAt: { lat: number; lon: number } | null = null;
function noteSheet(at?: { lat: number; lon: number }) {
  pendingNoteAt = at ?? null;
  sheet(`<h3 class="withicon">${pinIcon('note', undefined, 36)}Note</h3><form id="noteform"><input id="notetext" maxlength="60" placeholder="e.g. Water crossing, go slow" style="width:100%;min-height:48px;border:1px solid var(--line);border-radius:12px;padding:0 12px;font-size:16px"><div class="btns"><button class="primary">Next</button><button type="button" data-close>Cancel</button></div></form>`);
}

// ---------------------------------------------------------------- marking a spot: places and trail problems (the map's Mark button)
/** Places first (short), then trail problems. */
function markGrid(): string {
  return `<p class="rg-sub">A place</p><div class="reportgrid">${(['regroup', 'camp'] as const).map(k => `<button data-act2="report" data-pinkind="${k}">${pinIcon(k, undefined, 50)}${PIN_NAMES[k]}</button>`).join('')}<button data-act2="marknote">${pinIcon('note', undefined, 50)}Note</button>${photoInput('data-newphotopin', `${pinIcon('photo', undefined, 50)}Photo`)}</div>
    <p class="quiet">${store.get('shareNewPins', false) && community.group ? 'Your group sees these.' : 'Only you see these.'}</p>
    <p class="rg-sub">A problem on the trail</p><div class="reportgrid">${REPORT_TYPES.map(k => `<button data-act2="report" data-report="${k}">${reportIcon(k, 50)}${REPORTS[k].label}</button>`).join('')}</div>
    <p class="quiet">All TrailLink riders see these.</p>`;
}
function openReport() {
  pendingAt = null;
  sheet(`<h3>Mark a spot</h3>
    <p class="quiet">${state.pos ? 'Tap one. It goes where you are, then you can move it.' : 'Waiting for GPS: you\'ll place it on the map.'}</p>
    ${markGrid()}
    <div class="btns"><button data-act2="reportplace">Put it somewhere else on the map</button></div>
    <p class="quiet">Shortcut: press and hold <b>Mark</b> to drop the one you use most.</p>`, 'report');
}
/** After a report: quick follow-ups (photo, move) without getting in the way. */
function reported(pin: Pin | null) {
  if (!pin) return;
  if (checkBadges()) return;
  sheet(`<h3 class="withicon">${pinIcon(pin.kind, pin.report, 36)}${esc(pinTitle(pin))} is on the map</h3>
    <p class="quiet">Not quite the right spot? Move it. You can add a photo${pin.kind === 'note' ? '' : ' or a name'} too.</p>
    <div class="btns">${photoInput(`data-addphoto="${pin.id}"`, `${inl(ICONS.camera)} Add photo`)}<button data-act2="pinnote" data-id="${pin.id}">${inl(ICONS.pencil)} ${pin.kind === 'note' ? 'Change text' : 'Add name'}</button></div>
    <div class="btns"><button data-act2="movepin" data-id="${pin.id}">Move it</button><button data-act2="undopin" data-id="${pin.id}">Undo</button><button class="primary" data-close>Done</button></div>`);
}

// ---------------------------------------------------------------- pin photos (kept on this phone)
function photoInputChanged(t: HTMLInputElement) {
  const files = t.files;
  if (t.hasAttribute('data-newphotopin')) void photoPin(files);
  else if (t.dataset.addphoto) void addPhotosTo(t.dataset.addphoto, files);
}
const photoInput = (attr: string, label: string, cls = '') =>
  `<label class="filebtn ${cls}">${label}<input type="file" accept="image/*" multiple ${attr}></label>`;
/** Photos taken in the last two minutes were probably just shot with the camera (not picked from the library). */
const freshlyTaken = (f: File) => Date.now() - f.lastModified < 120_000;
async function storePhotos(files: FileList | null): Promise<string[]> {
  const list = Array.from(files ?? []), ids: string[] = [];
  for (const f of list) { try { ids.push(await savePhoto(f)); } catch { toast("Couldn't save a photo. The phone may be out of space."); } }
  // New camera shots aren't in the photo library yet: offer to save them there (a browser needs one tap for this).
  const fresh = list.filter(freshlyTaken);
  if (fresh.length) {
    pendingLibrary = fresh;
    sheet(`<h3>Save to your photo library?</h3>
      <p class="quiet">${fresh.length === 1 ? 'This photo is' : `These ${fresh.length} photos are`} saved in TrailLink. Save ${fresh.length === 1 ? 'it' : 'them'} to your phone's photos too.${/iPhone|iPad/.test(navigator.userAgent) ? ' On the next screen, tap <b>Save Image</b>.' : ''}</p>
      <div class="btns"><button data-close>Not now</button><button class="primary" data-act2="savefresh">Save to Photos</button></div>`);
  }
  return ids;
}
let pendingLibrary: File[] = [];
const photoFile = (id: string, t = Date.now()) => {
  const b = loadedBlob(id);
  return b ? new File([b], `TrailLink-${new Date(t).toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${id.slice(0, 4)}.jpg`, { type: b.type || 'image/jpeg' }) : null;
};
async function libraryResult(files: File[]) {
  const r = await saveToLibrary(files);
  if (r === 'downloaded') toast('Saved to your Downloads. Open it to add it to Photos.');
  return r;
}
/** New photo pin where you are. */
async function photoPin(files: FileList | null) {
  const at = pendingAt ?? undefined; pendingAt = null;
  const ids = await storePhotos(files);
  if (ids.length) dropMark({ kind: 'photo', photos: ids }, at);
}
async function addPhotosTo(pinId: string, files: FileList | null) {
  const wasViewing = !$('#sheet').hidden && !!$('#sheet-body').querySelector('[data-pinsheet]');
  const ids = await storePhotos(files);
  const pin = state.pins.find(p => p.id === pinId);
  if (!pin || !ids.length) return;
  pin.photos = [...(pin.photos ?? []), ...ids];
  store.savePins(state.pins); drawPins(); renderPane(); pushPin(pin); // shared pins: the group sees the new photos too
  if (wasViewing && !pendingLibrary.length) pinSheet(pinId);
  toast(`${ids.length} photo${ids.length === 1 ? '' : 's'} added.`);
}

// Photos are never deleted with a pin. Taking a photo off a pin, or deleting the pin, keeps the photo here.
interface LoosePhoto { id: string; t: number; lat: number; lon: number; from: string }
let loosePhotos: LoosePhoto[] = store.get('loosePhotos', []);
function keepLoose(pin: Pin, ids: string[]) {
  loosePhotos = [...ids.map(id => ({ id, t: pin.t, lat: pin.lat, lon: pin.lon, from: pin.note || PIN_NAMES[pin.kind] })), ...loosePhotos];
  store.set('loosePhotos', loosePhotos);
}
function unpinPhoto(pinId: string, photoId: string) {
  const pin = state.pins.find(p => p.id === pinId); if (!pin) return;
  pin.photos = (pin.photos ?? []).filter(x => x !== photoId);
  keepLoose(pin, [photoId]); pushPin(pin);
  store.savePins(state.pins); drawPins(); renderPane(); pinSheet(pinId);
  toast('Photo taken off the pin. It\'s kept under "Photos without a pin".');
}
function removePin(pinId: string) {
  const pin = state.pins.find(p => p.id === pinId);
  if (pin?.sid) community.unsharePin(pin.sid);
  if (pin?.photos?.length) keepLoose(pin, pin.photos);
  state.pins = state.pins.filter(p => p.id !== pinId); store.savePins(state.pins); drawPins(); renderPane();
}
function sharedPinsHtml(): string {
  if (!community.signedIn) return '';
  const pos = state.pos, dist = (p: SharedPin) => (pos ? distanceM(pos, p) : 0);
  const row = (p: SharedPin) => `<div class="row">${REPORT_KINDS.has(p.kind) ? reportIcon(p.report, 34) : ''}<div class="grow"><b>${esc(sharedTitle(p))}</b>
    <div class="quiet">${REPORT_KINDS.has(p.kind) ? hazardStatus(p) : `From ${esc(p.by)} ${ago(p.createdAt)}`}${pos ? ` · ${(dist(p) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(pos, p))}` : ''}</div></div>
    <button data-shared="${p.id}">Open</button></div>`;
  const others = othersPins();
  const active = others.filter(p => p.status === 'active').sort((a, b) => dist(a) - dist(b));
  const hazards = active.filter(p => REPORT_KINDS.has(p.kind)), group = active.filter(p => !REPORT_KINDS.has(p.kind));
  const cleared = community.sharedPins.filter(p => p.status === 'cleared').sort((a, b) => (b.clearedAt ?? '').localeCompare(a.clearedAt ?? ''));
  const mineOf = (p: SharedPin) => state.pins.find(x => x.sid === p.id);
  const clearedRow = (p: SharedPin) => { const m = mineOf(p); return m
    ? `<div class="row">${reportIcon(p.report, 34)}<div class="grow"><b>${esc(pinTitle(m))}</b> <span class="tag">Yours</span><div class="quiet">${hazardStatus(p)}</div></div><button data-openpin="${m.id}">Open</button></div>`
    : row(p); };
  return `${group.length ? `<h2>Shared by your group</h2>${group.slice(0, 30).map(row).join('')}` : ''}
    <h2>Trail problems from riders</h2>
    ${hazards.length ? hazards.slice(0, 40).map(row).join('') : '<p class="quiet">None right now.</p>'}
    ${cleared.length ? `<details class="cleared"><summary>Cleared problems, last 30 days (${cleared.length})</summary><p class="quiet">Off the map for everyone. Open one and tap <b>Still there</b> if it's back, or delete your own.</p>${cleared.slice(0, 40).map(clearedRow).join('')}</details>` : ''}`;
}
function loosePhotosHtml(): string {
  if (!loosePhotos.length) return '';
  return `<h2>Photos without a pin</h2>
    <p class="quiet">Photos are never deleted with a pin. Tap one to save it to your phone's photos.</p>
    <div class="thumbs">${loosePhotos.map(l => `<button class="thumb" data-loose="${l.id}" aria-label="Photo from ${esc(l.from)}"><img data-photo="${l.id}" alt=""></button>`).join('')}</div>`;
}
function looseSheet(id: string) {
  const l = loosePhotos.find(x => x.id === id); if (!l) return;
  sheet(`<h3>${esc(l.from)}</h3><p class="quiet">${new Date(l.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${l.lat.toFixed(5)}, ${l.lon.toFixed(5)}</p>
    <figure class="pinphoto"><img data-photo="${l.id}" alt="Photo"></figure>
    <div class="btns"><button data-act2="savephoto" data-id="${l.id}" data-t="${l.t}">Save to Photos</button><button data-act2="looseask" data-id="${l.id}">Delete from TrailLink</button></div>
    <div class="btns"><button class="primary" data-close>Done</button></div>`);
  hydratePhotos($('#sheet-body'));
}
/** A pin with its photos, full width. Opened from the Pins tab or by tapping the pin on the map. */
function pinSheet(pinId: string) {
  const pin = state.pins.find(p => p.id === pinId); if (!pin) return;
  if (pin.sos && !pin.sosOk) {
    sheet(`<h3 class="withicon"><span class="ricon sosicon" style="--c:#EF4444;width:36px;height:36px">SOS</span>Emergency</h3>
      <p class="quiet">${new Date(pin.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${pin.lat.toFixed(5)}, ${pin.lon.toFixed(5)}</p>
      <p>${myHelpActive() ? 'Your group sees your SOS alert.' : 'Only you see this pin.'}</p>
      <div class="btns"><button class="primary" data-act2="sosok" data-id="${pin.id}">${inl(ICONS.check)} I'm OK</button><button class="getoutbtn" data-act="getout">${inl(ICONS.exit)} Get me out</button></div>`);
    return;
  }
  const when = new Date(pin.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const sp = sharedOf(pin), hazard = REPORT_KINDS.has(pin.kind);
  const sharing = hazard
    ? `<div class="card"><b>Shared with all riders</b><div class="quiet">${sp ? hazardStatus(sp) : !community.signedIn ? 'Sign in (Me › Account) to share it.' : navigator.onLine ? 'Sending to other riders… Still there / Cleared appear once it arrives.' : 'Uploads when you have signal.'}</div>${sp ? voteButtons(sp) : ''}</div>`
    : `<label class="tg"><span><b>Share with my group</b><br><span class="quiet">${pin.share === 'group' ? 'Your ride group can see this pin.' : community.group ? `Private. Turn on to show it to ${esc(community.group.name)}.` : 'Private. Join a group to share it.'}</span></span>
        <input type="checkbox" data-pinshare="${pin.id}" ${pin.share === 'group' ? 'checked' : ''} ${community.group || pin.share ? '' : 'disabled'}></label>`;
  sheet(`<div data-pinsheet="${pin.id}"><h3 class="withicon">${pinIcon(pin.kind, pin.report, 36)}${esc(pinTitle(pin))}</h3>
    <p class="quiet">${when} · ${pin.lat.toFixed(5)}, ${pin.lon.toFixed(5)}</p>
    ${sharing}
    ${(pin.photos ?? []).map(ph => `<figure class="pinphoto"><img data-photo="${ph}" alt="Pin photo">
      <div class="btns"><button class="small" data-act2="savephoto" data-id="${ph}" data-t="${pin.t}">Save to Photos</button><button class="small" data-act2="unpinphoto" data-pin="${pin.id}" data-id="${ph}">Take off pin</button></div></figure>`).join('') || '<p class="quiet">No photos yet.</p>'}
    <div class="btns">${photoInput(`data-addphoto="${pin.id}"`, `${inl(ICONS.camera)} Add photo`)}<button data-act2="pinnote" data-id="${pin.id}" data-back="1">${inl(ICONS.pencil)} ${pin.note ? 'Rename' : 'Add name'}</button><button data-act2="movepin" data-id="${pin.id}">${inl(ICONS.move)} Move it</button></div>
    <div class="btns"><button data-act2="pinshow" data-id="${pin.id}">${inl(ICONS.target)} Show on map</button><button class="danger" data-act2="pinask" data-id="${pin.id}">Delete</button></div>
    <div class="btns"><button class="primary" data-close>Done</button></div></div>`);
  hydratePhotos($('#sheet-body'));
}

// ---------------------------------------------------------------- elevation profile (Ride tab)
/** The ride in the chart: the one being recorded, else the one picked, else the latest. */
function profileRide(): Track | null {
  if (state.recording && !state.viewRide) return state.recording;
  const past = state.tracks.filter(t => t.endedAt && t.points.length > 1);
  return past.find(t => t.id === state.viewRide) ?? (state.recording ?? past[0] ?? null);
}
let shownProfile: { id: string; pr: Profile } | null = null;
function finishedRides() { return state.tracks.filter(t => t.endedAt && t.points.length > 1); }
function myRidesGeo(): FeatureCollection {
  return { type: 'FeatureCollection', features: finishedRides().map(t => ({ type: 'Feature', properties: { id: t.id }, geometry: { type: 'LineString', coordinates: t.points.map(p => [p.lon, p.lat]) } })) };
}
function applyMyRides() { if (!state.myRides) { state.viewRide = null; state.scrubI = null; scrubMarker.remove(); } afterRidePane(); for (const id of ['myrides-casing', 'myrides-line']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', state.myRides ? 'visible' : 'none'); }
function refreshMyRides() { (map.getSource('myrides') as GeoJSONSource | undefined)?.setData(myRidesGeo()); afterRidePane(); }
/** Tapping a ride on the map: highlight it and show its elevation strip, without opening the panel. */
function pickRide(id: string) {
  state.viewRide = id; state.scrubI = null; scrubMarker.remove();
  if (state.detail) { state.detail = false; tapMarker.remove(); }
  popup.remove();
  if (state.tab === 'ride' && !$('#app').classList.contains('collapsed')) renderPane(); else afterRidePane();
}
/** The ride's climb chart, on the Ride page. */
function openRide(id: string) {
  state.viewRide = id; state.scrubI = null; scrubMarker.remove(); popup.remove(); state.follow = false; $('#btn-center').classList.remove('active');
  goPage('ride'); $('#pane').scrollTop = Math.max(0, ($('#pane').querySelector<HTMLElement>('.phead')?.offsetTop ?? 0) - $('#pane').offsetTop - 8);
}
function showRide(id: string) {
  state.viewRide = id; state.scrubI = null; scrubMarker.remove(); popup.remove(); lookAtMap(); afterRidePane(); fitRide();
}
function viewRideGeo(): FeatureCollection {
  // In the Ride tab: the ride in the chart. Elsewhere: the ride you picked, until you tap the map away from it.
  // With "My recorded rides" off, only a ride you pick from the Past rides list is drawn.
  const t = state.tab === 'ride' && state.myRides ? profileRide() : state.viewRide ? state.tracks.find(x => x.id === state.viewRide) ?? null : null;
  return { type: 'FeatureCollection', features: t && t !== state.recording && t.points.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: t.points.map(p => [p.lon, p.lat]) } }] : [] };
}
/** Pins within 60 m of the ride, placed at their distance along it. */
function profileMarks(pr: Profile): ProfileMark[] {
  const out: ProfileMark[] = [];
  for (const pin of state.pins) {
    let best = -1, bd = 60;
    for (let i = 0; i < pr.lat.length; i++) { const dd = distanceM(pin, { lat: pr.lat[i], lon: pr.lon[i] }); if (dd < bd) { bd = dd; best = i; } }
    if (best < 0) continue;
    const color = pin.kind === 'report' && pin.report ? REPORTS[pin.report as ReportType]?.color ?? '#DC2626' : pin.kind === 'hazard' ? '#DC2626' : PIN_ICONS[pin.kind as keyof typeof PIN_ICONS]?.color ?? '#1F4D3A';
    out.push({ d: pr.d[best], color, label: pinTitle(pin) });
  }
  return out;
}
const fmtFt = (m: number) => `${Math.round(m * FT).toLocaleString()} ft`;
function profileHtml(): string {
  const t = profileRide();
  if (!t) return '';
  const live = t === state.recording;
  const pr = buildProfile(t.points);
  shownProfile = pr ? { id: t.id, pr } : null;
  const head = `<h2 class="phead">Elevation <span class="quiet">${live ? 'this ride so far' : esc(t.name)}</span></h2>`;
  if (!pr) return `${head}<p class="quiet">${live ? 'The elevation chart builds as you ride.' : "This ride has no elevation: the phone's GPS didn't report altitude."}</p>`;
  return `${head}
    <div class="profilebox">${profileSvg(pr, profileMarks(pr))}</div>
    <div class="preadout" id="preadout"><span class="quiet">Drag along the chart to follow the ride on the map.</span></div>
    <div class="pkey"><span class="pramp"><em>Flat</em><i></i><em>Very steep</em></span>${profileMarks(pr).length ? '<span><i class="dot"></i>Your pins</span>' : ''}</div>
    <div class="stats pstats">
      <div class="stat"><b>${Math.round(pr.climb * FT).toLocaleString()}</b><span>ft climbed</span></div>
      <div class="stat"><b>${Math.round(pr.descent * FT).toLocaleString()}</b><span>ft descended</span></div>
      <div class="stat"><b>${Math.round(pr.high * FT).toLocaleString()}</b><span>ft highest</span></div>
      <div class="stat"><b>${Math.round(pr.low * FT).toLocaleString()}</b><span>ft lowest</span></div>
      <div class="stat"><b>${Math.round(pr.steepUp)}%</b><span>steepest climb</span></div>
      <div class="stat"><b>${Math.round(-pr.steepDown)}%</b><span>steepest descent</span></div>
      <div class="stat"><b>${(pr.total / MI).toFixed(1)}</b><span>miles</span></div>
      <div class="stat"><b>${fmtDur(pr.t[pr.t.length - 1] - pr.t[0])}</b><span>total time</span></div>
    </div>
    ${live ? '' : `<div class="btns"><button data-act="fitride">${inl(ICONS.target)} Show on map</button><button data-act="flyride">${inl(ICONS.play)} Fly it in 3D</button></div>`}`;
}
/** Every length of time in the app reads the same: "45 min" or "1h 15m". */
function fmtDur(ms: number) { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`; }

const scrubEl = document.createElement('div');
scrubEl.className = 'scrubpin';
const scrubMarker = new maplibregl.Marker({ element: scrubEl });
function setScrub(i: number | null, pan = false) {
  state.scrubI = i;
  const pr = shownProfile?.pr, svg = document.querySelector<SVGSVGElement>('#pane svg.profile');
  if (i == null || !pr || !svg || i >= pr.d.length) { scrubMarker.remove(); svg?.querySelector('.scrub')?.setAttribute('hidden', ''); return; }
  const { x, y } = scrubXY(pr, i);
  const g = svg.querySelector('.scrub')!; g.removeAttribute('hidden');
  g.querySelector('.scrubline')!.setAttribute('x1', String(x)); g.querySelector('.scrubline')!.setAttribute('x2', String(x));
  g.querySelector('.scrubdot')!.setAttribute('cx', String(x)); g.querySelector('.scrubdot')!.setAttribute('cy', String(y));
  const a = Math.max(0, i - 2), b = Math.min(pr.d.length - 1, i + 2);
  const mph = pr.t[b] > pr.t[a] ? ((pr.d[b] - pr.d[a]) / ((pr.t[b] - pr.t[a]) / 1000)) * 2.23694 : 0;
  const grade = Math.round(pr.g[i]);
  $('#preadout').innerHTML = `<b>${(pr.d[i] / MI).toFixed(2)} mi</b><b>${fmtFt(pr.e[i])}</b>
    <span class="grade" style="--c:${GRADES.find(gr => Math.abs(pr.g[i]) < gr.max)!.color}">${grade > 0 ? '▲' : grade < 0 ? '▼' : ''} ${Math.abs(grade)}%</span>
    <span class="quiet">${fmtDur(pr.t[i] - pr.t[0])} in${mph >= 1 ? ` · ${Math.round(mph)} mph` : ''}</span>`;
  const ll: [number, number] = [pr.lon[i], pr.lat[i]];
  scrubMarker.setLngLat(ll);
  if (!scrubEl.isConnected) scrubMarker.addTo(map);
  if (pan && !map.getBounds().contains(ll)) { state.follow = false; $('#btn-center').classList.remove('active'); map.easeTo({ center: ll, duration: 300 }); }
}
function afterRidePane() {
  drawElevLine();
  (map.getSource('viewride') as GeoJSONSource | undefined)?.setData(viewRideGeo());
  if (state.tab !== 'ride' || !shownProfile) { scrubMarker.remove(); return; }
  if (state.scrubI != null) setScrub(state.scrubI);
}
// Padding that keeps a fitted area inside the open part of the map: below the compass and chips,
// above the SOS / chat / Report row and any panel covering the map, and clear of the side buttons.
function viewPad(extra = 16) {
  const m = $('#map').getBoundingClientRect();
  const vis = (el: Element | null) => { if (!el) return null; const r = (el as HTMLElement).getBoundingClientRect(); return r.width && r.height && r.bottom > m.top && r.top < m.bottom ? r : null; };
  let top = 0, bottom = 0, right = 0;
  for (const el of [compassEl, $('#chips'), document.querySelector('#guide'), document.querySelector('#helpbanner')]) { const r = vis(el); if (r && r.top < m.top + m.height / 2) top = Math.max(top, r.bottom - m.top); }
  for (const sel of ['#btn-sos', '#btn-report', '#chatpill', '#groupline', '#panel']) { const r = vis(document.querySelector(sel)); if (r && r.top > m.top + m.height / 2) bottom = Math.max(bottom, m.bottom - r.top); }
  const f = vis(document.querySelector('.fabs')); if (f) right = Math.max(0, m.right - f.left);
  const pad = { top: top + extra, bottom: bottom + extra, left: extra + 8, right: right + extra };
  // Tiny screens: never let the padding swallow the map.
  const h = m.height - pad.top - pad.bottom, w = m.width - pad.left - pad.right;
  if (h < 80) { const k = Math.max(0, (m.height - 80) / (pad.top + pad.bottom)); pad.top *= k; pad.bottom *= k; }
  if (w < 80) { const k = Math.max(0, (m.width - 80) / (pad.left + pad.right)); pad.left *= k; pad.right *= k; }
  return pad;
}
function fitRide() {
  const t = profileRide(); if (!t || t.points.length < 2) return;
  const b = new maplibregl.LngLatBounds();
  for (const p of t.points) b.extend([p.lon, p.lat]);
  state.follow = false; $('#btn-center').classList.remove('active');
  map.fitBounds(b, { padding: viewPad(24), duration: 600 });
}
// Drag on the chart: the dot moves along the ride on the map. Vertical swipes still scroll the panel.
function scrubFrom(e: PointerEvent) {
  const svg = (e.target as Element).closest('svg.profile'); if (!svg || !shownProfile) return;
  const r = svg.getBoundingClientRect();
  setScrub(indexAt(shownProfile.pr, distAtX(shownProfile.pr, ((e.clientX - r.left) / r.width) * PROFILE_W)), true);
}
$('#pane').addEventListener('pointerdown', e => {
  if (!(e.target as Element).closest('svg.profile')) return;
  state.scrubbing = true; (e.target as Element).setPointerCapture?.(e.pointerId); scrubFrom(e);
});
$('#pane').addEventListener('pointermove', e => { if (state.scrubbing) scrubFrom(e); });
for (const ev of ['pointerup', 'pointercancel'] as const) $('#pane').addEventListener(ev, () => { state.scrubbing = false; });

// ---------------------------------------------------------------- recording
function persistTracks() { store.saveTracks(state.tracks); refreshMyRides(); }
function startRecording() {
  const t: Track = { id: String(Date.now()), name: `Ride ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`, points: [], startedAt: Date.now() };
  state.viewRide = null; state.scrubI = null;
  state.tracks.unshift(t); state.recording = t; persistTracks(); refreshTrack(); render(); updateRecBtn();
  toast(state.keepAwake ? 'Recording. Tap Stop when you\'re done, then name the ride.' : 'Recording. Tip: turn on "Keep screen on" so recording doesn\'t pause.');
}
/** Stop asks for a name first (optional): "Campground to the falls" beats a date. Keep recording backs out. */
function askStopRecording() {
  const r = state.recording; if (!r) return;
  const st = stats(r.points);
  sheet(`<h3>Stop and save this ride?</h3>
    <p class="quiet">${st.miles.toFixed(1)} mi · ${fmtDur(Date.now() - r.startedAt)}</p>
    <form id="stopform" class="form"><label>Name the ride (optional)<input name="name" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="Campground to the waterfall"></label>
    <div class="btns"><button type="button" data-close>Keep recording</button><button class="danger">Stop and save</button></div></form>`);
}
function renameRideSheet(id: string) {
  const t = state.tracks.find(x => x.id === id); if (!t) return;
  sheet(`<h3>Name this ride</h3><p class="quiet">${esc(rideWhen(t))}</p>
    <form id="ridenameform" class="form" data-id="${t.id}"><label>Name<input name="name" maxlength="60" autocomplete="off" enterkeyhint="done" value="${t.named ? esc(t.name) : ''}" placeholder="Campground to the waterfall"></label>
    <div class="btns"><button type="button" data-close>Cancel</button><button class="primary">Save</button></div></form>`);
  setTimeout(() => $('#sheet-body').querySelector<HTMLInputElement>('input[name=name]')?.focus(), 50);
}
function setRideName(t: Track, name: string) {
  name = name.trim().slice(0, 60);
  if (name) { t.name = name; t.named = true; }
  else if (t.named) { t.name = defaultRideName(t.startedAt); t.named = false; }
}
const defaultRideName = (at: number) => `Ride ${new Date(at).toLocaleDateString()} ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
const rideWhen = (t: Track) => `${new Date(t.startedAt).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${new Date(t.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
/** Short label for the strip: the ride's name if it has one, else its date. */
const rideShort = (t: Track) => t.named ? t.name : new Date(t.startedAt).toLocaleDateString([], { month: 'short', day: 'numeric' });
function updateRecBtn() {
  const b = $('#btn-rec'), on = !!state.recording;
  b.classList.toggle('rec', on); b.querySelector('small')!.textContent = on ? 'Stop' : 'Record';
  b.setAttribute('aria-label', on ? 'Stop recording (asks first, then you can name the ride)' : 'Start recording a ride');
}
$('#btn-rec').addEventListener('click', () => { if (state.recording) askStopRecording(); else startRecording(); });
function stopRecording() {
  if (!state.recording) return;
  state.recording.endedAt = Date.now();
  if (state.recording.points.length < 2) state.tracks = state.tracks.filter(t => t !== state.recording);
  const ride = state.recording;
  state.recording = null; persistTracks(); refreshTrack(); render(); updateRecBtn();
  if (ride.points.length > 1) { const n = checkBadges([ride]); rideRecap(ride, n); void matchRideSpeeds(ride); }
  else toast('Ride too short to save (no GPS points yet).');
}
function downloadGpx(id: string) {
  const t = state.tracks.find(x => x.id === id); if (!t) return;
  const blob = new Blob([toGpx(t, state.pins.filter(p => p.t >= t.startedAt && p.t <= (t.endedAt ?? Date.now())))], { type: 'application/gpx+xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `${t.name.replace(/[^\w-]+/g, '_')}.gpx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------------------------------------------------------------- 3D map
// Flat is the normal map: 3D is for looking around and planning, starts off each time the app opens, and goes flat when a
// ride gets going. Nothing 3D is loaded until someone turns it on.
let three = false, flying: { stop: (why?: string) => void } | null = null;
const tileHeights = async (pts: LL[]) => { const h = await heights(pts), step = pts.length > 1 ? distanceM(pts[0], pts[1]) : 40; return believable(h, step) ? h : []; };
/** The hills on the map now (again after every change of map type). */
function drawTerrain() {
  const src = { type: 'raster-dem' as const, tiles: [HILL_TILES], tileSize: HILL_SIZE, maxzoom: HILL_MAXZOOM, encoding: 'terrarium' as const, attribution: HILL_CREDIT };
  if (!map.getSource('hills')) map.addSource('hills', src);
  if (!map.getSource('hillshade')) map.addSource('hillshade', { ...src, attribution: '' }); // the shading looks cleaner with a source of its own
  if (!map.getLayer('hillshade')) {
    const ls = map.getStyle().layers, i = ls.findIndex(l => l.id === 'base'), before = i >= 0 ? ls[i + 1]?.id : ls.find(l => l.type === 'symbol')?.id;
    map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'hillshade', paint: { 'hillshade-exaggeration': state.base === 'topo' || state.base === 'street' ? 0.35 : 0.15 } }, before);
  }
  map.setTerrain({ source: 'hills', exaggeration: tall() });
  map.setSky(isDark() ? { 'sky-color': '#0B1622', 'horizon-color': '#26343F', 'fog-color': '#1B2620', 'fog-ground-blend': 0.8, 'horizon-fog-blend': 0.6, 'sky-horizon-blend': 0.7 }
    : { 'sky-color': '#7DB3E0', 'horizon-color': '#E7EEF2', 'fog-color': '#E7EEF2', 'fog-ground-blend': 0.8, 'horizon-fog-blend': 0.6, 'sky-horizon-blend': 0.7 });
}
const tall = () => (store.get('tallHills', false) ? 1.6 : 1);
let tiltUntil = 0;
/** Keep the camera's idea of the ground right while the map follows you or more hills load. */
setInterval(() => { if (three && !flying && !map.isMoving() && !map.isEasing()) hugGround(); }, 400);
function hugGround() { const e = map.queryTerrainElevation(map.getCenter()); if (e && Math.abs(e - map.getCenterElevation()) > 3) map.setCenterElevation(e); }
async function set3d(on: boolean, tilt = true): Promise<boolean> {
  if (!on) flying?.stop();
  if (on === three) return true;
  if (on && !navigator.onLine) { const c = map.getCenter(); if (!await hillsSaved(c.lng, c.lat)) { toast('No signal, and the hills here aren\'t saved on this phone. Areas you save for offline include them.'); return false; } }
  three = on;
  if (on) {
    map.setMaxPitch(78); drawTerrain(); renderChips();
    // The camera has to know how high the ground is before it tilts, or it ends up under the mountains while they load.
    const c = map.getCenter(), h = (await tileHeights([{ lat: c.lat, lon: c.lng }]).catch(() => []))[0]; if (!three) return false;
    if (h != null) map.setCenterElevation(h * tall());
    if (tilt) { tiltUntil = performance.now() + 950; map.easeTo({ pitch: 62, duration: 900 }); }
     if (store.get('threeTold', 0) < 2) { store.set('threeTold', store.get('threeTold', 0) + 1); toast('Two fingers up or down tilts the map. Twist to turn it.'); } }
  else {
    map.setTerrain(null); if (map.getLayer('hillshade')) map.removeLayer('hillshade'); for (const s of ['hillshade', 'hills']) if (map.getSource(s)) map.removeSource(s);
    map.setSky(undefined as never); map.easeTo({ pitch: 0, ...(headingUp ? {} : { bearing: 0 }), duration: 600 }); setTimeout(() => { if (!three) map.setMaxPitch(60); }, 700);
  }
  renderChips(); refreshPanel(); return true;
}
/** All of a tapped trail that the map has loaded, as one line. */
function wholeTrail(p: Record<string, string>): [number, number][] {
  if (p.src === 'RIDER') return community.trails().find(t => `RIDER:${t.id}` === p.tid)?.coords ?? popupGeom[0];
  const lines = p.tid ? map.querySourceFeatures('trails', { sourceLayer: 'trails', filter: ['==', ['get', 'tid'], p.tid] }).flatMap(f => f.geometry.type === 'LineString' ? [f.geometry.coordinates as [number, number][]] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates as [number, number][][] : []) : [];
  return joinLines(lines.length ? lines : popupGeom);
}
/** Fly along a trail, a plan or a past ride, looking ahead. A touch on the map or Stop ends it. */
async function fly(name: string, line: [number, number][]) {
  flying?.stop();
  const c = line.filter((q, i) => !i || q[0] !== line[i - 1][0] || q[1] !== line[i - 1][1]);
  const ll = (q: [number, number]) => ({ lat: q[1], lon: q[0] }), D = [0]; for (let i = 1; i < c.length; i++) D.push(D[i - 1] + distanceM(ll(c[i - 1]), ll(c[i])));
  const T = D[D.length - 1] ?? 0; if (T < 150) { toast('That\'s too short to fly.'); return; }
  if (!navigator.onLine && !await hillsSaved(...c[c.length >> 1])) { toast('No signal, and the hills there aren\'t saved on this phone. Areas you save for offline include them.'); return; }
  const was3d = three; lookAtMap();
  if (!await set3d(true, false)) return;
  // 20 seconds to 2 minutes, from higher up on long ones.
  const secs = Math.max(20, Math.min(120, T / 110)), speed = T / secs, zoom = Math.max(11.8, Math.min(14.5, 14.5 - Math.log2(Math.max(1, speed / 130)))), ahead = Math.max(500, speed * 6);
  let k = 1;
  const at = (d: number): [number, number] => { d = Math.max(0, Math.min(T, d)); while (k > 1 && D[k - 1] > d) k--; while (k < D.length - 1 && D[k] < d) k++; const f = (d - D[k - 1]) / Math.max(1e-6, D[k] - D[k - 1]); return [c[k - 1][0] + (c[k][0] - c[k - 1][0]) * f, c[k - 1][1] + (c[k][1] - c[k - 1][1]) * f]; };
  const draw = () => { if (!map.getSource('fly')) map.addSource('fly', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } } }); if (!map.getLayer('fly')) map.addLayer({ id: 'fly', type: 'line', source: 'fly', paint: { 'line-color': '#FDE047', 'line-width': 6, 'line-opacity': 0.9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } }); };
  draw();
  const dot = new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'flydot' }) }).setLngLat(c[0]).addTo(map);
  const bar = Object.assign(document.createElement('div'), { id: 'flybar', innerHTML: `<span class="grow"><b>${esc(name)}</b><span></span><i><u></u></i></span><button data-flystop>Stop</button>` }); $('#mapwrap').append(bar);
  let d = 0, last = performance.now(), bear = bearingDeg(ll(at(0)), ll(at(ahead))), alt = 0, frame = 0, barAt = 0, ended = false;
  const stop = (why?: string) => {
    if (ended) return; ended = true; cancelAnimationFrame(frame); flying = null; dot.remove(); bar.remove(); $('#mapwrap').classList.remove('flying'); map.off('touchstart', touch); map.off('mousedown', touch); map.off('style.load', draw);
    if (map.getLayer('fly')) map.removeLayer('fly'); if (map.getSource('fly')) map.removeSource('fly');
    if (why === 'end') { const b = new maplibregl.LngLatBounds(); for (const q of c) b.extend(q); map.fitBounds(b, { padding: viewPad(40), pitch: 50, bearing: map.getBearing(), duration: 1500 }); }
    if (!was3d && why === 'stop') void set3d(false); else renderChips();
  };
  const touch = () => stop('touch'); map.on('touchstart', touch); map.on('mousedown', touch); map.on('style.load', draw);
  flying = { stop }; $('#mapwrap').classList.add('flying'); renderChips();
  bar.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-flystop]')) stop('stop'); });
  map.jumpTo({ center: c[0], zoom, pitch: 64, bearing: bear }); // the hills at the start load while it settles
  await new Promise<void>(r => { const t = setTimeout(r, 4000); map.once('idle', () => { clearTimeout(t); r(); }); });
  if (ended) return;
  alt = map.queryTerrainElevation(c[0]) ?? 0; last = performance.now();
  const step = (now: number) => {
    if (ended) return;
    const dt = Math.min(100, now - last); last = now; d += speed * dt / 1000;
    const here = at(d), to = bearingDeg(ll(here), ll(at(Math.min(T, d + ahead)))), e = map.queryTerrainElevation(here);
    if (d < T - 60) bear += (((to - bear + 540) % 360) - 180) * Math.min(1, dt / 1400);
    if (e != null) alt += (e - alt) * Math.min(1, dt / 500);
    map.jumpTo({ center: here, bearing: bear, pitch: 64, zoom, elevation: alt }); dot.setLngLat(here);
    if (now - barAt > 200) { barAt = now; bar.querySelector('.grow > span')!.textContent = `${(d / MI).toFixed(1)} of ${(T / MI).toFixed(1)} mi${e != null ? ` · ${Math.round(e / tall() * FT).toLocaleString()} ft` : ''}`; bar.querySelector('u')!.style.width = `${Math.min(100, d / T * 100)}%`; }
    if (d < T) frame = requestAnimationFrame(step); else stop('end');
  };
  frame = requestAnimationFrame(step);
}
/** Me › Offline maps: the hills for an area saved before they came along. */
async function saveHills(id: string) {
  const a = savedAreas().find(x => x.id === id); if (!a || state.download) return;
  if (!navigator.onLine) { toast('Saving maps needs signal.'); return; }
  const ctrl = new AbortController(); state.download = { name: `3D for ${a.name}`, done: 0, total: 1, failed: 0, ctrl }; renderPane(); downloadBar();
  const ok = await addHills(id, (done, total, failed) => { if (state.download) Object.assign(state.download, { done, total, failed }); downloadBar(); }, ctrl.signal).catch(() => false);
  state.download = null; downloadBar(); renderPane(); toast(ok ? `3D is saved for ${a.name}.` : 'The hills didn\'t all save. Try again with good signal.');
}

// ---------------------------------------------------------------- offline areas
async function saveVisibleArea() {
  const b = map.getBounds();
  const bounds = { w: b.getWest(), s: b.getSouth(), e: b.getEast(), n: b.getNorth() };
  if (map.getZoom() < 8) { toast('Zoom in to the area you will ride first.'); return; }
  await saveOffline(`${BASE_MAPS[offlineBase()].label} · ${bounds.n.toFixed(2)}, ${bounds.w.toFixed(2)}`, [bounds], Math.floor(map.getZoom()));
}
type Box = SavedArea['bounds'];
/** Street maps can't be saved: use Topo then. */
const offlineBase = () => (BASE_MAPS[state.base].offline ? state.base : 'topo');
function padBox(b: Box, m: number): Box { const y = m / 111195, x = y / Math.cos((b.n + b.s) / 2 * Math.PI / 180); return { w: b.w - x, s: b.s - y, e: b.e + x, n: b.n + y }; }
const parkBox = (): Box => { const [w, s, e, n] = parkCardAt!.box; return padBox({ w, s, e, n }, 800); };
/** The strip on the map while something is saving (the panel can be closed meanwhile). */
function downloadBar() {
  let el = document.getElementById('dlbar'); const d = state.download;
  if (!d) { el?.remove(); return; }
  if (!el) { el = Object.assign(document.createElement('div'), { id: 'dlbar' }); el.innerHTML = '<b></b><i><u></u></i><button data-dlstop>Stop</button>'; $('#mapwrap').append(el); }
  const pct = Math.round(d.done / Math.max(1, d.total) * 100);
  el.querySelector('b')!.textContent = `Saving ${d.name} · ${pct}%`; el.querySelector<HTMLElement>('u')!.style.width = `${pct}%`;
}
document.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-dlstop]')) state.download?.ctrl.abort(); });
/** Save everything needed with no signal for these boxes: base map, trails, and roads for Get me out. */
async function saveOffline(name: string, boxes: Box[], fromZ = 10): Promise<boolean> {
  if (state.download) { toast(`Still saving ${state.download.name}. Wait for that first.`); return false; }
  if (!navigator.onLine) { toast('Saving maps needs signal.'); return false; }
  const base = offlineBase(), plan = planDownload(base, boxes, fromZ, state.mvum, state.publand);
  await askToKeepStorage();
  const ctrl = new AbortController();
  state.download = { name, done: 0, total: plan.urls.length, failed: 0, ctrl };
  renderPane(); downloadBar(); toast(`Saving ${name}${base === state.base ? '' : ' (Topo map)'}. Keep the app open until it's done.`);
  let ok = false;
  try {
    await downloadArea(name, base, boxes, fromZ, state.mvum, (done, total, failed) => {
      if (state.download) Object.assign(state.download, { done, total, failed });
      if (done % 5 === 0 || done === total) { if (state.tab === 'offline') renderPane(); downloadBar(); }
    }, ctrl.signal, state.publand);
    toast(state.download && state.download.failed ? 'Some of the map didn\'t save. Try again with good signal.' : `${name} is saved for offline use.`);
    ok = !state.download?.failed;
  } catch { toast('Download stopped.'); }
  state.download = null; renderPane(); refreshPanel(); downloadBar();
  return ok;
}

function saveAround() {
  const p = state.pos; if (!p) { toast(NO_GPS); return; }
  closeSheet(); void saveOffline('10 miles around you', [padBox({ w: p.lon, s: p.lat, e: p.lon, n: p.lat }, 16093)]);
}

// ---------------------------------------------------------------- daylight: when to turn back
let day: (Daylight & { stage: DayStage; following: boolean }) | null = null;
let trailBack: { at: number; from: LL; to: LL; m: number } | null = null, dayBusy = false;
const daySaid = new Set<string>();
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** The path since this ride started: the recording, else my crumbs from the group ride (last 14 hours). */
function myPath(): { lat: number; lon: number; t?: number }[] {
  if (state.recording && state.recording.points.length > 1) return state.recording.points;
  return community.uid && crumbs ? crumbs.path(community.uid).filter(c => c.t != null && Date.now() - c.t < 14 * 3600e3) : [];
}
/** Meters back to where the ride started: the way I came, or along the trails if that's shorter. */
async function metersBack(path: LL[], p: LL): Promise<number> {
  const start = path[0], came = trackRoute([path], p, start)?.length ?? distanceM(p, start) * 1.6;
  if (came < 5000) return came;
  // Looking up the trails takes work: every 5 minutes, or after half a mile.
  if (!trailBack || Date.now() - trailBack.at > 5 * 60e3 || distanceM(trailBack.from, p) > 800 || distanceM(trailBack.to, start) > 50) {
    const at = { lat: p.lat, lon: p.lon };
    const [t, r] = await Promise.all([loadTrailLines(TRAIL_TILES, at, start), loadRoadLines(TRAIL_TILES, at, start)]);
    const way = trailRoute(buildGraph(t, r), at, start);
    trailBack = { at: Date.now(), from: at, to: { lat: start.lat, lon: start.lon }, m: way?.via === 'trails' ? way.length : Infinity };
  }
  return Math.min(came, trailBack.m);
}
/** The group is as quick as its slowest rider (only riders with 10 minutes of riding count). */
function groupPace(path: { lat: number; lon: number; t?: number }[]): number | null {
  const since = Date.now() - 90 * 60e3, all = [movingPace(path, since, distanceM)];
  for (const m of community.members) if (m.riderId !== community.uid && m.sharing && m.pos && Date.now() - Date.parse(m.pos.at) < 10 * 60e3) all.push(movingPace([...(crumbs?.path(m.riderId) ?? [])], since, distanceM));
  const known = all.filter((x): x is number => x != null);
  return known.length ? Math.min(...known) : null;
}
async function updateDaylight() {
  const p = state.pos, was = day?.stage;
  if (dayBusy) return;
  dayBusy = true;
  try {
    const sun = p && store.get('dayWarn', true) ? nextSun(p.lat, p.lon) : null;
    let next: typeof day = null;
    if (p && sun?.set && !sun.dark && sun.set - Date.now() < 14 * 3600e3) {
      const path = myPath(), spot = routeSpot();
      const back = spot ? spot.remaining : path.length > 1 ? await metersBack(path, p) : 0;
      if (back > 800) { const d = daylight(sun.set, back, groupPace(path)); next = { ...d, stage: dayStage(d, Date.now()), following: !!spot }; }
    }
    // Already on the way out: only being late is news.
    if (next?.following && next.stage !== 'late') next.stage = 'fine';
    day = next;
  } finally { dayBusy = false; }
  if (day && (day.stage === 'soon' || day.stage === 'late')) {
    const key = `${state.recording?.id ?? new Date().toDateString()}:${goDest?.name ?? ''}:${day.stage}`;
    if (!daySaid.has(key)) {
      daySaid.add(key);
      const mi = (day.back / MI).toFixed(1), how = untilText(day.takes).replace('h ', ' hours ').replace('m', ' minutes').replace(/^1 hours/, '1 hour');
      const say = day.stage === 'late'
        ? `At your group's pace you'll be back after dark. It's ${mi} miles, about ${how}, and sunset is at ${clock(day.sunset)}.`
        : `Turn back by ${clock(day.turnBy)} to be out before dark. It's ${mi} miles back, about ${how}.`;
      speak(say); toast(say); navigator.vibrate?.([200, 100, 200]);
    }
  }
  if (day?.stage !== was) renderChips();
}
setInterval(() => void updateDaylight(), 20000);
/** The short note on the screen: a chip, the line under the speed, or the dashboard row. */
function dayNote(kind: 'chip' | 'small' | 'dn'): string {
  if (!day || day.stage === 'fine') return '';
  const late = day.stage === 'late', text = late ? 'Back after dark' : Date.now() > day.turnBy ? 'Turn back now' : `Turn back by ${clock(day.turnBy)}`;
  return kind === 'chip' ? `<button class="statpill daychip${late ? ' late' : ''}" data-status>${inl(ICONS.sunset, 15)}<span>${text}</span></button>`
    : kind === 'small' ? `<small class="day${late ? ' late' : ''}">${text}</small>`
    : `<div class="dn${late ? ' late' : ''}">${inl(ICONS.sunset, 18)}<b>${text}</b><span>sunset ${clock(day.sunset)}</span></div>`;
}
function dayLine(): string {
  const d = day!, way = `${(d.back / MI).toFixed(1)} mi ${d.following ? 'to go' : 'back'}, ~${untilText(d.takes)}`;
  return d.stage === 'late' ? `Back after dark: ${way}. Sunset ${clock(d.sunset)}` : d.following ? `${way}. Sunset ${clock(d.sunset)}` : `Turn back by ${clock(d.turnBy)}: ${way}. Sunset ${clock(d.sunset)}`;
}

// ---------------------------------------------------------------- ride plans
let plans: Plan[] = store.get<Plan[]>('plans', []);
/** The plan being made: hist = how many legs each step added, so Undo takes back a whole step. */
let planning: { id?: string; name?: string; pts: [number, number][]; legs: Leg[]; hist: number[]; busy: boolean } | null = null;
let planShown: Plan | null = null, planQueue: Promise<unknown> = Promise.resolve();
const planBusy = new Set<string>(); // waiting for the climbs
const savePlans = () => store.set('plans', plans);
const findPlan = (id: string) => plans.find(p => p.id === id) ?? community.groupPlans.find(g => g.id === id)?.plan;
/** Miles an hour while moving, from my last rides (10 mph until there are any). */
function myPace(): number {
  let mi = 0, min = 0;
  for (const t of state.tracks.filter(t => t.endedAt).slice(0, 10)) { const s = stats(t.points); mi += s.miles; min += s.movingMin; }
  return mi > 5 && min > 20 ? Math.min(25, Math.max(4, mi / (min / 60))) : DEFAULT_PACE * 2.23694;
}
const planTime = (m: number) => { const min = Math.max(1, Math.round(m / MI / myPace() * 60)); return min < 60 ? `${min} min` : untilText(min * 60000); };
function planGeo(): FeatureCollection {
  const p = planning ?? planShown; if (!p) return { type: 'FeatureCollection', features: [] };
  const f: FeatureCollection['features'] = [], add = (k: string, c: [number, number][]) => f.push({ type: 'Feature', properties: { k }, geometry: { type: 'LineString', coordinates: c } });
  for (const l of p.legs) {
    if (l.s) { add('straight', l.c); continue; }
    let run: [number, number][] = [l.c[0]], kind = l.r?.[1] ? 'road' : 'trail';
    for (let i = 1; i < l.c.length; i++) { const k = l.r?.[i] ? 'road' : 'trail'; if (k !== kind) { add(kind, run); run = [l.c[i - 1]]; kind = k; } run.push(l.c[i]); }
    if (run.length > 1) add(kind, run);
  }
  const n = p.pts.length;
  p.pts.forEach((c, i) => { if (planning || i === 0 || i === n - 1) f.push({ type: 'Feature', properties: { k: i === 0 ? 'start' : i === n - 1 ? 'end' : 'mid' }, geometry: { type: 'Point', coordinates: c } }); });
  return { type: 'FeatureCollection', features: f.sort((a, b) => Number(b.properties!.k !== 'start') - Number(a.properties!.k !== 'start')) };
}
function drawPlan() { (map.getSource('plan') as GeoJSONSource | undefined)?.setData(planGeo()); planBar(); }
function planBar() {
  const bar = document.getElementById('planbar');
  if (!planning && !planShown) { bar?.remove(); return; }
  let html: string;
  if (planning) {
    const n = planning.pts.length, m = planMeters(planning.legs), last = planning.pts[n - 1], loop = n > 2 && last[0] === planning.pts[0][0] && last[1] === planning.pts[0][1];
    html = `<b>${n ? `${(m / MI).toFixed(1)} mi${planning.legs.length ? ` · ~${planTime(m)}` : ''}` : 'Tap where the ride starts'}</b>
      <span>${planning.busy ? 'Finding the trail…' : !n ? 'Zoom in and tap on a trail.' : n === 1 ? 'Now tap farther along the trail.' : loop ? 'Back at the start. Tap Done, or keep going.' : planning.legs[planning.legs.length - 1].s ? 'No trail connects those points, so that part is a straight line. Undo, or tap closer together.' : 'Keep tapping. Tap the green dot to close the loop.'}</span>
      <div class="btns"><button data-plan="undo" ${n && !planning.busy ? '' : 'disabled'}>Undo</button><button data-plan="sameback" ${planning.legs.length && !loop && !planning.busy ? '' : 'disabled'}>Same way back</button><button data-plan="cancel">Cancel</button><button class="primary" data-plan="done" ${planning.legs.length && !planning.busy ? '' : 'disabled'}>Done</button></div>`;
  } else html = `<b>${esc(planShown!.name)}</b><span>${(planShown!.m / MI).toFixed(1)} mi · ~${planTime(planShown!.m)}</span><div class="btns"><button data-plan="hide">Hide</button><button class="primary" data-plan="open" data-id="${planShown!.id}">Details</button></div>`;
  if (bar) bar.innerHTML = html;
  else $('#mapwrap').append(Object.assign(document.createElement('div'), { id: 'planbar', innerHTML: html }));
}
function startPlanning(edit?: Plan) {
  closeSheet(); popup.remove(); setPanel(false); state.follow = false; $('#btn-center').classList.remove('active'); planShown = null;
  planning = edit ? { id: edit.id, name: edit.name, pts: [...edit.pts], legs: [...edit.legs], hist: edit.legs.map(() => 1), busy: false } : { pts: [], legs: [], hist: [], busy: false };
  drawPlan();
}
function addPlanPoint(tap: [number, number]) {
  const me = planning; if (!me) return;
  planQueue = planQueue.then(async () => {
    if (planning !== me) return;
    me.busy = true; planBar();
    try {
      // How far a fingertip reaches on the map right now.
      const a = map.unproject([0, 0]), b = map.unproject([28, 0]), reach = Math.min(300, Math.max(20, distanceM({ lat: a.lat, lon: a.lng }, { lat: b.lat, lon: b.lng })));
      const near = (c: [number, number], r: number) => distanceM({ lat: c[1], lon: c[0] }, { lat: tap[1], lon: tap[0] }) < r;
      const q = me.pts.length > 1 && near(me.pts[0], reach) ? me.pts[0] : await snapTap(TRAIL_TILES, tap, reach);
      const from = me.pts[me.pts.length - 1];
      if (from && from[0] === q[0] && from[1] === q[1]) return;
      const leg = from ? await planLeg(TRAIL_TILES, from, q) : null;
      if (planning !== me) return;
      me.pts.push(q); if (leg) { me.legs.push(leg); me.hist.push(1); }
    } catch { toast('Couldn\'t load the trails there. Check your signal and tap again.'); }
    finally { me.busy = false; if (planning === me) drawPlan(); }
  });
}
function planUndo() {
  const p = planning; if (!p) return;
  if (!p.legs.length) p.pts.pop(); else for (let k = p.hist.pop() ?? 1; k > 0; k--) { p.legs.pop(); p.pts.pop(); }
  drawPlan();
}
function planSameBack() {
  const p = planning; if (!p?.legs.length) return;
  const back = [...p.legs].reverse().map((l): Leg => { const c = [...l.c].reverse(); if (l.s) return { c, s: 1 }; if (!l.r) return { c }; const r = [...l.r]; r.push(r.shift()!); return { c, r: r.reverse() }; });
  const pts = [...p.pts].reverse().slice(1); p.legs.push(...back); p.pts.push(...pts); p.hist.push(back.length); drawPlan();
}
function planNameForm() {
  const p = planning!, m = planMeters(p.legs);
  sheet(`<h3>${p.id ? 'Save changes' : 'Name this ride'}</h3><p class="quiet">${(m / MI).toFixed(1)} mi · about ${planTime(m)} of riding</p>
    <form id="planform" class="form"><label>Name<input name="name" required maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(p.name ?? '')}" placeholder="e.g. Saturday: ridge loop"></label>
    <div class="btns"><button type="button" data-plan="keep">Keep drawing</button><button class="primary">Save plan</button></div></form>`);
}
async function savePlan(name: string) {
  const d = planning; if (!d) return;
  const old = plans.find(p => p.id === d.id), p: Plan = { id: d.id ?? newId(), name: name.trim().slice(0, 60) || 'Ride plan', by: community.me()?.name, pts: d.pts, legs: d.legs, m: planMeters(d.legs), at: Date.now() };
  plans = [p, ...plans.filter(x => x !== old)]; savePlans();
  planning = null; planShown = p; drawPlan(); openPlan(p.id); renderPane();
  await climbsFor(p);
  // Already shared: the group gets the new version.
  if (community.groupPlans.some(g => g.id === p.id && g.riderId === community.uid)) void community.sharePlan(p).then(() => toast('Your group has the new version.'), () => toast('Saved here. Share it again once there\'s signal.'));
}
async function climbsFor(p: Plan) {
  if (p.el || planBusy.has(p.id)) return;
  planBusy.add(p.id); refreshPlanSheet(p.id);
  const el = await fetchElevation(planRoute(p), tileHeights, navigator.onLine).catch(() => null);
  planBusy.delete(p.id);
  if (el) { p.el = el; if (plans.includes(p)) savePlans(); }
  refreshPlanSheet(p.id);
}
function refreshPlanSheet(id: string) { if (!$('#sheet').hidden && document.querySelector(`#sheet [data-plansheet="${id}"]`)) openPlan(id); }
function openPlan(id: string) {
  const p = findPlan(id); if (!p) return;
  const mine = plans.includes(p), shared = community.groupPlans.find(g => g.id === id), pr = planProfile(p), road = roadMeters(p.legs), gap = p.legs.filter(l => l.s).reduce((a, l) => a + legM(l), 0);
  const saved = savedAreas().some(a => a.along && a.name === p.name && a.base === offlineBase());
  sheet(`<div data-plansheet="${id}"></div><h3>${esc(p.name)}</h3>
    ${!mine && shared ? `<p class="quiet">Shared by ${esc(shared.by)}</p>` : shared ? '<p class="quiet">Shared with your group</p>' : ''}
    <div class="stats"><div class="stat"><b>${(p.m / MI).toFixed(1)}</b><span>miles</span></div><div class="stat"><b>${planTime(p.m)}</b><span>riding</span></div><div class="stat"><b>${pr ? Math.round(pr.climb * FT).toLocaleString() : '–'}</b><span>ft climb</span></div><div class="stat"><b>${pr ? Math.round(pr.high * FT).toLocaleString() : '–'}</b><span>ft highest</span></div></div>
    ${pr ? `<div class="planchart">${profileSvg(pr)}</div>` : planBusy.has(id) ? '<p class="quiet">Working out the climbs…</p>' : `<div class="btns"><button data-plan="climbs" data-id="${id}">Get the climb chart</button></div>`}
    ${gap > 50 ? `<p><b>${(gap / MI).toFixed(1)} mi has no trail in the map data</b> (dashed line). Check that part before you ride it.</p>` : ''}
    ${road > 200 ? `<p class="quiet">${(road / MI).toFixed(1)} mi is on roads (orange). Check that your vehicle is allowed there.</p>` : ''}
    <p class="quiet">Time is riding only, at ${Math.round(myPace())} mph. Add time for stops, and check for closures before you go.</p>
    <div class="btns"><button class="primary" data-plan="ride" data-id="${id}">Ride it</button><button data-plan="rideback" data-id="${id}">Ride it backwards</button></div>
    <div class="btns"><button data-plan="show" data-id="${id}">${inl(ICONS.target)} Show on map</button><button data-plan="fly" data-id="${id}">${inl(ICONS.play)} Fly it in 3D</button><button data-plan="maps" data-id="${id}">${saved ? `${inl(ICONS.check)} Saved offline` : `${inl(ICONS.download)} Save for offline`}</button></div>
    ${mine ? `<div class="btns">${shared ? `<button data-plan="unshare" data-id="${id}">Stop sharing</button>` : `<button data-plan="share" data-id="${id}">Share with my group</button>`}<button data-plan="edit" data-id="${id}">Change route</button><button class="danger" data-plan="del" data-id="${id}">Delete</button></div>`
      : `<div class="btns"><button data-plan="copy" data-id="${id}">Keep a copy</button></div>`}`);
}
function showPlan(p: Plan) {
  closeSheet(); setPanel(false); planShown = p; drawPlan(); state.follow = false; $('#btn-center').classList.remove('active');
  const b = new maplibregl.LngLatBounds(); for (const l of p.legs) for (const c of l.c) b.extend(c);
  map.fitBounds(b, { padding: viewPad(50), maxZoom: 15, duration: 600 });
}
/** A climb chart for riding the plan the other way. */
function mirror(pr: Profile): Profile { const T = pr.total, r = <X>(a: X[]) => [...a].reverse(); return { ...pr, d: r(pr.d).map(d => T - d), e: r(pr.e), g: r(pr.g).map(g => -g), lat: r(pr.lat), lon: r(pr.lon), climb: pr.descent, descent: pr.climb, steepUp: -pr.steepDown, steepDown: -pr.steepUp }; }
function ridePlan(p: Plan, backwards = false) {
  if (!state.pos) { toast(NO_GPS); return; }
  if (goBusy) return;
  closeSheet(); setPanel(false); planShown = null; drawPlan();
  const pr = planProfile(p), end = backwards ? p.pts[0] : p.pts[p.pts.length - 1];
  goPlan = { plan: p, pr: pr && backwards ? mirror(pr) : pr }; climbCache.key = '';
  goRoute = planRoute(p, backwards); goDest = { name: p.name, at: { lat: end[1], lon: end[0] }, kind: 'pin' }; goIdx = 0; goRerouteAt = 0;
  guideEl.hidden = false; $('#mapwrap').classList.add('guideon'); drawRoute(); goFlag.setLngLat(end).addTo(map);
  state.follow = true; $('#btn-center').classList.add('active'); map.easeTo({ center: [state.pos.lon, state.pos.lat], zoom: Math.max(map.getZoom(), 14) });
  speak(`Following ${p.name}: ${(p.m / MI).toFixed(1)} miles.`); updateGuide(); void updateDaylight();
  if (!state.recording) toast('Following your plan. Tap Record if you want to record the ride too.');
}
let plansAsked = 0;
function plansHtml(): string {
  if (community.signedIn && Date.now() - plansAsked > 60000) { plansAsked = Date.now(); void community.fetchPlans(); }
  const row = (p: Plan, by = '') => { const pr = planProfile(p); return `<div class="row"><button class="pinmain" data-plan="open" data-id="${p.id}"><b>${esc(p.name)}</b><span class="quiet">${[`${(p.m / MI).toFixed(1)} mi`, `~${planTime(p.m)}`, pr ? `▲ ${Math.round(pr.climb * FT).toLocaleString()} ft` : '', by ? `by ${esc(by)}` : ''].filter(Boolean).join(' · ')}</span></button><button class="ibtn" data-plan="show" data-id="${p.id}" aria-label="Show ${esc(p.name)} on the map">${ICONS.target}</button></div>`; };
  const g = community.groupPlans.filter(x => !plans.some(p => p.id === x.id));
  return `<h2>Plan a ride</h2>
    <p class="quiet">Tap points on the map and the route follows the trails between them. You'll see the miles, the climbing and the time, and you can share it with your group.</p>
    <div class="btns"><button class="primary" data-act="plan">${inl(ICONS.pencil)} Plan a new ride</button></div>
    ${community.group ? `<h2>From ${esc(community.group.name)}</h2>${g.length ? g.map(x => row(x.plan, x.by)).join('') : '<p class="quiet">Nobody has shared a plan yet.</p>'}` : ''}
    <h2>My plans</h2>${plans.length ? plans.map(p => row(p)).join('') : '<p class="quiet">None yet.</p>'}`;
}
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-plan]'); if (!b || b.disabled) return;
  const act = b.dataset.plan!, id = b.dataset.id ?? '', p = findPlan(id);
  if (act === 'undo') planUndo();
  else if (act === 'sameback') planSameBack();
  else if (act === 'cancel') { planning = null; drawPlan(); }
  else if (act === 'done') planNameForm();
  else if (act === 'keep') closeSheet();
  else if (act === 'hide') { planShown = null; drawPlan(); }
  if (!p) return;
  if (act === 'open') { openPlan(id); if (!p.el) void climbsFor(p); }
  else if (act === 'climbs') void climbsFor(p).then(() => { if (!p.el) toast(navigator.onLine ? 'Couldn\'t work out the climbs. Try again in a minute.' : 'No signal, and the hills here aren\'t saved. Save the area for offline before you go.'); });
  else if (act === 'show') showPlan(p);
  else if (act === 'fly') void fly(p.name, planRoute(p).coords.map(c => [c.lon, c.lat]));
  else if (act === 'ride' || act === 'rideback') ridePlan(p, act === 'rideback');
  else if (act === 'maps') { closeSheet(); void saveOffline(p.name, corridor(planRoute(p)), 9); }
  else if (act === 'edit') { startPlanning(p); showPlanBounds(p); }
  else if (act === 'copy') { const c: Plan = { ...p, id: newId(), at: Date.now() }; plans = [c, ...plans]; savePlans(); openPlan(c.id); renderPane(); toast('Saved to your plans.'); }
  else if (act === 'del') ask(`Delete ${esc(p.name)}?`, community.groupPlans.some(g => g.id === id) ? 'Your group won\'t see it anymore either.' : 'The plan is gone from your phone and your backup.', 'Delete', 'delplan', id);
  else if (act === 'share') {
    b.disabled = true;
    void community.sharePlan(p).then(() => { chat.send('text', `Shared a ride plan: ${p.name} (${(p.m / MI).toFixed(1)} mi). See Ride › Plan a ride.`); toast('Shared with your group.'); openPlan(id); }, (err: Error) => { b.disabled = false; toast(err.message); });
  } else if (act === 'unshare') void community.unsharePlan(id).then(() => { openPlan(id); toast('Your group no longer sees it.'); }, (err: Error) => toast(err.message));
});
function showPlanBounds(p: Plan) { const b = new maplibregl.LngLatBounds(); for (const c of p.pts) b.extend(c); map.fitBounds(b, { padding: viewPad(60), maxZoom: 15, duration: 0 }); }
document.addEventListener('submit', e => { const f = e.target as HTMLFormElement; if (f.id !== 'planform') return; e.preventDefault(); void savePlan(String(new FormData(f).get('name') ?? '')); });

// ---------------------------------------------------------------- UI
/** Errors from the phone or the database, in plain words. */
const plain = (msg: string) => /failed to fetch|load failed|networkerror|network request|timed? ?out/i.test(msg) ? 'Couldn\'t connect. Check your signal and try again.' : /jwt|row-level security|PGRST|violates|schema cache|duplicate key/i.test(msg) ? 'That didn\'t work. Try again in a minute.' : msg;
function toast(msg: string) {
  const t = $('#toast'); t.textContent = plain(msg); t.hidden = false;
  const w = document.getElementById('wmsg'); if (w) w.textContent = plain(msg); // the welcome covers the map
  clearTimeout((toast as unknown as { h?: number }).h);
  (toast as unknown as { h?: number }).h = window.setTimeout(() => { t.hidden = true; }, 4500);
}
/** Pop-ups share one minimal layout: a close X at the top right instead of Done / Cancel / OK buttons. */
const CLOSE_ONLY = /<button(?: type="button")?(?: class="primary")? data-close>(?:Done|Close|Cancel|OK|Got it|Nice!|Not now)<\/button>/g;
function framed(html: string) {
  return `<button class="ibtn sheetx" data-close aria-label="Close">${ICONS.x}</button>${html.replace(CLOSE_ONLY, '').replace(/<div class="btns">\s*<\/div>/g, '')}`;
}
function sheet(html: string, cls = '') {
  const s = $('#sheet'), body = $('#sheet-body');
  state.panel = null;
  body.className = `dialog ${cls}`; body.innerHTML = framed(html); s.hidden = false;
  body.querySelector<HTMLElement>('button')?.focus();
}
function closeSheet() { $('#sheet').hidden = true; state.panel = null; }
$('#sheet').addEventListener('click', e => { const t = e.target as HTMLElement; if (t.id === 'sheet' || t.closest('[data-close]')) closeSheet(); });

/** One status pill: a dot each for signal, GPS and recording, plus the one thing worth reading. Tap for details. */
/** On the map while stopped: one tap to tell the group why. */
function stoppedChip(): string {
  if (!community.signedIn || !community.group || community.watching || rideMode) return '';
  const mine = statusOf(community.uid);
  if (mine) return `<button class="statpill stopchip ${mine.kind}" data-stopped>${inl(ICONS[mine.kind], 15)}<span>${mine.text}</span></button>`;
  return (state.pos?.speed ?? 0) > 0.7 ? '' : `<button class="statpill stopchip" data-stopped><span>Stopped?</span></button>`;
}
const COMPASS_SILENT = 'The compass is allowed, but the phone sends no direction. On iPhone, turn on Settings › Privacy & Security › Location Services › System Services › Compass Calibration.';
/** What to do when the compass didn't turn on. */
const compassWhy = () => phoneCompass.problem === 'notap' ? 'The phone didn\'t take that tap. Tap it once more.' : `The iPhone won't share its compass right now. Close ${standalone() ? 'TrailLink' : 'Safari'} completely (swipe it away), open it again, and tap Allow when it asks.`;
/** Said no this time: phones don't ask twice before the app is opened again, so the map stops offering it. */
let compassNo = false;
/** On the map while the phone's compass is off: without it the arrow on your dot disappears when you stop. One tap turns it on. */
const compassChip = () => phoneCompass.needsPermission && !store.get('compassAllowed', false) && !compassNo && !rideMode && state.pos
  ? `<button class="statpill compasschip" data-compasson aria-label="The compass is off. Tap to turn it on.">${inl(ICONS.compass, 15)}<span>Compass off</span></button>` : '';
/** The weather now, as a chip on the map (tap for the forecast). */
function wxPill(): string {
  const w = state.wx, h = w && Date.now() - w.at < 6 * 3600000 ? hourNow(w) : null; if (!w || !h) return '';
  const storm = stormSoon(w.hours);
  return `<button class="statpill wxpill" data-wx aria-label="Weather: ${h.temp} degrees, ${esc(h.short)}${storm ? ', thunderstorms likely' : ''}. Tap for the forecast.">${wxIcon(h.short, h.day, 16)}<span>${h.temp}°</span>${storm ? `<span class="pkstorm">${inl(ICONS.wx_storm, 14)}${new Date(storm.t).toLocaleTimeString([], { hour: 'numeric' })}</span>` : ''}</button>`;
}
function renderChips() {
  const p = state.pos, gps = !p ? 'bad' : p.acc <= 15 ? 'ok' : p.acc <= 50 ? 'warn' : 'bad';
  const sleepy = state.recording && (!state.keepAwake || !awake.held);
  const mins = state.recording ? Math.floor((Date.now() - state.recording.startedAt) / 60000) : 0;
  const mph = Math.round((p?.speed ?? 0) * 2.23694);
  const text = rideMode && p?.speed != null ? `${mph} mph${state.recording ? ' · REC' : ''}` : state.recording ? `REC ${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}` : !state.online ? 'Offline' : p ? look === 'orig' ? `GPS ±${accFt(p.acc)}` : 'GPS' : 'GPS…';
  $('#chips').innerHTML = `<button class="statpill${sleepy ? ' warn' : ''}" data-status aria-label="Status: ${state.online ? 'online' : 'offline'}, GPS ${p ? `good to ${accFt(p.acc)}` : 'searching'}${state.recording ? ', recording' : ''}${sleepy ? ', screen may sleep' : ''}. Tap for details.">
    <i class="sd ${state.online ? 'ok' : 'warn'}"></i><i class="sd ${gps}"></i>${state.recording ? '<i class="sd rec"></i>' : ''}<span>${text}</span>${sleepy ? '<b>!</b>' : ''}</button>${wxPill()}${dayNote('chip')}${stoppedChip()}${three && !flying ? `<button class="statpill flatchip" data-flat aria-label="Back to the flat map">3D ${inl(ICONS.x, 13)}</button>` : ''}${compassChip()}${backChip()}${state.rainRadar && rain.frames.length ? `<button class="statpill rainchip" data-rainplay aria-label="${rain.playing ? 'Stop the radar loop' : 'Play the last 2 hours of radar'}">${rain.playing ? ICONS.pause : ICONS.play}<span>Radar ${new Date(rain.time * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${rain.at === rain.frames.length - 1 ? ` · ${Math.max(0, Math.round((Date.now() / 1000 - rain.time) / 60))} min ago` : ''}</span></button>` : ''}`;
}
function statusSheet() {
  const p = state.pos, r = state.recording, st = r ? stats(r.points) : null;
  const row = (dot: string, name: string, val: string) => `<div class="strow"><i class="sd ${dot}"></i><b>${name}</b><span>${val}</span></div>`;
  const when = backup.lastAt ? new Date(backup.lastAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'not yet';
  sheet(`<h3>GPS and signal</h3>
    ${row(state.online ? 'ok' : 'warn', 'Signal', state.online ? 'Connected' : 'No signal: everything saves on the phone and sends later')}
    ${row(!p ? 'bad' : p.acc <= 15 ? 'ok' : p.acc <= 50 ? 'warn' : 'bad', 'GPS', p ? `Good to ${accFt(p.acc)}${p.alt != null ? ` · elevation ${Math.round(p.alt * 3.28084).toLocaleString()} ft` : ''}` : NO_GPS)}
    ${phoneCompass.asks ? row(phoneCompass.started ? 'ok' : 'warn', 'Compass', phoneCompass.live ? 'On' : phoneCompass.started ? 'Allowed, but no direction yet' : compassNo ? compassWhy() : 'Off <button class="textlink" data-act2="compasson">Turn on</button>') : ''}
    ${row(r ? 'rec' : 'off', 'Recording', r && st ? `${st.miles.toFixed(1)} mi · ${fmtDur(Date.now() - r.startedAt)} · ▲${st.gainFt.toLocaleString()} ft` : 'Not recording')}
    ${row(!state.keepAwake ? 'warn' : awake.held ? 'ok' : 'warn', 'Screen', !state.keepAwake ? 'Can sleep (see Settings)' : awake.held ? 'Kept on' : 'May sleep: tap the map once')}
    ${row(backup.lastAt ? 'ok' : 'off', 'Backup', backup.lastAt ? `Last backed up ${when}` : 'Not backed up yet')}
    ${day ? row(day.stage === 'late' ? 'bad' : day.stage === 'fine' ? 'ok' : 'warn', 'Daylight', dayLine()) : ''}
    <div class="btns">${r ? '<button class="danger" data-act2="statstop">Stop recording</button>' : '<button class="primary" data-act2="statrec">Start recording</button>'}</div>
    ${navRow(ICONS.gear, 'Settings', '', 'settings')}`);
}
/** A trail a rider added. Only your own can be deleted. */
function trailRow(t: RiderTrail, own: boolean): string {
  const on = community.matches[t.id];
  return `<div class="row"><span class="dchip" style="--c:${levelOf(t.difficulty).color}">${t.difficulty}</span><div class="grow"><b>${esc(t.name)}</b><div class="quiet">${lengthMiles(t.coords).toFixed(1)} mi · ${own ? '' : `by ${esc(t.createdBy)} · `}${new Date(t.createdAt).toLocaleDateString()}${on ? ` · now on the official map${on.name ? ` as ${esc(on.name)}` : ''}` : ''}</div></div>
    <button class="ibtn" data-showtrail="${t.id}" aria-label="Show ${esc(t.name)} on map">${ICONS.target}</button>${own ? `<button data-deltrail="${t.id}" aria-label="Delete ${esc(t.name)}" class="ibtn">${ICONS.x}</button>` : ''}</div>`;
}
/** Change the look. Each look remembers what you turned on and off on the map. */
function setLook(k: Look) {
  if (k === look) return;
  const sets = store.get<Partial<Record<Look, Extras>>>('lookSets', {});
  sets[look] = { compass: state.compass, radar: state.radar, groupLine: state.groupLine, elevLine: state.elevLine }; store.set('lookSets', sets);
  const on = sets[k] ?? extrasFor(k);
  look = k; store.set('look', k); stampLook();
  for (const x of MAP_EXTRAS) { state[x] = on[x]; store.set(x, on[x]); }
  compassEl.hidden = !state.compass; if (!state.radar) radarEl.hidden = true;
  applyMapTheme(); drawHeading(); drawGroupLine(); drawElevLine(); updateWx(); updateStrips(); render(); fitFabs(); map.resize();
  toast(`${LOOKS.find(l => l.key === k)!.name} look on.`);
}
/** Deleting always asks the same way: what goes, a button that keeps it, a red button that doesn't. */
function ask(title: string, text: string, yes: string, act2: string, id = '', no = 'Keep it') {
  sheet(`<h3>${title}</h3><p>${text}</p><div class="btns"><button data-close>${no}</button><button class="danger" data-act2="${act2}" data-id="${esc(id)}">${yes}</button></div>`);
}
const views: Record<Tab, () => string> = {
  ride() {
    const p = state.pos;
    const s = state.recording ? stats(state.recording.points) : null;
    const speed = p?.speed != null ? Math.round(p.speed * 2.23694) : null;
    const pastRides = state.tracks.filter(t => t.endedAt);
    return `
      <h2>${state.recording ? 'Recording your ride' : 'Ride'}</h2>
      <div class="stats">
        <div class="stat"><b>${speed ?? '–'}</b><span>mph</span></div>
        <div class="stat"><b>${p?.alt != null ? Math.round(p.alt * 3.28084).toLocaleString() : '–'}</b><span>ft elevation</span></div>
        <div class="stat"><b>${s ? s.miles.toFixed(1) : '–'}</b><span>miles</span></div>
        <div class="stat"><b>${s ? s.movingMin : '–'}</b><span>min moving</span></div>
      </div>
      <div class="btns">
        ${state.recording ? '<button class="danger" data-act="stop">Stop recording</button>' : '<button class="primary" data-act="record">Start recording</button>'}
      </div>
      <div class="btns">${goRoute ? '<button data-act="getoutstop">Stop route</button>' : `<button class="getoutbtn" data-act="getout">${inl(ICONS.exit)} Get me out</button>`}</div>
      ${community.group && community.signedIn ? (community.watching ? '' : backHtml()) : `<button class="navrow" data-sub="group">${ICONS.flag}<span class="grow"><b>Set a back-by time</b><span class="quiet">Someone at home is alerted if you're overdue. Start or join a group first.</span></span>${inl(ICONS.next, 18)}</button>`}
      <h2>Get ready for a ride</h2>
      ${navRow(ICONS.route, 'Plan a ride', 'Draw a route, see miles and climbs', 'plans')}
      ${navRow(ICONS.download, 'Offline maps', 'Save the map before you lose signal', 'offline')}
      ${checklistHtml()}
      ${p ? `<p class="quiet">You: ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)} · good to ${accFt(p.acc)}</p>` : '<p class="quiet">Waiting for GPS. Step into open sky.</p>'}
      ${profileHtml()}
      ${pastRides.length ? `<h2>Past rides</h2>${pastRides.slice(0, 20).map(t => { const st = stats(t.points); const on = profileRide()?.id === t.id; return `
        <div class="row ride${on ? ' on' : ''}"><button class="pinmain grow" data-recap="${t.id}"><b>${esc(t.name)}</b><span class="quiet">${t.named ? `${esc(rideWhen(t))} · ` : ''}${st.miles.toFixed(1)} mi · ${fmtDur(st.movingMin * 60000)} moving · ${st.gainFt.toLocaleString()} ft climbed</span></button>
        <button class="ibtn" data-rideshow="${t.id}" aria-label="Show ${esc(t.name)} on the map" title="Show on map">${ICONS.target}</button></div>`; }).join('')}
      <p class="quiet">Your rides stay on the map as purple lines. Tap one on the map to see its climb chart. Turn them off in Settings (My past rides).</p>` : ''}`;
  },
  trails() {
    const all = community.trails(), mine = all.filter(t => community.isMine(t)), others = all.filter(t => !community.isMine(t));
    const rides = state.tracks.filter(t => t.endedAt && t.points.length > 1);
    const rated = community.myRatings().size;
    return `
      <div class="searchbox"><input id="trailsearch" type="search" placeholder="Search trails and roads by name" aria-label="Search trails by name" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" value="${esc(trailQuery)}"><button class="searchx" data-searchclear aria-label="Clear the search">${inl(ICONS.x, 20)}</button></div>
      <div id="searchres">${searchResultsHtml()}</div>
      ${navRow(ICONS.info, 'What the colors mean', '', 'colors')}
      ${navRow(ICONS.pin, 'My pins', 'Camps, regroup points and notes', 'pins')}
      ${nearParks()}
      <h2>Add a trail</h2>
      <div class="btns"><button class="primary" data-act="draw">Draw on the map</button>
        ${rides.length ? `<select id="fromride" aria-label="Pick a past ride" style="flex:1 1 140px;min-height:44px;border-radius:12px;border:1px solid var(--line);padding:0 10px;background:var(--paper)"><option value="">From a past ride…</option>${rides.slice(0, 30).map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select>` : ''}</div>
      <h2>My trails</h2>
      ${mine.length ? mine.map(t => trailRow(t, true)).join('') : '<p class="quiet">None yet.</p>'}
      ${others.length ? `<h2>Added by other riders</h2>${others.slice(0, 30).map(t => trailRow(t, false)).join('')}` : ''}
      <h2>My ratings</h2>
      <p class="quiet">${rated ? `You've rated ${rated} trail${rated === 1 ? '' : 's'}.` : 'Tap any trail on the map and choose "Rate difficulty".'}</p>`;
  },
  plans() { return plansHtml(); },
  offline() { return offlineHtml(); },
  colors() { return legendPanelHtml(true); },
  settings() { return settingsHtml(); },
  me() {
    const open = state.pins.filter(p => !isCleared(p)).length, v = community.activeVehicle();
    return `<h2>${esc(community.me()?.name ?? 'Me')}</h2>
      ${navRow(ICONS.gear, 'Settings', 'What shows on the map, dark mode, alerts, backup', 'settings')}
      ${navRow(ICONS.pin, 'My pins', open ? `${open} on the map` : 'Camps, regroup points and notes', 'pins')}
      ${navRow(ICONS.chart, 'My stats', 'Miles, hours and climbing', 'stats')}
      ${navRow(ICONS.medal, 'Badges', '', 'badges')}
      ${navRow(ICONS.car, 'My garage', v ? esc(v.nickname) : 'Your vehicles', 'garage')}
      ${navRow(ICONS.person, 'Account', community.signedIn ? 'Name, phone number, backup, sign out' : 'Sign in', 'account')}`;
  },
  account() { return accountHtml(); },
  stats() { return statsHtml(); },
  badges() { return badgesHtml(); },
  garage() {
    return `${garageHtml()}
      <details class="about"><summary>${inl(ICONS.info, 16)} How we work out difficulty for your vehicle</summary>
      <p class="quiet">Each rating saves the vehicle it was ridden in. For yours, TrailLink starts from the riders' rating and adjusts it by how their vehicles compare: a trail rated 7 in stock vehicles may be a 4 in a full build, and the reverse.</p>
      <p class="quiet">Build score: tires and lift count most, then lockers, then skid plates and rock sliders. A winch helps you recover, not climb, so it doesn't change the score.</p>
      <p class="quiet">See it on the map: tap <b>Map</b> on the map screen, then Color trails by › For my vehicle. The ▲ harder / ▼ easier markers can be turned on there too.</p></details>`;
  },
  pins() {
    const p = state.pos;
    return `
      <h2>My pins</h2>
      <div class="btns"><button class="primary" data-act="report">${inl(ICONS.pin)} Mark a spot</button></div>
      ${state.pins.some(p => !isCleared(p)) ? state.pins.filter(p => !isCleared(p)).map(pin => {
        const d = p ? `${(distanceM(p, pin) / 1609.344).toFixed(1)} mi ${compass(bearingDeg(p, pin))}` : '';
        const ph = pin.photos ?? [];
        const sp = sharedOf(pin);
        const shareTag = sp?.status === 'cleared' ? 'Cleared' : pin.share === 'all' ? 'All riders' : pin.share === 'group' ? 'Group' : '';
        const when = ago(new Date(pin.t).toISOString());
        // One compact line: icon · name (+ distance, time, sharing) · icon buttons.
        return `<div class="pinrow"><div class="pinline">${pinIcon(pin.kind, pin.report, 32)}
          <button class="pinmain" data-openpin="${pin.id}"><b>${esc(pinTitle(pin))}</b><span class="quiet">${[d, when, ph.length ? `${inl(ICONS.camera, 14)} ${ph.length}` : '', shareTag].filter(Boolean).join(' · ')}</span></button>
          <button class="ibtn" data-goto="${pin.id}" aria-label="Show ${esc(pinTitle(pin))} on the map" title="Show on map">${ICONS.target}</button></div>
          ${ph.length ? `<div class="thumbs">${ph.map(id => `<button class="thumb" data-openpin="${pin.id}" aria-label="View photo"><img data-photo="${id}" alt=""></button>`).join('')}</div>` : ''}</div>`;
      }).join('') : (state.pins.length ? '<p class="quiet">None on the map. Cleared problems are below.</p>' : '<p class="quiet">No pins yet. Pins work offline and back up to your account when you have signal.</p>')}
      ${community.signedIn ? `<p class="quiet">New pins ${store.get('shareNewPins', false) ? 'are shared with your group' : 'stay private'}; trail problems go to all riders. <button class="textlink" data-sub="settings">Change</button></p>` : ''}
      ${sharedPinsHtml()}
      ${loosePhotosHtml()}`;
  },
  group() { return groupHtml(); },
  gmore() { return groupMoreHtml(); },
  admin() { return community.isAdmin && community.signedIn ? adminHtml() : '<p class="quiet">Only the admin can manage riders.</p>';
  },
};

// ---------------------------------------------------------------- collapsible panel (more room for the map)
const panelCollapsed = () => $('#app').classList.contains('collapsed');
function setPanel(open: boolean) {
  if (!open) $('#app').classList.remove('full');
  if (open === !panelCollapsed()) return;
  $('#app').classList.toggle('collapsed', !open);
  $('#panel-toggle').setAttribute('aria-expanded', String(open));
  store.set('panelOpen', open);
  requestAnimationFrame(() => { map.resize(); drawElevLine(); });
}
$('#app').classList.toggle('collapsed', !store.get('panelOpen', false));
// iPhone Home Screen app (iOS 26): the page is laid out shorter than the screen, leaving an empty strip under the tabs.
// When the app runs full screen, size it to the screen itself.
function fitScreen() {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches;
  const portrait = innerHeight >= innerWidth;
  const sw = portrait ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
  const sh = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const full = standalone && Math.abs(innerWidth - sw) <= 2 && sh > innerHeight && sh - innerHeight < 120; // not split view
  const want = full ? `${sh}px` : '';
  if (document.documentElement.style.getPropertyValue('--app-h') === want) return;
  if (want) document.documentElement.style.setProperty('--app-h', want); else document.documentElement.style.removeProperty('--app-h');
  requestAnimationFrame(() => map.resize());
}
fitScreen();
addEventListener('resize', fitScreen);
addEventListener('orientationchange', () => setTimeout(fitScreen, 300));
// iPhone Home Screen app bug: after the keyboard closes, iOS can leave the app shorter than the screen (a dead band
// at the bottom) until the app is restarted. Hiding and re-showing the app makes iOS measure the screen again.
const tallest = new Map<number, number>(); // per screen width, so turning the phone doesn't count as shrinking
const noteHeight = () => tallest.set(innerWidth, Math.max(tallest.get(innerWidth) ?? 0, innerHeight));
noteHeight();
addEventListener('resize', noteHeight);
function remeasure() {
  if ((tallest.get(innerWidth) ?? innerHeight) - innerHeight <= 4) return;
  const app = $('#app'), pane = $('#pane'), top = pane?.scrollTop ?? 0;
  app.style.display = 'none'; void app.offsetHeight; app.style.display = '';
  if (pane) pane.scrollTop = top;
  requestAnimationFrame(() => map.resize());
}
document.addEventListener('focusout', () => setTimeout(remeasure, 150));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(remeasure, 150); });
$('#panel-toggle').addEventListener('click', () => setPanel(panelCollapsed()));

// ---------------------------------------------------------------- full screen: a browser always shows its address bar;
// opened from the home screen, TrailLink runs full screen with no address bar.
const standalone = () => window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
let installEvent: (Event & { prompt: () => Promise<void> }) | null = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e as typeof installEvent; showInstallBar(); });
window.addEventListener('appinstalled', () => { $('#installbar')?.remove(); toast('TrailLink is on your home screen. Open it from there for full screen.'); });
function showInstallBar() {
  if (standalone() || store.get('installDismissed', false) || $('#installbar')) return;
  $('#mapwrap').insertAdjacentHTML('beforeend', `<div id="installbar"><span><b>Hide the address bar</b>Add to Home Screen</span>
    <button class="primary" data-install="go">${installEvent ? 'Install' : 'How'}</button><button data-install="no" aria-label="Not now" class="ibtn">${ICONS.x}</button></div>`);
}
/** iPads say they are Macs, but a Mac has no touch screen. */
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const IOS_STEPS = '<ol class="steps"><li>Tap the <b>Share</b> button (the square with an arrow). If you don\'t see it, tap <b>•••</b> first.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>, then open TrailLink from its new icon.</li></ol>';
function installHelp() {
  const ios = isIos();
  sheet(`<h3>Add TrailLink to your home screen</h3>
    ${ios ? `<p>In Safari:</p><ol class="steps"><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>, then open TrailLink from its new icon.</li></ol>
      <p class="quiet">You'll sign in once more there, with a new 6-digit code from your email.</p>`
    : `<p>In Chrome:</p><ol class="steps"><li>Tap the <b>⋮</b> menu at the top right.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Open TrailLink from its new icon.</li></ol>`}
    <p class="quiet">From the home screen it opens full screen, with no address bar, and works offline.</p>
    <div class="btns"><button class="primary" data-close>Got it</button></div>`);
}
$('#mapwrap').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('#installbar button'); if (!b) return;
  if (b.dataset.install === 'no') { store.set('installDismissed', true); $('#installbar')?.remove(); return; }
  if (installEvent) { void installEvent.prompt(); installEvent = null; $('#installbar')?.remove(); } else installHelp();
});
setTimeout(showInstallBar, 4000);
// Map credits start folded to the small (i) button instead of a wide strip across the map.
const foldCredits = () => document.querySelectorAll('.maplibregl-ctrl-attrib.maplibregl-compact-show').forEach(el => { el.classList.remove('maplibregl-compact-show'); el.removeAttribute('open'); });
map.on('load', () => setTimeout(foldCredits, 300));
map.on('style.load', () => setTimeout(foldCredits, 300));

/** The X that closes a menu (upright, the Original look hides it: tap the tab again there). */
const panex = () => `<button class="ibtn panex" data-panex aria-label="Close">${ICONS.x}</button>`;
function renderPane() {
  const pane = $('#pane');
  const scroll = pane.scrollTop;
  if (state.detail && popupProps) {
    pane.innerHTML = panex() + `<div class="pagehead"><button data-closedetail>${inl(ICONS.back, 20)} Back</button></div><div class="detail">${popupHtml(popupProps)}</div>`;
    return;
  }
  // Keep folded sections (Cleared hazards, Ride log, …) open or closed as the rider left them when the tab redraws.
  const dkey = (d: Element) => `${state.tab}:${(d.querySelector('summary')?.textContent ?? '').replace(/[\d/()]+/g, '').trim()}`;
  pane.querySelectorAll('details').forEach(d => detailsOpen.set(dkey(d), (d as HTMLDetailsElement).open));
  pane.innerHTML = panex() + pageHead(state.tab) + (look !== 'orig' && state.tab === 'trails' ? '<h2>Trails</h2>' : '') + views[state.tab]();
  pane.querySelectorAll('details').forEach(d => { const o = detailsOpen.get(dkey(d)); if (o != null) (d as HTMLDetailsElement).open = o; });
  pane.scrollTop = scroll;
  hydratePhotos(pane);
  if (state.tab === 'offline') fillStorage();
  refreshPanel();
  afterRidePane();
  afterChat();
}
function render() {
  document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === groupOf(state.tab))));
  renderChips(); renderPane(); updatePeek();
}

$('#tabs').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-tab]'); if (b) {
  // Tapping the open tab hides the panel; any other tab opens it.
  const g = b.dataset.tab!;
  if (g === state.tab && !panelCollapsed() && !state.detail) { setPanel(false); return; }
  goPage(g as Tab); } });

function paneClick(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (!b) return;
  if (b.dataset.sub) { goPage(b.dataset.sub as Tab); return; }
  if (b.dataset.look) { setLook(b.dataset.look as Look); return; }
  if (b.dataset.three) { void set3d(b.dataset.three === '3d'); return; }
  if (b.dataset.addhills) { void saveHills(b.dataset.addhills); return; }
  if (b.dataset.panex != null) { setPanel(false); return; }
  if (b.dataset.mode) { setModeLock(b.dataset.mode as ModeLock); renderPane(); return; }
  if (b.dataset.nearpark) { const k = parks?.find(x => String(x.p.id) === b.dataset.nearpark); if (k) { state.follow = false; $('#btn-center').classList.remove('active'); setPanel(false); map.jumpTo({ center: k.at, zoom: 13 }); parkCard(k.p, k.at); } return; }
  if (b.dataset.panel) { openPanel(b.dataset.panel as MapPanel); return; }
  const act = b.dataset.act;
  if (act === 'record') startRecording();
  else if (act === 'stop') askStopRecording();
  else if (act === 'regroup') addPin('regroup');
  else if (act === 'hazard') addPin('hazard');
  else if (act === 'note') noteSheet();
  else if (act === 'save-around') saveAround();
  else if (act === 'save-area') void saveVisibleArea();
  else if (act === 'cancel-dl') state.download?.ctrl.abort();
  else if (act === 'clear-tiles') ask('Delete all saved maps?', 'You\'ll need signal to see maps until you save areas again.', 'Delete', 'confirm-clear', '', 'Keep them');
  if (b.dataset.base) setBase(b.dataset.base as BaseMapId);
  if (b.dataset.theme) { state.theme = b.dataset.theme as Theme; store.set('theme', state.theme); applyTheme(); renderPane(); }
  if (b.dataset.colorby) { state.colorBy = b.dataset.colorby as ColorBy; store.set('colorBy', state.colorBy); applyColorBy(); renderPane(); }
  if (act === 'draw') startDrawing();
  if (act === 'plan') startPlanning();
  if (act === 'addvehicle') vehicleForm();
  if (b.dataset.badge) badgeSheet(b.dataset.badge);
  if (act === 'checkrides') { const got = checkBadges(state.tracks.filter(t => t.endedAt && t.points.length > 1), true); if (!got) toast('Checked your rides. No new badges yet.'); }
  if (act === 'groupshare' && community.group) void shareGroupCode();
  if (act === 'groupqr' && community.group) { showGroupQr(); return; }
  if (act === 'groupscan') { void scanQr(); return; }
  if (act === 'phone') { phoneSheet(); return; }
  if (act === 'compasson') { void compassOn().then(renderPane); return; }
  if (act === 'welcome') { store.set('welcomeAt', 0); startWelcome(); return; }
  if (act === 'getout') { getOutSheet(); return; }
  if (act === 'installhelp') { installHelp(); return; }
  if (act === 'offlinehelp') { goPage('offline'); return; }
  if (act === 'pushon') { chat.enablePush().then(() => { toast('Safety alerts are on for this phone.'); renderPane(); }, (err: Error) => toast(err.message)); return; }
  if (act === 'getoutstop') { stopGetOut(); toast('Route stopped.'); renderPane(); return; }
  if (act === 'sharesetup') { void shareSetup(); return; }
  if (act === 'groupleave' && community.group) sheet(`<h3>Leave ${esc(community.group.name)}?</h3><p>The group won't see you anymore. You can rejoin with the code.</p><div class="btns"><button data-close>Stay</button><button class="danger" data-act2="leavegroup">Leave</button></div>`);
  if (b.dataset.rider) { const m = community.members.find(x => x.riderId === b.dataset.rider); if (m?.pos) { lookAtMap(); map.flyTo({ center: [m.pos.lon, m.pos.lat], zoom: Math.max(map.getZoom(), 14) }); } }
  if (b.dataset.togglevehicle) { const id = b.dataset.togglevehicle, o = state.openVehicles; if (o.has(id)) o.delete(id); else o.add(id); renderPane(); }
  if (b.dataset.editvehicle) vehicleForm(community.garage().find(v => v.id === b.dataset.editvehicle));
  if (b.dataset.ridevehicle) { community.setActive(b.dataset.ridevehicle); afterGarageChange(); toast(`Riding the ${community.activeVehicle()?.nickname}. Trail difficulty is now shown for it.`); }
  if (b.dataset.delvehicle) { const v = community.garage().find(x => x.id === b.dataset.delvehicle); if (v) sheet(`<h3>Remove ${esc(v.nickname)}?</h3><p>Ratings you gave in it keep its setup.</p><div class="btns"><button data-close>Keep it</button><button class="danger" data-act2="delvehicle" data-id="${v.id}">Remove</button></div>`); }
  if (act === 'admin') goPage('admin');
  if (act === 'admin-refresh') { state.admin.invited = ''; loadRiders(); renderPane(); }
  if (b.dataset.invitesend) void sendInvite(b.dataset.invitesend);
  if (b.dataset.invitecopy) void navigator.clipboard?.writeText(inviteText(b.dataset.invitecopy)).then(() => toast('Invite message copied.'), () => {});
  if (b.dataset.role) {
    const reviewer = b.dataset.reviewer === 'true';
    state.admin.busy = true; renderPane();
    community.adminSetRole(b.dataset.role, reviewer, false).then(() => toast(reviewer ? 'Now a reviewer.' : 'No longer a reviewer.'), (e: Error) => { state.admin.error = e.message; }).finally(loadRiders);
  }
  if (b.dataset.removerider) {
    const r = state.admin.riders?.find(x => x.email === b.dataset.removerider);
    if (r) sheet(`<h3>Remove ${esc(r.display_name ?? r.email)}?</h3><p>${r.joined_at ? `They'll be signed out within the hour and can't sign in again. Their ${r.ratings} rating${r.ratings === 1 ? '' : 's'} and ${r.trails} trail${r.trails === 1 ? '' : 's'} are deleted too.` : 'Their approval is cancelled, so they can\'t sign in.'}</p>
      <div class="btns"><button data-close>Keep</button><button class="danger" data-act2="removerider" data-id="${esc(r.email)}">Remove</button></div>`);
  }
  if (act === 'flyride') { const t = profileRide(); if (t) void fly(t.name, t.points.map(q => [q.lon, q.lat])); return; }
  if (act === 'fitride') { const t = profileRide(); if (t) showRide(t.id); return; }
  if (act === 'teststart' || act === 'teststop' || act === 'testnotify' || act === 'testhelp') { void testAction(act); return; }
  if (act === 'sync') { void community.sync(); void backup.run(); }
  if (act === 'signout') { const n = community.pendingCount(); ask('Sign out?', `${n ? `<b>${n} change${n === 1 ? ' hasn\'t' : 's haven\'t'} been sent yet.</b> ` : ''}You'll need a new 6-digit code from your email to sign back in, and that takes signal.`, 'Sign out', 'signout', '', 'Stay signed in'); }
  if (act === 'signin-back') { store.set('codeSent', null); state.signin = state.signin ? { ...state.signin, sent: false, error: undefined } : null; renderPane(); }
  if (act === 'rename') sheet(`<h3>Your name</h3><form id="renameform" class="form"><label>What your group and other riders see<input name="name" required maxlength="40" value="${esc(community.me()?.name ?? '')}"></label><div class="btns"><button type="button" data-close>Cancel</button><button class="primary">Save</button></div></form>`);
  if (b.dataset.showtrail) { const t = community.trails().find(x => x.id === b.dataset.showtrail); if (t) { lookAtMap(); const xs = t.coords.map(c => c[0]), ys = t.coords.map(c => c[1]); map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: viewPad(24), maxZoom: 15 }); } }
  if (b.dataset.deltrail) { const t = community.trails().find(x => x.id === b.dataset.deltrail); if (t) ask(`Delete ${esc(t.name)}?`, 'It comes off the map for every rider.', 'Delete', 'deltrail', t.id); }
  if (b.dataset.recap) { const t = state.tracks.find(x => x.id === b.dataset.recap); if (t) rideRecap(t); return; }
  if (b.dataset.rideshow) { showRide(b.dataset.rideshow); return; }
  if (b.dataset.ridercard) { riderCard(b.dataset.ridercard); return; }
  if (b.dataset.openpin) pinSheet(b.dataset.openpin);
  if (act === 'report') openReport();
  if (act === 'placepin') startPlacing({ mode: 'new' });
  if (b.dataset.loose) looseSheet(b.dataset.loose);
  if (b.dataset.shared) remotePinSheet(b.dataset.shared);
  if (b.dataset.goto) { const p = state.pins.find(x => x.id === b.dataset.goto); if (p) { lookAtMap(); map.flyTo({ center: [p.lon, p.lat], zoom: 15 }); } }
  if (b.dataset.forget) { const a = savedAreas().find(x => x.id === b.dataset.forget); if (a) ask(`Take ${esc(a.name)} off the list?`, 'The map itself stays on the phone. To free up space, use Delete all saved maps.', 'Take it off', 'delarea', a.id); }
  if (b.dataset.showarea) { const a = savedAreas().find(x => x.id === b.dataset.showarea); if (a) { lookAtMap(); map.fitBounds([[a.bounds.w, a.bounds.s], [a.bounds.e, a.bounds.n]], { padding: viewPad() }); } }
}
$('#pane').addEventListener('click', paneClick);
$('#sheet').addEventListener('click', e => {
  const page = (e.target as HTMLElement).closest<HTMLElement>('[data-sub]'); if (page) { goPage(page.dataset.sub as Tab); return; }
  if (state.panel) { paneClick(e); return; }
  if ((e.target as HTMLElement).closest('[data-act="groupshare"]') && community.group) { void shareGroupCode(); return; }
  // Get me out from the SOS screen or an SOS pin.
  if ((e.target as HTMLElement).closest('[data-act="getout"]')) getOutSheet();
});
function paneChange(e: Event) {
  const t = e.target as HTMLInputElement;
  if (t.type === 'file') { photoInputChanged(t); return; }
  if (t.dataset.set === 'shareNewPins') { store.set('shareNewPins', t.checked); renderPane(); return; }
  if (t.dataset.set === 'photoBackup') { store.set('photoBackup', t.checked); toast(t.checked ? 'Photos will back up to your account.' : 'Photos stay on this phone only.'); backup.schedule(500); renderPane(); return; }
  if (t.dataset.pinshare) {
    const pin = state.pins.find(p => p.id === t.dataset.pinshare); if (!pin) return;
    if (t.checked) shareOwnPin(pin, 'group'); else unshareOwnPin(pin);
    store.savePins(state.pins); renderPane(); pinSheet(pin.id);
    toast(t.checked ? 'Shared with your group.' : 'Pin is private again.');
    return;
  }
  if (t.dataset.set === 'watching' || t.dataset.set === 'chatAlerts') {
    const on = t.checked, w = t.dataset.set === 'watching'; state.groupBusy = true; state.groupError = '';
    (w ? community.setWatching(on) : community.setChatAlerts(on)).then(() => toast(w ? (on ? 'You\'re following from home. Turn on alerts so you hear if someone is overdue.' : 'You\'re riding with the group.') : on ? 'You\'ll be notified of chat messages.' : 'Chat notifications off. Safety alerts still come.'),
      (err: Error) => { state.groupError = err.message; t.checked = !on; }).finally(() => { state.groupBusy = false; renderPane(); refreshPanel(); });
    return;
  }
  if (t.dataset.set === 'phoneShared') {
    const p = community.myPhone, on = t.checked; if (!p) return; t.disabled = true;
    community.saveMyPhone({ ...p, shared: on }).then(() => toast(on ? 'Your group can call you.' : 'Your group no longer sees your number.'), (err: Error) => toast(err.message)).finally(renderPane);
    return;
  }
  if (t.dataset.set === 'sharing') {
    const on = t.checked; state.groupBusy = true; state.groupError = '';
    community.setSharing(on).then(() => { toast(on ? 'Sharing your location with the group.' : 'Stopped sharing. Your location was removed from the group.'); lastShare = 0; maybeSharePosition(); if (on) { store.set('groupRides', store.get('groupRides', 0) + 1); checkBadges(); } },
      (err: Error) => { state.groupError = err.message; t.checked = !on; }).finally(() => { state.groupBusy = false; renderPane(); });
    return;
  }
  if (t.id === 'fromride' && t.value) { const ride = state.tracks.find(r => r.id === t.value); if (ride) startRideEdit(ride.id); t.value = ''; }
  if (t.dataset.set === 'trails') { state.trails = t.checked; store.set('trails', t.checked); for (const l of [...TRAIL_LAYERS, ...OVERVIEW_LAYERS, { id: 'parks-dot' }, { id: 'parks-label' }]) if (map.getLayer(l.id)) map.setLayoutProperty(l.id, 'visibility', t.checked ? 'visible' : 'none'); if (!t.checked) popup.remove(); applyRigMarks(); }
  if (t.dataset.set === 'rigMarks') { state.rigMarks = t.checked; store.set('rigMarks', t.checked); applyRigMarks(); renderPane(); }
  if (t.dataset.set === 'rainradar') setRadar(t.checked);
  if (t.dataset.set === 'tallHills') { store.set('tallHills', t.checked); if (three) drawTerrain(); }
  if (t.dataset.set === 'cleanRide' || t.dataset.set === 'dashRide') store.set(t.dataset.set, t.checked);
  if (t.dataset.set === 'readAloud') { readAloud = t.checked; store.set('readAloud', readAloud); renderMapChat(); if (readAloud) speak('Reading messages aloud.'); else speechSynthesis?.cancel(); }
  if (t.dataset.set === 'dayWarn') { store.set('dayWarn', t.checked); void updateDaylight(); }
  if (t.dataset.set === 'publand') { state.publand = t.checked; store.set('publand', t.checked); if (map.getLayer('publand')) map.setLayoutProperty('publand', 'visibility', t.checked ? 'visible' : 'none'); refreshPanel(); }
  if (t.dataset.set === 'mvum') { state.mvum = t.checked; store.set('mvumImage', t.checked); if (map.getLayer('mvum')) map.setLayoutProperty('mvum', 'visibility', t.checked ? 'visible' : 'none'); }
  if (t.dataset.set === 'myRides') { state.myRides = t.checked; store.set('myRides', t.checked); applyMyRides(); }
  if (t.dataset.set === 'radar') { state.radar = t.checked; store.set('radar', t.checked); drawHeading(); }
  if (t.dataset.set === 'elevLine') { state.elevLine = t.checked; store.set('elevLine', t.checked); drawElevLine(); }
  if (t.dataset.set === 'groupLine') { state.groupLine = t.checked; store.set('groupLine', t.checked); drawGroupLine(); }
  if (t.dataset.set === 'compass') { state.compass = t.checked; store.set('compass', t.checked); drawHeading(); }
  if (t.dataset.set === 'keepAwake') { state.keepAwake = t.checked; store.set('keepAwake', t.checked); void applyWakeLock(); }
}
$('#pane').addEventListener('change', paneChange);
$('#sheet').addEventListener('change', e => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.set === 'rainradar') { setRadar(t.checked); if (t.checked) toast('Rain radar on. Tap ▶ Radar (top left) to play the last 2 hours.'); return; } // from the weather sheet
  if (state.panel) paneChange(e);
});
$('#pane').addEventListener('submit', e => {
  e.preventDefault();
  if (chatSubmit(e.target as HTMLFormElement)) return;
  if (groupSubmit(e.target as HTMLFormElement)) return;
  const form = e.target as HTMLFormElement, f = new FormData(form);
  if (form.id === 'signinform') {
    const email = String(f.get('email') ?? '').trim(), name = String(f.get('name') ?? '').trim();
    state.signin = { email, sent: false, busy: true }; renderPane();
    community.sendCode(email, name).then(() => { store.set('codeSent', { email, at: Date.now() }); state.signin = { email, sent: true, busy: false }; renderPane(); })
      .catch((err: Error) => { state.signin = { email, sent: false, busy: false, error: err.message }; renderPane(); });
  }
  if (form.id === 'inviteform') {
    const email = String(f.get('email') ?? '').trim().toLowerCase(), a = state.admin;
    a.busy = true; a.error = ''; renderPane();
    community.adminInvite(email).then(() => { a.invited = email; }, (err: Error) => { a.error = err.message; }).finally(loadRiders);
  }
  if (form.id === 'codeform' && state.signin) {
    const si = state.signin; si.busy = true; renderPane();
    community.verifyCode(si.email, String(f.get('code') ?? '').replace(/\D/g, '')).then(() => { store.set('codeSent', null); state.signin = null; toast('Signed in. Your trails and ratings are now shared.'); renderPane(); })
      .catch((err: Error) => { state.signin = { ...si, busy: false, error: err.message }; renderPane(); });
  }
});
$('#sheet').addEventListener('change', e => {
  if ((e.target as HTMLInputElement).type === 'file') { photoInputChanged(e.target as HTMLInputElement); return; }
  if ((e.target as HTMLInputElement).dataset.pinshare) { paneChange(e); return; }
  const t = e.target as HTMLSelectElement;
  if (t.id === 'ratevehicle') { community.setActive(t.value); afterGarageChange(); }
  if (t.closest('#vehicleform')) updateRigPreview();
});
$('#sheet').addEventListener('input', e => { if ((e.target as HTMLElement).closest('#vehicleform')) updateRigPreview(); });
$('#sheet').addEventListener('submit', e => {
  e.preventDefault();
  if (chatSubmit(e.target as HTMLFormElement)) return;
  if (groupSubmit(e.target as HTMLFormElement)) return;
  if ((e.target as HTMLElement).id === 'stopform') {
    const r = state.recording; closeSheet(); if (!r) return;
    setRideName(r, String(new FormData(e.target as HTMLFormElement).get('name') ?? '')); stopRecording(); return;
  }
  if ((e.target as HTMLElement).id === 'ridenameform') {
    const t = state.tracks.find(x => x.id === (e.target as HTMLElement).dataset.id); if (!t) return;
    setRideName(t, String(new FormData(e.target as HTMLFormElement).get('name') ?? '')); persistTracks();
    elevCache = null; drawElevLine(); renderPane();
    if (recapRide === t) rideRecap(t); else closeSheet();
    return;
  }
  if ((e.target as HTMLElement).id === 'renameform') { closeSheet(); void community.saveName(String(new FormData(e.target as HTMLFormElement).get('name') ?? '')); renderPane(); toast('Name changed.'); }
  if ((e.target as HTMLElement).id === 'badgeform' && badgeDraft) {
    const f = new FormData(e.target as HTMLFormElement), d = badgeDraft;
    void community.saveBadgeTrail({ id: d.id, name: String(f.get('name') ?? '').trim(), description: String(f.get('description') ?? '').trim() || undefined, tids: d.tids, geom: d.geom,
      difficulty: Number(f.get('difficulty')) || undefined, color: String(f.get('color') ?? BADGE_TRAIL_COLORS[0]), icon: String(f.get('icon') ?? 'peak') as BadgeIcon, minCoverage: Number(f.get('min')) || 75 })
      .then(() => { badgeDraft = null; closeSheet(); refreshPopup(); toast('Badge trail saved. Riders earn it by riding it.'); }, (err: Error) => toast(err.message));
    return;
  }
  if ((e.target as HTMLElement).id === 'vehicleform') {
    const f = new FormData(e.target as HTMLFormElement);
    const v = community.saveVehicle(vehicleFromForm(f));
    closeSheet(); afterGarageChange(); toast(`Saved ${v.nickname}: ${rigClass(rigScore(v)).toLowerCase()} (${rigScore(v)}/10).`);
  }
  if ((e.target as HTMLElement).id === 'noteform') { const at = pendingNoteAt ?? undefined; pendingNoteAt = null; const note = $<HTMLInputElement>('#notetext').value.trim(); if (note) dropMark({ kind: 'note', note }, at); }
  if ((e.target as HTMLElement).id === 'pinnoteform') {
    const f = e.target as HTMLFormElement, pin = state.pins.find(p => p.id === f.dataset.id);
    if (pin) { pin.note = String(new FormData(f).get('note') ?? '').trim() || undefined; pushPin(pin); store.savePins(state.pins); drawPins(); renderPane(); }
    if (pin && f.dataset.back) pinSheet(pin.id); else closeSheet();
  }
  if ((e.target as HTMLElement).id === 'phoneform') {
    const f = new FormData(e.target as HTMLFormElement), phone = cleanPhone(String(f.get('phone') ?? '')), shared = f.has('shared');
    if (!phone) { toast('That doesn\'t look like a phone number. Include the area code, or + and the country.'); return; }
    community.saveMyPhone({ phone, shared }).then(() => { closeSheet(); renderPane(); toast(shared ? 'Saved. Your group can call you.' : 'Saved. Only you see it.'); }, (err: Error) => toast(err.message));
    return;
  }
  if ((e.target as HTMLElement).id === 'splitform' && rideEdit) { void saveSections(e.target as HTMLFormElement); return; }
  if ((e.target as HTMLElement).id === 'trailform' && pendingCoords) {
    const f = new FormData(e.target as HTMLFormElement);
    community.setName(String(f.get('by') ?? ''));
    void community.addTrail({
      name: String(f.get('name')).trim(), difficulty: Number(f.get('difficulty')), vehicles: f.get('vehicles') as VehicleFit,
      notes: String(f.get('notes') ?? '').trim() || undefined, coords: pendingCoords,
    }).then(t => { pendingCoords = null; closeSheet(); refreshRiderTrails(); renderPane(); toast(`Saved "${t.name}".`); checkBadges(); });
  }
});
$('#sheet').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act2], button[data-vote], button[data-unvote]'); if (!b) return;
  if (b.dataset.unvote) { void vote(b.dataset.unvote, null); return; }
  if (b.dataset.vote && b.dataset.tid) { void vote(b.dataset.tid, Number(b.dataset.vote)); return; }
  if (b.dataset.act2 === 'delride' && b.dataset.id) { const id = b.dataset.id; state.tracks = state.tracks.filter(t => t.id !== id); community.deleteSpeeds(id); if (state.viewRide === id) { state.viewRide = null; state.scrubI = null; scrubMarker.remove(); } persistTracks(); closeSheet(); renderPane(); toast('Ride deleted.'); return; }
  if (b.dataset.act2 === 'deltrail' && b.dataset.id) { void community.deleteTrail(b.dataset.id).then(() => { closeSheet(); popup.remove(); refreshRiderTrails(); renderPane(); toast('Trail deleted.'); }); return; }
  if (b.dataset.act2 === 'seebadges') { closeSheet(); state.tab = 'badges'; setPanel(true); render(); $('#pane').scrollTop = 0; return; }
  if (b.dataset.act2 === 'badgemap' && b.dataset.id) { const t = community.badgeTrails.find(x => x.id === b.dataset.id); if (t) { const bb = badgeBbox(t.geom); lookAtMap(); map.fitBounds([[bb.w, bb.s], [bb.e, bb.n]], { padding: viewPad(24) }); } return; }
  if (b.dataset.act2 === 'badgeedit' && b.dataset.id) { const t = community.badgeTrails.find(x => x.id === b.dataset.id); if (t) badgeTrailForm(t.tids[0] ?? '', t); return; }
  if (b.dataset.act2 === 'badgeask' && b.dataset.id) { ask('Remove this badge trail?', 'Riders keep the badges they earned.', 'Remove', 'badgeremove', b.dataset.id); return; }
  if (b.dataset.act2 === 'badgeremove' && b.dataset.id) { void community.removeBadgeTrail(b.dataset.id).then(() => { closeSheet(); toast('Badge trail removed. Riders keep badges they earned.'); }, (err: Error) => toast(err.message)); return; }
  if (b.dataset.act2 === 'pinvote' && b.dataset.id) {
    const v = b.dataset.v as 'there' | 'cleared'; community.votePin(b.dataset.id, v);
    toast(v === 'cleared' ? 'Marked cleared. Thanks!' : 'Thanks! Riders will see it was still there.');
    if (v === 'cleared' && checkBadges()) return;
    drawPins(); drawRemotePins(); renderPane();
    const own = state.pins.find(p => p.sid === b.dataset.id); if (own) pinSheet(own.id); else remotePinSheet(b.dataset.id);
    return;
  }
  if (b.dataset.act2 === 'gotoshared' && b.dataset.id) { const p = community.sharedPins.find(x => x.id === b.dataset.id); if (p) { lookAtMap(); map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 15) }); } return; }
  if (b.dataset.act2 === 'sharedask' && b.dataset.id) { ask('Remove this pin?', 'It comes off every rider\'s map.', 'Remove', 'removeshared', b.dataset.id); return; }
  if (b.dataset.act2 === 'removeshared' && b.dataset.id) { community.unsharePin(b.dataset.id); closeSheet(); drawRemotePins(); renderPane(); toast('Removed for everyone.'); return; }
  if (b.dataset.act2 === 'recapshare') { void shareRecap(); return; }
  if (b.dataset.act2 === 'rideshow' && recapRide) { showRide(recapRide.id); return; }
  if (b.dataset.act2 === 'ridefly' && recapRide) { const r = recapRide; void fly(r.name, r.points.map(q => [q.lon, q.lat])); return; }
  if (b.dataset.act2 === 'ridechart' && recapRide) { openRide(recapRide.id); return; }
  if (b.dataset.act2 === 'ridegpx' && recapRide) { downloadGpx(recapRide.id); return; }
  if (b.dataset.act2 === 'rideask' && recapRide) { ask(`Delete ${esc(recapRide.name)}?`, 'It goes from the map, this phone and your backup. Save it as a GPX file first if you want to keep a copy.', 'Delete', 'delride', recapRide.id); return; }
  if (b.dataset.act2 === 'recaptrail') { if (recapRide) startRideEdit(recapRide.id); return; }
  if (b.dataset.act2 === 'statrec') { closeSheet(); startRecording(); return; }
  if (b.dataset.act2 === 'parkzoom' && parkCardAt) { const [w, so, e, n] = parkCardAt.box; closeSheet(); state.follow = false; $('#btn-center').classList.remove('active'); map.fitBounds([[w, so], [e, n]], { padding: viewPad(40), maxZoom: 15, duration: 600 }); return; }
  if (b.dataset.act2 === 'parksave' && parkCardAt) { const name = parkCardAt.name, box = parkBox(); closeSheet(); if (isSaved(offlineBase(), box)) toast('This park is already saved for offline use.'); else void saveOffline(name, [box]); return; }
  if (b.dataset.act2 === 'parknav' && parkCardAt) { closeSheet(); if (!state.pos) { toast(NO_GPS); return; } void startGetOut({ name: parkCardAt.name, at: parkCardAt.at, kind: 'pin' }); return; }
  if (b.dataset.act2 === 'ridename' && recapRide) { renameRideSheet(recapRide.id); return; }
  if (b.dataset.act2 === 'compasson') { void compassOn().then(statusSheet); return; }
  if (b.dataset.act2 === 'statstop') { askStopRecording(); return; }
  if (b.dataset.act2 === 'sosok') {
    const mine = chat.activeHelps(community.group?.id).filter(h => h.riderId === community.uid);
    for (const h of mine) { try { chat.send('helpclear', "I'm OK", undefined, h.id); } catch { /* offline group */ } }
    sosOkAll(); closeSheet(); toast(mine.length ? 'SOS cleared for everyone.' : 'SOS cleared.'); return;
  }
  if (b.dataset.act2 === 'report' && (b.dataset.pinkind || b.dataset.report)) {
    const at = pendingAt ?? undefined; pendingAt = null;
    countReportUse(b.dataset.report ? `report:${b.dataset.report}` : `pin:${b.dataset.pinkind}`);
    dropMark(b.dataset.report ? { report: b.dataset.report as ReportType } : { kind: b.dataset.pinkind as 'regroup' | 'camp' }, at); return;
  }
  if (b.dataset.act2 === 'marknote') { const at = pendingAt ?? undefined; pendingAt = null; noteSheet(at); return; }
  if (b.dataset.act2 === 'reportplace') { startPlacing({ mode: 'new' }); return; }
  if (b.dataset.act2 === 'movepin' && b.dataset.id) { const pin = state.pins.find(p => p.id === b.dataset.id); if (pin) startPlacing({ mode: 'move', pinId: pin.id }, [pin.lon, pin.lat]); return; }
  if (b.dataset.act2 === 'pinshow' && b.dataset.id) { const p = state.pins.find(x => x.id === b.dataset.id); if (p) { lookAtMap(); map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 15) }); } return; }
  if (b.dataset.act2 === 'pinask' && b.dataset.id) { const p = state.pins.find(x => x.id === b.dataset.id); if (p) ask(`Delete ${esc(pinTitle(p))}?`, `${p.share === 'all' ? 'It comes off every rider\'s map.' : p.share === 'group' ? 'It comes off your group\'s map too.' : 'It comes off your map.'}${p.photos?.length ? ' Its photos are kept in My pins.' : ''}`, 'Delete', 'delpin', p.id); return; }
  if (b.dataset.act2 === 'delpin' && b.dataset.id) { removePin(b.dataset.id); closeSheet(); toast('Pin deleted.'); return; }
  if ((b.dataset.act2 === 'ridershow' || b.dataset.act2 === 'ridernav') && b.dataset.id) {
    const m = community.members.find(x => x.riderId === b.dataset.id), at = m && (m.sharing && m.pos ? m.pos : lastPlace(m)); if (!m || !at) return;
    lookAtMap();
    if (b.dataset.act2 === 'ridershow') map.flyTo({ center: [at.lon, at.lat], zoom: Math.max(map.getZoom(), 14) });
    else if (!state.pos) toast(NO_GPS); else void startGetOut({ name: m.name.replace(/\s*\(test\)/, ''), at, kind: 'rider' });
    return;
  }
  if (b.dataset.act2 === 'undopin' && b.dataset.id) { removePin(b.dataset.id); closeSheet(); toast('Taken off the map.'); return; }
  if (b.dataset.act2 === 'pinnote' && b.dataset.id) { const pin = state.pins.find(p => p.id === b.dataset.id); if (pin) sheet(`<h3 class="withicon">${pinIcon(pin.kind, pin.report, 36)}Name this pin</h3><form id="pinnoteform" data-id="${pin.id}" data-back="${b.dataset.back ?? ''}" class="form"><label>Name<input name="note" maxlength="60" value="${esc(pin.note ?? '')}" placeholder="${pin.kind === 'report' || pin.kind === 'hazard' ? 'e.g. Big pine across the trail, go left' : 'e.g. Lunch spot at the overlook'}"></label><p class="quiet">Shown instead of &ldquo;${esc(pin.kind === 'report' && pin.report ? REPORTS[pin.report as ReportType]?.label ?? 'Pin' : PIN_NAMES[pin.kind])}&rdquo;. Leave empty to use that.</p><div class="btns"><button type="button" data-close>Cancel</button><button class="primary">Save</button></div></form>`); return; }
  if (b.dataset.act2 === 'savefresh') { const files = pendingLibrary; pendingLibrary = []; closeSheet(); void libraryResult(files); return; }
  if (b.dataset.act2 === 'savephoto' && b.dataset.id) { const f = photoFile(b.dataset.id, Number(b.dataset.t) || Date.now()); if (f) void libraryResult([f]); else toast('Photo still loading. Try again.'); return; }
  if (b.dataset.act2 === 'unpinphoto' && b.dataset.pin && b.dataset.id) { unpinPhoto(b.dataset.pin, b.dataset.id); return; }
  if (b.dataset.act2 === 'looseask' && b.dataset.id) { sheet(`<h3>Delete this photo from TrailLink?</h3><p>It will be gone from TrailLink. If you saved it to your phone's photos, that copy stays.</p><div class="btns"><button data-act2="loosekeep" data-id="${b.dataset.id}">Keep it</button><button class="danger" data-act2="loosedel" data-id="${b.dataset.id}">Delete</button></div>`); return; }
  if (b.dataset.act2 === 'loosekeep' && b.dataset.id) { looseSheet(b.dataset.id); return; }
  if (b.dataset.act2 === 'loosedel' && b.dataset.id) { const id = b.dataset.id; loosePhotos = loosePhotos.filter(x => x.id !== id); store.set('loosePhotos', loosePhotos); void deletePhoto(id); closeSheet(); renderPane(); toast('Photo deleted.'); return; }
  if (b.dataset.act2 === 'leavegroup') { closeSheet(); community.leaveGroup().then(() => { goPage('group'); toast('You left the group.'); }, (err: Error) => toast(err.message)); return; }
  if (b.dataset.act2 === 'delplan' && b.dataset.id) {
    const id = b.dataset.id; plans = plans.filter(x => x.id !== id); savePlans(); if (planShown?.id === id) { planShown = null; drawPlan(); }
    if (community.groupPlans.some(g => g.id === id)) void community.unsharePlan(id).catch(() => {});
    closeSheet(); renderPane(); toast('Plan deleted.'); return;
  }
  if (b.dataset.act2 === 'delarea' && b.dataset.id) { forgetArea(b.dataset.id); closeSheet(); renderPane(); toast('Taken off the list.'); return; }
  if (b.dataset.act2 === 'signout') { closeSheet(); void community.signOut().then(() => { state.signin = null; renderPane(); }); return; }
  if (b.dataset.act2 === 'phoneask') { ask('Remove your number?', 'Your group won\'t be able to call you from TrailLink anymore.', 'Remove', 'phonedel'); return; }
  if (b.dataset.act2 === 'phonedel') { closeSheet(); community.saveMyPhone(null).then(() => { renderPane(); toast('Number removed.'); }, (err: Error) => toast(err.message)); return; }
  if (b.dataset.act2 === 'delvehicle' && b.dataset.id) { community.deleteVehicle(b.dataset.id); closeSheet(); afterGarageChange(); toast('Vehicle removed.'); return; }
  if (b.dataset.act2 === 'removerider' && b.dataset.id) {
    const email = b.dataset.id; closeSheet(); state.admin.busy = true; renderPane();
    community.adminRemove(email).then(() => { if (state.admin.invited === email) state.admin.invited = ''; toast('Rider removed.'); }, (e: Error) => { state.admin.error = e.message; }).finally(loadRiders);
    return;
  }
  if (b.dataset.act2 === 'confirm-clear') { void clearAllTiles().then(() => { closeSheet(); renderPane(); toast('Saved maps deleted.'); }); }
  if (b.dataset.act2 === 'sos-copy' && state.pos) { void navigator.clipboard?.writeText(`${state.pos.lat.toFixed(5)}, ${state.pos.lon.toFixed(5)}`).then(() => toast('Coordinates copied.'), () => {}); }
});

$('#btn-layers').addEventListener('click', () => openPanel('basemap'));
// Report: tap for the full picker; press and hold to drop the spot you use most, right where you are.
let reportHold = 0, reportHeld = false;
const reportUse = (): Record<string, number> => store.get('reportUse', {} as Record<string, number>);
function countReportUse(key: string) { const u = reportUse(); u[key] = (u[key] ?? 0) + 1; store.set('reportUse', u); }
function favoriteReport(): string { const u = reportUse(); return Object.keys(u).sort((a, b) => u[b] - u[a])[0] ?? 'pin:regroup'; }
$('#btn-report').addEventListener('pointerdown', () => {
  reportHeld = false; clearTimeout(reportHold);
  reportHold = window.setTimeout(() => {
    reportHeld = true; navigator.vibrate?.(40);
    if (!state.pos) { toast('Waiting for GPS. Tap Mark to place it on the map yourself.'); return; }
    const fav = favoriteReport();
    if (fav.startsWith('pin:')) reported(addPin(fav.slice(4) as 'regroup' | 'camp'));
    else reported(addPin('report', undefined, undefined, undefined, fav.slice(7) as ReportType));
  }, 600);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) $('#btn-report').addEventListener(ev, () => clearTimeout(reportHold));
$('#btn-report').addEventListener('click', () => { if (reportHeld) { reportHeld = false; return; } openReport(); });
$('#btn-center').addEventListener('click', () => {
  state.follow = true; $('#btn-center').classList.add('active');
  const at = shownLL() ?? state.pos;
  if (at) map.easeTo({ center: [at.lon, at.lat], zoom: Math.max(map.getZoom(), 14) });
  else { startGps(); toast(NO_GPS); } // skipped in the welcome: this is where it's wanted
});

// SOS: press and hold 3 seconds (a tap does nothing, to avoid bumps).
{
  const btn = $('#btn-sos'); let t0 = 0, raf = 0;
  const stop = () => { cancelAnimationFrame(raf); t0 = 0; btn.style.setProperty('--p', '0%'); };
  const step = (now: number) => {
    const p = Math.min(1, (now - t0) / 3000); btn.style.setProperty('--p', `${p * 100}%`);
    if (p >= 1) { stop(); showSos(); } else raf = requestAnimationFrame(step);
  };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); t0 = performance.now(); navigator.vibrate?.(30); raf = requestAnimationFrame(step); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
/** Whether the group really has my SOS yet: sent, on its way, or waiting for signal. */
function sosLine(): string {
  const g = community.group, mine = g ? chat.thread(g.id).filter(m => m.riderId === community.uid && isSos(m)).at(-1) : undefined; if (!g || !mine) return '';
  if (!mine.pending) return `${inl(ICONS.check, 16)} Sent to your group (${esc(g.name)})${mine.lat != null ? ' with your location' : '. They don\'t have your location yet: waiting for GPS'}.`;
  return navigator.onLine ? `Telling your group (${esc(g.name)})…` : `No signal. Your group (${esc(g.name)}) will be told as soon as there's signal.`;
}
function showSos() {
  window.getSelection()?.removeAllRanges();
  navigator.vibrate?.([200, 100, 200]);
  const p = state.pos;
  // Alert the group: an EMERGENCY help alert with my position (red banner, strobing marker and SOS on the compass and
  // radar for everyone, a notification, read aloud). Waits on the phone and sends when there's signal.
  let alerted = '';
  if (community.signedIn && community.group) {
    try { chat.send('help', 'EMERGENCY · SOS', p ?? undefined); } catch { /* not in a group */ }
    alerted = sosLine();
  }
  sheet(`
    <h3>Emergency</h3>
    ${alerted ? `<div class="card sosalert"><b id="sosline">${alerted}</b><p class="quiet">Tap <b>I'm OK</b> on the red banner when you're safe.</p></div>` : '<div class="card"><b>No group alerted.</b><p class="quiet">Join a group (Group tab) so SOS alerts your riders too.</p></div>'}
    ${p ? `<p>Your position:</p><div class="coords">${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</div><p>Good to ${accFt(p.acc)}${p.alt != null ? ` · elevation ${Math.round(p.alt * 3.28084).toLocaleString()} ft` : ''}</p>`
        : '<p>Waiting for GPS. Step into open sky.</p>'}
    <div class="card"><b>Call or text 911</b><p>With no cell signal, use your phone's Emergency SOS via satellite (iPhone 14 or later, recent Pixel and Galaxy phones): step into open sky, call or text 911, and follow the prompts. If someone has an inReach, use it too.</p>
      <p>Read the coordinates above to the dispatcher.</p>
      <div class="btns"><a class="btnlink danger" href="tel:911">Call 911</a><button data-act2="sos-copy">Copy coordinates</button></div></div>
    <div class="btns"><button class="getoutbtn" data-act="getout">${inl(ICONS.exit)} Get me out: route back</button></div>
    <p class="quiet">This spot is saved as an "Emergency" pin on your map.</p>
    <div class="btns"><button data-close>Close</button></div>`, 'sos');
  if (p) { state.pins.unshift({ id: String(Date.now()), kind: 'note', lat: p.lat, lon: p.lon, t: Date.now(), note: 'Emergency', sos: true }); store.savePins(state.pins); drawPins(); }
}

window.addEventListener('online', () => { state.online = true; renderChips(); });
window.addEventListener('offline', () => { state.online = false; renderChips(); });

// ---------------------------------------------------------------- start
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }).then(r => r.update()).catch(() => {}); });
}
$('#btn-center').classList.add('active');
// Test hook: open the app with #debug to reach the map from automated browser tests.
if (location.hash === '#debug') Object.assign(window, { tl: { map, community, state, chat, riderBubble, setChatOpen, drawHeading, drawRiders, updateRideMode, headsUp, drawSpots, renderMapChat, startGetOut, updateGuide, getGo: () => goRoute, groupRecap: (g: string) => groupRecap(g), trailLines, speeds: { loadTrailFeatures, matchRide, estimateMph, matchRideSpeeds, backfillSpeeds }, go: { loadTrailLines, buildGraph, trailRoute } } });
// ---------------------------------------------------------------- account backup (pins, rides, settings, photos)
// Settings that follow the rider between phones (map position, panel and install prompts stay per phone).
// The look and what it shows (compass, radar, group line, climb chart) also stay per phone.
const SYNCED_SETTINGS = ['cleanRide', 'dashRide', 'dayWarn', 'plans', 'myRides', 'radarBig', 'theme', 'headingUp', 'readAloud', 'base', 'trails', 'colorBy', 'rigMarks', 'mvumImage', 'publand', 'keepAwake', 'shareNewPins', 'loosePhotos', 'groupRides', 'photoBackup', 'activeVehicle'];
function applySettings(keys: string[]) {
  for (const k of keys) {
    if (k === 'base') { const b = store.get<BaseMapId>('base', 'topo'); if (b !== state.base && b in BASE_MAPS) setBase(b); }
    if (k === 'plans') { plans = store.get<Plan[]>('plans', []); if (state.tab === 'plans') renderPane(); }
    if (k === 'colorBy') { state.colorBy = store.get<ColorBy>('colorBy', 'access'); applyColorBy(); }
    if (k === 'trails') { state.trails = store.get('trails', true); for (const l of [...TRAIL_LAYERS, ...OVERVIEW_LAYERS, { id: 'parks-dot' }, { id: 'parks-label' }]) if (map.getLayer(l.id)) map.setLayoutProperty(l.id, 'visibility', state.trails ? 'visible' : 'none'); }
    if (k === 'rigMarks') { state.rigMarks = store.get('rigMarks', true); applyRigMarks(); }
    if (k === 'publand') { state.publand = store.get('publand', false); if (map.getLayer('publand')) map.setLayoutProperty('publand', 'visibility', state.publand ? 'visible' : 'none'); }
    if (k === 'mvumImage') { state.mvum = store.get('mvumImage', false); if (map.getLayer('mvum')) map.setLayoutProperty('mvum', 'visibility', state.mvum ? 'visible' : 'none'); }
    if (k === 'theme') { state.theme = store.get('theme', 'auto'); applyTheme(); }
    if (k === 'myRides') { state.myRides = store.get('myRides', true); applyMyRides(); }
    if (k === 'keepAwake') { state.keepAwake = store.get('keepAwake', true); void applyWakeLock(); }
    if (k === 'loosePhotos') loosePhotos = store.get('loosePhotos', []);
    if (k === 'activeVehicle') { const id = store.get<string | null>('activeVehicle', null); if (id && community.garage().some(v => v.id === id)) community.setActive(id); }
  }
}
let applyingBackup = false;
const backup = new Backup(community, {
  items() {
    const m = new Map<string, unknown>();
    for (const p of state.pins) m.set(`pin:${p.id}`, p);
    for (const t of state.tracks) if (t.endedAt) m.set(`track:${t.id}`, t); // a ride uploads once it's finished
    for (const k of SYNCED_SETTINGS) { const raw = localStorage.getItem(`traillink.${k}`); if (raw != null) { try { m.set(`setting:${k}`, JSON.parse(raw)); } catch { /* skip */ } } }
    return m;
  },
  photoIds: () => [...state.pins.flatMap(p => p.photos ?? []), ...loosePhotos.map(l => l.id)],
  apply(changes: Change[]) {
    applyingBackup = true;
    try {
      const pins = changes.filter(c => c.kind === 'pin'), tracks = changes.filter(c => c.kind === 'track'), settings = changes.filter(c => c.kind === 'setting' && SYNCED_SETTINGS.includes(c.id));
      if (pins.length) {
        for (const c of pins) { state.pins = state.pins.filter(p => p.id !== c.id); if (c.data) state.pins.push(c.data as Pin); }
        state.pins.sort((a, b) => b.t - a.t); store.savePins(state.pins); drawPins();
      }
      if (tracks.length) {
        for (const c of tracks) { if (state.recording?.id === c.id) continue; state.tracks = state.tracks.filter(t => t.id !== c.id); if (c.data) state.tracks.push(c.data as Track); }
        state.tracks.sort((a, b) => b.startedAt - a.startedAt); store.saveTracks(state.tracks); refreshMyRides();
      }
      for (const c of settings) { if (c.data == null) localStorage.removeItem(`traillink.${c.id}`); else store.set(c.id, c.data); }
      if (settings.length) applySettings(settings.map(c => c.id));
    } finally { applyingBackup = false; }
    if (!state.detail && !typingIn('#pane')) renderPane();
  },
});
store.onSave = k => { if (!applyingBackup && (k === 'pins' || k === 'tracks' || SYNCED_SETTINGS.includes(k))) backup.schedule(); };
backup.onStatus = () => { if (state.tab === 'account' && !state.detail && !typingIn('#pane')) renderPane(); };
function backupHtml(): string {
  const when = backup.lastAt ? new Date(backup.lastAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const status = backup.state === 'syncing' ? 'Backing up…' : backup.state === 'error' ? "Backup couldn't finish. It will try again." : !navigator.onLine ? 'Offline: backs up when you have signal.' : when ? `Last backed up ${when}.` : 'Not backed up yet.';
  return `<div class="card"><b>Backup</b>
    <p class="quiet">Your pins, rides, photos and settings are saved to your account whenever you have signal: only you can see them. They show up in the Home Screen app, in Safari and on a new phone. ${status}${backup.photosWaiting ? ` ${backup.photosWaiting} photo${backup.photosWaiting === 1 ? '' : 's'} waiting.` : ''}</p>
    ${backup.photoBackup ? '' : '<p class="quiet">Photos stay on this phone only. <button class="textlink" data-sub="settings">Change</button></p>'}</div>`;
}
let wasSignedIn = false;
function backupOnSignIn() { if (community.signedIn && !wasSignedIn) { backup.schedule(500); setTimeout(maybePendingJoin, 800); } wasSignedIn = community.signedIn; }
setInterval(() => { if (document.visibilityState === 'visible') backup.schedule(0); }, 180_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') backup.schedule(500); });
window.addEventListener('online', () => backup.schedule(1000));

let pretending = false; // test server only
/** Test server: ?pretend&welcome shows the welcome too. */
let wantsWelcome = import.meta.env.DEV && new URLSearchParams(location.search).has('welcome');
const PIN_MARK = ico('<path d="M12 21s-6.5-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><path d="M12 7v6M9 10h6"/>');
// Invite-only: until this phone has signed in once, show the sign-in screen instead of the app.
// Laptop/phone test server only (npm run dev / dev:phone; never in the published build): a button to look around
// without signing in, e.g. while the sign-in email limit is used up. Lasts until the tab is closed.
// The address decides: with ?pretend it's the pretend group, without it the real app.
const testSkip = () => import.meta.env.DEV && (pretending || new URLSearchParams(location.search).has('pretend') || sessionStorage.getItem('tl.harness') === '1'); // harness: automated checks
/** Test server only: a pretend ride group on this device. Also from the address (?pretend), whether signed in or not. */
function pretend() {
  if (!import.meta.env.DEV) return;
  if (!new URLSearchParams(location.search).has('pretend')) history.replaceState(null, '', `${location.pathname}?pretend${location.hash}`);
  if (pretending) { void community.joinGroup('').then(renderPane); return; }
  pretending = true; document.body.append(Object.assign(document.createElement('div'), { textContent: 'PRETEND GROUP · nothing is real', style: 'position:fixed;top:0;left:50%;translate:-50% 0;z-index:99;padding:1px 10px;border-radius:0 0 8px 8px;background:#7C3AED;color:#fff;font:700 11px/16px system-ui;pointer-events:none;white-space:nowrap' }));
  backup.schedule = () => {}; updateGate();
  void import('./pretend.ts').then(m => {
    m.startPretendGroup(community, chat, () => state.pos, map.getCenter(), at => map.jumpTo({ center: [at.lon, at.lat], zoom: 15.2 }) /* close enough to see the riders move */, () => community.onChange());
    renderPane(); toast('Test mode: you\'re in a pretend group. Nothing you do here is sent to anyone.');
    if (!state.tracks.length) { // something to open and fly; kept in memory only
      const c = map.getCenter(), now = Date.now(), k = Math.cos(c.lat * Math.PI / 180), n = 240, save = store.saveTracks.bind(store);
      state.tracks.push({ id: 'pretend-ride', name: 'Pretend ride', named: true, startedAt: now - 26 * 36e5, endedAt: now - 25 * 36e5, points: Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, R = 0.018 * (1 + 0.35 * Math.sin(3 * a) + 0.08 * Math.sin(11 * a)); return { lat: c.lat + R * Math.sin(a), lon: c.lng + R * Math.cos(a) / k, t: now - 26 * 36e5 + i * 15e3, alt: 300 + 60 * Math.sin(2 * a), speed: 5 }; }) });
      store.saveTracks = l => save(l.filter(t => t.id !== 'pretend-ride')); refreshMyRides(); renderPane();
    }
    if (wantsWelcome) void community.leaveGroup().then(() => { store.set('welcomeAt', 0); startWelcome(); });
  }, () => { pretending = false; toast('The pretend group didn\'t load. Reload the page.'); });
}
if (import.meta.env.DEV) document.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-pretend]')) pretend(); });
if (import.meta.env.DEV) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = 'Try it without signing in (pretend group)';
  b.style.cssText = 'margin-top:14px;width:100%;min-height:44px;border:1px dashed #6E9C84;border-radius:12px;background:none;color:#CFE3D8;font:600 14px system-ui';
  b.onclick = pretend;
  document.querySelector('#gate .gate-card')?.append(b);
}
function updateGate() { $('#gate').hidden = community.trusted || testSkip(); gateFirst(); maybeWelcome(); }
/** iPhone and iPad in Safari: the Home Screen app is a separate copy, so a rider who signs in here first has to do it again there.
 *  Ask for the Home Screen before the sign-in. */
function gateFirst() {
  const on = !$('#gate').hidden && isIos() && !standalone() && !store.get('useBrowser', false) && !store.get('codeSent', null), box = $('#gatefirst');
  if (box.hidden === !on) return; box.hidden = !on;
  $('#gateintro').hidden = $('#gateform').hidden = on; if (!on) return;
  const code = store.get<string | null>('pendingJoin', null);
  box.innerHTML = `<h2>First, add TrailLink to your Home Screen</h2><p>It opens like any other app, and safety alerts only work from there.</p>${IOS_STEPS}
    ${code ? `<p class="bbwarn">Your group's code is <b class="code">${esc(code)}</b>. Write it down: you'll type it in the app.</p>` : ''}
    <div class="btns"><button data-usebrowser>Use Safari instead</button></div>`;
}
$('#gatefirst').addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-usebrowser]')) { store.set('useBrowser', true); gateFirst(); } });

// ---------------------------------------------------------------- first-time welcome
// A new rider's first minutes, after signing in: name and phone number, location, safety alerts, the group, the look, and
// what the big buttons do. Everything but the name can be skipped and is also in the menus (Ride › Ready to ride?).
type WStep = 'you' | 'location' | 'alerts' | 'group' | 'look' | 'ready';
const WSTEPS: WStep[] = ['you', 'location', 'alerts', 'group', 'look', 'ready'];
let wAt = -1, wSig = '', wGpsRefused = false, wCompassNo = false, wCompassWhy = '';
const compassAsk = () => phoneCompass.needsPermission && !wCompassNo;
const needWelcome = () => store.get<string>('welcome', '') === 'todo' && !testSkip() || (import.meta.env.DEV && wantsWelcome);
const welcomeOpen = () => wAt >= 0;
function maybeWelcome() { if (!welcomeOpen() && community.signedIn && needWelcome() && $('#gate').hidden && !(import.meta.env.DEV && testSkip() && !pretending)) startWelcome(Math.min(store.get('welcomeAt', 0), WSTEPS.length - 1)); }
function startWelcome(at = 0) { wAt = at; wSig = ''; wGpsRefused = wCompassNo = false; closeSheet(); setPanel(false); $('#welcome').hidden = false; void community.fetchMyPhone().then(() => { if (wAt === 0 && !typingIn('#welcome')) drawWelcome(); }); drawWelcome(); }
function endWelcome() {
  wAt = -1; wantsWelcome = false; store.set('welcome', 'done'); store.set('welcomeAt', 0); $('#welcome').hidden = true; $('#welcome').innerHTML = '';
  render(); fitFabs(); map.resize();
}
function welcomeGo(to: number) { if (to >= WSTEPS.length) { endWelcome(); return; } wAt = Math.max(0, to); store.set('welcomeAt', wAt); drawWelcome(); $('#welcome').scrollTop = 0; }
/** Redraw when something it shows has changed (location found, alerts on, joined a group), never under someone's typing. */
setInterval(() => { if (welcomeOpen() && !typingIn('#welcome') && wSig !== welcomeSig()) drawWelcome(); }, 700);
const welcomeSig = () => [wAt, !!state.pos, gpsOn, wGpsRefused, wCompassNo, phoneCompass.live, chat.pushOn, community.group?.id, community.watching, look, state.groupBusy].join();
function drawWelcome() {
  wSig = welcomeSig(); const step = WSTEPS[wAt], el = $('#welcome');
  const ok = (t: string) => `<p class="wok">${inl(ICONS.check, 20)} <span>${t}</span></p>`, next = (label = 'Next', cls = 'primary') => `<button class="${cls}" data-w="next">${label}</button>`;
  const big = (icon: string) => `<div class="wicon">${inl(icon, 34)}</div>`;
  const V: Record<WStep, () => string> = {
    you() {
      const mail = (community.email ?? '').split('@')[0], n = community.me()?.name ?? '', p = community.myPhone; // until it's changed, the name is the start of the email address
      return `${big(ICONS.person)}<h1>Welcome to TrailLink</h1><p>A few quick questions and you're ready to ride.</p>
        <form id="wyou" class="form"><label>What should your group call you?<input name="name" required maxlength="40" autocomplete="given-name" value="${n.toLowerCase() === mail.toLowerCase() ? '' : esc(n)}" placeholder="Your first name"></label>
        <label>Phone number (optional)<input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="24" value="${p ? esc(showPhone(p.phone)) : ''}" placeholder="(512) 555-0100"></label>
        <label class="tg"><span><b>Let my group call me</b><br><span class="quiet">Only people in your ride group see your number.</span></span><input type="checkbox" name="shared" ${p?.shared ? 'checked' : ''}></label>
        <div class="btns"><button class="primary">Next</button></div></form>`;
    },
    location() {
      return `${big(ICONS.target)}<h1>Turn on your location</h1><p>TrailLink uses it to show you on the map, record your ride and find the way back to your truck.</p><p class="quiet">Nobody else sees where you are unless you turn on sharing in a group.</p>
        ${state.pos ? `${ok('Location is on.')}${compassAsk() ? '<p>One more: your phone\'s <b>compass</b> shows which way you\'re facing when you\'re stopped, like at a fork in the trail.</p>' : phoneCompass.live && phoneCompass.asks ? ok('Compass is on.') : ''}${wCompassNo ? '<p class="bbwarn">${esc(wCompassWhy)} The map still shows your direction while you move.</p>' : ''}` : wGpsRefused ? `<div class="bbwarn"><b>Location is off for TrailLink.</b> ${isIos() ? 'Open the iPhone\'s Settings › Privacy & Security › Location Services, tap TrailLink or Safari Websites, and choose While Using.' : 'Tap the lock icon by the address, then Permissions › Location.'} Then try again.</div>` : gpsOn ? '<p class="wok wait">Looking for you. If the phone asks, tap Allow.</p>' : ''}
        <div class="btns">${state.pos && compassAsk() ? '<button class="primary" data-w="compass">Turn on compass</button>' : state.pos ? next() : gpsOn ? next('Next', '') : `<button class="primary" data-w="gps">${wGpsRefused ? 'Try again' : 'Turn on location'}</button>`}</div>`;
    },
    alerts() {
      return `${big(ICONS.bell)}<h1>Turn on safety alerts</h1><p>Your phone tells you when someone in your group presses <b>SOS</b>, breaks down or is overdue, even with TrailLink closed.</p><p class="quiet">Chat messages stay quiet unless you ask for them in Settings.</p>
        ${chat.pushOn ? ok('Safety alerts are on.') : ''}
        <div class="btns">${chat.pushOn ? next() : chat.pushSupported ? '<button class="primary" data-w="push">Turn on alerts</button>' : ''}</div>${chat.pushOn || chat.pushSupported ? '' : `<p class="bbwarn">Alerts only work when TrailLink is opened from its Home Screen icon.</p><div class="btns"><button data-w="install">Show me how</button></div>`}`;
    },
    group() {
      const g = community.group, code = store.get<string | null>('pendingJoin', null) ?? '';
      return `${big(ICONS.qr)}<h1>Join your group</h1>${g ? `${ok(`You're in <b>${esc(g.name)}</b>${community.watching ? ', following from home' : ''}.`)}
        ${community.watching ? '' : `<label class="tg"><span><b>Share my location</b><br><span class="quiet">So the group can see you on the map. You can turn it off any time.</span></span><input type="checkbox" data-w="share" ${community.sharing ? 'checked' : ''}></label>`}<div class="btns">${next()}</div>`
        : `<p>Your ride leader has a 6-letter code, or a QR code you can scan.</p><form id="wgroup" class="form"><label>Group code<input name="code" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="ABC123" value="${esc(code)}" style="text-transform:uppercase;letter-spacing:3px"></label>
          <label class="tg"><span><b>I'm not riding</b><br><span class="quiet">Just following from home</span></span><input type="checkbox" name="follow"></label>
          <div class="btns"><button class="primary" ${state.groupBusy ? 'disabled' : ''}>${state.groupBusy ? 'Joining…' : 'Join'}</button><button type="button" data-w="scan">${inl(ICONS.qr)} Scan</button></div></form><p class="quiet">No code yet? Skip this and join later in <b>Group</b>.</p>`}`;
    },
    look() {
      return `${big(ICONS.gear)}<h1>Pick your look</h1><p>Every look has the same buttons, and they do the same jobs. Change it any time in <b>Me › Settings</b>.</p>
        <div class="lookcards" role="group" aria-label="Look">${LOOKS.map(l => `<button data-look="${l.key}" aria-pressed="${look === l.key}">${lookPic(l.key)}${l.name}</button>`).join('')}</div><p class="quiet">${LOOKS.find(l => l.key === look)!.about}</p><div class="btns">${next()}</div>`;
    },
    ready() {
      return `<h1>You're ready to ride</h1><p>Three things to know:</p>
        <div class="wrow"><i class="wsos">SOS</i><span><b>Hold SOS for 3 seconds</b>Your group gets an emergency alert with your location. It doesn't call 911.</span></div>
        <div class="wrow"><i class="wmark">${inl(PIN_MARK, 22)}</i><span><b>Tap Mark</b>Save a camp or a meeting spot, or warn riders about a downed tree.</span></div>
        <div class="wrow"><i>${inl(ICONS.download, 22)}</i><span><b>Save a map before you lose signal</b>Do it at home or on the way, in Ride › Offline maps.</span></div>
        ${state.pos && navigator.onLine ? '<div class="btns"><button data-w="save">Save 10 miles around me</button></div>' : ''}<div class="btns">${next('Show me the map')}</div>
        <p class="quiet">Skipped something? <b>Ready to ride?</b> in the Ride menu lists what's left.</p>`;
    },
  };
  el.innerHTML = `<div class="wcard"><div class="wtop">${wAt ? `<button class="ibtn" data-w="back" aria-label="Back">${ICONS.back}</button>` : '<span></span>'}<span class="wdots" aria-label="Step ${wAt + 1} of ${WSTEPS.length}">${WSTEPS.map((_, i) => `<i class="${i === wAt ? 'on' : ''}"></i>`).join('')}</span>${step === 'you' || step === 'ready' ? '<span></span>' : '<button class="wskip" data-w="next">Skip</button>'}</div>
    ${V[step]()}<p id="wmsg" class="quiet" role="status"></p></div>`;
}
const wSay = (t: string) => { const m = document.getElementById('wmsg'); if (m) m.textContent = plain(t); };
function welcomeJoin(code: string, follow = false) {
  store.set('pendingJoin', null); state.groupBusy = true; drawWelcome();
  community.joinGroup(code).then(() => follow ? community.setWatching(true) : undefined).then(() => { void chat.refresh(); }, (err: Error) => { store.set('pendingJoin', code); setTimeout(() => wSay(err.message), 30); })
    .finally(() => { state.groupBusy = false; if (welcomeOpen()) drawWelcome(); });
}
$('#welcome').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-w],button[data-look]'); if (!b) return;
  if (b.dataset.look) { setLook(b.dataset.look as Look); drawWelcome(); return; }
  const w = b.dataset.w;
  if (w === 'next') welcomeGo(wAt + 1);
  else if (w === 'back') welcomeGo(wAt - 1);
  else if (w === 'gps') { wGpsRefused = false; startGps(() => { wGpsRefused = true; }); drawWelcome(); }
  else if (w === 'compass') { wSay('Asking the phone…'); void askCompass().then(async yes => {
    if (!yes && phoneCompass.problem === 'notap') { wSay(compassWhy()); return; } // the button stays
    const works = yes && await phoneCompass.working(); wCompassNo = !works; wCompassWhy = yes ? COMPASS_SILENT : compassWhy(); drawWelcome();
  }); }
  else if (w === 'push') { wSay('One moment…'); chat.enablePush().then(() => drawWelcome(), (err: Error) => wSay(err.message)); }
  else if (w === 'install') installHelp();
  else if (w === 'scan') void scanQr();
  else if (w === 'save') { endWelcome(); saveAround(); }
});
$('#welcome').addEventListener('change', e => {
  const t = e.target as HTMLInputElement; if (t.dataset.w !== 'share') return;
  const on = t.checked; community.setSharing(on).then(() => { lastShare = 0; maybeSharePosition(); wSay(on ? 'The group can see where you are.' : 'The group can\'t see you.'); }, (err: Error) => { t.checked = !on; wSay(err.message); });
});
$('#welcome').addEventListener('input', () => { const m = document.getElementById('wmsg'); if (m?.textContent) m.textContent = ''; });
$('#welcome').addEventListener('submit', e => {
  e.preventDefault(); const form = e.target as HTMLFormElement, f = new FormData(form);
  if (form.id === 'wyou') {
    const name = String(f.get('name') ?? '').trim(), typed = String(f.get('phone') ?? '').trim(), phone = typed ? cleanPhone(typed) : null, shared = f.has('shared');
    if (!name) { wSay('Type the name your group knows you by.'); return; }
    if (typed && !phone) { wSay('That doesn\'t look like a phone number. Include the area code, or leave it empty.'); return; }
    (document.activeElement as HTMLElement | null)?.blur();
    void community.saveName(name);
    if (phone ? phone !== community.myPhone?.phone || shared !== community.myPhone?.shared : community.myPhone) community.saveMyPhone(phone ? { phone, shared } : null).then(() => {}, (err: Error) => wSay(`Your number wasn't saved. ${plain(err.message)} Add it later in Me › Account.`));
    welcomeGo(wAt + 1);
  } else if (form.id === 'wgroup') {
    const code = codeFrom(String(f.get('code') ?? '')); (document.activeElement as HTMLElement | null)?.blur();
    if (!code) { wSay('A group code has 6 letters and numbers. Check it with your ride leader.'); return; }
    welcomeJoin(code, f.has('follow'));
  }
});
// Background updates re-draw the open tab, except while the rider is typing in it.
const typingIn = (sel: string) => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && (a as HTMLInputElement).type !== 'checkbox' && !!a.closest(sel); };
// Background updates wait while a finger is on the panel, so a row can't move under a tap.
let paneTouch = false, paneRedraw = false;
$('#pane').addEventListener('pointerdown', () => { paneTouch = true; }, { capture: true });
for (const ev of ['pointerup', 'pointercancel'] as const) document.addEventListener(ev, () => {
  if (!paneTouch) return; paneTouch = false;
  if (paneRedraw) { paneRedraw = false; setTimeout(() => { if (!state.detail && !typingIn('#pane')) renderPane(); }, 350); }
});
community.onChange = () => { repairHazards(); updateGate(); backupOnSignIn(); renderMapChat(); updateUnread(); drawHelp(); renderChips(); updatePeek(); refreshRiderTrails(); applyRigMarks(); drawRiders(); drawRemotePins(); drawPins(); refreshPopup(); if (['settings', 'me', 'gmore', 'trails', 'garage', 'group', 'pins', 'account', 'stats'].includes(state.tab) && !state.detail && !typingIn('#pane')) { if (paneTouch) paneRedraw = true; else renderPane(); } };
updateGate();
// Sign-in by emailed code: typed into this TrailLink, so it never jumps to another browser.
let gateEmail = '';
// Phones may reload the page while the rider is in their mail app: remember that a code is on its way (codes last an hour).
const codeSent = store.get<{ email: string; at: number } | null>('codeSent', null);
function askCode(focus = true) {
  $('#gatemsg').textContent = `We emailed a 6-digit code to ${gateEmail}. Type it here (don't tap anything in the email).`;
  $('#gateform').hidden = true; $('#gateintro').hidden = true; $('#gatecode').hidden = false;
  if (focus) $<HTMLInputElement>('#gatecode input').focus();
}
if (codeSent && Date.now() - codeSent.at < 3600e3) {
  if (community.trusted) state.signin = { email: codeSent.email, sent: true, busy: false }; // the form under Me › Account
  else { gateEmail = codeSent.email; askCode(false); }
}
$('#gateform').addEventListener('submit', e => {
  e.preventDefault();
  gateEmail = String(new FormData(e.target as HTMLFormElement).get('email') ?? '').trim();
  const msg = $('#gatemsg');
  msg.textContent = 'Sending…';
  community.sendCode(gateEmail, community.me()?.name ?? '').then(
    () => { store.set('codeSent', { email: gateEmail, at: Date.now() }); askCode(); },
    (err: Error) => { msg.textContent = err.message; },
  );
});
$('#gatecode').addEventListener('submit', e => {
  e.preventDefault();
  const code = String(new FormData(e.target as HTMLFormElement).get('code') ?? '').replace(/\D/g, '');
  const msg = $('#gatemsg'); msg.textContent = 'Signing in…';
  community.verifyCode(gateEmail, code).then(() => { store.set('codeSent', null); msg.textContent = ''; updateGate(); toast('Signed in. Welcome to TrailLink!'); },
    () => { msg.textContent = "That code didn't work. Check it, or go back and get a new one."; });
});
$('#gateback').addEventListener('click', () => { store.set('codeSent', null); $('#gateform').hidden = false; $('#gateintro').hidden = false; $('#gatecode').hidden = true; $('#gatemsg').textContent = ''; });
setInterval(() => { if (document.visibilityState === 'visible') void community.sync(); }, 120_000);
// Group positions: check for updates every 20 seconds while the app is open.
setInterval(() => { if (document.visibilityState === 'visible' && community.group) void community.refreshGroup().then(() => chat.refresh()); }, 20_000);
window.addEventListener('online', () => { void chat.flush(); void chat.refresh(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void chat.refresh(); });
// Opened from a message notification: go to the group.
if (location.hash === '#group') { history.replaceState(null, '', location.pathname); setTimeout(() => { if (!backBanner()) setChatOpen(true); }, 1500); } // an "are you back?" or overdue notice: its banner, not the chat
if (testSkip()) pretend(); // no real sign-in at all
else void community.init().then(() => { updateGate(); void community.refreshGroup().then(() => { void chat.refresh(); void chat.refreshLog(); }); }, updateGate);
setInterval(() => { if (community.group) drawRiders(); }, 60_000); // keep 'x min ago' labels current
// Riders' reports: check every minute while the app is open.
setInterval(() => { if (document.visibilityState === 'visible') void community.fetchSharedPins().then(() => community.onChange()); }, 60_000);
window.addEventListener('online', () => { void community.sync(); });
// Old SOS pins were saved as hazard reports: make them private SOS pins (not shared, not strobing).
{ let n = 0; for (const p of state.pins) if (p.kind === 'hazard' && p.note === 'Emergency' && !p.sid) { p.kind = 'note'; p.sos = true; p.sosOk = true; n++; } if (n) store.savePins(state.pins); }
render();
map.on('load', drawPins);
if (!needWelcome()) startGps();
void applyWakeLock();
updateRecBtn();
updateWx(); // last saved forecast right away; a fresh one after the first GPS fix

// ---------------------------------------------------------------- map buttons fit the map
// When the panel is open the map gets short: make the side buttons lower, so they never spill over the tabs.
function fitFabs() {
  const fabs = document.querySelector<HTMLElement>('.fabs'), rep = $('#btn-report');
  if (!fabs) return;
  const steps = ['compact', 'norec', 'nocenter']; // very short map: leave out what's also in the Ride menu, then Center
  fabs.classList.remove(...steps);
  const room = () => rep.getBoundingClientRect().top - fabs.getBoundingClientRect().top - 10;
  for (const s of steps) { if (fabs.scrollHeight <= room()) break; fabs.classList.add(s); }
  // The radar steps aside when the map is too short for it above SOS (sheet half open, keyboard up).
  radarEl.classList.remove('squeezed');
  if (!radarEl.hidden) {
    const sos = $('#btn-sos').getBoundingClientRect(), r = radarEl.getBoundingClientRect();
    if (r.height && sos.height && r.bottom > sos.top - 6 && r.right > sos.left && r.left < sos.right) radarEl.classList.add('squeezed');
  }
}
new ResizeObserver(() => fitFabs()).observe($('#mapwrap'));
new ResizeObserver(() => $('#mapwrap').style.setProperty('--chips-h', `${$('#chips').offsetHeight}px`)).observe($('#chips'));
new MutationObserver(() => fitFabs()).observe($('#mapwrap'), { attributes: true, attributeFilter: ['class'] });
fitFabs();

// ---------------------------------------------------------------- elevation strip on the map
// The ride being recorded (live), or the ride you picked, as a slim elevation chart over the map.
// Drag along it to follow the ride on the map; tap the words to open the Ride tab.
function elevRide(): Track | null {
  if (!state.elevLine) return null;
  if (state.recording && !state.viewRide) return state.recording;
  return state.viewRide ? state.tracks.find(t => t.id === state.viewRide && t.points.length > 1) ?? null : null;
}
function drawElevLine() {
  const t = elevRide();
  // Hidden while the Ride tab (with the full chart) is open.
  if (!t || (state.tab === 'ride' && !$('#app').classList.contains('collapsed'))) { elevEl.hidden = true; elevAt = null; return; }
  // While recording, rebuild at most every 5 s (new GPS points arrive every second).
  if (elevCache?.id === t.id && elevCache.n !== t.points.length && t === state.recording && performance.now() - elevDrawnAt < 5000) {
    if (!elevTimer) elevTimer = window.setTimeout(() => { elevTimer = 0; drawElevLine(); }, 5000);
    return;
  }
  if (elevCache?.id !== t.id || elevCache.n !== t.points.length) { elevCache = { id: t.id, n: t.points.length, pr: buildProfile(t.points) }; if (!elevDrag) elevAt = null; }
  elevDrawnAt = performance.now();
  const pr = elevCache.pr, live = t === state.recording;
  if (!pr) {
    elevEl.innerHTML = live ? '<div class="el-text"><b>● Rec</b><span>Elevation builds as you ride</span></div>'
      : `<div class="el-text"><b>${esc(rideShort(t))}</b><span>No elevation: GPS didn't report altitude</span><button class="el-x" data-elclose aria-label="Hide">${ICONS.x}</button></div>`;
    elevEl.hidden = false; return;
  }
  // Where to put the dot: where you dragged; else the end of a live ride; else your spot if you're on the ride.
  let at = elevAt;
  if (at == null && live) at = pr.d.length - 1;
  if (at == null && state.pos) { const i = indexNear(pr, state.pos.lat, state.pos.lon); if (distanceM(state.pos, { lat: pr.lat[i], lon: pr.lon[i] }) < 60) at = i; }
  const info = at == null ? `${(pr.total / MI).toFixed(1)} mi · ▲${Math.round(pr.climb * FT).toLocaleString()} ft`
    : `${fmtFt(pr.e[at])} <span class="el-g" style="--c:${GRADES.find(g => Math.abs(pr.g[at!]) < g.max)!.color}">${pr.g[at] > 0.5 ? '▲' : pr.g[at] < -0.5 ? '▼' : ''}${Math.abs(Math.round(pr.g[at]))}%</span> · ${(pr.d[at] / MI).toFixed(2)} mi`;
  const dotXY = at == null ? null : miniXY(pr, at);
  elevEl.innerHTML = `<div class="el-chart">${miniProfileSvg(pr, at)}${dotXY ? `<i class="el-dot" style="left:${dotXY.x.toFixed(2)}%;top:${dotXY.y.toFixed(2)}%"></i>` : ''}</div><div class="el-text"><b data-elopen title="${esc(t.name)}">${live ? '● Rec' : esc(rideShort(t))}</b><span data-elopen>${info}</span>${live ? '' : `<button class="el-x" data-elclose aria-label="Hide this ride's elevation">${ICONS.x}</button>`}</div>`;
  elevEl.hidden = false;
}
function elevFrom(e: PointerEvent) {
  const pr = elevCache?.pr, svg = elevEl.querySelector('.el-svg'); if (!pr || !svg) return;
  const r = svg.getBoundingClientRect();
  elevAt = indexAt(pr, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * pr.total);
  scrubMarker.setLngLat([pr.lon[elevAt], pr.lat[elevAt]]); if (!scrubEl.isConnected) scrubMarker.addTo(map);
  drawElevLine();
}
/** Where the dot was before this touch: a quick sideways flick switches strips and puts things back. */
let elevPrev: { at: number | null; follow: boolean } | null = null;
elevEl.addEventListener('pointerdown', e => {
  if (!(e.target as Element).closest('.el-chart')) return;
  elevPrev = { at: elevAt, follow: state.follow };
  elevDrag = true; elevEl.setPointerCapture(e.pointerId); state.follow = false; $('#btn-center').classList.remove('active'); elevFrom(e);
});
elevEl.addEventListener('pointermove', e => { if (elevDrag) elevFrom(e); });
for (const ev of ['pointerup', 'pointercancel'] as const) elevEl.addEventListener(ev, () => { elevDrag = false; });
elevEl.addEventListener('click', e => {
  const b = e.target as Element;
  if (b.closest('[data-elclose]')) { state.viewRide = null; state.scrubI = null; elevAt = null; scrubMarker.remove(); afterRidePane(); if (state.tab === 'ride') renderPane(); return; }
  if (b.closest('[data-elopen]')) { const t = elevRide(); if (t && t !== state.recording) openRide(t.id); else { state.tab = 'ride'; setPanel(true); render(); } }
});

// ---------------------------------------------------------------- ride → trails editor
// Turn a recorded ride into one or more rider trails: drag the two end handles to trim it (the drive in and out),
// tap the line to split it into sections, then give each section its own name and difficulty.
// The recording itself is never changed.
const SEC_COLORS = ['#22D3EE', '#F472B6', '#A3E635', '#FACC15', '#C084FC', '#FB923C'];
let rideEdit: null | { rideId: string; coords: [number, number][]; a: number; b: number; splits: number[]; markers: maplibregl.Marker[] } = null;
function editBounds() { const e = rideEdit!; return [e.a, ...e.splits.filter(i => i > e.a && i < e.b).sort((x, y) => x - y), e.b]; }
function editSections(): [number, number][][] { const e = rideEdit!, bd = editBounds(); return bd.slice(1).map((end, k) => e.coords.slice(bd[k], end + 1)); }
function nearestIndex(lngLat: { lng: number; lat: number }, lo = 0, hi = Infinity) {
  const e = rideEdit!; let best = -1, bd = Infinity;
  for (let i = Math.max(0, lo); i <= Math.min(e.coords.length - 1, hi); i++) {
    const d = distanceM({ lat: lngLat.lat, lon: lngLat.lng }, { lat: e.coords[i][1], lon: e.coords[i][0] });
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
function startRideEdit(rideId: string) {
  const ride = state.tracks.find(r => r.id === rideId); if (!ride || ride.points.length < 3) { toast('That ride is too short to make a trail.'); return; }
  stopRideEdit();
  const coords = ride.points.map(p => [p.lon, p.lat] as [number, number]);
  rideEdit = { rideId, coords, a: 0, b: coords.length - 1, splits: [], markers: [] };
  closeSheet(); popup.remove(); setPanel(false); state.follow = false; $('#btn-center').classList.remove('active');
  $('#mapwrap').classList.add('editing');
  drawRideEdit();
  // Fit the ride below the editor bar, once the panel has closed and the map has its full size.
  const lons = coords.map(c => c[0]), lats = coords.map(c => c[1]);
  setTimeout(() => {
    map.resize();
    const pad = viewPad(30), bar = document.getElementById('editbar')?.getBoundingClientRect(), mw = $('#map').getBoundingClientRect();
    if (bar) pad.top = Math.max(pad.top, bar.bottom - mw.top + 24);
    map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: pad, duration: 500 });
  }, 350);
}
function stopRideEdit() {
  if (!rideEdit) return;
  for (const m of rideEdit.markers) m.remove();
  rideEdit = null;
  for (const id of ['edit-secs', 'edit-casing', 'edit-full']) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource('edit')) map.removeSource('edit');
  document.getElementById('editbar')?.remove();
  $('#mapwrap').classList.remove('editing');
}
function drawRideEdit() {
  const e = rideEdit; if (!e) return;
  const secs = editSections();
  const fc: FeatureCollection = { type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { full: 1 }, geometry: { type: 'LineString', coordinates: e.coords } },
    ...secs.map((c, k) => ({ type: 'Feature' as const, properties: { color: SEC_COLORS[k % SEC_COLORS.length] }, geometry: { type: 'LineString' as const, coordinates: c } })),
  ] };
  const src = map.getSource('edit') as GeoJSONSource | undefined;
  if (src) src.setData(fc);
  else {
    map.addSource('edit', { type: 'geojson', data: fc });
    map.addLayer({ id: 'edit-full', type: 'line', source: 'edit', filter: ['==', ['get', 'full'], 1], paint: { 'line-color': '#9CA3AF', 'line-width': 3, 'line-dasharray': [1.5, 1.5], 'line-opacity': 0.9 } });
    map.addLayer({ id: 'edit-casing', type: 'line', source: 'edit', filter: ['!=', ['get', 'full'], 1], paint: { 'line-color': '#fff', 'line-width': 9 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
    map.addLayer({ id: 'edit-secs', type: 'line', source: 'edit', filter: ['!=', ['get', 'full'], 1], paint: { 'line-color': ['get', 'color'], 'line-width': 5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
  }
  // Handles: the two ends (drag along the ride) and split points (drag, or tap to remove).
  for (const m of e.markers) m.remove();
  e.markers = [];
  const handle = (i: number, kind: 'start' | 'end' | 'split', k: number) => {
    const el = document.createElement('div');
    el.className = `edithandle ${kind}`;
    el.innerHTML = kind === 'split' ? '✂' : kind === 'start' ? 'A' : 'B';
    el.title = kind === 'split' ? 'Drag to move the split, tap to remove it' : 'Drag along the ride to trim';
    const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(e.coords[i]).addTo(map);
    let moved = false;
    m.on('drag', () => {
      moved = true;
      const ll = m.getLngLat();
      if (kind === 'start') { e.a = nearestIndex(ll, 0, e.b - 2); }
      else if (kind === 'end') { e.b = nearestIndex(ll, e.a + 2); }
      else { e.splits[k] = nearestIndex(ll, e.a + 2, e.b - 2); }
      updateEditLines();
    });
    m.on('dragend', () => { e.splits = [...new Set(e.splits)].filter(x => x > e.a + 1 && x < e.b - 1); drawRideEdit(); });
    el.addEventListener('click', ev => { ev.stopPropagation(); if (kind === 'split' && !moved) { e.splits.splice(k, 1); drawRideEdit(); } moved = false; });
    e.markers.push(m);
  };
  handle(e.a, 'start', 0); handle(e.b, 'end', 0);
  e.splits.forEach((i, k) => handle(i, 'split', k));
  updateEditBar();
}
/** While dragging: redraw the lines and bar only (the handles move themselves). */
function updateEditLines() {
  const e = rideEdit; if (!e) return;
  const secs = editSections();
  (map.getSource('edit') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { full: 1 }, geometry: { type: 'LineString', coordinates: e.coords } },
    ...secs.map((c, k) => ({ type: 'Feature' as const, properties: { color: SEC_COLORS[k % SEC_COLORS.length] }, geometry: { type: 'LineString' as const, coordinates: c } })),
  ] });
  updateEditBar();
}
function updateEditBar() {
  const e = rideEdit; if (!e) return;
  const secs = editSections(), total = secs.reduce((m, c) => m + lengthMiles(c), 0);
  let bar = document.getElementById('editbar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'editbar'; $('#mapwrap').appendChild(bar); }
  bar.innerHTML = `<b>Make trails from this ride</b>
    <span>Drag <i class="eh">A</i> and <i class="eh">B</i> to trim · tap the line to split · ${secs.length} section${secs.length > 1 ? 's' : ''}, ${total.toFixed(2)} mi</span>
    <div class="secchips">${secs.map((c, k) => `<i style="--c:${SEC_COLORS[k % SEC_COLORS.length]}">${k + 1} · ${lengthMiles(c).toFixed(2)} mi</i>`).join('')}</div>
    <div class="btns"><button data-edit="cancel">Cancel</button><button class="primary" data-edit="next">Next</button></div>`;
}
function editTap(pt: { x: number; y: number }) {
  const e = rideEdit!;
  // Split where the line was tapped (within ~30 px of it), not too close to the ends or another split.
  const ll = map.unproject([pt.x, pt.y]);
  const i = nearestIndex(ll, e.a + 2, e.b - 2);
  if (i < 0) return;
  const p = map.project(e.coords[i]);
  if (Math.hypot(p.x - pt.x, p.y - pt.y) > 30) { toast('Tap on the colored line to split it.'); return; }
  if (e.splits.some(x => Math.abs(x - i) < 2)) return;
  e.splits.push(i); drawRideEdit();
}
$('#mapwrap').addEventListener('click', ev => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('#editbar button'); if (!b || !rideEdit) return;
  if (b.dataset.edit === 'cancel') stopRideEdit();
  else if (b.dataset.edit === 'next') sectionsSheet();
});
function sectionsSheet() {
  const secs = editSections(), ride = state.tracks.find(r => r.id === rideEdit!.rideId), me = community.me();
  const lv = (k: number) => `<select name="d${k}">${LEVELS.map(l => `<option value="${l.n}" ${l.n === 3 ? 'selected' : ''}>${l.n} · ${l.band}</option>`).join('')}</select>`;
  sheet(`<h3>${secs.length > 1 ? `${secs.length} trails` : 'New trail'} from ${esc(ride?.name ?? 'this ride')}</h3>
    <form id="splitform" class="form">
      ${secs.map((c, k) => `<fieldset class="secfs" style="--c:${SEC_COLORS[k % SEC_COLORS.length]}"><legend><i></i>Section ${k + 1} · ${lengthMiles(c).toFixed(2)} mi</legend>
        <label>Name<input name="n${k}" required maxlength="60" placeholder="${secs.length > 1 ? `e.g. Ridge climb (part ${k + 1})` : 'e.g. Cougar Ridge connector'}"></label>
        <label>Difficulty${lv(k)}</label></fieldset>`).join('')}
      <label>Vehicles that fit<select name="vehicles">${(Object.keys(VEHICLE_FIT) as VehicleFit[]).map(k => `<option value="${k}">${VEHICLE_FIT[k]}</option>`).join('')}</select></label>
      <label>Notes (all sections)<textarea name="notes" rows="2" maxlength="500" placeholder="Conditions, obstacles, gates, best direction…"></textarea></label>
      <label>Created by<input name="by" required maxlength="40" value="${esc(me?.name ?? '')}"></label>
      <p class="quiet">Your recorded ride stays as it is. Trails are shared with all riders and can be rated.</p>
      <div class="btns"><button type="button" data-close>Back</button><button class="primary">Save ${secs.length > 1 ? `${secs.length} trails` : 'trail'}</button></div>
    </form>`);
}
async function saveSections(f: HTMLFormElement) {
  const e = rideEdit; if (!e) return;
  const fd = new FormData(f), secs = editSections();
  community.setName(String(fd.get('by') ?? ''));
  const notes = String(fd.get('notes') ?? '').trim() || undefined, vehicles = fd.get('vehicles') as VehicleFit;
  const btn = f.querySelector<HTMLButtonElement>('button.primary'); if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  const names: string[] = [];
  for (let k = 0; k < secs.length; k++) {
    const t = await community.addTrail({ name: String(fd.get(`n${k}`)).trim(), difficulty: Number(fd.get(`d${k}`)), vehicles, notes, coords: secs[k] });
    names.push(t.name);
  }
  closeSheet(); stopRideEdit(); refreshRiderTrails(); renderPane(); checkBadges();
  toast(names.length > 1 ? `Saved ${names.length} trails.` : `Saved "${names[0]}".`);
}

// ---------------------------------------------------------------- pin clusters
// Zoomed out (below 14), pins close together on screen fold into one numbered bubble; tap it to zoom in.
const clusterMarkers: maplibregl.Marker[] = [];
let clusterFrame = 0;
function clusterPins() {
  if (clusterFrame) return;
  clusterFrame = requestAnimationFrame(() => {
    clusterFrame = 0;
    for (const m of clusterMarkers) m.remove();
    clusterMarkers.length = 0;
    const all = [...pinMarkers.values(), ...remoteMarkers.values()];
    for (const m of all) m.getElement().style.visibility = '';
    if (map.getZoom() >= 14 || all.length < 2) return;
    const cell = 56, groups = new Map<string, maplibregl.Marker[]>();
    for (const m of all) {
      const p = map.project(m.getLngLat()), key = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`;
      (groups.get(key) ?? groups.set(key, []).get(key)!).push(m);
    }
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      for (const m of g) m.getElement().style.visibility = 'hidden';
      const lng = g.reduce((a, m) => a + m.getLngLat().lng, 0) / g.length, lat = g.reduce((a, m) => a + m.getLngLat().lat, 0) / g.length;
      const el = document.createElement('button');
      el.className = 'pincluster'; el.textContent = String(g.length);
      el.setAttribute('aria-label', `${g.length} pins here. Tap to zoom in.`);
      el.addEventListener('click', ev => {
        ev.stopPropagation(); state.follow = false; $('#btn-center').classList.remove('active');
        const ls = g.map(m => m.getLngLat());
        map.fitBounds([[Math.min(...ls.map(l => l.lng)), Math.min(...ls.map(l => l.lat))], [Math.max(...ls.map(l => l.lng)), Math.max(...ls.map(l => l.lat))]], { padding: viewPad(60), maxZoom: 16 });
      });
      clusterMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map));
    }
  });
}
map.on('zoomend', clusterPins);
map.on('moveend', clusterPins);

// ---------------------------------------------------------------- Me › Stats
// Totals from your recorded rides (all on the phone, works offline): this month, this year, lifetime, a bar per
// month for the last 12 months, and your records.
function statsHtml(): string {
  const rides = state.tracks.filter(t => t.endedAt && t.points.length > 1).map(t => ({ t, s: stats(t.points), hi: Math.max(...t.points.map(p => p.alt ?? -1e9)) }));
  if (!rides.length) return '<h2>My stats</h2><p class="quiet">Record a ride (Ride tab) and your miles, climbing and records show up here.</p>';
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const sum = (list: typeof rides) => ({ n: list.length, mi: list.reduce((a, r) => a + r.s.miles, 0), min: list.reduce((a, r) => a + r.s.movingMin, 0), ft: list.reduce((a, r) => a + r.s.gainFt, 0) });
  const inMonth = (r: typeof rides[number], yy: number, mm: number) => { const d = new Date(r.t.startedAt); return d.getFullYear() === yy && d.getMonth() === mm; };
  const month = sum(rides.filter(r => inMonth(r, y, m))), last = sum(rides.filter(r => inMonth(r, m ? y : y - 1, m ? m - 1 : 11)));
  const year = sum(rides.filter(r => new Date(r.t.startedAt).getFullYear() === y)), life = sum(rides);
  const card = (label: string, v: ReturnType<typeof sum>, cmp?: ReturnType<typeof sum>) => `<div class="stcard"><span class="quiet">${label}</span><b>${v.mi.toFixed(1)} mi</b>
    <span>${v.n} ride${v.n === 1 ? '' : 's'} · ${fmtDur(v.min * 60000)} · ▲${v.ft.toLocaleString()} ft</span>${cmp && cmp.mi ? `<span class="quiet">${v.mi >= cmp.mi ? '▲' : '▼'} ${Math.abs(v.mi - cmp.mi).toFixed(1)} mi vs last month</span>` : ''}</div>`;
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(y, m - 11 + i, 1); return { label: d.toLocaleDateString([], { month: 'narrow' }), mi: sum(rides.filter(r => inMonth(r, d.getFullYear(), d.getMonth()))).mi }; });
  const top = Math.max(1, ...months.map(x => x.mi));
  const longest = rides.reduce((a, r) => (r.s.miles > a.s.miles ? r : a)), climb = rides.reduce((a, r) => (r.s.gainFt > a.s.gainFt ? r : a)), high = rides.reduce((a, r) => (r.hi > a.hi ? r : a));
  return `<h2>My stats</h2>
    <div class="stcards">${card('This month', month, last)}${card(String(y), year)}${card('Lifetime', life)}</div>
    <h2>Miles by month</h2>
    <div class="stbars" role="img" aria-label="Miles ridden each month, last 12 months">${months.map(x => `<div class="stbar"><i style="height:${Math.round((x.mi / top) * 100)}%"></i><span>${x.mi ? x.mi.toFixed(0) : ''}</span><em>${x.label}</em></div>`).join('')}</div>
    <h2>Records</h2>
    <div class="row"><div class="grow"><b>Longest ride</b><div class="quiet">${longest.s.miles.toFixed(1)} mi · ${esc(longest.t.name)}</div></div><button class="ibtn" data-rideshow="${longest.t.id}" aria-label="Show it on the map">${ICONS.target}</button></div>
    <div class="row"><div class="grow"><b>Most climbing</b><div class="quiet">▲${climb.s.gainFt.toLocaleString()} ft · ${esc(climb.t.name)}</div></div><button class="ibtn" data-rideshow="${climb.t.id}" aria-label="Show it on the map">${ICONS.target}</button></div>
    ${high.hi > -1e8 ? `<div class="row"><div class="grow"><b>Highest point</b><div class="quiet">${Math.round(high.hi * 3.28084).toLocaleString()} ft · ${esc(high.t.name)}</div></div><button class="ibtn" data-rideshow="${high.t.id}" aria-label="Show it on the map">${ICONS.target}</button></div>` : ''}`;
}

// ---------------------------------------------------------------- trail search
// Names come from a small index built with the trail data (names.json, cached for offline use) plus rider trails.
// ---------------------------------------------------------------- OHV parks
interface ParkProps { id: number; name: string; type: 'public' | 'private'; utv: number; vehicles: string; addr: string; trails: number; box: string }
let parkCardAt: { name: string; at: LL; box: number[] } | null = null;
function parkCard(p: ParkProps, at: [number, number]) {
  parkCardAt = { name: p.name, at: { lat: at[1], lon: at[0] }, box: String(p.box).split(',').map(Number) };
  const d = state.pos ? distanceM(state.pos, parkCardAt.at) : null;
  sheet(`<h3>${esc(p.name)}</h3>
    <p class="quiet">${p.type === 'public' ? 'Public OHV area · Texas OHV decal required' : 'Private park · day fee, waiver and park rules'}${d != null ? ` · ${(d / 1609.344).toFixed(d < 16093 ? 1 : 0)} mi ${compass(bearingDeg(state.pos!, parkCardAt.at))}` : ''}</p>
    <p><b>${Number(p.utv) ? 'Side-by-sides allowed' : 'No side-by-sides'}</b><br>${esc(p.vehicles)}</p>
    ${p.addr ? `<p class="quiet">${esc(p.addr)}</p>` : ''}
    <p class="quiet">${Number(p.trails) ? 'The trails shown here come from OpenStreetMap and may not be all of them: get the park\'s own map too.' : 'Its trails aren\'t in the map data yet. Record your ride there and turn it into trails (Past rides › tap the ride › Make trails) so others can see them.'} Check hours and rules with the park before you go.</p>
    <div class="btns"><button data-act2="parkzoom">${inl(ICONS.target)} Show on map</button><button data-act2="parknav">${inl(ICONS.exit)} Navigate here</button>
      <button data-act2="parksave">${isSaved(offlineBase(), parkBox()) ? `${inl(ICONS.check)} Saved offline` : `${inl(ICONS.download)} Save for offline`}</button></div>`);
}
type NameRow = [string, number, number, number, number, string, string]; // name, w, s, e, n, tid, access
// The search index comes in 2° squares (small text files, cached for offline use as they're loaded): the squares
// within ~300 km of you (or of the map) load on the first search; "Search all states" loads the rest.
let trailQuery = '', searchRows: NameRow[] = [], searchAll = false, searchMore = 0;
const namesBase = TRAIL_TILES.replace('{z}/{x}/{y}.pbf', 'names/');
const ACCESS_LONG: Record<string, string> = { o: 'open', l: 'limited', n: 'narrow', s: 'street', c: 'closed', p: 'park' };
const SRC_SHORT: Record<string, string> = { OSM: 'OpenStreetMap', USFS: 'Forest Service', BLM: 'BLM' };
const ACCESS_TEXT: Record<string, string> = { open: 'UTVs allowed', limited: 'UTVs, with limits', narrow: '50" and under only', street: 'highway-legal only', closed: 'closed to off-road vehicles' };
const TID_LONG: [string, string][] = [['o:', 'OSM:'], ['f:', 'USFS:'], ['b:', 'BLM:'], ['p:', 'PARK:']];
let nameCells: Promise<Record<string, number>> | null = null;
const cellRows = new Map<string, Promise<NameRow[]>>();
function parseNames(txt: string): NameRow[] {
  return txt.split('\n').filter(Boolean).map(l => {
    const [nm, w, so, dw, dh, t, a] = l.split('\t');
    let tid = t ?? ''; for (const [x, y] of TID_LONG) if (tid.startsWith(x)) { tid = y + tid.slice(x.length); break; }
    const W = Number(w) / 1e4, S = Number(so) / 1e4;
    return [nm, W, S, W + Number(dw) / 1e4, S + Number(dh) / 1e4, tid, ACCESS_LONG[a ?? ''] ?? ''] as NameRow;
  });
}
function loadCell(k: string) {
  if (!cellRows.has(k)) cellRows.set(k, fetch(`${namesBase}${k}.tsv`).then(r => (r.ok ? r.text() : '')).then(parseNames).catch(() => { cellRows.delete(k); return []; }));
  return cellRows.get(k)!;
}
async function loadNames(): Promise<NameRow[]> {
  nameCells ??= fetch(`${namesBase}index.json`).then(r => (r.ok ? r.json() : {})).catch(() => { nameCells = null; return {}; });
  const keys = Object.keys(await nameCells);
  if (!keys.length) return fetch(TRAIL_TILES.replace('{z}/{x}/{y}.pbf', 'names.json')).then(r => (r.ok ? r.json() as Promise<NameRow[]> : [])).catch(() => []); // older trail data
  const c = state.pos ?? { lat: map.getCenter().lat, lon: map.getCenter().lng };
  const cx = Math.floor(c.lon / 2), cy = Math.floor(c.lat / 2);
  const near = keys.filter(k => { const [x, y] = k.split('_').map(Number); return Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2; });
  const use = searchAll ? keys : near;
  searchMore = keys.length - use.length;
  return (await Promise.all(use.map(loadCell))).flat();
}
function searchResultsHtml(): string {
  if (trailQuery.trim().length < 2) return '';
  const more = searchMore ? `<div class="btns"><button data-searchall>Search all states</button></div>` : '';
  if (!searchRows.length) return `<p class="quiet">No trails by that name ${searchMore ? 'near you' : 'on our map yet'}.</p>${more}`;
  const me = state.pos;
  return searchRows.map((r, i) => {
    const c = { lat: (r[2] + r[4]) / 2, lon: (r[1] + r[3]) / 2 };
    return `<button class="row searchrow" data-searchhit="${i}"><span class="grow"><b>${esc(r[0])}</b><span class="quiet">${r[5].startsWith('PARK:') ? 'OHV park' : r[5].startsWith('RIDER:') ? 'Rider trail' : SRC_SHORT[r[5].split(':')[0]] ?? 'Trail'}${ACCESS_TEXT[r[6]] ? ` · ${ACCESS_TEXT[r[6]]}` : ''}</span></span><span class="quiet">${me ? `${(distanceM(me, c) / 1609.344).toFixed(0)} mi` : ''}</span></button>`;
  }).join('') + more;
}
/** For comparing names: "Hell’s Revenge", "Hell's Revenge" and "hells revenge" are the same trail. */
const plainName = (s: string) => s.toLowerCase().replace(/['’‘`´"“”.]/g, '').replace(/[-–/_&,()]+/g, ' ').replace(/\s+/g, ' ').trim();
async function runSearch() {
  const typed = trailQuery.trim().toLowerCase(), q = plainName(trailQuery);
  const box = document.getElementById('searchres');
  if (q.length < 2) { searchRows = []; if (box) box.innerHTML = ''; return; }
  if (box && !searchRows.length) box.innerHTML = '<p class="quiet">Searching…</p>';
  let rows = await loadNames();
  if (trailQuery.trim().toLowerCase() !== typed) return; // typed on
  const riders: NameRow[] = community.trails().map(t => { const xs = t.coords.map(c => c[0]), ys = t.coords.map(c => c[1]); return [t.name, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), `RIDER:${t.id}`, '']; });
  const me = state.pos, dist = (r: NameRow) => (me ? distanceM(me, { lat: (r[2] + r[4]) / 2, lon: (r[1] + r[3]) / 2 }) : 0);
  const starts = (r: NameRow) => (plainName(r[0]).startsWith(q) ? 0 : 1), hits = () => [...riders, ...rows].filter(r => plainName(r[0]).includes(q));
  let found = hits();
  if (!found.length && searchMore && q.length > 3) { // nothing near you: planning a trip, look everywhere
    if (box) box.innerHTML = '<p class="quiet">Not near you. Searching all states…</p>';
    searchAll = true; rows = await loadNames(); if (trailQuery.trim().toLowerCase() !== typed) return;
    found = hits();
  }
  searchRows = found.sort((a, b) => starts(a) - starts(b) || dist(a) - dist(b)).slice(0, 25);
  const el = document.getElementById('searchres'); if (el) el.innerHTML = searchResultsHtml();
}
$('#pane').addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.id !== 'trailsearch') return; trailQuery = t.value; void runSearch(); });
$('#pane').addEventListener('click', e => {
  if ((e.target as HTMLElement).closest('[data-searchclear]')) { // straight on to the next name: the keyboard stays up
    const box = $<HTMLInputElement>('#trailsearch'); trailQuery = box.value = ''; searchAll = false; void runSearch(); box.focus(); return;
  }
  if ((e.target as HTMLElement).closest('[data-searchall]')) { searchAll = true; searchRows = []; void runSearch(); return; }
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-searchhit]'); if (!b) return;
  const r = searchRows[Number(b.dataset.searchhit)]; if (!r) return;
  state.follow = false; $('#btn-center').classList.remove('active');
  setPanel(false);
  const pad = r[3] - r[1] < 0.002 && r[4] - r[2] < 0.002 ? 0.004 : 0;
  map.fitBounds([[r[1] - pad, r[2] - pad], [r[3] + pad, r[4] + pad]], { padding: viewPad(50), maxZoom: 15, duration: 600 });
  // Highlight it: open its trail page (or the park's card) once the map has moved there and drawn it.
  map.once('moveend', () => setTimeout(() => {
    if (r[5].startsWith('PARK:')) {
      const pk = map.querySourceFeatures('ohvparks').find(x => `PARK:${x.properties.id}` === r[5]);
      if (pk) parkCard(pk.properties as ParkProps, (pk.geometry as Point).coordinates as [number, number]); else toast(r[0]);
      return;
    }
    const layers = [...(state.trails ? TRAIL_LAYERS.map(l => l.id) : []), 'rider-trails'].filter(id => map.getLayer(id) && id !== 'trails-labels' && id !== 'trails-casing');
    const f = map.queryRenderedFeatures({ layers }).find(x => x.properties.tid === r[5]) ?? map.queryRenderedFeatures({ layers }).find(x => (x.properties.name ?? '') && r[0].startsWith(String(x.properties.name)));
    if (!f) { toast(r[0]); return; }
    popupProps = { ...(f.properties as Record<string, string>) };
    const g = f.geometry as Geometry; popupGeom = g.type === 'LineString' ? [g.coordinates as [number, number][]] : g.type === 'MultiLineString' ? (g.coordinates as [number, number][][]) : [];
    const mid = popupGeom.flat()[Math.floor(popupGeom.flat().length / 2)];
    if (useSheetDetails()) { state.detail = true; setPanel(true); if (mid) tapMarker.setLngLat(mid).addTo(map); renderPane(); $('#pane').scrollTop = 0; }
    else if (mid) popup.setLngLat(mid).setHTML(popupHtml(popupProps)).addTo(map);
  }, 900));
});

// ---------------------------------------------------------------- ride recap (after stopping a recording)
function recapFigures(ride: Track) {
  const pts = ride.points, st = stats(pts), pr = buildProfile(pts);
  const total = Math.round(((ride.endedAt ?? Date.now()) - ride.startedAt) / 60000);
  let top = 0;
  for (let i = 2; i < pts.length; i++) { // speed over two steps, ignoring gaps and GPS jumps
    const dt = (pts[i].t - pts[i - 2].t) / 1000; if (dt <= 0 || dt > 60) continue;
    const v = distanceM(pts[i - 2], pts[i]) / dt; if (v < 45) top = Math.max(top, v);
  }
  const steep = pr ? Math.max(...pr.g.map(Math.abs)) : null;
  return { miles: st.miles, total, moving: st.movingMin, stopped: Math.max(0, total - st.movingMin), avg: st.movingMin ? st.miles / (st.movingMin / 60) : 0, top: top * 2.23694, climb: st.gainFt, steep };
}
function rideShapeSvg(ride: Track, w: number, h: number, stroke = '#A3E635'): string {
  const pts = ride.points, lat0 = pts[0].lat * Math.PI / 180;
  const xs = pts.map(p => p.lon * Math.cos(lat0)), ys = pts.map(p => p.lat);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min((w - 24) / Math.max(1e-9, x1 - x0), (h - 24) / Math.max(1e-9, y1 - y0));
  const ox = (w - (x1 - x0) * k) / 2, oy = (h - (y1 - y0) * k) / 2;
  const step = Math.max(1, Math.floor(pts.length / 400));
  const line = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p, i) => `${i ? 'L' : 'M'}${(ox + (p.lon * Math.cos(lat0) - x0) * k).toFixed(1)} ${(h - oy - (p.lat - y0) * k).toFixed(1)}`).join('');
  const s0 = pts[0], s1 = pts[pts.length - 1];
  const P = (p: Pt) => [(ox + (p.lon * Math.cos(lat0) - x0) * k).toFixed(1), (h - oy - (p.lat - y0) * k).toFixed(1)];
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Shape of the ride"><path d="${line}" fill="none" stroke="${stroke}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${P(s0)[0]}" cy="${P(s0)[1]}" r="6" fill="#22C55E" stroke="#fff" stroke-width="2"/><circle cx="${P(s1)[0]}" cy="${P(s1)[1]}" r="6" fill="#EF4444" stroke="#fff" stroke-width="2"/></svg>`;
}
let recapRide: Track | null = null;
function rideRecap(ride: Track, badges = 0) {
  recapRide = ride;
  const f = recapFigures(ride), hm = (m: number) => fmtDur(m * 60000);
  const cell = (v: string, l: string) => `<div><b>${v}</b><span>${l}</span></div>`;
  sheet(`<h3>Ride recap</h3>
    <button class="ridename" data-act2="ridename" aria-label="Name this ride"><b>${ride.named ? esc(ride.name) : 'Name this ride'}</b>${inl(ICONS.pencil)}</button>
    <p class="quiet">${esc(rideWhen(ride))}</p>
    <div class="recapmap">${rideShapeSvg(ride, 320, 170)}</div>
    <div class="recapgrid">
      ${cell(`${f.miles.toFixed(1)} mi`, 'distance')}${cell(hm(f.total), 'total time')}${cell(hm(f.moving), 'moving')}
      ${cell(hm(f.stopped), 'stopped')}${cell(`${f.avg.toFixed(0)} mph`, 'avg moving')}${cell(`${f.top.toFixed(0)} mph`, 'top speed')}
      ${cell(`▲${f.climb.toLocaleString()} ft`, 'climbed')}${f.steep != null ? cell(`${Math.round(f.steep)}%`, 'steepest grade') : ''}${badges ? cell(String(badges), `new badge${badges > 1 ? 's' : ''}`) : ''}
    </div>
    <div class="btns"><button class="primary" data-act2="recapshare">${inl(ICONS.download)} Share as picture</button>${badges ? '<button data-act2="seebadges">See badges</button>' : ''}</div>
    <div class="btns"><button data-act2="rideshow">${inl(ICONS.target)} Show on map</button><button data-act2="ridechart">${inl(ICONS.chart)} Climb chart</button><button data-act2="ridefly">${inl(ICONS.play)} Fly it in 3D</button></div>
    <div class="btns"><button data-act2="recaptrail">${inl(ICONS.pencil)} Make trails</button><button data-act2="ridegpx">${inl(ICONS.download)} Save as GPX file</button></div>
    <div class="btns"><button class="danger" data-act2="rideask">Delete ride</button></div>`);
}
async function shareRecap() {
  const ride = recapRide; if (!ride) return;
  const f = recapFigures(ride), W = 1080, H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#141A16'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#E8501A'; g.font = '800 64px "Barlow Condensed", sans-serif'; g.fillText('TRAIL', 72, 120);
  g.fillStyle = '#fff'; g.fillText('LINK', 72 + g.measureText('TRAIL').width + 6, 120);
  g.fillStyle = '#A9B5AD'; g.font = '600 36px Barlow, sans-serif'; g.fillText(ride.name, 72, 180);
  // The ride's shape, drawn from the same points.
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rideShapeSvg(ride, 936, 620).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('width="100%"', 'width="936" height="620"').replace('stroke-width="3.5"', 'stroke-width="9"'))}`;
  await new Promise(r => { img.onload = r; img.onerror = r; });
  g.drawImage(img, 72, 230, 936, 620);
  const cells: [string, string][] = [[`${f.miles.toFixed(1)} mi`, 'distance'], [fmtDur(f.moving * 60000), 'moving'], [`▲${f.climb.toLocaleString()} ft`, 'climbed'], [`${f.top.toFixed(0)} mph`, 'top speed']];
  cells.forEach(([v, l], i) => {
    const x = 72 + (i % 2) * 480, y = 960 + Math.floor(i / 2) * 170;
    g.fillStyle = '#fff'; g.font = '800 84px "Barlow Condensed", sans-serif'; g.fillText(v, x, y);
    g.fillStyle = '#A9B5AD'; g.font = '600 34px Barlow, sans-serif'; g.fillText(l, x, y + 48);
  });
  const blob: Blob | null = await new Promise(r => c.toBlob(r, 'image/png'));
  if (!blob) { toast("Couldn't make the picture."); return; }
  const file = new File([blob], `${ride.name.replace(/[^\w-]+/g, '_')}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: ride.name }); } catch { /* cancelled */ } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
}

// ---------------------------------------------------------------- one slot for the strips
// Upright, the elevation strip and the group line share one spot: swipe sideways (or tap the dots) to switch.
let stripIdx = store.get('stripIdx', 1);
const stripDots = Object.assign(document.createElement('div'), { className: 'stripdots' });
stripsEl.append(stripDots);
function drawWxStrip() {
  const w = state.wx, days = look === 'full' && w && Date.now() - w.at < 24 * 3600000 ? weekDays(w.days).slice(0, 5) : [];
  wxStrip.innerHTML = days.map(d => `<span>${esc(d.label)}${wxIcon(d.short, d.day, 16)}<b>${d.hi ?? d.lo}°</b></span>`).join('');
  if (wxStrip.hidden !== !days.length) wxStrip.hidden = !days.length;
}
const strips = () => ([[0, elevEl, 'Elevation'], [1, lineEl, 'Group line'], [2, wxStrip, 'Weather']] as const).filter(x => !x[1].hidden);
function updateStrips() {
  const on = strips(), cur = on.some(x => x[0] === stripIdx) ? stripIdx : on.find(x => x[0] === 1)?.[0] ?? on[0]?.[0];
  stripsEl.classList.toggle('both', on.length > 1 && !elevEl.hidden && !lineEl.hidden && look !== 'full');
  stripsEl.classList.toggle('multi', on.length > 0 && look === 'full');
  for (const [i, el] of [[0, elevEl], [1, lineEl], [2, wxStrip]] as const) el.classList.toggle('active', i === cur);
  stripDots.innerHTML = on.length > 1 ? on.map(([i, , n]) => `<button data-strip="${i}" aria-label="${n}" aria-pressed="${i === cur}"></button>`).join('') : '';
}
function setStrip(i: number) { stripIdx = i; store.set('stripIdx', i); updateStrips(); }
new MutationObserver(updateStrips).observe(elevEl, { attributes: true, attributeFilter: ['hidden'] });
new MutationObserver(updateStrips).observe(lineEl, { attributes: true, attributeFilter: ['hidden'] });
new MutationObserver(updateStrips).observe(wxStrip, { attributes: true, attributeFilter: ['hidden'] });
stripDots.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-strip]'); if (b) setStrip(Number(b.dataset.strip)); });
// Swipe anywhere on a strip to switch. On the elevation chart a slow drag moves the dot along the ride; a quick
// flick (under 0.35 s) switches strips instead, and the dot goes back where it was.
let swipe: { x: number; y: number; t: number; chart: boolean } | null = null;
stripsEl.addEventListener('pointerdown', e => { swipe = { x: e.clientX, y: e.clientY, t: performance.now(), chart: !!(e.target as HTMLElement).closest('.el-chart') }; });
stripsEl.addEventListener('pointerup', e => {
  const s = swipe; swipe = null;
  const on = strips(); if (!s || on.length < 2) return;
  const dx = e.clientX - s.x, dy = e.clientY - s.y, dt = performance.now() - s.t;
  if (Math.abs(dx) < 40 || Math.abs(dy) > Math.abs(dx)) return;
  if (s.chart) {
    if (dt > 350) return; // a drag along the chart, not a flick
    if (elevPrev) {
      elevAt = elevPrev.at; state.follow = elevPrev.follow; $('#btn-center').classList.toggle('active', state.follow);
      if (elevAt == null) scrubMarker.remove();
      drawElevLine();
    }
  }
  const at = Math.max(0, on.findIndex(x => x[1].classList.contains('active')));
  setStrip(on[(at + (dx < 0 ? 1 : on.length - 1)) % on.length][0]);
});
stripsEl.addEventListener('pointercancel', () => { swipe = null; });
updateStrips();

// ---------------------------------------------------------------- pull-up sheet
// Drag the grabber (or the tabs) up or down: it follows your finger and settles at peek, half or full height.
// Tap the grabber to open or close. The peek line shows what matters now (recording, group).
// ---------------------------------------------------------------- weather
// Forecast and alerts from the National Weather Service for where you are: refreshed every 15 min (alerts every
// 5 min) with signal, or after moving 15 km; the last forecast stays on the phone. Shown on the line under the
// SOS / chat / Report row (upright) or in the side tab ribbon (sideways); tap for the full forecast. Alerts use the
// help banner when no rider needs help, and are spoken once.
function liveAlerts(): WxAlert[] {
  const w = state.wx; if (!w) return [];
  return w.alerts.filter(a => !a.ends || a.ends > Date.now());
}
/** The alert for the banner: warnings and watches (advisories only in the forecast sheet), not hidden by the rider. */
function bannerAlert(): WxAlert | null {
  return liveAlerts().filter(a => alertLevel(a) !== 'advisory' && !wxHidden.has(a.id)).sort((x, y) => rank(y) - rank(x))[0] ?? null;
}
/** "72° ☀ · NW 8 · 20% · ☼ 1h 40m" (short on a narrow line). */
function wxLine(compact = false): string {
  const w = state.wx, at = state.pos ?? (w ? { lat: w.lat, lon: w.lon } : null);
  const parts: string[] = [];
  if (w && Date.now() - w.at < 6 * 3600000) {
    const h = hourNow(w);
    if (h) {
      parts.push(`${wxIcon(h.short, h.day, 16)}<b>${h.temp}°</b>`);
      if (h.wind >= 5 && !compact) parts.push(`${h.dir} ${h.wind}`);
      const storm = stormSoon(w.hours);
      if (storm) parts.push(`<span class="pkstorm">${inl(ICONS.wx_storm, 14)}${new Date(storm.t).toLocaleTimeString([], { hour: 'numeric' })}</span>`);
      else if (h.pop >= 20 && !compact) parts.push(`${h.pop}% rain`);
    }
  }
  if (at) {
    const sun = nextSun(at.lat, at.lon);
    if (!sun.dark && sun.set) parts.push(`${inl(ICONS.sunset, 15)}${untilText(sun.set - Date.now())}`);
  }
  return parts.join('<em>·</em>');
}
async function refreshWx(force = false) {
  const p = state.pos; if (!p || !navigator.onLine || wxBusy) return;
  const w = state.wx, moved = !w || distanceM(p, { lat: w.lat, lon: w.lon }) > 15000;
  const needF = force || moved || Date.now() - w.at > 15 * 60000, needA = needF || Date.now() - (w?.alertsAt ?? 0) > 5 * 60000;
  if (!needF && !needA) return;
  wxBusy = true;
  try {
    const f = needF ? await fetchForecast(p.lat, p.lon) : w!;
    const alerts = await fetchAlerts(p.lat, p.lon).catch(() => w?.alerts ?? []);
    state.wx = { ...f, alerts, alertsAt: Date.now(), grid: w?.grid && f.gridUrl === w.gridUrl ? w.grid : undefined };
    store.set('wx', state.wx);
    announceAlerts();
  } catch { /* no signal or service busy: keep the last one */ }
  finally { wxBusy = false; updateWx(); }
}
/** New warnings and watches: spoken once, a buzz and a toast. */
function announceAlerts() {
  for (const a of liveAlerts()) {
    if (wxSpoken.has(a.id) || alertLevel(a) === 'advisory') continue;
    wxSpoken.add(a.id);
    const until = a.ends ? ` until ${new Date(a.ends).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
    speak(`Weather alert. ${a.event}${until}.`, alertLevel(a) === 'warn');
    navigator.vibrate?.([200, 100, 200]);
    toast(`${a.event}${until}`);
    void shareAlert(a, until);
  }
  store.set('wxSpoken', [...wxSpoken].slice(-50));
}
/** Post a new warning or watch to the group chat (so riders get it as a notification even with the app closed),
 *  unless a rider in the group already posted it in the last 3 hours. A short random wait keeps two phones that get
 *  the same alert from both posting it. */
async function shareAlert(a: WxAlert, until: string) {
  const g = community.group; if (!g || !community.signedIn) return;
  await new Promise(r => setTimeout(r, 2000 + Math.random() * 15000));
  await chat.refresh().catch(() => {});
  const since = Date.now() - 3 * 3600000;
  if (chat.thread(g.id).some(m => m.body.startsWith('Weather alert:') && m.body.includes(a.event) && Date.parse(m.createdAt ?? m.sentAt) > since)) return;
  try { chat.send('text', `Weather alert: ${a.event}${until} (National Weather Service)`); } catch { /* not in a group any more */ }
}
function updateWx() {
  updatePeek(); drawHelp(); renderChips(); drawWxStrip();
  const r = document.querySelector<HTMLElement>('#wxrail');
  if (r) { const w = wxLine(); r.innerHTML = w; r.hidden = !w; }
}
function setRadar(on: boolean) {
  state.rainRadar = on; store.set('rainRadar', on);
  if (on) { if (!navigator.onLine) toast('Radar shows once there\'s signal.'); void rain.refresh(true).then(() => rain.show(rain.frames.length - 1)); }
  else rain.hide();
  renderChips();
}
// Fresh radar every 5 minutes while it's on.
setInterval(() => { if (state.rainRadar) void rain.refresh(); }, 300000);
rain.onChange = () => renderChips();
map.once('load', () => { if (state.rainRadar) void rain.refresh(true); });
setInterval(() => { void refreshWx(); updateWx(); }, 60000);
window.addEventListener('online', () => void refreshWx());
function wxSheet() {
  const w = state.wx, at = state.pos ?? (w ? { lat: w.lat, lon: w.lon } : null);
  const sun = at ? nextSun(at.lat, at.lon) : null;
  const t = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const alerts = liveAlerts();
  const h = w ? hourNow(w) : null, storm = w ? stormSoon(w.hours) : null;
  sheet(`<h3>Weather${w?.place ? ` near ${esc(w.place)}` : ''}</h3>
    ${w ? `<p class="quiet">National Weather Service · as of ${t(w.at)}${!navigator.onLine ? ' · no signal, showing the last forecast' : ''}</p>` : `<p class="quiet">${navigator.onLine ? 'Getting the forecast…' : 'No forecast saved yet: it loads once there\'s signal.'}</p>`}
    ${alerts.map(a => `<details class="wxalert ${alertLevel(a)}"${alerts.length === 1 ? ' open' : ''}><summary>${inl(ICONS.warn, 16)} <b>${esc(a.event)}</b>${a.ends ? ` · until ${t(a.ends)}` : ''}</summary><p>${esc(a.headline)}</p>${a.instruction ? `<p><b>What to do:</b> ${esc(a.instruction)}</p>` : ''}<p class="quiet">${esc(a.description.slice(0, 900))}</p></details>`).join('')}
    ${h ? `<div class="wxnow">${wxIcon(h.short, h.day, 40)}<div><b>${h.temp}°F</b> ${esc(h.short)}<br><span class="quiet">Wind ${h.dir} ${h.wind} mph · ${h.pop}% chance of rain</span></div></div>` : ''}
    ${w?.days.length ? `<div class="wxweek">${weekDays(w.days).map(d => `<div><span>${esc(d.label)}</span>${wxIcon(d.short, d.day, 20)}<b>${d.hi ?? d.lo}°</b><small>${d.hi != null && d.lo != null ? `${d.lo}°` : ''}</small>${d.pop >= 20 ? `<i>${d.pop}%</i>` : '<i></i>'}</div>`).join('')}</div>` : ''}
    ${storm ? `<p class="wxstorm">${inl(ICONS.wx_storm, 18)} Thunderstorms likely around ${new Date(storm.t).toLocaleTimeString([], { hour: 'numeric' })}. Lightning: get off ridges and out of open ground.</p>` : ''}
    ${sun ? `<p>${inl(ICONS.sunset, 18)} ${sun.dark ? `Dark now · sunrise ${sun.rise ? t(sun.rise) : '–'}` : `Sunset ${sun.set ? t(sun.set) : '–'} · ${sun.set ? untilText(sun.set - Date.now()) : ''} of daylight left`}</p>` : ''}
    ${w ? `<div class="wxhours">${w.hours.filter(x => x.t + 3600000 > Date.now()).slice(0, 18).map(x => `<div><span>${new Date(x.t).toLocaleTimeString([], { hour: 'numeric' })}</span>${wxIcon(x.short, x.day, 22)}<b>${x.temp}°</b><small>${x.pop ? `${x.pop}%` : ''}</small><small>${x.wind}</small></div>`).join('')}</div>
      <p class="quiet wxkey">Hour · temperature · rain chance · wind mph</p>
      <div id="wxchartsbox">${w.grid ? '' : `<p class="quiet">${navigator.onLine ? 'Loading the hourly charts…' : 'Hourly charts load once there\'s signal.'}</p>`}</div>` : ''}
    <label class="tg">${inl(ICONS.radar, 18)} Rain radar on the map <input type="checkbox" data-set="rainradar" ${state.rainRadar ? 'checked' : ''}></label>`);
  drawWxCharts();
  void loadGrid();
}
/** The hourly grid for the charts: loaded when the weather sheet opens, at most once an hour. */
async function loadGrid() {
  const w = state.wx; if (!w?.gridUrl || !navigator.onLine) return;
  if (w.grid && Date.now() - w.grid.at < 3600000) return;
  try { w.grid = await fetchGrid(w.gridUrl); store.set('wx', w); drawWxCharts(); }
  catch { const b = document.querySelector('#wxchartsbox'); if (b && !w.grid) b.innerHTML = '<p class="quiet">Couldn\'t load the hourly charts. Try again in a bit.</p>'; }
}
function drawWxCharts() {
  const box = document.querySelector<HTMLElement>('#wxchartsbox'), w = state.wx;
  if (!box || !w?.grid) return;
  // Night = sunset to sunrise at the forecast spot.
  const nights = (t0: number, n: number): [number, number][] => {
    const out: [number, number][] = [];
    for (let k = -1; k <= Math.ceil(n / 24); k++) {
      const a = sunTimes(w.lat, w.lon, new Date(t0 + k * 86400000 + 12 * 3600000)), b = sunTimes(w.lat, w.lon, new Date(t0 + (k + 1) * 86400000 + 12 * 3600000));
      if (a.set && b.rise) out.push([a.set, b.rise]);
    }
    return out;
  };
  const heads: DayHead[] = [];
  w.days.forEach((d, i) => {
    if (!d.t) return;
    if (d.day) heads.push({ t: d.t, hi: d.temp, lo: w.days[i + 1] && !w.days[i + 1].day ? w.days[i + 1].temp : null, icon: '', short: d.short });
    else if (i === 0) heads.push({ t: d.t, hi: null, lo: d.temp, icon: '', short: d.short });
  });
  box.innerHTML = wxChartsHtml(w.grid, heads, nights, (sh, day, size) => wxIcon(sh, day, size));
  attachCharts(box, w.grid);
}
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('[data-wx], #wxrail');
  if (!b) return;
  e.stopPropagation(); e.preventDefault(); wxSheet();
}, true);
function ridingCount() { return community.members.filter(m => !m.watching).length; }
function updatePeek() {
  const r = state.recording, g = community.group;
  const parts: string[] = [];
  const week = wxWeekLine(), w = wxLine(!!week);
  const wxRow = w || week ? `<div class="pkwxrow" data-wx role="button" aria-label="Weather forecast">${w ? `<span class="pkwx">${w}</span>` : ''}${week}</div>` : '';
  if (r) { const st = stats(r.points), mins = Math.floor((Date.now() - r.startedAt) / 60000); parts.push(`<b class="pkrec">● ${st.miles.toFixed(1)} mi · ${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}</b>`); }
  if (g) parts.push(`<span>${esc(g.name)} · ${ridingCount()} rider${ridingCount() === 1 ? '' : 's'}</span>`);
  $('#peek').innerHTML = wxRow + (parts.length ? `<div class="pkrow">${parts.join('<em>·</em>')}</div>` : '');
}
/** The next days in small: "Sun ☀ 65°  Mon ☀ 63° …" (as many as fit; a day that doesn't fit is left off whole). */
function wxWeekLine(): string {
  const w = state.wx; if (!w || Date.now() - w.at > 24 * 3600000) return '';
  const days = weekDays(w.days).filter(d => d.label !== 'Today' && d.label !== 'Tonight');
  return days.length ? `<span class="pkdays">${days.map(d => `<span class="pkday"><span class="dn">${esc(d.label)}</span>${wxIcon(d.short, true, 14)}${d.hi != null && d.lo != null ? `<b>${d.hi}</b><span class="lo">/${d.lo}°</span>` : `<b>${d.hi ?? d.lo}°</b>`}${d.pop >= 30 ? `<small>${d.pop}%</small>` : ''}</span>`).join('')}</span>` : '';
}
setInterval(updatePeek, 15000);
{
  const panel = $('#panel'), grab = $('#grabber');
  let y0 = 0, h0 = 0, dragging = false, moved = false, lastY = 0, lastT = 0, vy = 0;
  const sheetMode = () => getComputedStyle(panel).position === 'absolute';
  const appH = () => $('#app').getBoundingClientRect().height;
  const start = (e: PointerEvent) => {
    if (!sheetMode()) return;
    dragging = true; moved = false; y0 = lastY = e.clientY; lastT = performance.now(); vy = 0; h0 = panel.getBoundingClientRect().height;
  };
  grab.addEventListener('pointerdown', e => { start(e); grab.setPointerCapture(e.pointerId); });
  $('#tabs').addEventListener('pointerdown', e => start(e));
  window.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dy = e.clientY - y0;
    if (!moved && Math.abs(dy) < 8) return;
    moved = true;
    const now = performance.now(); vy = (e.clientY - lastY) / Math.max(1, now - lastT); lastY = e.clientY; lastT = now;
    if (panelCollapsed()) { $('#app').classList.remove('collapsed'); renderPane(); }
    panel.style.height = `${Math.max(56, Math.min(appH() * 0.92, h0 - dy))}px`;
    panel.classList.add('dragging');
  });
  const end = () => {
    if (!dragging) return; dragging = false;
    panel.classList.remove('dragging');
    if (!moved) return;
    const h = panel.getBoundingClientRect().height, H = appH();
    // Settle by position, nudged by a flick.
    const target = h + Math.max(-140, Math.min(140, -vy * 120));
    panel.style.height = '';
    const app = $('#app');
    if (target < H * 0.22) { app.classList.remove('full'); app.classList.add('collapsed'); store.set('panelOpen', false); }
    else if (target < H * 0.66) { app.classList.remove('collapsed', 'full'); store.set('panelOpen', true); }
    else { app.classList.remove('collapsed'); app.classList.add('full'); store.set('panelOpen', true); }
    $('#panel-toggle').setAttribute('aria-expanded', String(!panelCollapsed()));
    requestAnimationFrame(() => { map.resize(); drawElevLine(); });
    // Swallow the click that ends a drag on the tabs.
    const swallow = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 350);
  };
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  grab.addEventListener('click', () => { if (moved) return; if (panelCollapsed()) { setPanel(true); render(); } else setPanel(false); });
  grab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); grab.click(); } });
}
updatePeek();

// ---------------------------------------------------------------- group ride recap
// Built from what this phone saw: each rider's path (miles), the chat (messages, help alerts, spots, regroups)
// and the biggest gap the group line measured.
function groupRecap(gid: string) {
  const cur = community.group?.id === gid, log = chat.log.find(l => l.id === gid);
  const name = cur ? community.group!.name : log?.name ?? 'Group ride';
  const thread = chat.thread(gid);
  const bc = new Breadcrumbs(`traillink.crumbs.${gid}`), miles = bc.miles();
  const names = new Map<string, string>();
  for (const m of thread) names.set(m.riderId, m.riderId === community.uid ? 'You' : m.by.replace(/\s*\(test\)/, ''));
  for (const mem of cur ? community.members : []) names.set(mem.riderId, mem.riderId === community.uid ? 'You' : mem.name.replace(/\s*\(test\)/, ''));
  const riders = [...new Set([...Object.keys(miles), ...names.keys()])];
  const gap = store.get<{ m: number; behind: string; at: number } | null>(`traillink.maxgap.${gid}`, null);
  const helps = thread.filter(m => m.kind === 'help'), spots = thread.filter(m => m.kind === 'location' || (m.lat != null && m.kind !== 'help'));
  const regroups = thread.filter(m => /regroup|stopping|wait for me|^(fuel|lunch|scenic) stop$|^broke down$/i.test(m.body ?? ''));
  const first = thread[0]?.createdAt ?? thread[0]?.sentAt, last = thread.at(-1)?.createdAt ?? thread.at(-1)?.sentAt;
  sheet(`<h3>${esc(name)}: recap</h3>
    <p class="quiet">${log ? new Date(log.joinedAt).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : 'This ride'}${first && last ? ` · ${new Date(first).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}–${new Date(last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}</p>
    <h2>Riders (${riders.length})</h2>
    ${riders.map(id => `<div class="row"><div class="grow"><b>${esc(names.get(id) ?? (id === community.uid ? 'You' : community.nameOf(id).replace(/\s*\(test\)/, '')))}</b></div><span>${miles[id] != null ? `${miles[id].toFixed(1)} mi` : '<span class="quiet">no track on this phone</span>'}</span></div>`).join('')}
    <div class="recapgrid" style="margin-top:12px">
      <div><b>${thread.length}</b><span>messages</span></div>
      <div><b>${regroups.length}</b><span>stops / regroups</span></div>
      <div><b>${spots.length}</b><span>spots shared</span></div>
      <div><b>${helps.length}</b><span>help alerts</span></div>
      ${gap ? `<div style="grid-column: span 2"><b>${(gap.m / 1609.344).toFixed(1)} mi</b><span>biggest gap · ${esc(gap.behind)} behind at ${new Date(gap.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></div>` : ''}
    </div>
    <p class="quiet">Miles come from positions this phone received while TrailLink was open, so they can be lower than each rider's own recording.</p>
    <div class="btns"><button data-chatlog="${gid}">Read the chat</button></div>`);
}
