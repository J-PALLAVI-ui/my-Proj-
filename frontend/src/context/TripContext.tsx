import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect, useRef } from 'react';
import {
  TimeBudgetedItineraryResponse,
  TravelMode,
  TransitRouteResponse,
  TripPlanResponse,
} from '../types';
import { apiUrl } from '../config';
import {
  formatTokyoDateISO,
  formatTokyoHHMM,
  formatTokyoHHMMSS,
  hhmmToMinutes,
  minutesToHHMM,
  PersistedStepTimer,
  computeStepElapsedSec,
} from '../utils/tokyoTime';
import {
  buildDynamicClientPlan,
  initializeStepTimersForPlan,
  LiveItineraryPlan,
  LiveNotificationToast,
  LiveTimelineStep,
  MealsPreferenceConfig,
  NearbyDiscoveryResponse,
  NotificationPreferences,
  PendingItemSpec,
  VERIFIED_OFFLINE_PLACES,
  haversineKm,
} from '../utils/liveItineraryEngine';

export interface LocationInfo {
  name: string;
  lat: number;
  lon: number;
  isGps: boolean;
  isOutsideRegion: boolean;
}

export const MOUNT_FUJI_CENTER = {
  lat: 35.3606,
  lon: 138.7274,
};

export const STANDARD_HUBS: LocationInfo[] = [
  {
    name: 'Kawaguchiko Station (Main Hub)',
    lat: 35.4981,
    lon: 138.769,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Fujisan Station (Mt. Fuji Station)',
    lat: 35.4839,
    lon: 138.7958,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Mt. Fuji 5th Station (Subaru Line 2,305m)',
    lat: 35.3941,
    lon: 138.7328,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Shimoyoshida Station (Chureito Pagoda)',
    lat: 35.4983,
    lon: 138.8078,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Fujikyu-Highland Station',
    lat: 35.4883,
    lon: 138.7803,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Lake Yamanakako (Asahigaoka Bus Terminal)',
    lat: 35.4072,
    lon: 138.8785,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Lake Saiko (Iyashi-no-Sato Nenba Stop)',
    lat: 35.5085,
    lon: 138.6653,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Lake Shoji (Tatego-hama Scenic Point)',
    lat: 35.4851,
    lon: 138.6087,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Lake Motosu (Koan & 1,000-Yen View Hub)',
    lat: 35.466,
    lon: 138.5862,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Otsuki Station (JR Chuo & Fujikyu Junction)',
    lat: 35.6133,
    lon: 138.9422,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Gotemba Station (JR & Mount Fuji East Gateway)',
    lat: 35.3005,
    lon: 138.9344,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Shin-Fuji Station (Tokaido Shinkansen)',
    lat: 35.1421,
    lon: 138.6631,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Mishima Station (Shinkansen South Gateway)',
    lat: 35.127,
    lon: 138.9108,
    isGps: false,
    isOutsideRegion: false,
  },
  {
    name: 'Tokyo Shinjuku (Outside Region)',
    lat: 35.6909,
    lon: 139.7003,
    isGps: false,
    isOutsideRegion: true,
  },
];

const LIVE_STATE_STORAGE_KEY = 'fujinova_live_itinerary_state_v2';

export interface PostCompletionContext {
  isOpen: boolean;
  mode: 'early' | 'whats_next' | 'late';
  completedStep: LiveTimelineStep;
  plannedMinutes: number;
  actualMinutes: number;
  deltaMinutes: number; // positive = ahead, negative = late
  remainingTripMinutes: number;
  completionTokyoHHMM: string;
}

interface TripContextType {
  currentLocation: LocationInfo;
  setCurrentLocation: (loc: LocationInfo) => void;
  activeCheckpoint: LocationInfo;
  setActiveCheckpoint: (loc: LocationInfo) => void;
  selectedPlaceId: string;
  selectedPlaceName: string;
  setSelectedPlace: (id: string, name?: string) => void;
  travelMode: TravelMode;
  setTravelMode: (mode: TravelMode) => void;
  discoveryView: 'recommended' | 'catalogue';
  setDiscoveryView: (view: 'recommended' | 'catalogue') => void;
  activeRouteData: TransitRouteResponse | null;
  setActiveRouteData: (route: TransitRouteResponse | null) => void;
  activePlanData: TripPlanResponse | null;
  setActivePlanData: (plan: TripPlanResponse | null) => void;
  timeBudgetHours: number;
  setTimeBudgetHours: (hours: number) => void;
  departureTime: string;
  setDepartureTime: (time: string) => void;
  departureMode: 'now' | 'custom';
  setStartNow: () => void;
  tokyoClockHHMM: string;
  tokyoClockHHMMSS: string;
  tokyoDateISO: string;
  serverClockOffsetMs: number;
  isOfflineMode: boolean;
  adultCount: number;
  setAdultCount: (cnt: number) => void;
  childCount: number;
  setChildCount: (cnt: number) => void;
  userHasJrPass: boolean;
  setUserHasJrPass: (has: boolean) => void;
  preferQuiet: boolean;
  setPreferQuiet: (quiet: boolean) => void;
  foodExperience: string;
  setFoodExperience: (exp: string) => void;
  foodStyles: string[];
  toggleFoodStyle: (style: string) => void;
  mealsConfig: MealsPreferenceConfig;
  setMealsConfig: React.Dispatch<React.SetStateAction<MealsPreferenceConfig>>;
  livePlan: LiveItineraryPlan;
  isLoadingLivePlan: boolean;
  refreshLivePlan: (overrides?: {
    departureTime?: string;
    timeBudgetHours?: number;
    targetPlaceId?: string;
    targetPlaceName?: string;
    mode?: TravelMode;
    meals?: MealsPreferenceConfig;
    foodStyles?: string[];
    foodExperience?: string;
    resetProgress?: boolean;
  }) => Promise<LiveItineraryPlan>;
  stepTimers: Record<string, PersistedStepTimer>;
  tripStartedAtMs: number | null;
  tripPausedAccumulatedSec: number;
  isGlobalTripRunning: boolean;
  toggleGlobalTripTimer: () => void;
  startStepTimer: (stepId: string) => void;
  pauseStepTimer: (stepId: string) => void;
  resumeStepTimer: (stepId: string) => void;
  completeStepLive: (stepId: string, overrideElapsedMinutes?: number) => Promise<void>;
  skipStepLive: (stepId: string) => Promise<void>;
  recalculateLiveItinerary: (
    action:
      | 'recalculate'
      | 'continue'
      | 'add_stop'
      | 'replace_next'
      | 'remove_stop'
      | 'skip_stop'
      | 'add_break'
      | 'skip_meal'
      | 'update_meals',
    options?: {
      targetPlaceId?: string;
      targetPlaceName?: string;
      targetMinutes?: number;
      mealType?: string;
      meals?: MealsPreferenceConfig;
      nowTimeHHMM?: string;
      autoAdjustOptional?: boolean;
      breakTitle?: string;
    }
  ) => Promise<LiveItineraryPlan>;
  fetchNearbyFromCurrentStop: (params?: {
    placeId?: string;
    lat?: number;
    lon?: number;
    name?: string;
    kind?: string;
    page?: number;
    pageSize?: number;
    remainingMinutes?: number;
  }) => Promise<NearbyDiscoveryResponse>;
  postCompletionModal: PostCompletionContext | null;
  closePostCompletionModal: () => void;
  lateAdjustmentBanner: { placeName: string; delayMinutes: number; adjustments: string[] } | null;
  dismissLateAdjustmentBanner: () => void;
  notificationPrefs: NotificationPreferences;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => void;
  requestBrowserNotificationPermission: () => Promise<string>;
  notifications: LiveNotificationToast[];
  pushNotification: (toast: Omit<LiveNotificationToast, 'id' | 'timestampJst'>) => void;
  dismissNotification: (id: string) => void;
  openTransitPopupForStep: (step?: LiveTimelineStep) => Promise<void>;
  activeTransitModalStep: any | null;
  setActiveTransitModalStep: (step: any | null) => void;
  isTransitModalOpen: boolean;
  setIsTransitModalOpen: (open: boolean) => void;
  isTripProgressActive: boolean;
  setIsTripProgressActive: (active: boolean) => void;
  completedStepIndices: number[];
  markStepCompleted: (index: number, actualMinutes?: number) => void;
  isAdaptiveModalOpen: boolean;
  setIsAdaptiveModalOpen: (open: boolean) => void;
  adaptiveMinutesAhead: number;
  applyAdaptivePlan: () => void;
  activeWorkflowStep: 'discovery' | 'modes' | 'route' | 'itinerary' | 'setup' | 'progress';
  setActiveWorkflowStep: (step: 'discovery' | 'modes' | 'route' | 'itinerary' | 'setup' | 'progress') => void;
  activeItinerary: TimeBudgetedItineraryResponse | null;
  isLoadingItinerary: boolean;
  generateTimePlan: (overrideHours?: number, overrideTarget?: string) => Promise<TimeBudgetedItineraryResponse | null>;
  fetchTransitRoute: (destinationId?: string, overrideMode?: TravelMode) => Promise<TransitRouteResponse | null>;
  fetchTripPlan: (targetId?: string, overrideHours?: number, overrideMode?: TravelMode) => Promise<TripPlanResponse | null>;
  recalibrateTrip: (completedStepIndex: number, timeDeltaMinutes: number) => Promise<TripPlanResponse | null>;
  isSoundEnabled: boolean;
  toggleSoundEnabled: () => void;
  playTimerChime: () => void;
  isWalkthroughOpen: boolean;
  openWalkthrough: () => void;
  closeWalkthrough: () => void;
  activeWalkthroughStep: number;
  nextWalkthroughStep: () => void;
  prevWalkthroughStep: () => void;
  setWalkthroughStep: (step: number) => void;
  requestGeolocation: () => Promise<void>;
  locationError: string | null;
}

const TripContext = createContext<TripContextType | undefined>(undefined);

function loadPersistedState(): any | null {
  try {
    const raw = localStorage.getItem(LIVE_STATE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export const TripProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const saved = useRef<any | null>(loadPersistedState());

  const [serverClockOffsetMs, setServerClockOffsetMs] = useState<number>(0);
  const [nowEpochMs, setNowEpochMs] = useState<number>(() => Date.now());
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const [currentLocation, setCurrentLocationState] = useState<LocationInfo>(
    () => saved.current?.currentLocation || STANDARD_HUBS[0]
  );
  const [activeCheckpoint, setActiveCheckpoint] = useState<LocationInfo>(
    () => saved.current?.activeCheckpoint || saved.current?.currentLocation || STANDARD_HUBS[0]
  );
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(
    () => saved.current?.selectedPlaceId || 'kawaguchiko_oishi_park'
  );
  const [selectedPlaceName, setSelectedPlaceName] = useState<string>(
    () => saved.current?.selectedPlaceName || 'Oishi Park'
  );
  const [travelMode, setTravelModeState] = useState<TravelMode>(
    () => saved.current?.travelMode || 'fujikyu_bus'
  );
  const [discoveryView, setDiscoveryView] = useState<'recommended' | 'catalogue'>('catalogue');
  const [activeRouteData, setActiveRouteData] = useState<TransitRouteResponse | null>(null);
  const [activePlanData, setActivePlanData] = useState<TripPlanResponse | null>(null);
  const [timeBudgetHours, setTimeBudgetHoursState] = useState<number>(
    () => saved.current?.timeBudgetHours || 5.0
  );

  // Initialize departureTime to actual current Asia/Tokyo HH:MM (never hardcoded 09:30!)
  const [departureMode, setDepartureMode] = useState<'now' | 'custom'>(
    () => saved.current?.departureMode || 'now'
  );
  const [departureTime, setDepartureTimeInternal] = useState<string>(() => {
    if (saved.current?.departureMode === 'custom' && saved.current?.departureTime) {
      return saved.current.departureTime;
    }
    return formatTokyoHHMM();
  });

  const [adultCount, setAdultCount] = useState<number>(1);
  const [childCount, setChildCount] = useState<number>(0);
  const [userHasJrPass, setUserHasJrPass] = useState<boolean>(false);
  const [preferQuiet, setPreferQuiet] = useState<boolean>(true);
  const [foodExperience, setFoodExperience] = useState<string>(
    () => saved.current?.foodExperience || 'local'
  );
  const [foodStyles, setFoodStyles] = useState<string[]>(
    () => saved.current?.foodStyles || ['Local cuisine', 'Hoto noodles']
  );
  const [mealsConfig, setMealsConfig] = useState<MealsPreferenceConfig>(() => {
    if (saved.current?.mealsConfig) return saved.current.mealsConfig;
    const curMin = hhmmToMinutes(formatTokyoHHMM());
    return {
      breakfast: curMin <= 9 * 60 + 30,
      lunch: true,
      dinner: curMin >= 15 * 60,
    };
  });

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() => {
    const soundSaved = localStorage.getItem('fujinova_sound_enabled') !== 'false';
    return (
      saved.current?.notificationPrefs || {
        soundEnabled: soundSaved,
        browserNotificationsEnabled: false,
        nearlyFinishedWarning: true,
        overdueWarning: true,
        departureApproaching: true,
        earlyCompletionAlert: true,
        recalibrationNotice: true,
      }
    );
  });

  const [notifications, setNotifications] = useState<LiveNotificationToast[]>([]);
  const firedAlertKeys = useRef<Set<string>>(new Set());

  const [livePlan, setLivePlan] = useState<LiveItineraryPlan>(() => {
    if (saved.current?.livePlan && Array.isArray(saved.current.livePlan.steps) && saved.current.livePlan.steps.length > 0) {
      return saved.current.livePlan;
    }
    return buildDynamicClientPlan({
      origin: saved.current?.currentLocation || STANDARD_HUBS[0],
      primaryPlaceId: saved.current?.selectedPlaceId || 'kawaguchiko_oishi_park',
      primaryPlaceName: saved.current?.selectedPlaceName || 'Oishi Park',
      departureTime:
        saved.current?.departureMode === 'custom' && saved.current?.departureTime
          ? saved.current.departureTime
          : formatTokyoHHMM(),
      timeBudgetHours: saved.current?.timeBudgetHours || 5.0,
      mode: saved.current?.travelMode || 'fujikyu_bus',
      meals: saved.current?.mealsConfig || { breakfast: false, lunch: true, dinner: false },
      foodStyles: saved.current?.foodStyles || ['Local cuisine', 'Hoto noodles'],
      foodExperience: saved.current?.foodExperience || 'local',
    });
  });

  const [isLoadingLivePlan, setIsLoadingLivePlan] = useState<boolean>(false);

  const [stepTimers, setStepTimers] = useState<Record<string, PersistedStepTimer>>(() => {
    const existing = saved.current?.stepTimers || {};
    return initializeStepTimersForPlan(livePlan.steps, existing);
  });

  const [tripStartedAtMs, setTripStartedAtMs] = useState<number | null>(
    () => saved.current?.tripStartedAtMs ?? null
  );
  const [tripPausedAccumulatedSec, setTripPausedAccumulatedSec] = useState<number>(
    () => saved.current?.tripPausedAccumulatedSec ?? 0
  );

  const [postCompletionModal, setPostCompletionModal] = useState<PostCompletionContext | null>(null);
  const [lateAdjustmentBanner, setLateAdjustmentBanner] = useState<{
    placeName: string;
    delayMinutes: number;
    adjustments: string[];
  } | null>(null);

  const [activeTransitModalStep, setActiveTransitModalStep] = useState<any | null>(null);
  const [isTransitModalOpen, setIsTransitModalOpen] = useState<boolean>(false);
  const [isTripProgressActive, setIsTripProgressActive] = useState<boolean>(
    () => saved.current?.isTripProgressActive ?? false
  );
  const [completedStepIndices, setCompletedStepIndices] = useState<number[]>([]);
  const [isAdaptiveModalOpen, setIsAdaptiveModalOpen] = useState<boolean>(false);
  const [adaptiveMinutesAhead, setAdaptiveMinutesAhead] = useState<number>(40);
  const [activeWorkflowStep, setActiveWorkflowStep] = useState<
    'discovery' | 'modes' | 'route' | 'itinerary' | 'setup' | 'progress'
  >(() => saved.current?.activeWorkflowStep || 'discovery');

  const [activeItinerary, setActiveItinerary] = useState<TimeBudgetedItineraryResponse | null>(null);
  const [isLoadingItinerary, setIsLoadingItinerary] = useState<boolean>(false);
  const [isWalkthroughOpen, setIsWalkthroughOpen] = useState<boolean>(false);
  const [activeWalkthroughStep, setActiveWalkthroughStep] = useState<number>(0);
  const [locationError, setLocationError] = useState<string | null>(null);

  const isSoundEnabled = notificationPrefs.soundEnabled;

  // 1-second wall-clock render pulse (timestamp-driven, never used as sole counter!)
  useEffect(() => {
    const timer = setInterval(() => {
      setNowEpochMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const tokyoClockHHMM = formatTokyoHHMM(nowEpochMs, serverClockOffsetMs);
  const tokyoClockHHMMSS = formatTokyoHHMMSS(nowEpochMs, serverClockOffsetMs);
  const tokyoDateISO = formatTokyoDateISO(nowEpochMs, serverClockOffsetMs);

  // Sync authoritative Asia/Tokyo clock with backend on mount
  useEffect(() => {
    let mounted = true;
    const syncClock = async () => {
      try {
        const t0 = Date.now();
        const res = await fetch(apiUrl('/api/v1/trip/clock'));
        if (res.ok && mounted) {
          const data = await res.json();
          const t1 = Date.now();
          if (typeof data.epoch_ms === 'number') {
            const rttHalf = Math.round((t1 - t0) / 2);
            setServerClockOffsetMs(data.epoch_ms - (t1 - rttHalf));
          }
          setIsOfflineMode(false);
        }
      } catch {
        // Graceful fallback to local Intl Asia/Tokyo calculation
      }
    };
    syncClock();
    return () => {
      mounted = false;
    };
  }, []);

  const playTimerChime = useCallback(() => {
    if (!notificationPrefs.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now);
      osc1.frequency.exponentialRampToValueAtTime(659.25, now + 0.25);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(783.99, now);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.9);
      osc2.stop(now + 0.9);
    } catch {
      // Ignore audio autoplay block in headless/test environments
    }
  }, [notificationPrefs.soundEnabled]);

  const pushNotification = useCallback(
    (toast: Omit<LiveNotificationToast, 'id' | 'timestampJst'>) => {
      const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const timestampJst = formatTokyoHHMM(Date.now(), serverClockOffsetMs);
      setNotifications((prev) => [{ ...toast, id, timestampJst }, ...prev].slice(0, 4));
      if (toast.kind !== 'info') {
        playTimerChime();
      }
      if (
        notificationPrefs.browserNotificationsEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`FujiNova • ${toast.title}`, { body: toast.message });
        } catch {
          // Ignore notification constructor failure
        }
      }
    },
    [notificationPrefs.browserNotificationsEnabled, playTimerChime, serverClockOffsetMs]
  );

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const updateNotificationPrefs = useCallback((patch: Partial<NotificationPreferences>) => {
    setNotificationPrefs((prev) => {
      const next = { ...prev, ...patch };
      if (patch.soundEnabled !== undefined) {
        localStorage.setItem('fujinova_sound_enabled', String(patch.soundEnabled));
      }
      return next;
    });
  }, []);

  const toggleSoundEnabled = useCallback(() => {
    updateNotificationPrefs({ soundEnabled: !notificationPrefs.soundEnabled });
  }, [notificationPrefs.soundEnabled, updateNotificationPrefs]);

  const requestBrowserNotificationPermission = useCallback(async (): Promise<string> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    try {
      const perm = await Notification.requestPermission();
      updateNotificationPrefs({ browserNotificationsEnabled: perm === 'granted' });
      return perm;
    } catch {
      return 'denied';
    }
  }, [updateNotificationPrefs]);

  // Persist live trip state across page refreshes
  useEffect(() => {
    try {
      const snapshot = {
        currentLocation,
        activeCheckpoint,
        selectedPlaceId,
        selectedPlaceName,
        travelMode,
        timeBudgetHours,
        departureMode,
        departureTime,
        foodExperience,
        foodStyles,
        mealsConfig,
        notificationPrefs,
        livePlan,
        stepTimers,
        tripStartedAtMs,
        tripPausedAccumulatedSec,
        isTripProgressActive,
        activeWorkflowStep,
      };
      localStorage.setItem(LIVE_STATE_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    currentLocation,
    activeCheckpoint,
    selectedPlaceId,
    selectedPlaceName,
    travelMode,
    timeBudgetHours,
    departureMode,
    departureTime,
    foodExperience,
    foodStyles,
    mealsConfig,
    notificationPrefs,
    livePlan,
    stepTimers,
    tripStartedAtMs,
    tripPausedAccumulatedSec,
    isTripProgressActive,
    activeWorkflowStep,
  ]);

  // Monitor timer thresholds (5 min left warning, overdue warning, upcoming bus boarding reminder)
  useEffect(() => {
    for (const step of livePlan.steps) {
      const st = stepTimers[step.step_id];
      if (!st || st.status !== 'in_progress') continue;
      const elapsed = computeStepElapsedSec(st, nowEpochMs);
      const remaining = st.plannedDurationSec - elapsed;

      if (
        notificationPrefs.nearlyFinishedWarning &&
        st.plannedDurationSec >= 600 &&
        remaining <= 300 &&
        remaining > 0
      ) {
        const key = `near_${step.step_id}`;
        if (!firedAlertKeys.current.has(key)) {
          firedAlertKeys.current.add(key);
          pushNotification({
            kind: 'warning',
            title: '5 minutes remaining',
            message: `${step.location_name || step.title} visit time is nearly finished (5 min left).`,
          });
        }
      }

      if (notificationPrefs.overdueWarning && remaining <= 0) {
        const key = `over_${step.step_id}`;
        if (!firedAlertKeys.current.has(key)) {
          firedAlertKeys.current.add(key);
          pushNotification({
            kind: 'late',
            title: 'Planned visit time exceeded',
            message: `You have exceeded the planned ${Math.round(st.plannedDurationSec / 60)} min at ${step.location_name || step.title}. Complete when ready to auto-adjust your schedule.`,
          });
        }
      }
    }

    // Check next scheduled bus/train boarding reminder
    if (notificationPrefs.departureApproaching) {
      const curMin = hhmmToMinutes(tokyoClockHHMM);
      const nextTransit = livePlan.steps.find(
        (s) => s.step_type === 'TRANSIT' && (stepTimers[s.step_id]?.status || s.status || 'upcoming') === 'upcoming'
      );
      if (nextTransit) {
        const diff = nextTransit.start_min - curMin;
        if (diff > 0 && diff <= 10) {
          const key = `dep_${nextTransit.step_id}_${nextTransit.start}`;
          if (!firedAlertKeys.current.has(key)) {
            firedAlertKeys.current.add(key);
            pushNotification({
              kind: 'transit',
              title: `Next departure in ${diff} min (${nextTransit.start})`,
              message: `Head to ${nextTransit.location_name} for ${nextTransit.route_name || nextTransit.title}.`,
            });
          }
        }
      }
    }
  }, [nowEpochMs, livePlan.steps, stepTimers, notificationPrefs, pushNotification, tokyoClockHHMM]);

  // Core function: Build or refresh live plan from backend (with instant client fallback)
  const refreshLivePlan = useCallback(
    async (overrides?: {
      departureTime?: string;
      timeBudgetHours?: number;
      targetPlaceId?: string;
      targetPlaceName?: string;
      originLocation?: LocationInfo;
      mode?: TravelMode;
      meals?: MealsPreferenceConfig;
      foodStyles?: string[];
      foodExperience?: string;
      resetProgress?: boolean;
    }): Promise<LiveItineraryPlan> => {
      const originLoc = overrides?.originLocation || currentLocation;
      const targetId = overrides?.targetPlaceId || selectedPlaceId;
      const targetName = overrides?.targetPlaceName || selectedPlaceName;
      const hours = overrides?.timeBudgetHours ?? timeBudgetHours;
      const mode = overrides?.mode || travelMode;
      const depHHMM =
        overrides?.departureTime ||
        (departureMode === 'now' ? formatTokyoHHMM(Date.now(), serverClockOffsetMs) : departureTime);
      const meals = overrides?.meals || mealsConfig;
      const styles = overrides?.foodStyles || foodStyles;
      const exp = overrides?.foodExperience || foodExperience;
      const visitDate = formatTokyoDateISO(Date.now(), serverClockOffsetMs);

      // Immediate client-computed update so UI never shows stale times
      const immediatePlan = buildDynamicClientPlan({
        origin: {
          name: originLoc.isOutsideRegion ? 'Kawaguchiko Station' : originLoc.name,
          lat: originLoc.isOutsideRegion ? 35.4981 : originLoc.lat,
          lon: originLoc.isOutsideRegion ? 138.769 : originLoc.lon,
        },
        primaryPlaceId: targetId,
        primaryPlaceName: targetName,
        departureTime: depHHMM,
        timeBudgetHours: hours,
        mode,
        meals,
        foodStyles: styles,
        foodExperience: exp,
        isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
      });

      setLivePlan(immediatePlan);
      setStepTimers((prev) =>
        initializeStepTimersForPlan(immediatePlan.steps, overrides?.resetProgress ? {} : prev)
      );

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOfflineMode(true);
        return immediatePlan;
      }

      setIsLoadingLivePlan(true);
      try {
        const res = await fetch(apiUrl('/api/v1/trip/plan'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            start_location: originLoc.isOutsideRegion ? 'Kawaguchiko Station' : originLoc.name,
            origin_lat: originLoc.isOutsideRegion ? 35.4981 : originLoc.lat,
            origin_lon: originLoc.isOutsideRegion ? 138.769 : originLoc.lon,
            origin_name: originLoc.isOutsideRegion ? 'Kawaguchiko Station' : originLoc.name,
            place_id: targetId,
            mode,
            date: visitDate,
            departure_time: depHHMM,
            time_budget_min: Math.round(hours * 60),
            meals,
            food_styles: styles,
            food_experience: exp,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setIsOfflineMode(false);
          if (data.feasible_transport === false || (data.feasible === false && (!data.steps || data.steps.length === 0))) {
            // Preserve structured unavailable-transport feedback from backend!
            const unavailPlan: LiveItineraryPlan = {
              ...immediatePlan,
              feasible: false,
              feasible_transport: false,
              unavailable_reason: data.unavailable_reason || data.message,
              steps: [],
              fallback_options: data.fallback_options || [],
            };
            setLivePlan(unavailPlan);
            return unavailPlan;
          }
          if (Array.isArray(data.steps) && data.steps.length > 0) {
            const normalizedSteps: LiveTimelineStep[] = data.steps.map((s: any, i: number) => ({
              ...s,
              step_number: i + 1,
              step_id: s.step_id || `s${i + 1}_${(s.step_type || 'step').toLowerCase()}_${s.place_id || s.meal_type || i}`,
              status: s.status || 'upcoming',
            }));
            const syncedPlan: LiveItineraryPlan = {
              feasible: Boolean(data.feasible),
              feasible_transport: true,
              plan_id: data.plan_id,
              title: data.title,
              timezone: data.timezone || 'Asia/Tokyo',
              date: data.date || visitDate,
              departure_time: data.departure_time || depHHMM,
              return_time: data.return_time,
              deadline: data.deadline,
              time_budget_minutes: data.time_budget_minutes || Math.round(hours * 60),
              total_minutes: data.total_minutes,
              origin: data.origin || immediatePlan.origin,
              mode: data.mode || mode,
              mode_label: data.mode_label || mode,
              destination: data.destination,
              steps: normalizedSteps,
              items_spec: data.items_spec || immediatePlan.items_spec,
              warnings: data.warnings || [],
              cost: data.cost || immediatePlan.cost,
              is_offline_computed: false,
            };
            setLivePlan(syncedPlan);
            setStepTimers((prev) =>
              initializeStepTimersForPlan(syncedPlan.steps, overrides?.resetProgress ? {} : prev)
            );
            return syncedPlan;
          }
        }
      } catch {
        // Keep immediate dynamic client plan if backend unreachable (e.g. offline or test env)
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setIsOfflineMode(true);
        }
      } finally {
        setIsLoadingLivePlan(false);
      }

      return immediatePlan;
    },
    [
      currentLocation,
      selectedPlaceId,
      selectedPlaceName,
      timeBudgetHours,
      travelMode,
      departureMode,
      departureTime,
      mealsConfig,
      foodStyles,
      foodExperience,
      serverClockOffsetMs,
    ]
  );

  // Sync online/offline transitions (Scenario G)
  useEffect(() => {
    const handleOffline = () => {
      setIsOfflineMode(true);
      pushNotification({
        kind: 'offline',
        title: 'Offline mode active',
        message: 'Your itinerary and timers are saved locally. Live transit & crowd refresh will resume when back online.',
      });
    };
    const handleOnline = () => {
      setIsOfflineMode(false);
      pushNotification({
        kind: 'info',
        title: 'Connection restored',
        message: 'Re-synchronizing itinerary and Fujikyu transit schedules with server.',
      });
      refreshLivePlan();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [pushNotification, refreshLivePlan]);

  // Initial backend hydration if plan was only client-initialized and no steps are completed yet
  const didInitialHydrate = useRef(false);
  useEffect(() => {
    if (didInitialHydrate.current) return;
    didInitialHydrate.current = true;
    const hasCompletedAny = Object.values(stepTimers).some((t) => t.status === 'completed');
    if (!hasCompletedAny) {
      refreshLivePlan();
    }
  }, [refreshLivePlan, stepTimers]);

  const setCurrentLocation = useCallback(
    (loc: LocationInfo) => {
      setCurrentLocationState(loc);
      setActiveCheckpoint(loc);
      refreshLivePlan({ originLocation: loc, resetProgress: true });
    },
    [refreshLivePlan]
  );

  const setSelectedPlace = useCallback(
    (id: string, name?: string) => {
      setSelectedPlaceId(id);
      if (name) setSelectedPlaceName(name);
      refreshLivePlan({ targetPlaceId: id, targetPlaceName: name || selectedPlaceName, resetProgress: true });
    },
    [refreshLivePlan, selectedPlaceName]
  );

  const setTravelMode = useCallback(
    (mode: TravelMode) => {
      setTravelModeState(mode);
      refreshLivePlan({ mode });
    },
    [refreshLivePlan]
  );

  const setTimeBudgetHours = useCallback(
    (hours: number) => {
      setTimeBudgetHoursState(hours);
      refreshLivePlan({ timeBudgetHours: hours });
    },
    [refreshLivePlan]
  );

  const setDepartureTime = useCallback(
    (time: string) => {
      const clean = (time || '').trim();
      if (!clean || clean.toLowerCase() === 'now') {
        const jstNow = formatTokyoHHMM(Date.now(), serverClockOffsetMs);
        setDepartureMode('now');
        setDepartureTimeInternal(jstNow);
        refreshLivePlan({ departureTime: jstNow, resetProgress: true });
      } else {
        setDepartureMode('custom');
        setDepartureTimeInternal(clean);
        refreshLivePlan({ departureTime: clean, resetProgress: true });
      }
    },
    [refreshLivePlan, serverClockOffsetMs]
  );

  const setStartNow = useCallback(() => {
    const jstNow = formatTokyoHHMM(Date.now(), serverClockOffsetMs);
    setDepartureMode('now');
    setDepartureTimeInternal(jstNow);
    setTripStartedAtMs(Date.now());
    setTripPausedAccumulatedSec(0);
    refreshLivePlan({ departureTime: jstNow, resetProgress: true });
  }, [refreshLivePlan, serverClockOffsetMs]);

  const toggleFoodStyle = useCallback(
    (style: string) => {
      setFoodStyles((prev) => {
        const next = prev.includes(style) ? prev.filter((s) => s !== style) : [...prev, style];
        return next;
      });
    },
    []
  );

  // Per-activity timestamp timer controls (Priority 2)
  const startStepTimer = useCallback(
    (stepId: string) => {
      const now = Date.now();
      if (tripStartedAtMs === null) {
        setTripStartedAtMs(now);
      }
      setStepTimers((prev) => {
        const next = { ...prev };
        // Pause any other currently running step so traveler focuses on one active checkpoint
        for (const k of Object.keys(next)) {
          if (k !== stepId && next[k].status === 'in_progress' && next[k].startedAtMs !== null) {
            const add = Math.max(0, Math.floor((now - next[k].startedAtMs!) / 1000));
            next[k] = {
              ...next[k],
              status: 'paused',
              accumulatedElapsedSec: next[k].accumulatedElapsedSec + add,
              startedAtMs: null,
            };
          }
        }
        const cur = next[stepId] || {
          stepId,
          status: 'upcoming',
          plannedDurationSec: 3600,
          startedAtMs: null,
          accumulatedElapsedSec: 0,
          completedAtMs: null,
          completedTokyoHHMM: null,
        };
        next[stepId] = {
          ...cur,
          status: 'in_progress',
          startedAtMs: now,
        };
        return next;
      });

      const targetStep = livePlan.steps.find((s) => s.step_id === stepId);
      if (targetStep && targetStep.lat !== undefined && targetStep.lon !== undefined) {
        setActiveCheckpoint({
          name: targetStep.location_name,
          lat: targetStep.lat,
          lon: targetStep.lon,
          isGps: false,
          isOutsideRegion: false,
        });
      }
    },
    [livePlan.steps, tripStartedAtMs]
  );

  const pauseStepTimer = useCallback((stepId: string) => {
    const now = Date.now();
    setStepTimers((prev) => {
      const cur = prev[stepId];
      if (!cur || cur.status !== 'in_progress') return prev;
      const add = cur.startedAtMs !== null ? Math.max(0, Math.floor((now - cur.startedAtMs) / 1000)) : 0;
      return {
        ...prev,
        [stepId]: {
          ...cur,
          status: 'paused',
          accumulatedElapsedSec: cur.accumulatedElapsedSec + add,
          startedAtMs: null,
        },
      };
    });
  }, []);

  const resumeStepTimer = useCallback((stepId: string) => {
    const now = Date.now();
    setStepTimers((prev) => {
      const cur = prev[stepId];
      if (!cur) return prev;
      return {
        ...prev,
        [stepId]: {
          ...cur,
          status: 'in_progress',
          startedAtMs: now,
        },
      };
    });
  }, []);

  const isGlobalTripRunning =
    tripStartedAtMs !== null || Object.values(stepTimers).some((t) => t.status === 'in_progress');

  const toggleGlobalTripTimer = useCallback(() => {
    const now = Date.now();
    const activeEntry = Object.values(stepTimers).find((t) => t.status === 'in_progress');
    if (activeEntry) {
      pauseStepTimer(activeEntry.stepId);
      if (tripStartedAtMs !== null) {
        setTripPausedAccumulatedSec((prev) => prev + Math.max(0, Math.floor((now - tripStartedAtMs) / 1000)));
        setTripStartedAtMs(null);
      }
      return;
    }
    const pausedEntry = Object.values(stepTimers).find((t) => t.status === 'paused');
    if (pausedEntry) {
      resumeStepTimer(pausedEntry.stepId);
      setTripStartedAtMs(now);
      return;
    }
    const firstSightOrStep =
      livePlan.steps.find(
        (s) => s.step_type === 'SIGHTSEEING' && (stepTimers[s.step_id]?.status || 'upcoming') === 'upcoming'
      ) || livePlan.steps.find((s) => (stepTimers[s.step_id]?.status || 'upcoming') === 'upcoming');
    if (firstSightOrStep) {
      startStepTimer(firstSightOrStep.step_id);
    }
  }, [livePlan.steps, pauseStepTimer, resumeStepTimer, startStepTimer, stepTimers, tripStartedAtMs]);

  // Centralized Live Recalculation Caller (Priority 7)
  const recalculateLiveItinerary = useCallback(
    async (
      action:
        | 'recalculate'
        | 'continue'
        | 'add_stop'
        | 'replace_next'
        | 'remove_stop'
        | 'skip_stop'
        | 'add_break'
        | 'skip_meal'
        | 'update_meals',
      options?: {
        targetPlaceId?: string;
        targetPlaceName?: string;
        targetMinutes?: number;
        mealType?: string;
        meals?: MealsPreferenceConfig;
        nowTimeHHMM?: string;
        completedStepsOverride?: LiveTimelineStep[];
        currentPlaceIdOverride?: string;
        currentCoordsOverride?: { name: string; lat: number; lon: number };
        autoAdjustOptional?: boolean;
        breakTitle?: string;
      }
    ): Promise<LiveItineraryPlan> => {
      const completedSteps: LiveTimelineStep[] =
        options?.completedStepsOverride ||
        livePlan.steps
          .filter((s) => {
            const st = stepTimers[s.step_id]?.status || s.status;
            return st === 'completed' || st === 'skipped';
          })
          .map((s) => ({
            ...s,
            status: (stepTimers[s.step_id]?.status || s.status || 'completed') as any,
          }));

      const completedPlaceIds = new Set(
        completedSteps.filter((s) => s.place_id && s.status === 'completed').map((s) => s.place_id as string)
      );
      if (options?.currentPlaceIdOverride) {
        completedPlaceIds.add(options.currentPlaceIdOverride);
      }

      // Derive remaining pending items from livePlan.steps (excluding completed/skipped steps)
      const pendingItems: PendingItemSpec[] = [];
      const seenPendingPlaces = new Set<string>(completedPlaceIds);

      for (const s of livePlan.steps) {
        const st = stepTimers[s.step_id]?.status || s.status;
        if (st === 'completed' || st === 'skipped') continue;
        if (completedSteps.some((cs) => cs.step_id === s.step_id)) continue;

        if (s.step_type === 'SIGHTSEEING' && s.place_id && !seenPendingPlaces.has(s.place_id)) {
          seenPendingPlaces.add(s.place_id);
          pendingItems.push({
            kind: 'place',
            place_id: s.place_id,
            minutes: s.planned_minutes || s.duration_minutes,
            is_optional: Boolean(s.is_optional),
          });
        } else if (s.step_type === 'MEAL') {
          pendingItems.push({
            kind: 'meal',
            meal_type: s.meal_type || 'lunch',
            title: s.title,
            minutes: s.planned_minutes || s.duration_minutes || 45,
            styles: foodStyles,
            experience: foodExperience,
          });
        } else if (s.step_type === 'BREAK') {
          pendingItems.push({
            kind: 'break',
            title: s.title,
            minutes: s.planned_minutes || s.duration_minutes || 20,
          });
        }
      }

      const nowHHMM =
        options?.nowTimeHHMM ||
        (completedSteps.length > 0
          ? completedSteps[completedSteps.length - 1].end
          : livePlan.departure_time || formatTokyoHHMM(Date.now(), serverClockOffsetMs));

      const checkpoint = options?.currentCoordsOverride || {
        name: activeCheckpoint.name,
        lat: activeCheckpoint.lat,
        lon: activeCheckpoint.lon,
      };

      // Client-side offline mutation for instant resilience (Scenario G)
      const applyOfflineMutation = (): LiveItineraryPlan => {
        let mutated = [...pendingItems];
        if (action === 'add_stop' && options?.targetPlaceId && !seenPendingPlaces.has(options.targetPlaceId)) {
          mutated.unshift({
            kind: 'place',
            place_id: options.targetPlaceId,
            minutes: options.targetMinutes || 45,
            is_optional: false,
          });
        } else if (action === 'replace_next' && options?.targetPlaceId) {
          const idx = mutated.findIndex((m) => m.kind === 'place');
          const item: PendingItemSpec = {
            kind: 'place',
            place_id: options.targetPlaceId,
            minutes: options.targetMinutes || 45,
            is_optional: false,
          };
          if (idx >= 0) mutated[idx] = item;
          else mutated.unshift(item);
        } else if ((action === 'remove_stop' || action === 'skip_stop') && options?.targetPlaceId) {
          mutated = mutated.filter((m) => !(m.kind === 'place' && m.place_id === options.targetPlaceId));
        } else if (action === 'add_break') {
          mutated.unshift({
            kind: 'break',
            title: options?.breakTitle || 'Rest & Refreshment Break',
            minutes: options?.targetMinutes || 20,
          });
        } else if (action === 'skip_meal' && options?.mealType) {
          mutated = mutated.filter((m) => !(m.kind === 'meal' && m.meal_type === options.mealType));
        } else if (action === 'update_meals' && options?.meals) {
          const mc = options.meals;
          mutated = mutated.filter((m) => m.kind !== 'meal' || mc[m.meal_type as keyof MealsPreferenceConfig]);
          const existingMeals = new Set(mutated.filter((m) => m.kind === 'meal').map((m) => m.meal_type));
          if (mc.breakfast && !existingMeals.has('breakfast')) {
            mutated.unshift({ kind: 'meal', meal_type: 'breakfast', title: 'Breakfast', minutes: 30, styles: foodStyles, experience: foodExperience });
          }
          if (mc.lunch && !existingMeals.has('lunch')) {
            mutated.splice(Math.min(1, mutated.length), 0, { kind: 'meal', meal_type: 'lunch', title: 'Lunch', minutes: 45, styles: foodStyles, experience: foodExperience });
          }
          if (mc.dinner && !existingMeals.has('dinner')) {
            mutated.push({ kind: 'meal', meal_type: 'dinner', title: 'Dinner', minutes: 60, styles: foodStyles, experience: foodExperience });
          }
        }
        return buildDynamicClientPlan({
          origin: livePlan.origin,
          primaryPlaceId: selectedPlaceId,
          primaryPlaceName: selectedPlaceName,
          departureTime: livePlan.departure_time,
          timeBudgetHours,
          mode: travelMode,
          meals: options?.meals || mealsConfig,
          foodStyles,
          foodExperience,
          completedSteps,
          pendingItemsOverride: mutated,
          nowTimeOverride: nowHHMM,
          currentCoordsOverride: completedSteps.length > 0 ? checkpoint : livePlan.origin,
          isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
        });
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOfflineMode(true);
        const offlinePlan = applyOfflineMutation();
        setLivePlan(offlinePlan);
        setStepTimers((prev) => initializeStepTimersForPlan(offlinePlan.steps, prev));
        return offlinePlan;
      }

      setIsLoadingLivePlan(true);
      try {
        const res = await fetch(apiUrl('/api/v1/trip/recalculate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin_lat: livePlan.origin.lat,
            origin_lon: livePlan.origin.lon,
            origin_name: livePlan.origin.name,
            current_place_id: options?.currentPlaceIdOverride,
            current_lat: completedSteps.length > 0 ? checkpoint.lat : livePlan.origin.lat,
            current_lon: completedSteps.length > 0 ? checkpoint.lon : livePlan.origin.lon,
            current_location_name: completedSteps.length > 0 ? checkpoint.name : livePlan.origin.name,
            primary_place_id: selectedPlaceId,
            mode: travelMode,
            date: livePlan.date || tokyoDateISO,
            departure_time: livePlan.departure_time,
            now_time: nowHHMM,
            deadline_time: livePlan.deadline,
            time_budget_min: Math.round(timeBudgetHours * 60),
            completed_steps: completedSteps,
            pending_items: pendingItems,
            visited_place_ids: Array.from(completedPlaceIds),
            action,
            target_place_id: options?.targetPlaceId,
            target_minutes: options?.targetMinutes,
            break_title: options?.breakTitle,
            meal_type: options?.mealType,
            meals: options?.meals || mealsConfig,
            food_styles: foodStyles,
            food_experience: foodExperience,
            auto_adjust_optional: Boolean(options?.autoAdjustOptional),
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setIsOfflineMode(false);
          const mergedSteps: LiveTimelineStep[] = (data.steps || []).map((s: any, idx: number) => ({
            ...s,
            step_number: idx + 1,
            step_id:
              s.step_id ||
              `s${idx + 1}_${(s.step_type || 'step').toLowerCase()}_${s.place_id || s.meal_type || idx}`,
          }));

          const updatedPlan: LiveItineraryPlan = {
            ...livePlan,
            feasible: Boolean(data.feasible),
            feasible_transport: data.feasible_transport !== false,
            infeasible_reason: data.infeasible_reason,
            fallback_options: data.fallback_options,
            return_time: data.return_time || livePlan.return_time,
            deadline: data.deadline || livePlan.deadline,
            steps: mergedSteps,
            items_spec: data.pending_items_spec || pendingItems,
            warnings: data.warnings || [],
            cost: data.cost || livePlan.cost,
            adjustments_made: data.adjustments_made || [],
            conflict: data.conflict || null,
            is_offline_computed: false,
          };

          setLivePlan(updatedPlan);
          setStepTimers((prev) => {
            const nextTimers: Record<string, PersistedStepTimer> = {};
            for (const step of mergedSteps) {
              if (step.status === 'completed' || step.status === 'skipped') {
                nextTimers[step.step_id] = prev[step.step_id] || {
                  stepId: step.step_id,
                  status: step.status as any,
                  plannedDurationSec: (step.planned_minutes || step.duration_minutes || 30) * 60,
                  startedAtMs: null,
                  accumulatedElapsedSec: (step.duration_minutes || 30) * 60,
                  completedAtMs: Date.now(),
                  completedTokyoHHMM: step.end,
                };
              } else {
                nextTimers[step.step_id] = {
                  stepId: step.step_id,
                  status: 'upcoming',
                  plannedDurationSec: (step.planned_minutes || step.duration_minutes || 30) * 60,
                  startedAtMs: null,
                  accumulatedElapsedSec: 0,
                  completedAtMs: null,
                  completedTokyoHHMM: null,
                };
              }
            }
            return nextTimers;
          });

          // Synchronize map selected place when a new stop is added or replaced (Scenario D)
          if ((action === 'add_stop' || action === 'replace_next') && options?.targetPlaceId) {
            setSelectedPlaceId(options.targetPlaceId);
            if (options.targetPlaceName) setSelectedPlaceName(options.targetPlaceName);
          }

          if (notificationPrefs.recalibrationNotice && action !== 'continue') {
            pushNotification({
              kind: 'info',
              title: 'Itinerary recalculated',
              message:
                data.adjustments_made && data.adjustments_made.length > 0
                  ? data.adjustments_made.join(' • ')
                  : `Updated remaining schedule from ${nowHHMM} JST.`,
            });
          }
          return updatedPlan;
        }
      } catch {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setIsOfflineMode(true);
        }
      } finally {
        setIsLoadingLivePlan(false);
      }

      const fallbackPlan = applyOfflineMutation();
      setLivePlan(fallbackPlan);
      setStepTimers((prev) => initializeStepTimersForPlan(fallbackPlan.steps, prev));
      if ((action === 'add_stop' || action === 'replace_next') && options?.targetPlaceId) {
        setSelectedPlaceId(options.targetPlaceId);
        if (options.targetPlaceName) setSelectedPlaceName(options.targetPlaceName);
      }
      return fallbackPlan;
    },
    [
      activeCheckpoint,
      foodExperience,
      foodStyles,
      livePlan,
      mealsConfig,
      notificationPrefs.recalibrationNotice,
      pushNotification,
      selectedPlaceId,
      selectedPlaceName,
      serverClockOffsetMs,
      stepTimers,
      timeBudgetHours,
      tokyoDateISO,
      travelMode,
    ]
  );

  // Complete an activity -> triggers Early / Late / What's Next workflows (Priorities 3, 4, 5)
  const completeStepLive = useCallback(
    async (stepId: string, overrideElapsedMinutes?: number) => {
      const targetStep = livePlan.steps.find((s) => s.step_id === stepId);
      if (!targetStep) return;

      const now = Date.now();
      const prevTimer = stepTimers[stepId];
      const plannedMin = targetStep.planned_minutes || targetStep.duration_minutes || 60;

      let actualMin: number;
      if (overrideElapsedMinutes !== undefined) {
        actualMin = Math.max(1, Math.round(overrideElapsedMinutes));
      } else if (prevTimer && (prevTimer.startedAtMs !== null || prevTimer.accumulatedElapsedSec > 0)) {
        const elapsedSec = computeStepElapsedSec(prevTimer, now);
        actualMin = Math.max(1, Math.round(elapsedSec / 60));
      } else {
        actualMin = plannedMin;
      }

      const deltaMin = plannedMin - actualMin; // >0 = finished early, <0 = finished late
      const actualEndMin = targetStep.start_min + actualMin;
      const completionHHMM = minutesToHHMM(actualEndMin);
      const deadlineMin = hhmmToMinutes(livePlan.deadline);
      const remainingTripMinutes = Math.max(10, deadlineMin - actualEndMin);

      // Update checkpoint to completed destination's coordinates
      const newCheckpoint: LocationInfo =
        targetStep.lat !== undefined && targetStep.lon !== undefined
          ? {
              name: targetStep.location_name,
              lat: targetStep.lat,
              lon: targetStep.lon,
              isGps: false,
              isOutsideRegion: false,
            }
          : activeCheckpoint;
      setActiveCheckpoint(newCheckpoint);

      // Mark this step (and any preceding transit/walk legs leading into it) completed
      const updatedTimers: Record<string, PersistedStepTimer> = { ...stepTimers };
      const completedStepsSnapshot: LiveTimelineStep[] = [];

      for (const s of livePlan.steps) {
        if (s.step_number < targetStep.step_number) {
          const curStatus = updatedTimers[s.step_id]?.status;
          if (curStatus !== 'skipped') {
            updatedTimers[s.step_id] = {
              ...(updatedTimers[s.step_id] || {
                stepId: s.step_id,
                plannedDurationSec: s.duration_minutes * 60,
                startedAtMs: null,
                accumulatedElapsedSec: s.duration_minutes * 60,
              }),
              status: 'completed',
              startedAtMs: null,
              completedAtMs: updatedTimers[s.step_id]?.completedAtMs || now,
              completedTokyoHHMM: s.end,
            };
            completedStepsSnapshot.push({ ...s, status: 'completed' });
          } else {
            completedStepsSnapshot.push({ ...s, status: 'skipped' });
          }
        } else if (s.step_id === stepId) {
          updatedTimers[stepId] = {
            stepId,
            status: 'completed',
            plannedDurationSec: plannedMin * 60,
            startedAtMs: null,
            accumulatedElapsedSec: actualMin * 60,
            completedAtMs: now,
            completedTokyoHHMM: completionHHMM,
          };
          completedStepsSnapshot.push({
            ...s,
            end_min: actualEndMin,
            end: completionHHMM,
            duration_minutes: actualMin,
            status: 'completed',
          });
        }
      }
      setStepTimers(updatedTimers);

      // Priority 4: Late completion -> non-intrusive adjustment banner + automatic schedule recalculation
      if (deltaMin <= -5) {
        const delayMin = Math.abs(deltaMin);
        const updated = await recalculateLiveItinerary('recalculate', {
          nowTimeHHMM: completionHHMM,
          completedStepsOverride: completedStepsSnapshot,
          currentPlaceIdOverride: targetStep.place_id,
          currentCoordsOverride: newCheckpoint,
          autoAdjustOptional: true,
        });
        setLateAdjustmentBanner({
          placeName: targetStep.location_name,
          delayMinutes: delayMin,
          adjustments: updated.adjustments_made || [],
        });
        pushNotification({
          kind: 'late',
          title: 'Schedule adjusted for extra time',
          message: `You spent ${delayMin} minutes longer at ${targetStep.location_name}. Your remaining itinerary has been adjusted.`,
        });
        if (targetStep.step_type === 'SIGHTSEEING') {
          setPostCompletionModal({
            isOpen: true,
            mode: 'late',
            completedStep: targetStep,
            plannedMinutes: plannedMin,
            actualMinutes: actualMin,
            deltaMinutes: deltaMin,
            remainingTripMinutes,
            completionTokyoHHMM: completionHHMM,
          });
        }
        return;
      }

      // Priority 3: Early completion (>= 5 min ahead) -> Open Early Completion + What's Next modal
      if (deltaMin >= 5 && targetStep.step_type === 'SIGHTSEEING') {
        setAdaptiveMinutesAhead(deltaMin);
        if (notificationPrefs.earlyCompletionAlert) {
          pushNotification({
            kind: 'early',
            title: `You are ${deltaMin} minutes ahead!`,
            message: `Finished ${targetStep.location_name} early at ${completionHHMM}. Nearby suggestions loaded.`,
          });
        }
        setPostCompletionModal({
          isOpen: true,
          mode: 'early',
          completedStep: targetStep,
          plannedMinutes: plannedMin,
          actualMinutes: actualMin,
          deltaMinutes: deltaMin,
          remainingTripMinutes,
          completionTokyoHHMM: completionHHMM,
        });
        return;
      }

      // Priority 5: On-time completion of sightseeing stop -> Open context-aware "What's next?" popup
      if (targetStep.step_type === 'SIGHTSEEING') {
        setPostCompletionModal({
          isOpen: true,
          mode: 'whats_next',
          completedStep: targetStep,
          plannedMinutes: plannedMin,
          actualMinutes: actualMin,
          deltaMinutes: deltaMin,
          remainingTripMinutes,
          completionTokyoHHMM: completionHHMM,
        });
      }
    },
    [
      activeCheckpoint,
      livePlan.deadline,
      livePlan.steps,
      notificationPrefs.earlyCompletionAlert,
      pushNotification,
      recalculateLiveItinerary,
      stepTimers,
    ]
  );

  const skipStepLive = useCallback(
    async (stepId: string) => {
      const targetStep = livePlan.steps.find((s) => s.step_id === stepId);
      if (!targetStep) return;
      if (targetStep.step_type === 'SIGHTSEEING' && targetStep.place_id) {
        await recalculateLiveItinerary('skip_stop', { targetPlaceId: targetStep.place_id });
      } else if (targetStep.step_type === 'MEAL' && targetStep.meal_type) {
        await recalculateLiveItinerary('skip_meal', { mealType: targetStep.meal_type });
      } else {
        setStepTimers((prev) => ({
          ...prev,
          [stepId]: {
            ...(prev[stepId] || {
              stepId,
              plannedDurationSec: targetStep.duration_minutes * 60,
              startedAtMs: null,
              accumulatedElapsedSec: 0,
              completedAtMs: Date.now(),
              completedTokyoHHMM: null,
            }),
            status: 'skipped',
            startedAtMs: null,
          },
        }));
      }
    },
    [livePlan.steps, recalculateLiveItinerary]
  );

  // Query real nearby recommendations from completed destination's coordinates (Priority 6)
  const fetchNearbyFromCurrentStop = useCallback(
    async (params?: {
      placeId?: string;
      lat?: number;
      lon?: number;
      name?: string;
      kind?: string;
      page?: number;
      pageSize?: number;
      remainingMinutes?: number;
    }): Promise<NearbyDiscoveryResponse> => {
      const pid = params?.placeId || postCompletionModal?.completedStep.place_id || selectedPlaceId;
      const lat = params?.lat ?? postCompletionModal?.completedStep.lat ?? activeCheckpoint.lat;
      const lon = params?.lon ?? postCompletionModal?.completedStep.lon ?? activeCheckpoint.lon;
      const name = params?.name || postCompletionModal?.completedStep.location_name || activeCheckpoint.name;
      const remMin = params?.remainingMinutes ?? postCompletionModal?.remainingTripMinutes ?? 120;
      const nowTime = postCompletionModal?.completionTokyoHHMM || tokyoClockHHMM;
      const kind = params?.kind || 'all';
      const page = params?.page || 1;
      const pageSize = params?.pageSize || 6;

      // Exclude already visited or already scheduled places so we never suggest duplicates
      const excludeIds = new Set<string>();
      if (pid) excludeIds.add(pid);
      for (const s of livePlan.steps) {
        const st = stepTimers[s.step_id]?.status || s.status;
        if (s.place_id && st === 'completed') excludeIds.add(s.place_id);
      }

      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          const qs = new URLSearchParams({
            lat: String(lat),
            lon: String(lon),
            current_name: name,
            mode: travelMode,
            visit_date: livePlan.date || tokyoDateISO,
            now_time: nowTime,
            remaining_minutes: String(remMin),
            kind,
            exclude_place_ids: Array.from(excludeIds).join(','),
            only_feasible: 'true',
            page: String(page),
            page_size: String(pageSize),
          });
          if (pid) qs.set('current_place_id', pid);

          const res = await fetch(apiUrl(`/api/v1/discovery/nearby?${qs.toString()}`));
          if (res.ok) {
            return await res.json();
          }
        } catch {
          // Fall through to offline distance-sorted verified pool
        }
      }

      // Offline fallback computed from actual checkpoint coordinates & remaining_minutes (Scenario F & G)
      const offlineFiltered = VERIFIED_OFFLINE_PLACES.filter((p) => !excludeIds.has(p.place_id))
        .map((p) => {
          const dKm = Math.round(haversineKm(lat, lon, p.latitude, p.longitude) * 100) / 100;
          const roadKm = Math.round(dKm * 1.3 * 10) / 10;
          const tMin = roadKm <= 1.0 ? Math.max(2, Math.round((roadKm / 4.8) * 60)) : Math.max(8, Math.round((roadKm / 22) * 60) + 5);
          const sugVisit = Math.min(p.suggested_visit_minutes, Math.max(15, remMin - tMin));
          return {
            ...p,
            direct_km: dKm,
            distance_km: roadKm,
            travel_minutes: tMin,
            suggested_visit_minutes: sugVisit,
            transport_option: roadKm <= 1.0 ? `Walk ${tMin} min (${roadKm} km)` : `${travelMode.replace('_', ' ')} (~${tMin} min)`,
            fits_remaining_time: tMin + 15 <= remMin,
          };
        })
        .filter((p) => p.fits_remaining_time && (kind === 'all' || p.tags.includes(kind)))
        .sort((a, b) => a.direct_km - b.direct_km);

      return {
        origin: { place_id: pid, name, lat, lon },
        timezone: 'Asia/Tokyo',
        now_time: nowTime,
        visit_date: tokyoDateISO,
        remaining_minutes: remMin,
        kind,
        mode: travelMode,
        page: 1,
        page_size: pageSize,
        total_matching: offlineFiltered.length,
        total_pages: 1,
        has_more: false,
        items: offlineFiltered.slice(0, pageSize),
        category_counts: {
          hidden_gem: offlineFiltered.filter((x) => x.tags.includes('hidden_gem')).length,
          viewpoint: offlineFiltered.filter((x) => x.tags.includes('viewpoint')).length,
          cafe: offlineFiltered.filter((x) => x.tags.includes('cafe')).length,
          shop: offlineFiltered.filter((x) => x.tags.includes('shop')).length,
          park: offlineFiltered.filter((x) => x.tags.includes('park')).length,
          food: offlineFiltered.filter((x) => x.tags.includes('food')).length,
        },
        whats_next_highlights: {
          hidden_gem: offlineFiltered.find((x) => x.tags.includes('hidden_gem')) || null,
          viewpoint: offlineFiltered.find((x) => x.tags.includes('viewpoint')) || null,
          cafe: offlineFiltered.find((x) => x.tags.includes('cafe')) || null,
          shop: offlineFiltered.find((x) => x.tags.includes('shop')) || null,
          park: offlineFiltered.find((x) => x.tags.includes('park')) || null,
          food: offlineFiltered.find((x) => x.tags.includes('food')) || null,
        },
      };
    },
    [
      activeCheckpoint,
      livePlan.date,
      livePlan.steps,
      postCompletionModal,
      selectedPlaceId,
      stepTimers,
      tokyoClockHHMM,
      tokyoDateISO,
      travelMode,
    ]
  );

  // Open verified GTFS-JP Bus & Train Popup (Priority 9)
  const openTransitPopupForStep = useCallback(
    async (step?: LiveTimelineStep) => {
      // Find relevant transit step or build route to next sightseeing destination
      const transitStep =
        step?.step_type === 'TRANSIT'
          ? step
          : livePlan.steps.find(
              (s) => s.step_type === 'TRANSIT' && (stepTimers[s.step_id]?.status || 'upcoming') === 'upcoming'
            );

      if (transitStep) {
        const idx = livePlan.steps.findIndex((s) => s.step_id === transitStep.step_id);
        const walkStep =
          idx > 0 && livePlan.steps[idx - 1].step_type === 'WALK'
            ? livePlan.steps[idx - 1]
            : idx > 1 && livePlan.steps[idx - 1].step_type === 'WAIT' && livePlan.steps[idx - 2].step_type === 'WALK'
            ? livePlan.steps[idx - 2]
            : null;

        setActiveTransitModalStep({
          available: true,
          mode: transitStep.mode || 'bus',
          origin_name: walkStep?.location_name || transitStep.location_name,
          destination_name: transitStep.to_name || selectedPlaceName,
          walking_time_min: walkStep?.duration_minutes ?? 3,
          walking_dist_m: walkStep?.distance_m ?? (walkStep?.distance_km ? Math.round(walkStep.distance_km * 1000) : 240),
          stop_name: transitStep.from?.name || transitStep.location_name,
          stop_id: transitStep.from?.stop_id,
          destination_stop: transitStep.to?.name || transitStep.to_name || selectedPlaceName,
          operator: transitStep.operator || 'Fujikyu Bus',
          route_name: transitStep.route_name || transitStep.title,
          headsign: transitStep.headsign,
          departure_time: `${transitStep.start} (Scheduled)`,
          arrival_time: `${transitStep.end} (Scheduled)`,
          duration_minutes: transitStep.duration_minutes,
          fare_adult_jpy: transitStep.fare_jpy,
          transfers: 0,
          provenance: transitStep.provenance || 'GTFS-JP Verified Static Timetable',
          has_live_telemetry: false,
        });
        setIsTransitModalOpen(true);
        return;
      }

      // Query /api/v1/discovery/route directly for current checkpoint -> destination at current JST time
      const queryTime = step?.start || tokyoClockHHMM;
      const destId = step?.place_id || selectedPlaceId;
      try {
        const res = await fetch(apiUrl('/api/v1/discovery/route'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin_name: activeCheckpoint.name,
            origin_lat: activeCheckpoint.lat,
            origin_lon: activeCheckpoint.lon,
            place_id: destId,
            mode: travelMode === 'walk' || travelMode === 'bike' || travelMode === 'taxi' ? 'fujikyu_bus' : travelMode,
            visit_date: livePlan.date || tokyoDateISO,
            departure_time: queryTime,
          }),
        });
        if (res.ok) {
          const rdata = await res.json();
          if (rdata.available && Array.isArray(rdata.segments)) {
            const walkSeg = rdata.segments.find((s: any) => s.kind === 'walk');
            const tSeg = rdata.segments.find((s: any) => s.kind === 'bus' || s.kind === 'rail');
            if (tSeg) {
              setActiveTransitModalStep({
                available: true,
                mode: tSeg.kind,
                origin_name: rdata.origin?.name || activeCheckpoint.name,
                destination_name: rdata.destination?.name || selectedPlaceName,
                walking_time_min: walkSeg?.minutes ?? 3,
                walking_dist_m: walkSeg?.distance_m ?? 250,
                stop_name: tSeg.from?.name || 'Nearest verified stop',
                stop_id: tSeg.from?.stop_id,
                destination_stop: tSeg.to?.name || selectedPlaceName,
                operator: tSeg.operator || 'Fujikyu',
                route_name: tSeg.service || tSeg.label,
                headsign: tSeg.headsign,
                departure_time: `${tSeg.departure} (Scheduled)`,
                arrival_time: `${tSeg.arrival} (Scheduled)`,
                duration_minutes: tSeg.minutes,
                fare_adult_jpy: rdata.summary?.fare_jpy ?? tSeg.fare_jpy,
                transfers: rdata.summary?.transfers ?? 0,
                alternatives: rdata.alternatives || [],
                provenance: rdata.summary?.provenance || 'GTFS-JP Timetable',
                has_live_telemetry: false,
              });
              setIsTransitModalOpen(true);
              return;
            }
          } else {
            setActiveTransitModalStep({
              available: false,
              origin_name: activeCheckpoint.name,
              destination_name: rdata.destination?.name || selectedPlaceName,
              unavailable_reason:
                rdata.reason || `No scheduled bus or train departure found after ${queryTime} JST in the GTFS-JP feed.`,
              fallback_estimates: rdata.fallback_estimates || [],
              has_live_telemetry: false,
            });
            setIsTransitModalOpen(true);
            return;
          }
        }
      } catch {
        // Offline / unreachable honesty
      }

      setActiveTransitModalStep({
        available: false,
        origin_name: activeCheckpoint.name,
        destination_name: selectedPlaceName,
        unavailable_reason: isOfflineMode
          ? 'Offline mode: live timetable lookup unavailable until internet connection returns.'
          : 'Timetable data could not be verified right now. FujiNova never invents bus numbers or departure times.',
        fallback_estimates: [],
        has_live_telemetry: false,
      });
      setIsTransitModalOpen(true);
    },
    [
      activeCheckpoint,
      isOfflineMode,
      livePlan.date,
      livePlan.steps,
      selectedPlaceId,
      selectedPlaceName,
      stepTimers,
      tokyoClockHHMM,
      tokyoDateISO,
      travelMode,
    ]
  );

  const closePostCompletionModal = useCallback(() => {
    setPostCompletionModal(null);
  }, []);

  const dismissLateAdjustmentBanner = useCallback(() => {
    setLateAdjustmentBanner(null);
  }, []);

  const markStepCompleted = useCallback((index: number, actualMinutes?: number) => {
    setCompletedStepIndices((prev) => (prev.includes(index) ? prev : [...prev, index]));
    if (actualMinutes !== undefined) {
      const diff = 60 - actualMinutes;
      if (diff > 0) {
        setAdaptiveMinutesAhead(diff);
        setIsAdaptiveModalOpen(true);
      }
    } else {
      setAdaptiveMinutesAhead(40);
      setIsAdaptiveModalOpen(true);
    }
  }, []);

  const applyAdaptivePlan = useCallback(() => {
    setIsAdaptiveModalOpen(false);
    setIsTripProgressActive(true);
    setActiveWorkflowStep('itinerary');
  }, []);

  const calculateDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    return haversineKm(lat1, lon1, lat2, lon2);
  };

  const requestGeolocation = async () => {
    setLocationError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser. Manual checkpoint tracking remains active.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userLat = pos.coords.latitude;
        const userLon = pos.coords.longitude;
        const distFromFuji = calculateDistanceKm(
          userLat,
          userLon,
          MOUNT_FUJI_CENTER.lat,
          MOUNT_FUJI_CENTER.lon
        );

        const isOutside = distFromFuji > 55.0;
        const gpsLoc: LocationInfo = {
          name: isOutside
            ? `Your Location (${distFromFuji.toFixed(0)} km from Mount Fuji)`
            : 'Your Current GPS Location (Mount Fuji Region)',
          lat: userLat,
          lon: userLon,
          isGps: true,
          isOutsideRegion: isOutside,
        };

        setCurrentLocationState(gpsLoc);
        setActiveCheckpoint(gpsLoc);
        if (!isOutside) {
          refreshLivePlan({ originLocation: gpsLoc });
        }
      },
      (err) => {
        console.warn('Geolocation permission denied or unavailable:', err.message);
        setLocationError('GPS permission denied or unavailable. Manual station & activity progress tracking remains active.');
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  const generateTimePlan = async (overrideHours?: number, overrideTarget?: string) => {
    const hours = overrideHours ?? timeBudgetHours;
    const target = overrideTarget ?? selectedPlaceId;
    setIsLoadingItinerary(true);

    try {
      const payload = {
        start_location: currentLocation.isOutsideRegion ? 'Kawaguchiko Station' : currentLocation.name,
        target_place_id: target,
        available_hours: hours,
        departure_time: `${departureTime}:00`,
        party_composition: 'couple',
        adult_count: adultCount,
        child_count: childCount,
        user_has_jr_pass: userHasJrPass,
        prefer_quiet: preferQuiet,
      };

      let res = await fetch(apiUrl('/api/v1/itinerary/time-budget'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        res = await fetch(apiUrl('/api/itinerary/time-budget'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (res.ok) {
        const data: TimeBudgetedItineraryResponse = await res.json();
        setActiveItinerary(data);
        setActiveWalkthroughStep(0);
        setIsLoadingItinerary(false);
        return data;
      }
    } catch (err) {
      console.error('Failed to generate time-budgeted itinerary:', err);
    } finally {
      setIsLoadingItinerary(false);
    }
    return null;
  };

  const fetchTransitRoute = async (
    destinationId?: string,
    overrideMode?: TravelMode
  ): Promise<TransitRouteResponse | null> => {
    const target = destinationId ?? selectedPlaceId;
    const mode = overrideMode ?? travelMode;
    try {
      const res = await fetch(apiUrl('/api/v1/discovery/route'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin_name: currentLocation.name,
          origin_lat: currentLocation.lat,
          origin_lon: currentLocation.lon,
          destination_id: target,
          mode,
          visit_date: tokyoDateISO,
          departure_time: departureTime,
        }),
      });
      if (res.ok) {
        const data: TransitRouteResponse = await res.json();
        setActiveRouteData(data);
        return data;
      }
    } catch (err) {
      console.error('Failed to fetch transit route:', err);
    }
    return null;
  };

  const fetchTripPlan = async (
    targetId?: string,
    overrideHours?: number,
    overrideMode?: TravelMode
  ): Promise<TripPlanResponse | null> => {
    const plan = await refreshLivePlan({
      targetPlaceId: targetId ?? selectedPlaceId,
      timeBudgetHours: overrideHours ?? timeBudgetHours,
      mode: overrideMode ?? travelMode,
    });
    return plan as unknown as TripPlanResponse;
  };

  const recalibrateTrip = async (
    _completedStepIndex: number,
    timeDeltaMinutes: number
  ): Promise<TripPlanResponse | null> => {
    const plan = await recalculateLiveItinerary('recalculate', {
      autoAdjustOptional: timeDeltaMinutes > 0,
    });
    return plan as unknown as TripPlanResponse;
  };

  const openWalkthrough = () => setIsWalkthroughOpen(true);
  const closeWalkthrough = () => setIsWalkthroughOpen(false);

  const nextWalkthroughStep = () => {
    if (activeItinerary && activeWalkthroughStep < activeItinerary.steps.length - 1) {
      setActiveWalkthroughStep((prev) => prev + 1);
    }
  };

  const prevWalkthroughStep = () => {
    if (activeWalkthroughStep > 0) {
      setActiveWalkthroughStep((prev) => prev - 1);
    }
  };

  return (
    <TripContext.Provider
      value={{
        currentLocation,
        setCurrentLocation,
        activeCheckpoint,
        setActiveCheckpoint,
        selectedPlaceId,
        selectedPlaceName,
        setSelectedPlace,
        travelMode,
        setTravelMode,
        discoveryView,
        setDiscoveryView,
        activeRouteData,
        setActiveRouteData,
        activePlanData,
        setActivePlanData,
        timeBudgetHours,
        setTimeBudgetHours,
        departureTime,
        setDepartureTime,
        departureMode,
        setStartNow,
        tokyoClockHHMM,
        tokyoClockHHMMSS,
        tokyoDateISO,
        serverClockOffsetMs,
        isOfflineMode,
        adultCount,
        setAdultCount,
        childCount,
        setChildCount,
        userHasJrPass,
        setUserHasJrPass,
        preferQuiet,
        setPreferQuiet,
        foodExperience,
        setFoodExperience,
        foodStyles,
        toggleFoodStyle,
        mealsConfig,
        setMealsConfig,
        livePlan,
        isLoadingLivePlan,
        refreshLivePlan,
        stepTimers,
        tripStartedAtMs,
        tripPausedAccumulatedSec,
        isGlobalTripRunning,
        toggleGlobalTripTimer,
        startStepTimer,
        pauseStepTimer,
        resumeStepTimer,
        completeStepLive,
        skipStepLive,
        recalculateLiveItinerary,
        fetchNearbyFromCurrentStop,
        postCompletionModal,
        closePostCompletionModal,
        lateAdjustmentBanner,
        dismissLateAdjustmentBanner,
        notificationPrefs,
        updateNotificationPrefs,
        requestBrowserNotificationPermission,
        notifications,
        pushNotification,
        dismissNotification,
        openTransitPopupForStep,
        activeTransitModalStep,
        setActiveTransitModalStep,
        isTransitModalOpen,
        setIsTransitModalOpen,
        isTripProgressActive,
        setIsTripProgressActive,
        completedStepIndices,
        markStepCompleted,
        isAdaptiveModalOpen,
        setIsAdaptiveModalOpen,
        adaptiveMinutesAhead,
        applyAdaptivePlan,
        activeWorkflowStep,
        setActiveWorkflowStep,
        activeItinerary,
        isLoadingItinerary,
        generateTimePlan,
        fetchTransitRoute,
        fetchTripPlan,
        recalibrateTrip,
        isSoundEnabled,
        toggleSoundEnabled,
        playTimerChime,
        isWalkthroughOpen,
        openWalkthrough,
        closeWalkthrough,
        activeWalkthroughStep,
        nextWalkthroughStep,
        prevWalkthroughStep,
        setWalkthroughStep: setActiveWalkthroughStep,
        requestGeolocation,
        locationError,
      }}
    >
      {children}
    </TripContext.Provider>
  );
};

const DEFAULT_FALLBACK_PLAN = buildDynamicClientPlan({
  origin: STANDARD_HUBS[0],
  primaryPlaceId: 'kawaguchiko_oishi_park',
  primaryPlaceName: 'Oishi Park',
  departureTime: formatTokyoHHMM(),
  timeBudgetHours: 5,
  mode: 'fujikyu_bus',
  meals: { breakfast: false, lunch: true, dinner: false },
  foodStyles: ['Local cuisine', 'Hoto noodles'],
  foodExperience: 'local',
});

const FALLBACK_TRIP_CONTEXT: TripContextType = {
  currentLocation: STANDARD_HUBS[0],
  setCurrentLocation: () => {},
  activeCheckpoint: STANDARD_HUBS[0],
  setActiveCheckpoint: () => {},
  selectedPlaceId: 'kawaguchiko_oishi_park',
  selectedPlaceName: 'Oishi Park',
  setSelectedPlace: () => {},
  travelMode: 'fujikyu_bus',
  setTravelMode: () => {},
  discoveryView: 'recommended',
  setDiscoveryView: () => {},
  activeRouteData: null,
  setActiveRouteData: () => {},
  activePlanData: null,
  setActivePlanData: () => {},
  timeBudgetHours: 5,
  setTimeBudgetHours: () => {},
  departureTime: DEFAULT_FALLBACK_PLAN.departure_time,
  setDepartureTime: () => {},
  departureMode: 'now',
  setStartNow: () => {},
  tokyoClockHHMM: formatTokyoHHMM(),
  tokyoClockHHMMSS: formatTokyoHHMMSS(),
  tokyoDateISO: formatTokyoDateISO(),
  serverClockOffsetMs: 0,
  isOfflineMode: false,
  adultCount: 1,
  setAdultCount: () => {},
  childCount: 0,
  setChildCount: () => {},
  userHasJrPass: false,
  setUserHasJrPass: () => {},
  preferQuiet: false,
  setPreferQuiet: () => {},
  foodExperience: 'local',
  setFoodExperience: () => {},
  foodStyles: ['Local cuisine', 'Hoto noodles'],
  toggleFoodStyle: () => {},
  mealsConfig: {
    breakfast: false,
    lunch: true,
    dinner: false,
  },
  setMealsConfig: () => {},
  livePlan: DEFAULT_FALLBACK_PLAN,
  isLoadingLivePlan: false,
  refreshLivePlan: async () => DEFAULT_FALLBACK_PLAN,
  stepTimers: {},
  tripStartedAtMs: null,
  tripPausedAccumulatedSec: 0,
  isGlobalTripRunning: false,
  toggleGlobalTripTimer: () => {},
  startStepTimer: () => {},
  pauseStepTimer: () => {},
  resumeStepTimer: () => {},
  completeStepLive: async () => {},
  skipStepLive: async () => {},
  recalculateLiveItinerary: async () => DEFAULT_FALLBACK_PLAN,
  fetchNearbyFromCurrentStop: async () => ({
    origin: { name: 'Oishi Park', lat: 35.523, lon: 138.7458 },
    timezone: 'Asia/Tokyo',
    now_time: DEFAULT_FALLBACK_PLAN.departure_time,
    visit_date: formatTokyoDateISO(),
    remaining_minutes: 180,
    kind: 'all',
    mode: 'fujikyu_bus',
    page: 1,
    page_size: 6,
    total_matching: 0,
    total_pages: 1,
    has_more: false,
    items: [],
    category_counts: {},
    whats_next_highlights: {
      hidden_gem: null,
      viewpoint: null,
      cafe: null,
      shop: null,
      park: null,
      food: null,
    },
  }),
  postCompletionModal: null,
  closePostCompletionModal: () => {},
  lateAdjustmentBanner: null,
  dismissLateAdjustmentBanner: () => {},
  notificationPrefs: {
    soundEnabled: true,
    browserNotificationsEnabled: false,
    nearlyFinishedWarning: true,
    overdueWarning: true,
    departureApproaching: true,
    earlyCompletionAlert: true,
    recalibrationNotice: true,
  },
  updateNotificationPrefs: () => {},
  requestBrowserNotificationPermission: async () => 'default',
  notifications: [],
  pushNotification: () => {},
  dismissNotification: () => {},
  openTransitPopupForStep: async () => {},
  activeTransitModalStep: null,
  setActiveTransitModalStep: () => {},
  isTransitModalOpen: false,
  setIsTransitModalOpen: () => {},
  isTripProgressActive: false,
  setIsTripProgressActive: () => {},
  completedStepIndices: [],
  markStepCompleted: () => {},
  isAdaptiveModalOpen: false,
  setIsAdaptiveModalOpen: () => {},
  adaptiveMinutesAhead: 0,
  applyAdaptivePlan: () => {},
  activeWorkflowStep: 'discovery',
  setActiveWorkflowStep: () => {},
  activeItinerary: null,
  isLoadingItinerary: false,
  generateTimePlan: async () => null,
  fetchTransitRoute: async () => null,
  fetchTripPlan: async () => null,
  recalibrateTrip: async () => null,
  isSoundEnabled: true,
  toggleSoundEnabled: () => {},
  playTimerChime: () => {},
  isWalkthroughOpen: false,
  openWalkthrough: () => {},
  closeWalkthrough: () => {},
  activeWalkthroughStep: 0,
  nextWalkthroughStep: () => {},
  prevWalkthroughStep: () => {},
  setWalkthroughStep: () => {},
  requestGeolocation: async () => {},
  locationError: null,
};

export const useTrip = (): TripContextType => {
  const ctx = useContext(TripContext);
  return ctx ?? FALLBACK_TRIP_CONTEXT;
};
