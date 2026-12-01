import { TravelMode } from '../types';
import {
  formatTokyoDateISO,
  formatTokyoHHMM,
  hhmmToMinutes,
  minutesToHHMM,
  PersistedStepTimer,
} from './tokyoTime';

export interface LiveTimelineStep {
  step_id: string;
  step_number: number;
  step_type: 'SIGHTSEEING' | 'TRANSIT' | 'WALK' | 'TRAVEL' | 'WAIT' | 'MEAL' | 'BREAK' | string;
  mode?: string;
  place_id?: string;
  meal_type?: 'breakfast' | 'lunch' | 'dinner' | 'cafe' | string;
  title: string;
  location_name: string;
  to_name?: string;
  name_ja?: string;
  image_url?: string;
  discovery_type?: string;
  primary_category?: string;
  sub_category?: string;
  opening_hours_text?: string;
  is_optional?: boolean;
  is_return?: boolean;
  start_min: number;
  end_min: number;
  start: string;
  end: string;
  duration_minutes: number;
  planned_minutes?: number;
  distance_km?: number;
  distance_m?: number;
  operator?: string;
  route_name?: string;
  headsign?: string;
  route_color?: string;
  fare_jpy?: number | null;
  admission_jpy?: number | null;
  admission_status?: string;
  time_type?: string;
  provenance?: string;
  lat?: number;
  lon?: number;
  from?: { name: string; lat?: number; lon?: number; stop_id?: string };
  to?: { name: string; lat?: number; lon?: number; stop_id?: string };
  crowd_forecast?: {
    score: number;
    level: string;
    level_label: string;
    advisory?: string;
    provenance?: string;
  };
  open?: { status: string; note: string };
  recommended_categories?: string[];
  nearby_verified_facilities?: Array<{
    place_id: string;
    name_en: string;
    name_ja?: string;
    distance_km: number;
    facility_note: string;
    open_note: string;
  }>;
  budget_guidance?: string;
  venue?: string | null;
  venue_status?: string;
  notes?: string;
  status?: 'upcoming' | 'in_progress' | 'paused' | 'completed' | 'skipped';
}

export interface PendingItemSpec {
  kind: 'place' | 'meal' | 'break';
  place_id?: string;
  minutes?: number | null;
  is_optional?: boolean;
  meal_type?: string;
  title?: string;
  styles?: string[];
  experience?: string;
}

export interface LiveItineraryPlan {
  feasible: boolean;
  feasible_transport?: boolean;
  unavailable_reason?: string | null;
  infeasible_reason?: string | null;
  plan_id?: string;
  title?: string;
  timezone: string;
  date: string;
  departure_time: string;
  return_time: string;
  deadline: string;
  time_budget_minutes: number;
  total_minutes?: number;
  origin: { name: string; lat: number; lon: number };
  mode: TravelMode;
  mode_label: string;
  destination?: { place_id: string; name: string; name_ja?: string };
  steps: LiveTimelineStep[];
  items_spec: PendingItemSpec[];
  warnings: string[];
  cost: {
    transit_fares_jpy: number;
    verified_admissions_jpy: number;
    places_with_unknown_admission: number;
    note: string;
  };
  adjustments_made?: string[];
  conflict?: {
    over_budget_minutes: number;
    deadline: string;
    projected_return: string;
    explanation: string;
    suggested_actions: Array<{
      action: string;
      place_id?: string;
      meal_type?: string;
      label: string;
    }>;
  } | null;
  fallback_options?: Array<{
    mode: string;
    mode_label: string;
    minutes: number;
    distance_km: number;
    provenance: string;
  }>;
  is_offline_computed?: boolean;
}

export interface NearbyPlaceSuggestion {
  place_id: string;
  name_en: string;
  name_ja: string;
  primary_category?: string;
  sub_category?: string;
  discovery_type?: string;
  tags: string[];
  facility_highlights: string[];
  image_url: string;
  latitude: number;
  longitude: number;
  direct_km: number;
  distance_km: number;
  travel_minutes: number;
  suggested_visit_minutes: number;
  transport_option: string;
  transit_fare_jpy?: number | null;
  admission_type: string;
  admission_fee_jpy?: number | null;
  cost_label: string;
  open: { status: string; note: string };
  crowd: {
    score: number;
    level: string;
    level_label: string;
    source: string;
  };
  fuji_view_rating: number;
  accessibility_status?: string;
  fits_remaining_time: boolean;
}

export interface NearbyDiscoveryResponse {
  origin: { place_id?: string; name: string; lat: number; lon: number };
  timezone: string;
  now_time: string;
  visit_date: string;
  remaining_minutes: number;
  kind: string;
  mode: string;
  page: number;
  page_size: number;
  total_matching: number;
  total_pages: number;
  has_more: boolean;
  items: NearbyPlaceSuggestion[];
  category_counts: Record<string, number>;
  whats_next_highlights: {
    hidden_gem: NearbyPlaceSuggestion | null;
    viewpoint: NearbyPlaceSuggestion | null;
    cafe: NearbyPlaceSuggestion | null;
    shop: NearbyPlaceSuggestion | null;
    park: NearbyPlaceSuggestion | null;
    food: NearbyPlaceSuggestion | null;
  };
}

export interface MealsPreferenceConfig {
  breakfast: boolean;
  lunch: boolean;
  dinner: boolean;
}

export interface NotificationPreferences {
  soundEnabled: boolean;
  browserNotificationsEnabled: boolean;
  nearlyFinishedWarning: boolean;
  overdueWarning: boolean;
  departureApproaching: boolean;
  earlyCompletionAlert: boolean;
  recalibrationNotice: boolean;
}

export interface LiveNotificationToast {
  id: string;
  kind: 'info' | 'early' | 'late' | 'transit' | 'warning' | 'offline';
  title: string;
  message: string;
  timestampJst: string;
}

// Verified canonical fallback places for offline resilience (Scenario G)
export const VERIFIED_OFFLINE_PLACES: NearbyPlaceSuggestion[] = [
  {
    place_id: 'kawaguchiko_oishi_park',
    name_en: 'Oishi Park',
    name_ja: '大石公園',
    primary_category: 'viewpoint',
    sub_category: 'botanical_park',
    discovery_type: 'FAMOUS',
    tags: ['attraction', 'viewpoint', 'park', 'cafe', 'shop', 'food'],
    facility_highlights: ['On-site/adjacent café or terrace area', 'Local craft / souvenir shop facility', 'Mount Fuji view ★5/5'],
    image_url: 'https://images.unsplash.com/photo-1490806843957-31f4c9a91c65?auto=format&fit=crop&w=1200&q=80',
    latitude: 35.523611,
    longitude: 138.745278,
    direct_km: 0,
    distance_km: 4.2,
    travel_minutes: 16,
    suggested_visit_minutes: 60,
    transport_option: 'Fujikyu Bus (~16 min)',
    transit_fare_jpy: 490,
    admission_type: 'FREE',
    admission_fee_jpy: 0,
    cost_label: 'Free admission',
    open: { status: 'open', note: '24 hours' },
    crowd: { score: 62, level: 'MODERATE', level_label: 'Moderate', source: 'FORECAST / SIMULATED (Cached Offline)' },
    fuji_view_rating: 5,
    accessibility_status: 'VERIFIED_ACCESSIBLE',
    fits_remaining_time: true,
  },
  {
    place_id: 'kawaguchiko_living_center',
    name_en: 'Kawaguchiko Natural Living Center',
    name_ja: '河口湖自然生活館',
    primary_category: 'cultural',
    sub_category: 'craft_shop',
    discovery_type: 'FAMOUS',
    tags: ['attraction', 'viewpoint', 'cafe', 'shop', 'food'],
    facility_highlights: ['On-site/adjacent café or terrace area', 'Local craft / souvenir shop facility'],
    image_url: 'https://images.unsplash.com/photo-1528164344705-475426879c0d?auto=format&fit=crop&w=1200&q=80',
    latitude: 35.524167,
    longitude: 138.745833,
    direct_km: 0.08,
    distance_km: 0.1,
    travel_minutes: 2,
    suggested_visit_minutes: 30,
    transport_option: 'Walk 2 min (0.1 km)',
    transit_fare_jpy: 0,
    admission_type: 'FREE',
    admission_fee_jpy: 0,
    cost_label: 'Free admission',
    open: { status: 'open', note: '09:00-17:45' },
    crowd: { score: 38, level: 'LOW', level_label: 'Low Crowd', source: 'FORECAST / SIMULATED (Cached Offline)' },
    fuji_view_rating: 5,
    accessibility_status: 'VERIFIED_ACCESSIBLE',
    fits_remaining_time: true,
  },
  {
    place_id: 'kawaguchiko_yagizaki_park',
    name_en: 'Yagizaki Park',
    name_ja: '八木崎公園',
    primary_category: 'park',
    sub_category: 'botanical_park',
    discovery_type: 'FAMOUS',
    tags: ['attraction', 'park', 'viewpoint'],
    facility_highlights: ['Mount Fuji view ★4/5'],
    image_url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=80',
    latitude: 35.506389,
    longitude: 138.750833,
    direct_km: 1.9,
    distance_km: 2.5,
    travel_minutes: 12,
    suggested_visit_minutes: 40,
    transport_option: 'Fujikyu Bus (~12 min)',
    transit_fare_jpy: 280,
    admission_type: 'FREE',
    admission_fee_jpy: 0,
    cost_label: 'Free admission',
    open: { status: 'open', note: '24 hours' },
    crowd: { score: 24, level: 'LOW', level_label: 'Low Crowd', source: 'FORECAST / SIMULATED (Cached Offline)' },
    fuji_view_rating: 4,
    accessibility_status: 'VERIFIED_ACCESSIBLE',
    fits_remaining_time: true,
  },
  {
    place_id: 'kawaguchiko_music_forest',
    name_en: 'Kawaguchiko Music Forest Museum',
    name_ja: '河口湖音楽と森の美術館',
    primary_category: 'museum',
    sub_category: 'music_museum',
    discovery_type: 'FAMOUS',
    tags: ['attraction', 'cafe', 'shop'],
    facility_highlights: ['On-site/adjacent café or terrace area', 'Local craft / souvenir shop facility'],
    image_url: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=1200&q=80',
    latitude: 35.522222,
    longitude: 138.766111,
    direct_km: 1.8,
    distance_km: 2.3,
    travel_minutes: 10,
    suggested_visit_minutes: 45,
    transport_option: 'Fujikyu Bus (~10 min)',
    transit_fare_jpy: 260,
    admission_type: 'PAID',
    admission_fee_jpy: 1800,
    cost_label: '¥1,800 admission',
    open: { status: 'open', note: '10:00-17:30' },
    crowd: { score: 42, level: 'MODERATE', level_label: 'Moderate', source: 'FORECAST / SIMULATED (Cached Offline)' },
    fuji_view_rating: 4,
    accessibility_status: 'VERIFIED_ACCESSIBLE',
    fits_remaining_time: true,
  },
  {
    place_id: 'itchiku_kubota_museum',
    name_en: 'Itchiku Kubota Art Museum',
    name_ja: '久保田一竹美術館',
    primary_category: 'museum',
    sub_category: 'textile_art',
    discovery_type: 'FAMOUS',
    tags: ['attraction', 'cafe', 'shop'],
    facility_highlights: ['On-site/adjacent café or terrace area'],
    image_url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=1200&q=80',
    latitude: 35.527222,
    longitude: 138.759444,
    direct_km: 1.3,
    distance_km: 1.7,
    travel_minutes: 8,
    suggested_visit_minutes: 45,
    transport_option: 'Fujikyu Bus (~8 min)',
    transit_fare_jpy: 220,
    admission_type: 'PAID',
    admission_fee_jpy: 1300,
    cost_label: '¥1,300 admission',
    open: { status: 'open', note: '09:30-17:00' },
    crowd: { score: 31, level: 'LOW', level_label: 'Low Crowd', source: 'FORECAST / SIMULATED (Cached Offline)' },
    fuji_view_rating: 3,
    accessibility_status: 'PARTIAL_STEPS',
    fits_remaining_time: true,
  },
  {
    place_id: 'shindo_pass_twin_terrace',
    name_en: 'Shindo Pass FUJIYAMA Twin Terrace',
    name_ja: '新道峠（FUJIYAMAツインテラス）',
    primary_category: 'viewpoint',
    sub_category: 'hidden_gem',
    discovery_type: 'HIDDEN_GEM',
    tags: ['attraction', 'viewpoint', 'hidden_gem'],
    facility_highlights: ['Peaceful hidden gem', 'Mount Fuji view ★5/5'],
    image_url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
    latitude: 35.5389,
    longitude: 138.7306,
    direct_km: 2.1,
    distance_km: 2.8,
    travel_minutes: 15,
    suggested_visit_minutes: 40,
    transport_option: 'Shuttle / Local Bus (~15 min)',
    transit_fare_jpy: 350,
    admission_type: 'FREE',
    admission_fee_jpy: 0,
    cost_label: 'Free admission',
    open: { status: 'open', note: 'Daylight hours' },
    crowd: { score: 19, level: 'LOW', level_label: 'Low Crowd', source: 'FORECAST / SIMULATED (Cached Offline)' },
    fuji_view_rating: 5,
    accessibility_status: 'VERIFIED_ACCESSIBLE',
    fits_remaining_time: true,
  },
];

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

function estimateLegMinutes(lat1: number, lon1: number, lat2: number, lon2: number, mode: TravelMode): { minutes: number; km: number; fare: number | null } {
  const direct = haversineKm(lat1, lon1, lat2, lon2);
  if (direct < 0.05) return { minutes: 2, km: 0.05, fare: 0 };
  const detour = mode === 'walk' || mode === 'bike' ? 1.3 : 1.35;
  const km = Math.round(direct * detour * 10) / 10;
  if (mode === 'walk' || km <= 0.9) {
    return { minutes: Math.max(3, Math.round((km / 4.8) * 60)), km, fare: 0 };
  }
  if (mode === 'bike') {
    return { minutes: Math.max(4, Math.round((km / 14.0) * 60)), km, fare: null };
  }
  if (mode === 'taxi' || mode === 'car') {
    return { minutes: Math.max(5, Math.round((km / 35.0) * 60)), km, fare: null };
  }
  // Transit offline estimate (clearly flagged as offline estimate, never pretending live GTFS)
  return { minutes: Math.max(10, Math.round((km / 22.0) * 60) + 6), km, fare: null };
}

/**
 * Offline / Instant Dynamic Fallback Itinerary Builder (never uses hardcoded 09:30!).
 * Calculates every start & end time strictly from `departureTime` in Asia/Tokyo.
 */
export function buildDynamicClientPlan(params: {
  origin: { name: string; lat: number; lon: number };
  primaryPlaceId: string;
  primaryPlaceName: string;
  departureTime: string;
  timeBudgetHours: number;
  mode: TravelMode;
  meals: MealsPreferenceConfig;
  foodStyles: string[];
  foodExperience: string;
  completedSteps?: LiveTimelineStep[];
  pendingItemsOverride?: PendingItemSpec[];
  nowTimeOverride?: string;
  currentCoordsOverride?: { name: string; lat: number; lon: number };
  isOffline?: boolean;
}): LiveItineraryPlan {
  const depHHMM = params.departureTime || formatTokyoHHMM();
  const depMin = hhmmToMinutes(depHHMM);
  const budgetMin = Math.round((params.timeBudgetHours || 5) * 60);
  const deadlineMin = depMin + budgetMin;
  const completed = params.completedSteps || [];

  let curMin = params.nowTimeOverride ? hhmmToMinutes(params.nowTimeOverride) : depMin;
  if (completed.length > 0 && !params.nowTimeOverride) {
    const lastEnd = completed[completed.length - 1].end_min;
    curMin = Math.max(curMin, lastEnd);
  }

  let here = params.currentCoordsOverride || params.origin;
  const placeLookup = new Map(VERIFIED_OFFLINE_PLACES.map((p) => [p.place_id, p]));

  let pending: PendingItemSpec[];
  if (params.pendingItemsOverride) {
    pending = [...params.pendingItemsOverride];
  } else {
    pending = [];
    if (params.meals.breakfast && depMin <= 11 * 60) {
      pending.push({
        kind: 'meal',
        meal_type: 'breakfast',
        title: 'Breakfast',
        minutes: 30,
        styles: params.foodStyles,
        experience: params.foodExperience,
      });
    }
    pending.push({
      kind: 'place',
      place_id: params.primaryPlaceId,
      minutes: 60,
      is_optional: false,
    });
    if (budgetMin >= 240 && params.primaryPlaceId !== 'kawaguchiko_yagizaki_park') {
      pending.push({
        kind: 'place',
        place_id: 'kawaguchiko_yagizaki_park',
        minutes: 40,
        is_optional: true,
      });
    }
    if (params.meals.lunch && budgetMin >= 180) {
      pending.push({
        kind: 'meal',
        meal_type: 'lunch',
        title: 'Lunch',
        minutes: 45,
        styles: params.foodStyles,
        experience: params.foodExperience,
      });
    }
    if (budgetMin >= 300 && params.primaryPlaceId !== 'kawaguchiko_living_center') {
      pending.push({
        kind: 'place',
        place_id: 'kawaguchiko_living_center',
        minutes: 35,
        is_optional: true,
      });
    }
    if (params.meals.dinner && deadlineMin >= 17 * 60 + 30) {
      pending.push({
        kind: 'meal',
        meal_type: 'dinner',
        title: 'Dinner',
        minutes: 60,
        styles: params.foodStyles,
        experience: params.foodExperience,
      });
    }
  }

  const generatedSteps: LiveTimelineStep[] = [];
  let totalAdmissions = 0;

  const pushLeg = (fromNode: { name: string; lat: number; lon: number }, toNode: { name: string; lat: number; lon: number }, isReturn = false) => {
    const leg = estimateLegMinutes(fromNode.lat, fromNode.lon, toNode.lat, toNode.lon, params.mode);
    generatedSteps.push({
      step_id: '',
      step_number: 0,
      step_type: leg.km <= 0.9 || params.mode === 'walk' ? 'WALK' : 'TRAVEL',
      title: isReturn
        ? `Return to ${toNode.name.split('(')[0].trim()}`
        : `Travel to ${toNode.name}`,
      location_name: fromNode.name,
      to_name: toNode.name,
      start_min: curMin,
      end_min: curMin + leg.minutes,
      start: minutesToHHMM(curMin),
      end: minutesToHHMM(curMin + leg.minutes),
      duration_minutes: leg.minutes,
      planned_minutes: leg.minutes,
      distance_km: leg.km,
      time_type: 'ESTIMATE',
      provenance: params.isOffline ? 'OFFLINE_CACHED_ESTIMATE' : 'ESTIMATED_DETOUR',
      is_return: isReturn,
      from: fromNode,
      to: toNode,
      status: 'upcoming',
    });
    curMin += leg.minutes;
  };

  for (const item of pending) {
    if (item.kind === 'place' && item.place_id) {
      const p = placeLookup.get(item.place_id);
      const targetNode = p
        ? { name: p.name_en, lat: p.latitude, lon: p.longitude }
        : { name: item.place_id === params.primaryPlaceId ? params.primaryPlaceName : item.place_id, lat: 35.5236, lon: 138.7453 };
      if (haversineKm(here.lat, here.lon, targetNode.lat, targetNode.lon) > 0.05) {
        pushLeg(here, targetNode, false);
      }
      const dur = item.minutes || p?.suggested_visit_minutes || 60;
      if (p?.admission_fee_jpy) totalAdmissions += p.admission_fee_jpy;
      generatedSteps.push({
        step_id: '',
        step_number: 0,
        step_type: 'SIGHTSEEING',
        place_id: item.place_id,
        title: `Explore ${targetNode.name}`,
        location_name: targetNode.name,
        name_ja: p?.name_ja,
        image_url: p?.image_url || 'https://images.unsplash.com/photo-1490806843957-31f4c9a91c65?auto=format&fit=crop&w=800&q=80',
        discovery_type: p?.discovery_type || 'FAMOUS',
        primary_category: p?.primary_category || 'viewpoint',
        is_optional: item.is_optional,
        start_min: curMin,
        end_min: curMin + dur,
        start: minutesToHHMM(curMin),
        end: minutesToHHMM(curMin + dur),
        duration_minutes: dur,
        planned_minutes: dur,
        admission_jpy: p?.admission_fee_jpy ?? 0,
        admission_status: p?.admission_type || 'FREE',
        lat: targetNode.lat,
        lon: targetNode.lon,
        open: p?.open || { status: 'open', note: 'Open' },
        crowd_forecast: p
          ? {
              score: p.crowd.score,
              level: p.crowd.level,
              level_label: p.crowd.level_label,
              provenance: 'FORECAST',
            }
          : undefined,
        notes: p ? `Mount Fuji view ★${p.fuji_view_rating}/5` : 'Mount Fuji region destination',
        status: 'upcoming',
      });
      curMin += dur;
      here = targetNode;
    } else if (item.kind === 'meal') {
      const dur = item.minutes || 45;
      const cats =
        item.meal_type === 'breakfast'
          ? ['Station / lakeside morning café', 'Japanese breakfast set']
          : item.meal_type === 'dinner'
          ? ['Hoto noodles & regional Yamanashi dining', 'Local Japanese set dining']
          : ['Hoto noodles (ほうとう)', 'Yoshida Udon (吉田のうどん)', ...(item.styles || [])];
      generatedSteps.push({
        step_id: '',
        step_number: 0,
        step_type: 'MEAL',
        meal_type: item.meal_type || 'lunch',
        title: item.title || 'Meal',
        location_name: here.name,
        start_min: curMin,
        end_min: curMin + dur,
        start: minutesToHHMM(curMin),
        end: minutesToHHMM(curMin + dur),
        duration_minutes: dur,
        planned_minutes: dur,
        recommended_categories: cats.slice(0, 4),
        venue: null,
        venue_status: 'NO_VERIFIED_DATA',
        lat: here.lat,
        lon: here.lon,
        notes: `Meal window reserved near ${here.name} (${cats.slice(0, 2).join(', ')}). No unverified restaurant names are fabricated.`,
        status: 'upcoming',
      });
      curMin += dur;
    } else if (item.kind === 'break') {
      const dur = item.minutes || 20;
      generatedSteps.push({
        step_id: '',
        step_number: 0,
        step_type: 'BREAK',
        title: item.title || 'Rest & Scenery Break',
        location_name: here.name,
        start_min: curMin,
        end_min: curMin + dur,
        start: minutesToHHMM(curMin),
        end: minutesToHHMM(curMin + dur),
        duration_minutes: dur,
        planned_minutes: dur,
        lat: here.lat,
        lon: here.lon,
        notes: 'Flexible rest break inserted into your schedule.',
        status: 'upcoming',
      });
      curMin += dur;
    }
  }

  if (haversineKm(here.lat, here.lon, params.origin.lat, params.origin.lon) > 0.05) {
    pushLeg(here, params.origin, true);
  }

  const allSteps = [...completed, ...generatedSteps].map((s, idx) => ({
    ...s,
    step_number: idx + 1,
    step_id: s.step_id || `step_${idx + 1}_${s.step_type.toLowerCase()}_${s.place_id || s.meal_type || idx}`,
    start: minutesToHHMM(s.start_min),
    end: minutesToHHMM(s.end_min),
  }));

  const overMin = curMin - deadlineMin;
  return {
    feasible: overMin <= 0,
    feasible_transport: true,
    timezone: 'Asia/Tokyo',
    date: formatTokyoDateISO(),
    departure_time: minutesToHHMM(depMin),
    return_time: minutesToHHMM(curMin),
    deadline: minutesToHHMM(deadlineMin),
    time_budget_minutes: budgetMin,
    total_minutes: curMin - depMin,
    origin: params.origin,
    mode: params.mode,
    mode_label: params.mode.replace('_', ' '),
    destination: { place_id: params.primaryPlaceId, name: params.primaryPlaceName },
    steps: allSteps,
    items_spec: pending,
    warnings: params.isOffline
      ? ['Offline mode active: live GTFS timetable & crowd updates are paused until internet connection returns.']
      : [],
    cost: {
      transit_fares_jpy: 0,
      verified_admissions_jpy: totalAdmissions,
      places_with_unknown_admission: 0,
      note: params.isOffline
        ? 'Offline mode: live transit fares unavailable until connection is restored.'
        : 'Estimated route schedule.',
    },
    conflict:
      overMin > 0
        ? {
            over_budget_minutes: overMin,
            deadline: minutesToHHMM(deadlineMin),
            projected_return: minutesToHHMM(curMin),
            explanation: `Schedule runs ${overMin} min past your ${minutesToHHMM(deadlineMin)} deadline.`,
            suggested_actions: [],
          }
        : null,
    is_offline_computed: Boolean(params.isOffline),
  };
}

export function initializeStepTimersForPlan(
  steps: LiveTimelineStep[],
  existing: Record<string, PersistedStepTimer>
): Record<string, PersistedStepTimer> {
  const next: Record<string, PersistedStepTimer> = {};
  for (const s of steps) {
    const key = s.step_id;
    const prev = existing[key];
    const plannedSec = Math.max(60, (s.planned_minutes || s.duration_minutes || 30) * 60);
    if (prev) {
      next[key] = {
        ...prev,
        plannedDurationSec: prev.status === 'completed' ? prev.plannedDurationSec : plannedSec,
      };
    } else {
      next[key] = {
        stepId: key,
        status: (s.status as PersistedStepTimer['status']) || 'upcoming',
        plannedDurationSec: plannedSec,
        startedAtMs: null,
        accumulatedElapsedSec: 0,
        completedAtMs: null,
        completedTokyoHHMM: null,
      };
    }
  }
  return next;
}
