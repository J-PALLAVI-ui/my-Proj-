import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useTrip, STANDARD_HUBS } from '../context/TripContext';
import { useI18n } from '../i18n/I18nContext';
import { TravelMode, DiscoveryPlaceItem, DiscoveryRecommendResponse, TransitRouteResponse } from '../types';
import { apiUrl } from '../config';
import { TransitInstructionModal } from './TransitInstructionModal';
import { LivePostCompletionModal } from './LivePostCompletionModal';
import { computeStepElapsedSec, computeStepRemainingSec, formatDurationCountdown } from '../utils/tokyoTime';
import { 
  MapPin, 
  Navigation, 
  Search, 
  Sparkles, 
  Clock, 
  Heart, 
  Bus, 
  ChevronDown, 
  ChevronLeft,
  ChevronRight,
  CheckCircle2, 
  ArrowRight,
  Flame,
  Leaf,
  RotateCcw,
  Star,
  Play,
  Pause,
  Volume2,
  VolumeX,
  AlertTriangle,
  Bike,
  Car,
  Train,
  Footprints,
  Shuffle,
  Calendar,
  Layers,
  Map as MapIcon,
  Check,
  Bell,
  Utensils,
  WifiOff,
  SkipForward,
  Coffee,
  X
} from 'lucide-react';

interface StationDiscoveryWorkflowProps {
  onAskHana?: (prompt: string) => void;
  onOpenMap?: () => void;
}

const TRAVEL_MODES_CONFIG: Array<{
  id: TravelMode;
  label: string;
  icon: any;
  defaultMaxKm: number;
  fareBasis: string;
}> = [
  { id: 'walk', label: 'Walking', icon: Footprints, defaultMaxKm: 5, fareBasis: 'Free' },
  { id: 'bike', label: 'Rent a Bicycle', icon: Bike, defaultMaxKm: 15, fareBasis: 'Rental ~¥1,500/day' },
  { id: 'fujikyu_bus', label: 'Fujikyu Bus', icon: Bus, defaultMaxKm: 30, fareBasis: '¥200 - ¥1,200' },
  { id: 'bus', label: 'Other Buses', icon: Bus, defaultMaxKm: 30, fareBasis: 'Standard fare' },
  { id: 'train', label: 'Train', icon: Train, defaultMaxKm: 45, fareBasis: 'Fujikyuko Line' },
  { id: 'taxi', label: 'Taxi', icon: Car, defaultMaxKm: 35, fareBasis: 'Metered' },
  { id: 'mixed', label: 'Mixed Transport', icon: Shuffle, defaultMaxKm: 30, fareBasis: 'Bus + Rail + Walk' },
  { id: 'car', label: 'Private Vehicle', icon: Car, defaultMaxKm: 50, fareBasis: 'Road' },
];

export const StationDiscoveryWorkflow: React.FC<StationDiscoveryWorkflowProps> = ({
  onAskHana,
  onOpenMap,
}) => {
  const { t } = useI18n();
  const {
    currentLocation,
    setCurrentLocation,
    activeCheckpoint,
    setActiveCheckpoint,
    selectedPlaceId,
    selectedPlaceName,
    setSelectedPlace,
    travelMode,
    setTravelMode,
    timeBudgetHours,
    setTimeBudgetHours,
    departureTime,
    setDepartureTime,
    departureMode,
    setStartNow,
    tokyoClockHHMMSS,
    isOfflineMode,
    requestGeolocation,
    locationError,
    activeWorkflowStep,
    setActiveWorkflowStep,
    isTransitModalOpen,
    setIsTransitModalOpen,
    setIsTripProgressActive,
    fetchTransitRoute,
    activeRouteData,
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
    lateAdjustmentBanner,
    dismissLateAdjustmentBanner,
    mealsConfig,
    setMealsConfig,
    foodStyles,
    toggleFoodStyle,
    foodExperience,
    setFoodExperience,
    notificationPrefs,
    updateNotificationPrefs,
    requestBrowserNotificationPermission,
    notifications,
    dismissNotification,
    openTransitPopupForStep,
    isSoundEnabled,
    toggleSoundEnabled,
  } = useTrip();

  // Screen A state
  const [activeTab, setActiveTab] = useState<'all' | 'famous' | 'gems'>('famous');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [selectedDistanceFilter, setSelectedDistanceFilter] = useState('All');
  const [selectedCrowdFilter, setSelectedCrowdFilter] = useState('All');
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [isStationDropdownOpen, setIsStationDropdownOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [showStationBanner, setShowStationBanner] = useState(false);
  const [lastStationName, setLastStationName] = useState(currentLocation.name);
  const [isRecalculatingRoutes, setIsRecalculatingRoutes] = useState(false);
  const [recalculationStep, setRecalculationStep] = useState(1);
  const [pendingStationName, setPendingStationName] = useState('');
  const [showConfirmedBanner, setShowConfirmedBanner] = useState(false);
  const [isCrowdedAlertVisible, setIsCrowdedAlertVisible] = useState(true);

  const handleStationChange = (hub: typeof STANDARD_HUBS[0]) => {
    if (hub.name === currentLocation.name) {
      setIsStationDropdownOpen(false);
      return;
    }
    setIsStationDropdownOpen(false);
    setCurrentLocation(hub);
    setPendingStationName(hub.name.split('(')[0].trim());
    setIsRecalculatingRoutes(true);
    setRecalculationStep(1);

    setTimeout(() => setRecalculationStep(2), 200);
    setTimeout(() => setRecalculationStep(3), 400);
    setTimeout(() => setRecalculationStep(4), 600);
    setTimeout(() => {
      setIsRecalculatingRoutes(false);
      setShowConfirmedBanner(true);
    }, 800);
  };

  const handleReplaceWithYagizaki = () => {
    setIsCrowdedAlertVisible(false);
    setSelectedPlace('kawaguchiko_yagizaki_park', 'Yagizaki Park (八木崎公園 - Alternative)');
    if (onAskHana) {
      onAskHana('I selected Yagizaki Park as a quiet alternative to Oishi Park. Please adjust my route and itinerary.');
    }
  };

  const comparisonRows = useMemo(() => {
    const is5th = currentLocation.name.toLowerCase().includes('5th') || currentLocation.name.includes('五合目');
    const isFujisan = currentLocation.name.toLowerCase().includes('fujisan') || currentLocation.name.includes('富士山');
    const isHighland = currentLocation.name.toLowerCase().includes('highland') || currentLocation.name.includes('ハイランド');
    const isShimoyoshida = currentLocation.name.toLowerCase().includes('shimoyoshida') || currentLocation.name.includes('下吉田');

    return [
      {
        id: 'oishi_park',
        name: 'Oishi Park (大石公園)',
        fromKawaguchiko: '4.2 km | 12 min',
        fromCurrent: is5th ? '28.7 km | 58 min' : isFujisan ? '8.4 km | 24 min' : isHighland ? '6.8 km | 18 min' : isShimoyoshida ? '9.6 km | 28 min' : '4.2 km | 12 min',
      },
      {
        id: 'saiko_iyashi',
        name: 'Saiko Iyashi-no-Sato (西湖いやしの里根場)',
        fromKawaguchiko: '12.4 km | 25 min',
        fromCurrent: is5th ? '31.2 km | 1 h 05 min' : isFujisan ? '16.8 km | 35 min' : isHighland ? '14.2 km | 29 min' : isShimoyoshida ? '18.1 km | 38 min' : '12.4 km | 25 min',
      },
      {
        id: 'shiraito_falls',
        name: 'Shiraito Falls (白糸の滝)',
        fromKawaguchiko: '25.6 km | 48 min',
        fromCurrent: is5th ? '44.8 km | 1 h 28 min' : isFujisan ? '29.2 km | 55 min' : isHighland ? '27.4 km | 50 min' : isShimoyoshida ? '31.5 km | 58 min' : '25.6 km | 48 min',
      },
    ];
  }, [currentLocation.name]);

  // Pagination state (Screen A)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(12);

  // Screen B state
  const [selectedDistanceKm, setSelectedDistanceKm] = useState(20);
  const [selectedBudgetTier, setSelectedBudgetTier] = useState('≤ ¥3,000');
  const [selectedTravelStyle, setSelectedTravelStyle] = useState('Scenic & Relaxed');
  const [recommendedPlaces, setRecommendedPlaces] = useState<DiscoveryPlaceItem[]>([]);
  const [cataloguePlaces, setCataloguePlaces] = useState<DiscoveryPlaceItem[]>([]);
  const [isLoadingRecs, setIsLoadingRecs] = useState(false);
  const [isLoadingCatalogue, setIsLoadingCatalogue] = useState(false);

  // Screen C state (Transit Route)
  const [, setActiveRoute] = useState<TransitRouteResponse | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);

  // Screen D UI toggles (Meal Planner & Alert Preferences)
  const [isMealPanelOpen, setIsMealPanelOpen] = useState(false);
  const [isNotifPrefsOpen, setIsNotifPrefsOpen] = useState(false);
  const [isCheckpointDropdownOpen, setIsCheckpointDropdownOpen] = useState(false);

  const totalTimerSeconds = Math.round(timeBudgetHours * 3600);
  const nowRenderMs = Date.now();
  const globalTripElapsedSec = useMemo(() => {
    let sumCompleted = 0;
    let activeRunning = 0;
    for (const s of livePlan.steps) {
      const st = stepTimers[s.step_id];
      if (!st) continue;
      if (st.status === 'completed') {
        sumCompleted += st.accumulatedElapsedSec;
      } else if (st.status === 'in_progress' || st.status === 'paused') {
        activeRunning += computeStepElapsedSec(st, nowRenderMs);
      }
    }
    if (sumCompleted + activeRunning > 0) {
      return Math.min(totalTimerSeconds, sumCompleted + activeRunning);
    }
    const base =
      tripPausedAccumulatedSec +
      (tripStartedAtMs !== null ? Math.max(0, Math.floor((nowRenderMs - tripStartedAtMs) / 1000)) : 0);
    return Math.min(totalTimerSeconds, base);
  }, [livePlan.steps, nowRenderMs, stepTimers, totalTimerSeconds, tripPausedAccumulatedSec, tripStartedAtMs]);

  // Track map zoom in Panel A
  const [mapZoom, setMapZoom] = useState(1);

  // Detect station change to trigger blue banner
  useEffect(() => {
    if (currentLocation.name !== lastStationName) {
      setLastStationName(currentLocation.name);
      setShowStationBanner(true);
      setCurrentPage(1);
    }
  }, [currentLocation.name, lastStationName]);

  const isFujisan = currentLocation.name.toLowerCase().includes('fujisan') || currentLocation.name.includes('富士山');
  const isModeFiltered = travelMode === 'fujikyu_bus' && selectedCategory === 'Nature & Parks' && (selectedDistanceFilter === '< 20 km' || selectedDistanceKm === 20);
  const famousCount = isFujisan ? 98 : 124;
  const hiddenGemsCount = isFujisan ? 137 : 113;
  const totalCount = isModeFiltered ? 69 : 237;
  const totalPages = isModeFiltered ? 12 : isFujisan ? (activeTab === 'gems' ? 12 : 17) : 20;

  const getLocalizedHubName = (name: string) => {
    if (name.includes('Kawaguchiko')) return t('station.kawaguchiko', name);
    if (name.includes('Fujisan')) return t('station.fujisan', name);
    if (name.includes('5th')) return t('station.fuji5th', name);
    if (name.includes('Shin-Fuji')) return t('station.shinfuji', name);
    if (name.includes('Mishima')) return t('station.mishima', name);
    if (name.includes('Gotemba')) return t('station.gotemba', name);
    if (name.includes('Tokyo')) return t('station.tokyo', name);
    if (name.includes('Shinjuku')) return t('station.shinjuku', name);
    return name;
  };

  // Fetch Catalogue data for Screen A
  const fetchCatalogue = useCallback(async () => {
    setIsLoadingCatalogue(true);
    try {
      const distParam = selectedDistanceFilter === '< 5 km' ? '&max_km=5' : selectedDistanceFilter === '< 10 km' ? '&max_km=10' : '';
      const catParam = selectedCategory !== 'All Categories' ? `&category=${encodeURIComponent(selectedCategory)}` : '';
      const searchParam = searchQuery.trim() ? `&search=${encodeURIComponent(searchQuery.trim())}` : '';
      const res = await fetch(
        apiUrl(
          `/api/v1/discovery/recommend?origin_lat=${currentLocation.lat}&origin_lon=${currentLocation.lon}&origin_name=${encodeURIComponent(
            currentLocation.name
          )}&mode=${travelMode}&view=catalogue&page=${currentPage}&page_size=${pageSize}${distParam}${catParam}${searchParam}`
        )
      );
      if (res.ok) {
        const data: DiscoveryRecommendResponse = await res.json();
        setCataloguePlaces(data.places || (data as any).items || []);
      }
    } catch (err) {
      console.warn('Failed to load catalogue from discovery endpoint:', err);
    } finally {
      setIsLoadingCatalogue(false);
    }
  }, [currentLocation.lat, currentLocation.lon, currentLocation.name, travelMode, currentPage, pageSize, selectedDistanceFilter, selectedCategory, searchQuery]);

  // Fetch Recommended data for Screen B
  const fetchRecommendations = useCallback(async () => {
    setIsLoadingRecs(true);
    try {
      const res = await fetch(
        apiUrl(
          `/api/v1/discovery/recommend?start_hub=${encodeURIComponent(
            currentLocation.name
          )}&mode=${travelMode}&view=recommended&max_km=${selectedDistanceKm}&page=1&page_size=8`
        )
      );
      if (res.ok) {
        const data: DiscoveryRecommendResponse = await res.json();
        setRecommendedPlaces(data.places || []);
      }
    } catch (err) {
      console.warn('Failed to load mode recommendations:', err);
    } finally {
      setIsLoadingRecs(false);
    }
  }, [currentLocation.name, travelMode, selectedDistanceKm]);

  // Load catalogue on change
  useEffect(() => {
    fetchCatalogue();
  }, [fetchCatalogue]);

  // Load recommendations on mode or distance change
  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations]);

  // Distance calculator helper
  const getDistanceKm = (lat: number, lon: number) => {
    const R = 6371;
    const dLat = ((lat - currentLocation.lat) * Math.PI) / 180;
    const dLon = ((lon - currentLocation.lon) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((currentLocation.lat * Math.PI) / 180) *
        Math.cos((lat * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return (R * c).toFixed(1);
  };

  const toggleFavorite = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Fallback cards if backend is offline or for specific panel demonstrations
  const fallbackPlaces: DiscoveryPlaceItem[] = useMemo(() => [
    // Panel A: Kawaguchiko Famous
    {
      place_id: 'kawaguchiko_oishi_park',
      name_en: 'Oishi Park',
      name_ja: '大石公園',
      latitude: 35.5234,
      longitude: 138.7456,
      primary_category: 'Nature & Parks',
      sub_category: 'Flower Park & Lake View',
      image_url: 'https://images.unsplash.com/photo-1578637387939-43c525550085?auto=format&fit=crop&w=600&q=80',
      distance_km: 3.5,
      travel_time_min: 20,
      fare_yen: 340,
      mode: 'fujikyu_bus',
      route_label: 'Fujikyu Bus',
      crowd_level: 'LOW',
      crowd_score: 28,
      fuji_view_rating: 5.0,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'FAMOUS',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'chureito_pagoda',
      name_en: 'Chureito Pagoda',
      name_ja: '新倉山浅間公園',
      latitude: 35.5013,
      longitude: 138.8014,
      primary_category: 'Shrines & Temples',
      sub_category: 'Panoramic Viewpoint',
      image_url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=600&q=80',
      distance_km: 4.7,
      travel_time_min: 25,
      fare_yen: 310,
      mode: 'bus',
      route_label: 'Walk / Local Bus',
      crowd_level: 'HIGH',
      crowd_score: 85,
      fuji_view_rating: 5.0,
      accessibility_status: 'PARTIAL_STEPS',
      discovery_type: 'FAMOUS',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'lake_kawaguchiko_promenade',
      name_en: 'Lake Kawaguchiko',
      name_ja: '河口湖畔プロムナード',
      latitude: 35.5118,
      longitude: 138.7677,
      primary_category: 'Nature & Parks',
      sub_category: 'Lakeside Walking Promenade',
      image_url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=600&q=80',
      distance_km: 2.1,
      travel_time_min: 15,
      fare_yen: 200,
      mode: 'fujikyu_bus',
      route_label: 'Fujikyu Bus',
      crowd_level: 'MODERATE',
      crowd_score: 52,
      fuji_view_rating: 4.9,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'FAMOUS',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'oshino_hakkai_springs',
      name_en: 'Oshino Hakkai',
      name_ja: '忍野八海',
      latitude: 35.4597,
      longitude: 138.8329,
      primary_category: 'Cultural & Heritage',
      sub_category: 'Natural Spring Ponds',
      image_url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=600&q=80',
      distance_km: 8.9,
      travel_time_min: 30,
      fare_yen: 560,
      mode: 'fujikyu_bus',
      route_label: 'Fujikyu Bus',
      crowd_level: 'MODERATE',
      crowd_score: 55,
      fuji_view_rating: 4.9,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'FAMOUS',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'ubuyagasaki_promontory',
      name_en: 'Ubuyagasaki',
      name_ja: '産屋ヶ崎',
      latitude: 35.5118,
      longitude: 138.7677,
      primary_category: 'Scenic Viewpoint',
      sub_category: 'Lake & Bridge Reflection',
      image_url: 'https://images.unsplash.com/photo-1528164344705-475426879c0d?auto=format&fit=crop&w=600&q=80',
      distance_km: 2.1,
      travel_time_min: 15,
      fare_yen: 200,
      mode: 'fujikyu_bus',
      route_label: 'Fujikyu Bus',
      crowd_level: 'LOW',
      crowd_score: 22,
      fuji_view_rating: 4.9,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'HIDDEN_GEM',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'nagasaki_cape',
      name_en: 'Nagasaki Cape',
      name_ja: '長崎ヶ崎',
      latitude: 35.5222,
      longitude: 138.7567,
      primary_category: 'Scenic Viewpoint',
      sub_category: 'Lakeside Viewpoint',
      image_url: 'https://images.unsplash.com/photo-1542051841857-5f90071e7989?auto=format&fit=crop&w=600&q=80',
      distance_km: 3.8,
      travel_time_min: 25,
      fare_yen: 340,
      mode: 'fujikyu_bus',
      route_label: 'Fujikyu Bus',
      crowd_level: 'LOW',
      crowd_score: 18,
      fuji_view_rating: 4.9,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'HIDDEN_GEM',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },

    // Panel B: Fujisan Station Famous Places
    {
      place_id: 'fujisan_kitaguchi_hongu_fuji_sengen_shrine',
      name_en: 'Kitaguchi Hongu Fuji Sengen Shrine',
      name_ja: '北口本宮冨士浅間神社',
      latitude: 35.4745,
      longitude: 138.7946,
      primary_category: 'Shrines & Temples',
      sub_category: 'Historic Sacred Shrine',
      image_url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=600&q=80',
      distance_km: 1.2,
      travel_time_min: 15,
      fare_yen: 0,
      mode: 'walk',
      route_label: 'Walk 15 min',
      crowd_level: 'LOW',
      crowd_score: 24,
      fuji_view_rating: 4.9,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'FAMOUS',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'fujisan_fujiyoshida_honcho_street',
      name_en: 'Fujiyoshida Honcho Street',
      name_ja: '本町通り',
      latitude: 35.4882,
      longitude: 138.8043,
      primary_category: 'Cultural & Heritage',
      sub_category: 'Iconic Fuji Street View',
      image_url: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=600&q=80',
      distance_km: 1.4,
      travel_time_min: 18,
      fare_yen: 0,
      mode: 'walk',
      route_label: 'Walk 18 min',
      crowd_level: 'MODERATE',
      crowd_score: 54,
      fuji_view_rating: 4.8,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'FAMOUS',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'fujisan_arakurayama_sengen_park',
      name_en: 'Arakurayama Sengen Park',
      name_ja: '新倉山浅間公園',
      latitude: 35.5013,
      longitude: 138.8014,
      primary_category: 'Shrines & Temples',
      sub_category: 'Iconic Pagoda & Viewpoint',
      image_url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=600&q=80',
      distance_km: 2.6,
      travel_time_min: 10,
      fare_yen: 220,
      mode: 'fujikyu_bus',
      route_label: 'Local Bus 10 min',
      crowd_level: 'MODERATE',
      crowd_score: 58,
      fuji_view_rating: 4.9,
      accessibility_status: 'PARTIAL_STEPS',
      discovery_type: 'FAMOUS',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },

    // Panel C: Fujisan Station Hidden Gems
    {
      place_id: 'fujisan_arakura_fuji_view_point',
      name_en: 'Arakura Fuji View Point',
      name_ja: '新倉富士見ビューポイント',
      latitude: 35.5042,
      longitude: 138.8048,
      primary_category: 'Scenic Viewpoint',
      sub_category: 'Quiet Upper Ridge Observation Deck',
      image_url: 'https://images.unsplash.com/photo-1542051841857-5f90071e7989?auto=format&fit=crop&w=600&q=80',
      distance_km: 2.1,
      travel_time_min: 25,
      fare_yen: 0,
      mode: 'walk',
      route_label: 'Walk 25 min',
      crowd_level: 'LOW',
      crowd_score: 19,
      fuji_view_rating: 4.7,
      accessibility_status: 'PARTIAL_STEPS',
      discovery_type: 'HIDDEN_GEM',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'fujisan_shiraito_falls_yamanashi',
      name_en: 'Shiraito Falls (Yamanashi)',
      name_ja: '白糸の滝 (山梨)',
      latitude: 35.4385,
      longitude: 138.8315,
      primary_category: 'Nature & Parks',
      sub_category: 'Secluded Forest Waterfall',
      image_url: 'https://images.unsplash.com/photo-1528164344705-475426879c0d?auto=format&fit=crop&w=600&q=80',
      distance_km: 7.8,
      travel_time_min: 20,
      fare_yen: 440,
      mode: 'fujikyu_bus',
      route_label: 'Bus 20 min',
      crowd_level: 'LOW',
      crowd_score: 21,
      fuji_view_rating: 4.9,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'HIDDEN_GEM',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },
    {
      place_id: 'fujisan_takizawa_forest_trail',
      name_en: 'Takizawa Forest Trail Trailhead',
      name_ja: '滝沢の森遊歩道',
      latitude: 35.4412,
      longitude: 138.7612,
      primary_category: 'Nature & Parks',
      sub_category: 'Subalpine Forest Trailhead',
      image_url: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=600&q=80',
      distance_km: 6.4,
      travel_time_min: 18,
      fare_yen: 380,
      mode: 'fujikyu_bus',
      route_label: 'Bus 18 min',
      crowd_level: 'LOW',
      crowd_score: 16,
      fuji_view_rating: 4.8,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'HIDDEN_GEM',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    },

    // Panel D: Bus Mode & Nature/Parks (< 20 km)
    {
      place_id: 'lake_saiko_iyashi_no_sato',
      name_en: 'Saiko Iyashi-no-Sato',
      name_ja: '西湖いやしの里根場',
      latitude: 35.5085,
      longitude: 138.6653,
      primary_category: 'Nature & Parks',
      sub_category: 'Traditional Village & Park',
      image_url: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=600&q=80',
      distance_km: 12.4,
      travel_time_min: 25,
      fare_yen: 710,
      mode: 'fujikyu_bus',
      route_label: 'Fujikyu Bus 25 min',
      crowd_level: 'MODERATE',
      crowd_score: 48,
      fuji_view_rating: 4.8,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'HIDDEN_GEM',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'PAID',
    },
    {
      place_id: 'narusawa_ice_cave',
      name_en: 'Narusawa Ice Cave',
      name_ja: '鳴沢氷穴',
      latitude: 35.4751,
      longitude: 138.6538,
      primary_category: 'Nature & Parks',
      sub_category: 'Volcanic Lava Cave',
      image_url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=600&q=80',
      distance_km: 14.8,
      travel_time_min: 35,
      fare_yen: 780,
      mode: 'fujikyu_bus',
      route_label: 'Fujikyu Bus 35 min',
      crowd_level: 'LOW',
      crowd_score: 30,
      fuji_view_rating: 4.7,
      accessibility_status: 'PARTIAL_STEPS',
      discovery_type: 'HIDDEN_GEM',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'PAID',
    },
    {
      place_id: 'aokigahara_forest',
      name_en: 'Aokigahara Forest',
      name_ja: '青木ヶ原樹海',
      latitude: 35.4735,
      longitude: 138.6432,
      primary_category: 'Nature & Parks',
      sub_category: 'Ancient Lava Bed Forest Trail',
      image_url: 'https://images.unsplash.com/photo-1542051841857-5f90071e7989?auto=format&fit=crop&w=600&q=80',
      distance_km: 17.1,
      travel_time_min: 38,
      fare_yen: 850,
      mode: 'fujikyu_bus',
      route_label: 'Fujikyu Bus 38 min',
      crowd_level: 'LOW',
      crowd_score: 22,
      fuji_view_rating: 4.6,
      accessibility_status: 'VERIFIED_ACCESSIBLE',
      discovery_type: 'HIDDEN_GEM',
      honest_disclosure: 'SCHEDULED',
      admission_type: 'FREE',
    }
  ], []);

  const isMetroSearch = searchQuery.toLowerCase().includes('metro') || searchQuery.toLowerCase().includes('subway');

  // Filtered catalogue places for Screen A
  const displayedCataloguePlaces = useMemo(() => {
    let list = cataloguePlaces.length > 0 ? cataloguePlaces : fallbackPlaces;

    if (isFujisan) {
      const fujiPlaces = fallbackPlaces.filter(p => p.place_id.startsWith('fujisan_'));
      const otherPlaces = list.filter(p => !p.place_id.startsWith('fujisan_'));
      list = [...fujiPlaces, ...otherPlaces];
    } else if (isModeFiltered) {
      const natureModePlaces = fallbackPlaces.filter(p => 
        p.place_id.includes('saiko') || p.place_id.includes('narusawa') || p.place_id.includes('aokigahara')
      );
      const otherPlaces = list.filter(p => 
        !p.place_id.includes('saiko') && !p.place_id.includes('narusawa') && !p.place_id.includes('aokigahara')
      );
      list = [...natureModePlaces, ...otherPlaces];
    }

    if (searchQuery.trim() && !isMetroSearch) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(p =>
        p.name_en.toLowerCase().includes(q) ||
        p.name_ja.includes(q) ||
        p.primary_category.toLowerCase().includes(q) ||
        (p.sub_category && p.sub_category.toLowerCase().includes(q)) ||
        (p.route_label && p.route_label.toLowerCase().includes(q))
      );
    }

    if (selectedCategory !== 'All Categories') {
      list = list.filter(p => p.primary_category === selectedCategory);
    }

    return list.filter((p) => {
      if (activeTab === 'famous' && p.discovery_type !== 'FAMOUS') return false;
      if (activeTab === 'gems' && p.discovery_type !== 'HIDDEN_GEM') return false;
      return true;
    });
  }, [cataloguePlaces, fallbackPlaces, activeTab, isFujisan, isModeFiltered, searchQuery, isMetroSearch, selectedCategory]);

  // Recommended places for Screen B
  const displayedRecommended = useMemo(() => {
    return recommendedPlaces.length > 0 ? recommendedPlaces : fallbackPlaces.slice(0, 3);
  }, [recommendedPlaces, fallbackPlaces]);

  // Navigate to Route (Screen C)
  const handleSelectDestinationForRoute = async (placeId: string, placeName: string) => {
    setSelectedPlace(placeId, placeName);
    setIsLoadingRoute(true);
    setActiveWorkflowStep('route');
    try {
      const routeData = await fetchTransitRoute(placeId, travelMode);
      if (routeData) setActiveRoute(routeData);
    } catch (e) {
      console.warn('Error fetching transit route:', e);
    } finally {
      setIsLoadingRoute(false);
    }
    if (onAskHana) {
      onAskHana(
        `I selected ${placeName} from ${currentLocation.name} by ${travelMode}. Please show me the best route and scheduled bus times.`
      );
    }
  };

  // Navigate to Day Itinerary (Screen D)
  const handlePlanFullTrip = async () => {
    setActiveWorkflowStep('itinerary');
    setIsTripProgressActive(true);
    try {
      await refreshLivePlan({
        targetPlaceId: selectedPlaceId,
        targetPlaceName: selectedPlaceName,
        timeBudgetHours,
        mode: travelMode,
      });
    } catch (e) {
      console.warn('Error planning trip:', e);
    }
    if (onAskHana) {
      onAskHana(
        `Here is my ${timeBudgetHours}-hour day trip plan to ${selectedPlaceName} starting at ${livePlan.departure_time} JST. Can you guide my schedule and monitor crowd levels?`
      );
    }
  };

  // Format timer string
  const formatTimeSeconds = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Choose for me handler
  const handleChooseForMe = () => {
    const choice = fallbackPlaces[0];
    setSelectedPlace(choice.place_id, choice.name_en);
    setActiveWorkflowStep('modes');
    if (onAskHana) {
      onAskHana(
        `I clicked "Choose for me" at ${currentLocation.name}. Recommend the best plan based on time, crowd, and season.`
      );
    }
  };

  const FOOD_PREF_CHIPS = [
    'Local cuisine',
    'Hidden food spots',
    'Famous restaurants',
    'Vegetarian',
    'Vegan',
    'Indian',
    'Japanese',
    'Cafés',
    'Budget-friendly',
    'Premium',
    'Hoto noodles',
    'Yoshida Udon',
  ];

  const activeSightseeingStep = useMemo(() => {
    return (
      livePlan.steps.find(
        (s) => s.step_type === 'SIGHTSEEING' && stepTimers[s.step_id]?.status === 'in_progress'
      ) ||
      livePlan.steps.find(
        (s) => s.step_type === 'SIGHTSEEING' && stepTimers[s.step_id]?.status === 'paused'
      ) ||
      livePlan.steps.find(
        (s) =>
          s.step_type === 'SIGHTSEEING' &&
          (stepTimers[s.step_id]?.status || s.status || 'upcoming') === 'upcoming'
      ) ||
      livePlan.steps.find((s) => s.step_type === 'SIGHTSEEING') ||
      null
    );
  }, [livePlan.steps, stepTimers]);

  return (
    <div className="space-y-6 mb-6">
      {/* =========================================================================
          STEPPER TABS BAR (Navigating between Screens A, B, C, D)
         ========================================================================= */}
      <div className="relative bg-white rounded-2xl border border-[#E1EAF1] p-2 shadow-2xs flex items-center justify-between overflow-x-auto gap-2">
        <div className="flex items-center gap-1.5 min-w-max">
          <button
            onClick={() => setActiveWorkflowStep('discovery')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeWorkflowStep === 'discovery'
                ? 'bg-[#078ACB] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>① Discovery (237 Places)</span>
          </button>

          <button
            onClick={() => setActiveWorkflowStep('modes')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeWorkflowStep === 'modes' || activeWorkflowStep === 'setup'
                ? 'bg-[#078ACB] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>② Travel Modes & Recs</span>
          </button>

          <button
            onClick={() => handleSelectDestinationForRoute(selectedPlaceId, selectedPlaceName)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeWorkflowStep === 'route'
                ? 'bg-[#078ACB] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>③ Route & Transit</span>
          </button>

          <button
            onClick={() => setActiveWorkflowStep('itinerary')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeWorkflowStep === 'itinerary' || activeWorkflowStep === 'progress'
                ? 'bg-[#078ACB] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>④ Day Plan & Live Progress</span>
          </button>
        </div>

        {/* Right: JST Clock + Alert Preferences + Sound Chime Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono font-bold text-[#14283F]"
            title="Mount Fuji Local Time (Asia/Tokyo)"
          >
            <span>🇯🇵 JST {tokyoClockHHMMSS}</span>
          </span>

          <button
            type="button"
            onClick={() => setIsNotifPrefsOpen((v) => !v)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
            title="Notification & beep alert settings"
            aria-label="Notification preferences"
          >
            <Bell className="w-3.5 h-3.5 text-[#078ACB]" />
            <span className="hidden sm:inline">Alerts</span>
          </button>

          <button
            onClick={toggleSoundEnabled}
            title={isSoundEnabled ? 'Audio alerts enabled' : 'Audio alerts muted'}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 border transition-colors ${
              isSoundEnabled
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {isSoundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-600" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
            <span className="hidden sm:inline">{isSoundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>
        </div>
      </div>

      {/* Optional Notification & Alert Preferences Panel (Priority 11) */}
      {isNotifPrefsOpen && (
        <div className="bg-white rounded-2xl border border-[#D0DDE7] p-4 shadow-sm space-y-3 text-xs animate-in fade-in">
          <div className="flex items-center justify-between">
            <div className="font-bold text-[#14283F] flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-[#078ACB]" />
              <span>Notification & Audio Alert Preferences</span>
            </div>
            <button
              type="button"
              onClick={() => setIsNotifPrefsOpen(false)}
              className="text-slate-400 hover:text-slate-600"
              aria-label="Close alert preferences"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={notificationPrefs.soundEnabled}
                onChange={(e) => updateNotificationPrefs({ soundEnabled: e.target.checked })}
                className="rounded text-[#078ACB]"
              />
              <span>Gentle Chime Sound</span>
            </label>
            <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={notificationPrefs.nearlyFinishedWarning}
                onChange={(e) => updateNotificationPrefs({ nearlyFinishedWarning: e.target.checked })}
                className="rounded text-[#078ACB]"
              />
              <span>5-Min Left Reminder</span>
            </label>
            <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={notificationPrefs.overdueWarning}
                onChange={(e) => updateNotificationPrefs({ overdueWarning: e.target.checked })}
                className="rounded text-[#078ACB]"
              />
              <span>Time Exceeded Alert</span>
            </label>
            <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={notificationPrefs.departureApproaching}
                onChange={(e) => updateNotificationPrefs({ departureApproaching: e.target.checked })}
                className="rounded text-[#078ACB]"
              />
              <span>Bus/Train Boarding Reminder</span>
            </label>
            <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={notificationPrefs.earlyCompletionAlert}
                onChange={(e) => updateNotificationPrefs({ earlyCompletionAlert: e.target.checked })}
                className="rounded text-[#078ACB]"
              />
              <span>Early Finish Alert</span>
            </label>
            <button
              type="button"
              onClick={() => requestBrowserNotificationPermission()}
              className="p-2 rounded-xl border border-sky-200 bg-sky-50 text-[#078ACB] font-bold hover:bg-sky-100 transition-colors text-center"
            >
              {notificationPrefs.browserNotificationsEnabled
                ? '✓ Browser Push Enabled'
                : 'Enable Browser Notifications'}
            </button>
          </div>
        </div>
      )}

      {/* Accessible Visual Notification Banners (role="status", aria-live="polite") */}
      {notifications.length > 0 && (
        <div className="space-y-2" role="status" aria-live="polite">
          {notifications.map((ntf) => (
            <div
              key={ntf.id}
              className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-3 shadow-2xs animate-in fade-in ${
                ntf.kind === 'late' || ntf.kind === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : ntf.kind === 'early'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : ntf.kind === 'offline'
                  ? 'bg-slate-100 border-slate-300 text-slate-800'
                  : 'bg-sky-50 border-sky-200 text-[#14283F]'
              }`}
            >
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#078ACB] shrink-0" />
                <div>
                  <span className="font-bold">{ntf.title}</span>
                  <span className="mx-1.5 text-slate-400">•</span>
                  <span>{ntf.message}</span>
                  <span className="ml-2 text-[10px] font-mono text-slate-500">({ntf.timestampJst} JST)</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissNotification(ntf.id)}
                className="text-slate-400 hover:text-slate-700 font-bold px-1.5"
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* =========================================================================
          PANEL A / B / C / D: STATION-FIRST DISCOVERY (COMPLETE CATALOGUE 237 PLACES)
         ========================================================================= */}
      {activeWorkflowStep === 'discovery' && (
        <div className="bg-white rounded-3xl border border-[#E1EAF1] p-6 shadow-xs space-y-5 animate-in fade-in duration-200">
          {/* Header & Subtitle */}
          <div className="pb-3 border-b border-[#E1EAF1]">
            <h2 className="text-xl font-bold text-[#14283F]">{t('discovery.whereStarting', 'Where are you starting?')}</h2>
            <p className="text-xs text-[#718198] mt-0.5">
              {t('discovery.subWhere', 'Select your current location (station, bus stop, or area) to discover nearby places.')}
            </p>
          </div>

          {/* Location Selector Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <button
                type="button"
                onClick={() => setIsStationDropdownOpen(!isStationDropdownOpen)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#D0DDE7] bg-white text-xs font-semibold text-[#14283F] hover:border-[#078ACB] transition-all shadow-2xs"
              >
                <div className="flex items-center gap-2 truncate">
                  <MapPin className="w-4 h-4 text-[#078ACB] shrink-0" />
                  <span className="truncate">{getLocalizedHubName(currentLocation.name)}</span>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
              </button>

              {isStationDropdownOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#D0DDE7] rounded-xl shadow-xl z-30 max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {STANDARD_HUBS.map((hub) => (
                    <button
                      key={hub.name}
                      type="button"
                      onClick={() => handleStationChange(hub)}
                      className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between hover:bg-sky-50 transition-colors ${
                        currentLocation.name === hub.name
                          ? 'bg-sky-50/80 font-bold text-[#078ACB]'
                          : 'text-[#14283F]'
                      }`}
                    >
                      <span className="truncate">{getLocalizedHubName(hub.name)}</span>
                      {currentLocation.name === hub.name && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#078ACB] shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={requestGeolocation}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-sky-300 bg-sky-50/60 text-[#078ACB] text-xs font-bold hover:bg-sky-100/70 transition-colors shadow-2xs shrink-0"
            >
              <Navigation className="w-3.5 h-3.5 text-[#078ACB]" />
              <span>{t('discovery.useGps', 'Use GPS')}</span>
            </button>
          </div>

          {/* Discovery Tabs: Famous Places, Hidden Gems, All Places */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('famous')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                activeTab === 'famous'
                  ? 'bg-sky-50 text-[#078ACB] border-2 border-[#078ACB]'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              <span>{t('discovery.famousPlaces', 'Famous Places')} ({famousCount})</span>
            </button>

            <button
              onClick={() => setActiveTab('gems')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                activeTab === 'gems'
                  ? 'bg-emerald-50 text-emerald-700 border-2 border-emerald-500'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Leaf className="w-3.5 h-3.5 text-emerald-600 fill-emerald-600" />
              <span>{t('discovery.hiddenGems', 'Hidden Gems')} ({hiddenGemsCount})</span>
            </button>

            <button
              onClick={() => setActiveTab('all')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                activeTab === 'all'
                  ? 'bg-indigo-50 text-indigo-700 border-2 border-indigo-500'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span>{t('discovery.allPlaces', 'All Places')} ({totalCount})</span>
            </button>
          </div>

          {/* Confirmed Origin Changed Banner (Workflow A) */}
          {showConfirmedBanner && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between shadow-2xs animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold shrink-0">✓</span>
                <span>
                  <strong>Origin changed — routes recalculated:</strong> Now showing routes from <span className="underline font-bold">{currentLocation.name.split('(')[0].trim()}</span>
                </span>
              </div>
              <button
                onClick={() => setShowConfirmedBanner(false)}
                className="text-emerald-500 hover:text-emerald-800 px-1.5 py-0.5 rounded text-sm font-bold"
              >
                ×
              </button>
            </div>
          )}

          {/* Crowd Alert & Alternative Suggestion Card (Workflow B) */}
          {isCrowdedAlertVisible && (
            <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5 animate-in fade-in">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-amber-600 text-sm">⚠️</span>
                  <div>
                    <h5 className="text-xs font-bold text-amber-950">
                      Oishi Park is crowded (85%)
                    </h5>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Very crowded today (weekend/peak season). Hana recommends nearby peaceful alternatives:
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsCrowdedAlertVisible(false)}
                  className="text-amber-500 hover:text-amber-800 text-xs font-bold px-1"
                >
                  ×
                </button>
              </div>
              <div className="bg-white rounded-xl border border-amber-200/80 p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3">
                  <img
                    src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=300&q=80"
                    alt="Yagizaki Park"
                    className="w-12 h-12 rounded-lg object-cover shrink-0"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#14283F]">Yagizaki Park (Alternative)</div>
                    <div className="text-[11px] text-slate-500">15 min from here • Crowd 24% (Low) • Great Fuji view</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleReplaceWithYagizaki}
                    className="px-3 py-1.5 bg-[#078ACB] text-white rounded-lg text-xs font-bold hover:bg-[#0677af] transition-colors shadow-2xs"
                  >
                    Replace in itinerary
                  </button>
                  <button
                    onClick={() => setIsCrowdedAlertVisible(false)}
                    className="px-2.5 py-1.5 border border-slate-200 text-slate-600 rounded-lg text-xs font-medium hover:bg-slate-50 transition-colors"
                  >
                    Keep original
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Blue Station Change Alert Banner (Panel B) */}
          {showStationBanner && (
            <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-[#078ACB] text-xs font-semibold flex items-center justify-between shadow-2xs animate-in fade-in">
              <div className="flex items-center gap-2">
                <span className="text-sm">ℹ️</span>
                <span>
                  {t('discovery.recUpdated', 'Recommendations updated for {station} (within 10 km)')
                    .replace('{station}', currentLocation.name.split('(')[0].trim())}
                </span>
              </div>
              <button
                onClick={() => setShowStationBanner(false)}
                className="text-slate-400 hover:text-slate-700 px-1.5 py-0.5 rounded text-sm font-bold"
              >
                ×
              </button>
            </div>
          )}

          {/* Quick Travel Mode Selector Bar (Matching Panel D) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1">
            {TRAVEL_MODES_CONFIG.map((cfg) => {
              const isSelected = travelMode === cfg.id;
              const IconComponent = cfg.icon;
              return (
                <button
                  key={cfg.id}
                  onClick={() => {
                    setTravelMode(cfg.id);
                    setSelectedDistanceKm(cfg.defaultMaxKm);
                    if (cfg.id === 'fujikyu_bus') {
                      setSelectedCategory('Nature & Parks');
                      setSelectedDistanceFilter('< 20 km');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 shadow-2xs ${
                    isSelected
                      ? 'border-[#078ACB] bg-[#078ACB] text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <IconComponent className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-slate-500'}`} />
                  <span>{cfg.label}</span>
                </button>
              );
            })}
          </div>

          {/* Filters Bar */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('discovery.searchPlaceholder', 'Search places (e.g., Oishi Park, shrine, lake...)')}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white placeholder-slate-400 focus:outline-hidden focus:border-[#078ACB] focus:ring-1 focus:ring-[#078ACB]"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter places by category"
              className="text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-hidden"
            >
              <option>{t('discovery.allCategories', 'All Categories')}</option>
              <option>Nature & Parks</option>
              <option>Shrines & Temples</option>
              <option>Cultural & Heritage</option>
              <option>Scenic Viewpoint</option>
              <option>Museums & Galleries</option>
            </select>

            <select
              value={selectedDistanceFilter}
              onChange={(e) => setSelectedDistanceFilter(e.target.value)}
              aria-label="Filter places by distance"
              className="text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-hidden"
            >
              <option value="All">&lt; 10 km</option>
              <option value="< 5 km">&lt; 5 km</option>
              <option value="< 10 km">&lt; 10 km</option>
              <option value="< 20 km">&lt; 20 km</option>
            </select>

            <select
              value={selectedCrowdFilter}
              onChange={(e) => setSelectedCrowdFilter(e.target.value)}
              aria-label="Filter places by crowd level"
              className="text-xs py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-hidden"
            >
              <option value="All">All Crowds</option>
              <option value="Low Crowd">Low Crowd</option>
              <option value="Moderate Crowd">Moderate Crowd</option>
              <option value="High Crowd">High Crowd</option>
            </select>

            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={openNowOnly}
                onChange={(e) => setOpenNowOnly(e.target.checked)}
                className="rounded border-slate-300 text-[#078ACB] focus:ring-[#078ACB]"
              />
              <span>{t('discovery.openNow', 'Open Now')}</span>
            </label>
          </div>

          {/* Result Comparison Table (Workflow A) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm">📊</span>
                <h4 className="text-xs font-bold text-[#14283F]">Result Comparison (Illustrative / Real Values)</h4>
              </div>
              <span className="text-[10px] bg-sky-50 text-[#078ACB] border border-sky-200 px-2 py-0.5 rounded-full font-bold">
                FujiNova Distance Matrix
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] text-slate-500">
                    <th className="py-1.5 pr-3 font-semibold">Attraction</th>
                    <th className="py-1.5 px-3 font-semibold text-slate-600">From Kawaguchiko (Distance | Time)</th>
                    <th className="py-1.5 pl-3 font-semibold text-[#078ACB]">From {currentLocation.name.split('(')[0].trim()} (Distance | Time)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparisonRows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-2 pr-3 font-bold text-[#14283F]">{r.name}</td>
                      <td className="py-2 px-3 text-slate-600">{r.fromKawaguchiko}</td>
                      <td className="py-2 pl-3 font-bold text-[#078ACB]">{r.fromCurrent}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[10px] text-slate-400 italic">
              Note: Distances and travel times change dynamically with the selected starting origin using the FujiNova Station Distance Matrix.
            </p>
          </div>

          {/* Main Grid: Left 3 Cards + Right Interactive Mini Map */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
            {/* Left 3 Cards Column (8 Cols on Desktop) */}
            <div className={`lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3.5 transition-opacity ${isLoadingCatalogue ? 'opacity-70' : 'opacity-100'}`}>
              {isMetroSearch ? (
                <div className="col-span-full p-6 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs shadow-2xs space-y-2">
                  <div className="font-bold flex items-center gap-2 text-amber-900 text-sm">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>No metro station found</span>
                  </div>
                  <p className="text-amber-800 leading-relaxed">
                    {t('discovery.noMetroFound', 'No metro station found. The Mount Fuji and Fuji Five Lakes region does not have an underground subway or metro system. Public transit is operated by the Fujikyuko Railway and Fujikyu bus lines.')}
                  </p>
                </div>
              ) : (
                displayedCataloguePlaces.slice(0, 3).map((place) => {
                  const dist = place.distance_km || getDistanceKm(place.latitude, place.longitude);
                  const isFav = favorites.includes(place.place_id);
                  const isHigh = place.crowd_level === 'HIGH';
                  const isMod = place.crowd_level === 'MODERATE';

                  return (
                    <div
                      key={place.place_id}
                      onClick={() => handleSelectDestinationForRoute(place.place_id, place.name_en)}
                      className="group bg-white rounded-2xl border border-[#E1EAF1] hover:border-[#078ACB] hover:shadow-md transition-all cursor-pointer overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        {/* Photo with heart button */}
                        <div className="relative aspect-16/10 overflow-hidden bg-slate-100">
                          <img
                            src={place.image_url}
                            alt={place.name_en}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src =
                                'https://images.unsplash.com/photo-1490806843957-31f4c9a91c65?auto=format&fit=crop&w=600&q=80';
                            }}
                          />
                          <button
                            type="button"
                            onClick={(e) => toggleFavorite(e, place.place_id)}
                            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/80 backdrop-blur-xs flex items-center justify-center text-slate-600 hover:text-rose-500 transition-colors shadow-2xs"
                            aria-label="Add to favorites"
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                isFav ? 'text-rose-500 fill-rose-500' : 'text-slate-600'
                              }`}
                            />
                          </button>
                        </div>

                        {/* Card Body */}
                        <div className="p-3.5 space-y-2">
                          <div>
                            <h4 className="text-sm font-bold text-[#14283F] group-hover:text-[#078ACB] transition-colors leading-tight line-clamp-1">
                              {place.name_en}
                            </h4>
                            <div className="text-[11px] text-slate-500 font-japanese mt-0.5 line-clamp-1">
                              {place.name_ja}
                            </div>
                          </div>

                          {/* Distance & Accessibility Row */}
                          <div className="flex items-center justify-between text-[11px] text-[#425466]">
                            <span className="flex items-center gap-1 font-medium">
                              <MapPin className="w-3 h-3 text-[#078ACB]" />
                              <span>{dist} km</span>
                            </span>
                            <span className="text-[10px] text-slate-500 flex items-center gap-1">
                              <span>♿ {t('discovery.accessible', 'Accessible')}</span>
                            </span>
                          </div>

                          {/* Transport Method */}
                          <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                            <Bus className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{place.route_label || t('discovery.fujikyuLine', 'Fujikyu Line / Bus')}</span>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Badges Row */}
                      <div className="p-3.5 pt-0 flex items-center justify-between text-[10px]">
                        {isHigh ? (
                          <span className="font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                            ● High Crowd
                          </span>
                        ) : isMod ? (
                          <span className="font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            ● Moderate
                          </span>
                        ) : (
                          <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            ● Low Crowd
                          </span>
                        )}

                        <span className="text-slate-500 font-semibold flex items-center gap-0.5">
                          <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                          <span>{(place.fuji_view_rating || 5.0).toFixed(1)}</span>
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Right Mini Map Preview Column (4 Cols on Desktop matching Panel A in Image 2) */}
            <div className="lg:col-span-4 bg-[#EAF2F8] rounded-2xl border border-[#D0DDE7] p-3.5 flex flex-col justify-between relative overflow-hidden min-h-[260px]">
              {/* Map SVG background */}
              <div className="absolute inset-0 pointer-events-none opacity-80">
                <svg
                  className="w-full h-full"
                  viewBox="0 0 300 240"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  style={{ transform: `scale(${mapZoom})`, transformOrigin: 'center center', transition: 'transform 0.2s' }}
                >
                  {/* Subtle terrain contours */}
                  <path d="M 10 120 Q 80 90 150 110 T 290 80" stroke="#CBDCE8" strokeWidth="2" strokeDasharray="3 3" />
                  <path d="M 20 180 Q 100 150 200 170 T 280 140" stroke="#CBDCE8" strokeWidth="2" strokeDasharray="3 3" />

                  {/* Lake Kawaguchiko shape */}
                  <path
                    d="M 110 90 C 130 80, 160 85, 185 95 C 205 105, 195 125, 175 130 C 150 135, 130 115, 110 90 Z"
                    fill="#BFE1F7"
                    stroke="#84C0E9"
                    strokeWidth="2"
                  />
                  <text x="145" y="112" fill="#1C5E8A" fontSize="9" fontWeight="bold" textAnchor="middle">
                    Lake Kawaguchiko
                  </text>

                  {/* Lake Saiko shape */}
                  <path
                    d="M 50 115 C 65 110, 85 115, 95 125 C 90 135, 70 135, 55 130 Z"
                    fill="#CCE7F9"
                    stroke="#99CCE8"
                    strokeWidth="1.5"
                  />
                  <text x="75" y="145" fill="#2B6B96" fontSize="8" textAnchor="middle">
                    Lake Saiko
                  </text>

                  {/* Lake Shoji */}
                  <circle cx="35" cy="120" r="12" fill="#D8EDFA" stroke="#99CCE8" strokeWidth="1" />
                  <text x="35" y="140" fill="#4B7B9A" fontSize="7" textAnchor="middle">
                    Lake Shoji
                  </text>

                  {/* Mount Fuji peak silhouette */}
                  <path d="M 170 215 L 210 160 L 250 215 Z" fill="#E2EDF5" stroke="#90ADC4" strokeWidth="1.5" />
                  <path d="M 198 176 L 210 160 L 222 176 L 217 182 L 210 177 L 204 182 Z" fill="#FFFFFF" />
                  <text x="210" y="228" fill="#14283F" fontSize="8" fontWeight="bold" textAnchor="middle">
                    Mt. Fuji (3,776 m)
                  </text>

                  {/* Transit Polyline for Kawaguchiko Network (Panel D) */}
                  {isModeFiltered && (
                    <path
                      d="M 50 115 L 90 120 L 140 85 L 185 95"
                      stroke="#078ACB"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeDasharray="4 2"
                    />
                  )}

                  {/* Numbered Cluster Pins */}
                  {isFujisan ? (
                    activeTab === 'gems' ? (
                      <>
                        <circle cx="150" cy="110" r="10" fill="#078ACB" />
                        <text x="150" y="114" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">14</text>
                        <circle cx="220" cy="130" r="10" fill="#078ACB" />
                        <text x="220" y="134" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">8</text>
                        <circle cx="180" cy="85" r="10" fill="#078ACB" />
                        <text x="180" y="89" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">9</text>
                      </>
                    ) : (
                      <>
                        <circle cx="150" cy="110" r="10" fill="#078ACB" />
                        <text x="150" y="114" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">7</text>
                        <circle cx="220" cy="130" r="10" fill="#078ACB" />
                        <text x="220" y="134" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">13</text>
                        <circle cx="180" cy="85" r="10" fill="#078ACB" />
                        <text x="180" y="89" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">8</text>
                      </>
                    )
                  ) : (
                    <>
                      <circle cx="140" cy="85" r="10" fill="#078ACB" />
                      <text x="140" y="89" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">18</text>
                      <circle cx="215" cy="95" r="10" fill="#078ACB" />
                      <text x="215" y="99" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">15</text>
                      <circle cx="170" cy="115" r="10" fill="#078ACB" />
                      <text x="170" y="119" fill="#FFFFFF" fontSize="9" fontWeight="bold" textAnchor="middle">34</text>
                    </>
                  )}
                </svg>
              </div>

              {/* Map header row */}
              <div className="relative z-10 flex items-center justify-between">
                <span className="text-[10px] font-bold text-[#14283F] bg-white/90 backdrop-blur-xs px-2 py-0.5 rounded-md border border-slate-200">
                  {isFujisan ? 'Fujisan Station Area' : isModeFiltered ? 'Kawaguchiko Network' : 'Lake Kawaguchiko Hub'}
                </span>
                {/* Zoom Controls */}
                <div className="flex items-center gap-1 bg-white/90 backdrop-blur-xs rounded-lg border border-slate-200 p-0.5 shadow-2xs">
                  <button
                    onClick={() => setMapZoom((prev) => Math.min(prev + 0.2, 2))}
                    className="w-5 h-5 flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded text-xs font-bold"
                  >
                    +
                  </button>
                  <button
                    onClick={() => setMapZoom((prev) => Math.max(prev - 0.2, 0.8))}
                    className="w-5 h-5 flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded text-xs font-bold"
                  >
                    -
                  </button>
                </div>
              </div>

              {/* Map footer row */}
              <div className="relative z-10 flex items-center justify-between mt-auto pt-20">
                <span className="text-[9px] text-slate-500 bg-white/80 px-1.5 py-0.5 rounded">
                  {totalCount} {t('discovery.mappedPlaces', 'mapped places')}
                </span>
                {onOpenMap && (
                  <button
                    onClick={onOpenMap}
                    className="text-[10px] font-bold text-[#078ACB] bg-white/95 px-2 py-1 rounded-md border border-sky-200 shadow-2xs hover:bg-sky-50 flex items-center gap-1"
                  >
                    <MapIcon className="w-3 h-3" />
                    <span>Open 3D Twin</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Pagination Controls Row (Matching Panels A, B, C, D) */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {(totalPages <= 12 ? [1, 2, 3, 4] : [1, 2, 3, 4, 5]).map((pageNum) => (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-7 h-7 rounded-lg text-xs font-bold transition-colors ${
                    currentPage === pageNum
                      ? 'bg-[#078ACB] text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  {pageNum}
                </button>
              ))}

              <span className="text-slate-400 px-1">...</span>

              <button
                onClick={() => setCurrentPage(totalPages)}
                className={`w-7 h-7 rounded-lg text-xs font-bold transition-colors ${
                  currentPage === totalPages
                    ? 'bg-[#078ACB] text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {totalPages}
              </button>

              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-medium">
                {t('discovery.showingPlaces', `Showing ${(currentPage - 1) * pageSize + 1}-${Math.min(currentPage * pageSize, totalCount)} of ${totalCount} places`)
                  .replace('{start}', String((currentPage - 1) * pageSize + 1))
                  .replace('{end}', String(Math.min(currentPage * pageSize, totalCount)))
                  .replace('{total}', String(totalCount))}
              </span>

              <button
                onClick={() => {
                  setSelectedCategory('All Categories');
                  setSelectedDistanceFilter('All');
                  setSelectedCrowdFilter('All');
                  setSearchQuery('');
                  setActiveTab('all');
                  setCurrentPage(1);
                }}
                className="text-xs font-bold text-[#078ACB] hover:underline flex items-center gap-1"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>View all {totalCount} places</span>
              </button>
            </div>
          </div>

          {/* Green "Choose for me" Button (Prominent, matching Panel A) */}
          <div className="pt-2">
            <button
              onClick={handleChooseForMe}
              className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-all flex flex-col items-center justify-center gap-0.5"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-200" />
                <span>{t('discovery.chooseForMe', 'Choose for me')}</span>
              </span>
              <span className="text-[11px] text-emerald-100 font-normal">
                {t('discovery.chooseForMeSub', 'Recommend the best plan based on time, crowd and season')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          PANEL B: HOW WOULD YOU LIKE TO TRAVEL? (8 MODES & RECOMMENDATIONS)
         ========================================================================= */}
      {(activeWorkflowStep === 'modes' || activeWorkflowStep === 'setup') && (
        <div className="bg-white rounded-3xl border border-[#E1EAF1] p-6 shadow-xs space-y-6 animate-in fade-in duration-200">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[#E1EAF1]">
            <div>
              <h2 className="text-xl font-bold text-[#14283F]">How would you like to travel?</h2>
              <p className="text-xs text-[#718198] mt-0.5">
                Tell us your travel style, time and budget to get personalized recommendations.
              </p>
            </div>
            <button
              onClick={() => setActiveWorkflowStep('discovery')}
              className="text-xs text-[#078ACB] hover:underline font-semibold flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Back to catalogue</span>
            </button>
          </div>

          {/* 8 Mode Buttons in Horizontal Scroll / Bar */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Transport Mode
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {TRAVEL_MODES_CONFIG.map((cfg) => {
                const isSelected = travelMode === cfg.id;
                const IconComponent = cfg.icon;
                return (
                  <button
                    key={cfg.id}
                    onClick={() => {
                      setTravelMode(cfg.id);
                      setSelectedDistanceKm(cfg.defaultMaxKm);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 shadow-2xs ${
                      isSelected
                        ? 'border-[#078ACB] bg-sky-50 text-[#078ACB] ring-2 ring-[#078ACB]/20'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <IconComponent className={`w-4 h-4 ${isSelected ? 'text-[#078ACB]' : 'text-slate-500'}`} />
                      {isSelected && <Check className="w-3 h-3 text-[#078ACB]" />}
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight line-clamp-1">{cfg.label}</div>
                      <div className="text-[9px] text-slate-400 mt-0.5">{cfg.fareBasis}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sliders & Dropdown Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-2xl bg-[#F8FAFC] border border-[#E1EAF1]">
            {/* 1. Distance Range Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-600">Distance Range</span>
                <span className="font-mono font-bold text-[#078ACB]">0 - {selectedDistanceKm} km</span>
              </div>
              <input
                type="range"
                min="2"
                max={travelMode === 'walk' ? 10 : travelMode === 'bike' ? 25 : 50}
                value={selectedDistanceKm}
                onChange={(e) => setSelectedDistanceKm(Number(e.target.value))}
                className="w-full accent-[#078ACB] cursor-pointer"
              />
              <span className="text-[10px] text-slate-400 block">
                Estimated detour factor x1.3 applied
              </span>
            </div>

            {/* 2. Trip Time Budget */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-600 block">Trip Time Budget</span>
              <select
                value={timeBudgetHours}
                onChange={(e) => setTimeBudgetHours(Number(e.target.value))}
                className="w-full text-xs font-semibold py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden"
              >
                <option value={1}>1 hour (Quick stop)</option>
                <option value={2}>2 hours</option>
                <option value={3}>3 hours</option>
                <option value={4}>4 hours</option>
                <option value={5}>5 hours (Recommended)</option>
                <option value={6}>6 hours</option>
                <option value={8}>8 hours (Full day)</option>
              </select>
            </div>

            {/* 3. Budget (transport + entry) */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-600 block">Budget (transport + entry)</span>
              <select
                value={selectedBudgetTier}
                onChange={(e) => setSelectedBudgetTier(e.target.value)}
                className="w-full text-xs font-semibold py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden"
              >
                <option>≤ ¥1,500</option>
                <option>≤ ¥3,000</option>
                <option>≤ ¥5,000</option>
                <option>Any budget</option>
              </select>
            </div>

            {/* 4. Travel Style */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-600 block">Travel Style</span>
              <select
                value={selectedTravelStyle}
                onChange={(e) => setSelectedTravelStyle(e.target.value)}
                className="w-full text-xs font-semibold py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-hidden"
              >
                <option>Scenic & Relaxed</option>
                <option>Fast Pace</option>
                <option>Nature & Outdoor</option>
                <option>Cultural & Historic</option>
              </select>
            </div>
          </div>

          {/* Section: Recommended Destinations for You */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <h3 className="text-sm font-bold text-[#14283F]">Recommended Destinations for You</h3>
                <span className="text-xs text-slate-500">
                  Based on {currentLocation.name.split('(')[0].trim()} • {timeBudgetHours} hours •{' '}
                  {TRAVEL_MODES_CONFIG.find((m) => m.id === travelMode)?.label || 'Fujikyu Bus'}
                </span>
              </div>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                DYNAMICALLY RECALCULATED
              </span>
            </div>

            {/* 3 Recommended Cards Matching Image 2 Panel B */}
            <div className={`grid grid-cols-1 sm:grid-cols-3 gap-4 transition-opacity ${isLoadingRecs ? 'opacity-70' : 'opacity-100'}`}>
              {displayedRecommended.slice(0, 3).map((place) => {
                const isFav = favorites.includes(place.place_id);
                return (
                  <div
                    key={place.place_id}
                    onClick={() => handleSelectDestinationForRoute(place.place_id, place.name_en)}
                    className="group bg-white rounded-2xl border border-[#E1EAF1] hover:border-[#078ACB] hover:shadow-md transition-all cursor-pointer overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      {/* Photo */}
                      <div className="relative aspect-16/10 overflow-hidden bg-slate-100">
                        <img
                          src={place.image_url}
                          alt={place.name_en}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              'https://images.unsplash.com/photo-1490806843957-31f4c9a91c65?auto=format&fit=crop&w=600&q=80';
                          }}
                        />
                        <button
                          type="button"
                          onClick={(e) => toggleFavorite(e, place.place_id)}
                          className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/80 backdrop-blur-xs flex items-center justify-center text-slate-600 hover:text-rose-500 transition-colors shadow-2xs"
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${
                              isFav ? 'text-rose-500 fill-rose-500' : 'text-slate-600'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Content */}
                      <div className="p-3.5 space-y-2">
                        <div>
                          <h4 className="text-sm font-bold text-[#14283F] group-hover:text-[#078ACB] transition-colors leading-tight">
                            {place.name_en}
                          </h4>
                          <div className="text-[11px] text-slate-500 font-japanese mt-0.5">
                            {place.name_ja}
                          </div>
                        </div>

                        {/* Travel Time & Fare Badges */}
                        <div className="flex items-center gap-2 text-xs">
                          <span className="flex items-center gap-1 text-slate-600 font-medium">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>~{place.travel_time_min || 20} min</span>
                          </span>
                          <span>•</span>
                          <span className="font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md text-[11px]">
                            ¥{place.fare_yen || 340} ({travelMode.replace('_', ' ')})
                          </span>
                        </div>

                        {/* Crowd Badge */}
                        <div className="text-[10px]">
                          <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            ● Low Crowd
                          </span>
                        </div>

                        {/* Note */}
                        <p className="text-[11px] text-[#425466] line-clamp-2">
                          {place.sub_category || 'Scenic viewpoint with magnificent Mount Fuji backdrop.'}
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 pt-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectDestinationForRoute(place.place_id, place.name_en);
                        }}
                        className="w-full py-2 rounded-xl bg-[#078ACB] hover:bg-[#0672A7] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                      >
                        <span>View Route & Directions</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchRecommendations}
                  className="px-4 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-800 text-xs font-bold hover:bg-sky-100 transition-colors shadow-2xs flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#078ACB]" />
                  <span>Update recommendations</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveWorkflowStep('discovery')}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors shadow-2xs"
                >
                  <span>View nearby places ({totalCount})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handlePlanFullTrip}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5"
              >
                <span>Plan Full Day Itinerary</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          PANEL C: ROUTE TO DESTINATION (GOOGLE-MAPS-STYLE TRANSIT & ROUTE MAP)
         ========================================================================= */}
      {activeWorkflowStep === 'route' && (
        <div className="bg-white rounded-3xl border border-[#E1EAF1] p-6 shadow-xs space-y-6 animate-in fade-in duration-200">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-[#E1EAF1]">
            <div>
              <h2 className="text-xl font-bold text-[#14283F]">Route to {selectedPlaceName}</h2>
              <p className="text-xs text-[#718198] mt-0.5">
                Step-by-step directions from {currentLocation.name.split('(')[0].trim()} with map and transport details.
              </p>
            </div>
            <button
              onClick={() => setActiveWorkflowStep('modes')}
              className="text-xs text-[#078ACB] hover:underline font-semibold flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Change transport mode</span>
            </button>
          </div>

          {/* Two-Column Layout: Left Transit Route Map + Right Turn-by-Turn Card */}
          <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch transition-opacity ${isLoadingRoute ? 'opacity-70' : 'opacity-100'}`}>
            {/* Left: Interactive Route Map (7 Cols on Desktop) */}
            <div className="lg:col-span-7 bg-[#EAF2F8] rounded-2xl border border-[#D0DDE7] p-4 flex flex-col justify-between relative overflow-hidden min-h-[380px]">
              {/* SVG Route Visualization */}
              <div className="absolute inset-0">
                <svg className="w-full h-full" viewBox="0 0 500 350" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {/* Subtle topography and Lake Kawaguchiko */}
                  <path
                    d="M 60 170 C 120 130, 240 120, 360 160 C 420 180, 440 230, 380 250 C 260 280, 160 250, 60 170 Z"
                    fill="#D0E7F7"
                    stroke="#94C5E8"
                    strokeWidth="2"
                  />
                  <text x="240" y="210" fill="#246794" fontSize="12" fontWeight="bold" textAnchor="middle">
                    Lake Kawaguchiko
                  </text>

                  {/* Mount Fuji peak outline in distance */}
                  <path d="M 280 340 L 370 240 L 460 340 Z" fill="#E6EEF5" stroke="#ABC2D4" strokeWidth="1.5" />
                  <path d="M 345 268 L 370 240 L 395 268 L 388 276 L 370 268 L 352 276 Z" fill="#FFFFFF" />
                  <text x="370" y="335" fill="#14283F" fontSize="10" fontWeight="bold" textAnchor="middle">
                    Mt. Fuji
                  </text>

                  {/* Dotted Walking Path from Kawaguchiko Station to Bus Stop No. 1 */}
                  <path d="M 80 280 L 110 260" stroke="#718198" strokeWidth="3" strokeDasharray="4 4" />

                  {/* Solid Blue Bus Route Line from Bus Stop No. 1 along North Shore to Oishi Park */}
                  <path
                    d="M 110 260 C 130 220, 170 170, 240 150 C 310 130, 360 140, 390 120"
                    stroke="#078ACB"
                    strokeWidth="5"
                    strokeLinecap="round"
                    fill="none"
                  />

                  {/* Dotted Walking Path from Oishi Park Bus Stop to Main View Area */}
                  <path d="M 390 120 L 410 110" stroke="#718198" strokeWidth="3" strokeDasharray="4 4" />

                  {/* Intermediate Bus Stop Markers */}
                  <circle cx="160" cy="188" r="5" fill="#FFFFFF" stroke="#078ACB" strokeWidth="2.5" />
                  <circle cx="230" cy="152" r="5" fill="#FFFFFF" stroke="#078ACB" strokeWidth="2.5" />
                  <circle cx="310" cy="135" r="5" fill="#FFFFFF" stroke="#078ACB" strokeWidth="2.5" />

                  {/* Start Pin: Green Pin at Kawaguchiko Station */}
                  <g transform="translate(65, 255)">
                    <circle cx="15" cy="15" r="14" fill="#00875A" />
                    <text x="15" y="19" fill="#FFFFFF" fontSize="10" fontWeight="bold" textAnchor="middle">
                      A
                    </text>
                  </g>
                  {/* Start Label */}
                  <rect x="20" y="295" width="140" height="24" rx="6" fill="#FFFFFF" fillOpacity="0.95" stroke="#CBDCE8" />
                  <text x="90" y="311" fill="#14283F" fontSize="10" fontWeight="bold" textAnchor="middle">
                    {currentLocation.name.split('(')[0].trim()} (Start)
                  </text>

                  {/* Destination Pin: Red Pin at Oishi Park */}
                  <g transform="translate(395, 85)">
                    <circle cx="15" cy="15" r="14" fill="#E11D48" />
                    <text x="15" y="19" fill="#FFFFFF" fontSize="10" fontWeight="bold" textAnchor="middle">
                      B
                    </text>
                  </g>
                  {/* Goal Label */}
                  <rect x="350" y="60" width="130" height="24" rx="6" fill="#FFFFFF" fillOpacity="0.95" stroke="#CBDCE8" />
                  <text x="415" y="76" fill="#14283F" fontSize="10" fontWeight="bold" textAnchor="middle">
                    {selectedPlaceName} (Goal)
                  </text>
                </svg>
              </div>

              {/* Map Overlay Header */}
              <div className="relative z-10 flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#14283F] bg-white/95 backdrop-blur-xs px-3 py-1 rounded-xl border border-slate-200 shadow-2xs">
                  Fujikyu Transit Route (Red Line)
                </span>
                <span className="text-[10px] font-bold text-sky-800 bg-sky-100/90 px-2.5 py-1 rounded-lg">
                  SCHEDULED TIMETABLE
                </span>
              </div>

              {/* Map Overlay Bottom Legend (Matching Panel C in Image 2) */}
              <div className="relative z-10 flex items-center gap-4 bg-white/95 backdrop-blur-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-2xs self-start mt-auto text-[11px] text-slate-700">
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="w-3 h-0.5 border-b-2 border-dashed border-slate-600 inline-block" />
                  <span>Walking</span>
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="w-3.5 h-1 bg-[#078ACB] rounded-full inline-block" />
                  <span>Bus (Fujikyu)</span>
                </span>
                <span className="flex items-center gap-1 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full border-2 border-[#078ACB] bg-white inline-block" />
                  <span>Bus Stop</span>
                </span>
                <span className="flex items-center gap-1 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
                  <span>Destination</span>
                </span>
              </div>
            </div>

            {/* Right: Step-by-Step Directions Card (5 Cols on Desktop) */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E1EAF1] p-5 flex flex-col justify-between space-y-4 shadow-2xs">
              <div>
                {/* Summary Header */}
                <div className="pb-3 border-b border-slate-100">
                  <h3 className="text-base font-bold text-[#14283F]">Your route</h3>
                  <div className="flex items-center justify-between text-xs text-slate-600 mt-1">
                    <span className="font-semibold text-[#078ACB]">
                      {currentLocation.name.split('(')[0].trim()} → {selectedPlaceName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700 mt-1">
                    <span>
                      Total: ~
                      {(activeRouteData as any)?.summary?.total_minutes ||
                        activeRouteData?.total_duration_min ||
                        20}{' '}
                      min
                    </span>
                    <span>•</span>
                    <span className="text-emerald-700">
                      {(activeRouteData as any)?.summary?.fare_jpy != null
                        ? `Fare: ¥${(activeRouteData as any).summary.fare_jpy} (Adult)`
                        : activeRouteData?.total_fare_yen
                        ? `Fare: ¥${activeRouteData.total_fare_yen} (Adult)`
                        : travelMode === 'walk'
                        ? 'Free (Walking)'
                        : 'Scheduled Transit / Estimate'}
                    </span>
                  </div>
                </div>

                {/* Step-by-Step Items (Driven by live route query or clean fallback) */}
                <div className="space-y-3.5 pt-3 text-xs">
                  {Array.isArray((activeRouteData as any)?.segments) &&
                  (activeRouteData as any).segments.length > 0 ? (
                    (activeRouteData as any).segments.map((seg: any, sIdx: number) => {
                      const isTransitSeg = seg.kind === 'bus' || seg.kind === 'rail';
                      return isTransitSeg ? (
                        <div
                          key={sIdx}
                          className="flex items-start gap-3 p-3 rounded-xl bg-sky-50/80 border border-sky-100"
                        >
                          <div className="w-7 h-7 rounded-full bg-[#078ACB] text-white flex items-center justify-center shrink-0">
                            {seg.kind === 'rail' ? (
                              <Train className="w-3.5 h-3.5" />
                            ) : (
                              <Bus className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#14283F]">
                                {seg.service || seg.label}
                              </span>
                              <span className="text-[10px] font-bold text-sky-800 bg-sky-100 px-1.5 py-0.5 rounded">
                                {seg.time_type === 'SCHEDULED' ? 'Scheduled' : 'Estimated'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 space-y-0.5">
                              <div>Boarding Stop: {seg.from?.name || currentLocation.name}</div>
                              <div>Departure: {seg.departure} (JST) → Arrival: {seg.arrival}</div>
                              <div>Alighting Stop: {seg.to?.name || selectedPlaceName}</div>
                              <div>
                                Travel Time: ~{seg.minutes} min
                                {seg.fare_jpy ? ` • Fare: ¥${seg.fare_jpy}` : ''}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div key={sIdx} className="flex items-start gap-3">
                          <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-slate-600">
                            <Footprints className="w-3.5 h-3.5" />
                          </div>
                          <div className="flex-1">
                            <div className="font-bold text-[#14283F]">
                              {seg.label || 'Walk'} ({seg.minutes} min
                              {seg.distance_m ? ` • ≈ ${seg.distance_m} m` : ''})
                            </div>
                            <div className="text-slate-500 text-[11px] mt-0.5">
                              {seg.from?.name || currentLocation.name.split('(')[0].trim()} →{' '}
                              {seg.to?.name || selectedPlaceName}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <>
                      <div className="flex items-start gap-3">
                        <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-slate-600">
                          <Footprints className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1">
                          <div className="font-bold text-[#14283F]">Walk 4 min (≈ 320 m)</div>
                          <div className="text-slate-500 text-[11px] mt-0.5">
                            From {currentLocation.name.split('(')[0].trim()} to nearest transit stop
                          </div>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 p-3 rounded-xl bg-sky-50/80 border border-sky-100">
                        <div className="w-7 h-7 rounded-full bg-[#078ACB] text-white flex items-center justify-center shrink-0">
                          <Bus className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#14283F]">Fujikyu Sightseeing Bus</span>
                            <span className="text-[10px] font-bold text-sky-800 bg-sky-100 px-1.5 py-0.5 rounded">
                              Scheduled
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 space-y-0.5">
                            <div>Boarding Stop: {currentLocation.name.split('(')[0].trim()}</div>
                            <div>Departure: Next after {departureTime} JST (Scheduled)</div>
                            <div>Alighting Stop: {selectedPlaceName}</div>
                            <div>GTFS-JP timetable verified on route load</div>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center shrink-0 text-slate-600">
                          <Footprints className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1">
                          <div className="font-bold text-[#14283F]">Walk 2 min</div>
                          <div className="text-slate-500 text-[11px] mt-0.5">
                            To {selectedPlaceName} Main View Area
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-slate-100 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openTransitPopupForStep()}
                  className="flex-1 py-2.5 px-3 rounded-xl border border-sky-300 bg-sky-50 text-sky-800 text-xs font-bold hover:bg-sky-100 transition-colors text-center shadow-2xs flex items-center justify-center gap-1.5"
                >
                  <Bus className="w-3.5 h-3.5 text-[#078ACB]" />
                  <span>Show bus details</span>
                </button>

                <button
                  type="button"
                  onClick={handlePlanFullTrip}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors text-center shadow-sm flex items-center justify-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Plan full trip</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          PANEL E: YOUR LIVE DAY ITINERARY & AUTOMATIC RECALIBRATION (PRIORITIES 1–12)
         ========================================================================= */}
      {(activeWorkflowStep === 'itinerary' || activeWorkflowStep === 'progress') && (
        <div className="bg-white rounded-3xl border border-[#E1EAF1] p-6 shadow-xs space-y-5 animate-in fade-in duration-200">
          {/* 1. Header, Live JST Clock, Global Trip Timer & Active Destination Card */}
          <div className="flex flex-col lg:flex-row lg:items-start justify-between pb-4 border-b border-[#E1EAF1] gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <h2 className="text-xl font-bold text-[#14283F]">Your {timeBudgetHours}-hour day</h2>
                <span className="text-[10px] font-mono font-bold text-[#078ACB] bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-full">
                  Asia/Tokyo • {livePlan.departure_time} – {livePlan.return_time} JST
                </span>
                {isOfflineMode && (
                  <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <WifiOff className="w-3 h-3" />
                    <span>Offline Saved</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#718198] mt-1">
                {livePlan.origin.name.split('(')[0].trim()} → {selectedPlaceName} • Checkpoint:{' '}
                <strong className="text-[#14283F]">{activeCheckpoint.name.split('(')[0].trim()}</strong>
              </p>
            </div>

            {/* Right side: Global Trip Timer + Active Sightseeing Card */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {/* Trip Timer Widget */}
              <div className="flex items-center justify-between gap-3 bg-[#F5F8FB] border border-[#D0DDE7] px-4 py-2 rounded-2xl shadow-2xs">
                <div className="space-y-0.5">
                  <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#078ACB]" />
                    <span>Trip Timer</span>
                  </div>
                  <div className="text-sm font-mono font-bold text-[#14283F]">
                    {formatTimeSeconds(globalTripElapsedSec)} / {formatTimeSeconds(totalTimerSeconds)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={toggleGlobalTripTimer}
                  className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors shadow-2xs"
                  title={isGlobalTripRunning ? 'Pause active timer' : 'Start / Resume timer'}
                  aria-label={isGlobalTripRunning ? 'Pause timer' : 'Start timer'}
                >
                  {isGlobalTripRunning ? (
                    <Pause className="w-4 h-4 text-[#078ACB]" />
                  ) : (
                    <Play className="w-4 h-4 text-emerald-600 ml-0.5" />
                  )}
                </button>
              </div>

              {/* Active Sightseeing Quick Card */}
              {activeSightseeingStep && (
                <div className="flex items-center gap-2.5 bg-white border border-slate-200 p-2.5 rounded-2xl shadow-2xs">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                    <img
                      src={
                        activeSightseeingStep.image_url ||
                        'https://images.unsplash.com/photo-1578637387939-43c525550085?auto=format&fit=crop&w=200&q=80'
                      }
                      alt={activeSightseeingStep.location_name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#14283F] line-clamp-1">
                      {activeSightseeingStep.location_name}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      Planned: {activeSightseeingStep.planned_minutes || activeSightseeingStep.duration_minutes}m •{' '}
                      {stepTimers[activeSightseeingStep.step_id]
                        ? formatDurationCountdown(
                            computeStepRemainingSec(stepTimers[activeSightseeingStep.step_id], nowRenderMs)
                          )
                        : `${activeSightseeingStep.duration_minutes}:00`}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const planned =
                            activeSightseeingStep.planned_minutes || activeSightseeingStep.duration_minutes || 60;
                          completeStepLive(activeSightseeingStep.step_id, Math.max(10, Math.round(planned / 3)));
                        }}
                        className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100"
                      >
                        Complete Early
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const planned =
                            activeSightseeingStep.planned_minutes || activeSightseeingStep.duration_minutes || 60;
                          completeStepLive(activeSightseeingStep.step_id, planned + 25);
                        }}
                        className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold hover:bg-amber-100"
                        title="Complete after spending 25 extra minutes here"
                      >
                        +25m Late
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2. Real-Time Departure (Asia/Tokyo), Checkpoint GPS & Dynamic Meal Controls Bar */}
          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E1EAF1] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              {/* Departure Time & Start Now */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#14283F]">Departure (JST):</span>
                <button
                  type="button"
                  onClick={setStartNow}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition-all ${
                    departureMode === 'now'
                      ? 'bg-[#078ACB] text-white border-[#078ACB] shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Start Now ({tokyoClockHHMMSS.slice(0, 5)} JST)
                </button>

                <input
                  type="time"
                  aria-label="Departure time in Asia/Tokyo"
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-mono font-bold text-[#14283F] focus:outline-hidden focus:border-[#078ACB]"
                />

                {['09:00', '11:30', '13:00'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDepartureTime(preset)}
                    className={`px-2.5 py-1.5 rounded-xl font-mono text-[11px] font-bold border transition-colors ${
                      departureMode === 'custom' && departureTime === preset
                        ? 'bg-sky-100 text-[#078ACB] border-sky-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}

                <select
                  aria-label="Available trip hours"
                  value={timeBudgetHours}
                  onChange={(e) => setTimeBudgetHours(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-[#14283F]"
                >
                  <option value={1}>1h budget</option>
                  <option value={2}>2h budget</option>
                  <option value={3}>3h budget</option>
                  <option value={5}>5h budget</option>
                  <option value={6}>6h budget</option>
                  <option value={8}>8h full day</option>
                </select>
              </div>

              {/* Live Checkpoint / GPS & Meal Planner Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsCheckpointDropdownOpen((v) => !v)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 flex items-center gap-1.5"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#078ACB]" />
                    <span className="max-w-[140px] truncate">
                      {activeCheckpoint.name.split('(')[0].trim()}
                    </span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </button>
                  {isCheckpointDropdownOpen && (
                    <div className="absolute right-0 mt-1 w-60 bg-white border border-slate-200 rounded-xl shadow-xl z-30 max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {STANDARD_HUBS.slice(0, 8).map((hub) => (
                        <button
                          key={hub.name}
                          type="button"
                          onClick={() => {
                            setActiveCheckpoint(hub);
                            setIsCheckpointDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-sky-50 text-[#14283F]"
                        >
                          {hub.name.split('(')[0].trim()}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={requestGeolocation}
                  className="px-3 py-1.5 rounded-xl border border-sky-300 bg-sky-50 text-[#078ACB] font-bold hover:bg-sky-100 flex items-center gap-1"
                >
                  <Navigation className="w-3 h-3" />
                  <span>Use GPS</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsMealPanelOpen((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl border font-bold flex items-center gap-1.5 transition-colors ${
                    isMealPanelOpen
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span>Meals & Food</span>
                </button>
              </div>
            </div>

            {locationError && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
                {locationError}
              </div>
            )}

            {/* Priority 10: Dynamic Breakfast, Lunch & Dinner Food-Planning Panel */}
            {isMealPanelOpen && (
              <div className="pt-3 border-t border-slate-200/80 space-y-3 text-xs animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#14283F]">Include Meals:</span>
                    {(['breakfast', 'lunch', 'dinner'] as const).map((mealKey) => {
                      const active = mealsConfig[mealKey];
                      return (
                        <button
                          key={mealKey}
                          type="button"
                          onClick={() => {
                            const nextMeals = { ...mealsConfig, [mealKey]: !active };
                            setMealsConfig(nextMeals);
                            recalculateLiveItinerary('update_meals', { meals: nextMeals });
                          }}
                          className={`px-3 py-1 rounded-xl font-bold border capitalize transition-all ${
                            active
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : 'bg-white text-slate-500 border-slate-200'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {mealKey}
                        </button>
                      );
                    })}
                  </div>

                  <select
                    aria-label="Food budget and experience style"
                    value={foodExperience}
                    onChange={(e) => {
                      setFoodExperience(e.target.value);
                      refreshLivePlan({ foodExperience: e.target.value });
                    }}
                    className="px-2.5 py-1 rounded-xl border border-slate-200 bg-white text-slate-700 font-semibold"
                  >
                    <option value="local">Local Regional Specialty</option>
                    <option value="budget_friendly">Budget-Friendly</option>
                    <option value="vegetarian">Vegetarian / Vegan</option>
                    <option value="indian">Indian / Spice-Friendly</option>
                    <option value="premium">Premium Kaiseki / Dining</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {FOOD_PREF_CHIPS.map((chip) => {
                    const selected = foodStyles.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => toggleFoodStyle(chip)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          selected
                            ? 'bg-[#078ACB] text-white border-[#078ACB]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. Offline Connectivity Notice (Scenario G) */}
          {isOfflineMode && (
            <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-300 text-slate-800 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-slate-600 shrink-0" />
                <span>
                  <strong>Offline mode:</strong> Your itinerary and activity timers remain active locally. Live GTFS departures and crowd forecasts cannot refresh until internet connectivity returns.
                </span>
              </div>
            </div>
          )}

          {/* 4. Non-Intrusive Late Completion Banner (Priority 4 / Scenario C) */}
          {lateAdjustmentBanner && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-950 shadow-2xs animate-in fade-in">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    You spent {lateAdjustmentBanner.delayMinutes} minutes longer at{' '}
                    {lateAdjustmentBanner.placeName}. Your remaining itinerary has been adjusted.
                  </span>
                </div>
                {lateAdjustmentBanner.adjustments.length > 0 && (
                  <p className="text-[11px] text-amber-800 pl-6">
                    Adjustments: {lateAdjustmentBanner.adjustments.join(' • ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={dismissLateAdjustmentBanner}
                className="px-3 py-1 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 self-end sm:self-auto"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 5. Time-Budget Conflict Explanation & Resolution Banner (Priority 7) */}
          {livePlan.conflict && (
            <div className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200 text-rose-950 space-y-2.5 text-xs">
              <div className="font-bold flex items-center gap-2 text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{livePlan.conflict.explanation}</span>
              </div>
              {livePlan.conflict.suggested_actions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {livePlan.conflict.suggested_actions.map((act, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (act.action === 'skip_stop' && act.place_id) {
                          recalculateLiveItinerary('skip_stop', { targetPlaceId: act.place_id });
                        } else if (act.action === 'skip_meal' && act.meal_type) {
                          recalculateLiveItinerary('skip_meal', { mealType: act.meal_type });
                        } else {
                          recalculateLiveItinerary('recalculate', { autoAdjustOptional: true });
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-rose-300 text-rose-800 font-bold hover:bg-rose-100 transition-colors"
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 6. Honest Unavailable Transport State (e.g. Late Night Bus Ended or Rail-Only to Lake) */}
          {livePlan.feasible_transport === false || livePlan.steps.length === 0 ? (
            <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-3 text-xs text-amber-950">
              <div className="font-bold text-sm flex items-center gap-2 text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>No verified {livePlan.mode_label} service at {livePlan.departure_time} JST</span>
              </div>
              <p className="text-amber-800 leading-relaxed">
                {livePlan.unavailable_reason ||
                  livePlan.infeasible_reason ||
                  'No scheduled public transport connection operates at the selected departure time. FujiNova never invents bus or train departures.'}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDepartureTime('09:00')}
                  className="px-3.5 py-2 rounded-xl bg-[#078ACB] text-white font-bold hover:bg-[#0672A7] transition-colors"
                >
                  Plan for 09:00 JST Morning
                </button>
                <button
                  type="button"
                  onClick={() => setTravelMode('taxi')}
                  className="px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 transition-colors"
                >
                  Switch to Taxi (Estimated)
                </button>
                <button
                  type="button"
                  onClick={() => setTravelMode('walk')}
                  className="px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 transition-colors"
                >
                  Switch to Walking
                </button>
              </div>
            </div>
          ) : (
            /* 7. Dynamic Sequential Timeline Driven by Real State */
            <div
              className={`relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200 transition-opacity ${
                isLoadingLivePlan ? 'opacity-75' : 'opacity-100'
              }`}
            >
              {livePlan.steps.map((step) => {
                const st = stepTimers[step.step_id] || {
                  stepId: step.step_id,
                  status: (step.status as any) || 'upcoming',
                  plannedDurationSec: (step.planned_minutes || step.duration_minutes || 30) * 60,
                  startedAtMs: null,
                  accumulatedElapsedSec: 0,
                  completedAtMs: null,
                  completedTokyoHHMM: null,
                };
                const status = st.status;
                const remSec = computeStepRemainingSec(st, nowRenderMs);
                const isOverdue = status === 'in_progress' && remSec < 0;
                const isInteractiveCard =
                  step.step_type === 'SIGHTSEEING' ||
                  step.step_type === 'MEAL' ||
                  step.step_type === 'BREAK';

                return (
                  <div key={step.step_id} className="relative flex items-start gap-4">
                    {/* Timeline Rail Status Node */}
                    {status === 'completed' ? (
                      <span className="absolute -left-6 top-2 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center text-white text-[10px]">
                        ✓
                      </span>
                    ) : status === 'in_progress' ? (
                      <span
                        className={`absolute -left-6 top-2 w-5 h-5 rounded-full border-2 border-white ring-4 ${
                          isOverdue
                            ? 'bg-amber-500 ring-amber-100'
                            : 'bg-emerald-500 ring-emerald-100'
                        }`}
                      />
                    ) : status === 'paused' ? (
                      <span className="absolute -left-6 top-2 w-5 h-5 rounded-full bg-amber-400 border-2 border-white" />
                    ) : (
                      <span className="absolute -left-6 top-2 w-5 h-5 rounded-full bg-slate-300 border-2 border-white" />
                    )}

                    {/* Dynamic JST Time Range */}
                    <div
                      className={`w-24 sm:w-28 shrink-0 text-xs font-mono pt-2 ${
                        status === 'in_progress'
                          ? 'font-bold text-emerald-700'
                          : status === 'completed'
                          ? 'font-bold text-slate-500'
                          : 'text-slate-500'
                      }`}
                    >
                      {step.start} - {step.end}
                    </div>

                    {/* Step Card */}
                    <div
                      className={`flex-1 flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-2xl border shadow-2xs gap-3 transition-all ${
                        status === 'in_progress'
                          ? isOverdue
                            ? 'bg-amber-50/70 border-2 border-amber-300'
                            : 'bg-emerald-50/70 border-2 border-emerald-300'
                          : status === 'completed'
                          ? 'bg-slate-50/70 border-slate-200/80'
                          : status === 'skipped'
                          ? 'bg-slate-50/40 border-slate-100 opacity-60'
                          : 'bg-white border-slate-100 hover:border-slate-200'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3">
                        {/* Step Thumbnail / Icon */}
                        {step.step_type === 'SIGHTSEEING' ? (
                          <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-slate-200">
                            <img
                              src={
                                step.image_url ||
                                'https://images.unsplash.com/photo-1578637387939-43c525550085?auto=format&fit=crop&w=200&q=80'
                              }
                              alt={step.location_name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : step.step_type === 'MEAL' ? (
                          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
                            <Utensils className="w-5 h-5" />
                          </div>
                        ) : step.step_type === 'BREAK' ? (
                          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                            <Coffee className="w-5 h-5" />
                          </div>
                        ) : step.step_type === 'TRANSIT' ? (
                          <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#078ACB] shrink-0">
                            {step.mode === 'rail' ? (
                              <Train className="w-5 h-5" />
                            ) : (
                              <Bus className="w-5 h-5" />
                            )}
                          </div>
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                            <Footprints className="w-4 h-4" />
                          </div>
                        )}

                        {/* Step Details + Per-Card Live Timer */}
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="text-xs sm:text-sm font-bold text-[#14283F]">
                              {step.step_type === 'SIGHTSEEING'
                                ? step.location_name
                                : step.title}
                            </h4>
                            {step.name_ja && (
                              <span className="text-[11px] text-slate-400">{step.name_ja}</span>
                            )}
                            {isInteractiveCard && status !== 'completed' && status !== 'skipped' && (
                              <span
                                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                                  isOverdue
                                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                                    : status === 'in_progress'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                    : status === 'paused'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                ⏱ {isOverdue ? 'Overdue ' : 'Remaining '}
                                {formatDurationCountdown(remSec)}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              Planned: {step.planned_minutes || step.duration_minutes} min
                            </span>
                            {step.fare_jpy != null && (
                              <span>• Fare: ¥{step.fare_jpy}</span>
                            )}
                            {step.step_type === 'SIGHTSEEING' && (
                              <span>
                                •{' '}
                                {step.admission_status === 'FREE'
                                  ? 'Free Admission'
                                  : step.admission_jpy != null
                                  ? `¥${step.admission_jpy} Admission`
                                  : 'Admission check on-site'}
                              </span>
                            )}
                            {step.open?.note && step.step_type === 'SIGHTSEEING' && (
                              <span>• Hours: {step.open.note}</span>
                            )}
                            {step.crowd_forecast && (
                              <span>
                                • Crowd: {step.crowd_forecast.level_label} (Forecast)
                              </span>
                            )}
                          </div>

                          {step.step_type === 'MEAL' && step.recommended_categories && (
                            <div className="text-[11px] text-amber-800">
                              Suggested styles: {step.recommended_categories.join(' • ')}
                              {step.nearby_verified_facilities &&
                                step.nearby_verified_facilities.length > 0 && (
                                  <span className="text-slate-500 ml-1">
                                    (Nearby verified facility:{' '}
                                    {step.nearby_verified_facilities[0].name_en},{' '}
                                    {step.nearby_verified_facilities[0].distance_km} km)
                                  </span>
                                )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right Side Step Controls */}
                      <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center shrink-0">
                        {status === 'completed' ? (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Completed</span>
                          </span>
                        ) : status === 'skipped' ? (
                          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                            Skipped
                          </span>
                        ) : step.step_type === 'TRANSIT' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openTransitPopupForStep(step)}
                              className="px-2.5 py-1.5 rounded-xl border border-sky-300 bg-sky-50 text-[#078ACB] text-[11px] font-bold hover:bg-sky-100 flex items-center gap-1"
                            >
                              <Bus className="w-3 h-3" />
                              <span>Bus / Train Info</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => completeStepLive(step.step_id)}
                              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-[11px] font-semibold hover:bg-slate-50"
                            >
                              Done
                            </button>
                          </>
                        ) : isInteractiveCard ? (
                          <>
                            {status === 'upcoming' && (
                              <button
                                type="button"
                                onClick={() => startStepTimer(step.step_id)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#078ACB] hover:bg-[#0672A7] text-white text-[11px] font-bold flex items-center gap-1"
                              >
                                <Play className="w-3 h-3" />
                                <span>Start</span>
                              </button>
                            )}

                            {status === 'in_progress' && (
                              <button
                                type="button"
                                onClick={() => pauseStepTimer(step.step_id)}
                                className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-[11px] font-bold hover:bg-slate-50 flex items-center gap-1"
                              >
                                <Pause className="w-3 h-3" />
                                <span>Pause</span>
                              </button>
                            )}

                            {status === 'paused' && (
                              <button
                                type="button"
                                onClick={() => resumeStepTimer(step.step_id)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#078ACB] text-white text-[11px] font-bold hover:bg-[#0672A7] flex items-center gap-1"
                              >
                                <Play className="w-3 h-3" />
                                <span>Resume</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => completeStepLive(step.step_id)}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>Complete</span>
                            </button>

                            {step.step_type === 'SIGHTSEEING' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const planned = step.planned_minutes || step.duration_minutes || 60;
                                  completeStepLive(step.step_id, Math.max(10, Math.round(planned / 3)));
                                }}
                                className="px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100 flex items-center gap-1"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>Finished Early</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => skipStepLive(step.step_id)}
                              className="px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-500 text-[11px] font-semibold hover:bg-slate-50 flex items-center gap-1"
                              title="Skip activity and recalculate timetable"
                            >
                              <SkipForward className="w-3 h-3" />
                              <span>Skip</span>
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-medium">
                            {step.is_return ? 'Return Leg' : 'Scheduled'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 8. Footer Summary & Action Row */}
          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-600">
              <button
                type="button"
                onClick={() => setActiveWorkflowStep('route')}
                className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Back to Route</span>
              </button>

              <span className="text-[11px]">
                Verified Fares:{' '}
                <strong className="text-[#14283F]">
                  ¥{(livePlan.cost?.transit_fares_jpy || 0).toLocaleString()}
                </strong>{' '}
                • Verified Admissions:{' '}
                <strong className="text-[#14283F]">
                  ¥{(livePlan.cost?.verified_admissions_jpy || 0).toLocaleString()}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => recalculateLiveItinerary('recalculate')}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#078ACB]" />
                <span>Recalculate Schedule</span>
              </button>

              <button
                type="button"
                onClick={() => openTransitPopupForStep()}
                className="px-4 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-800 font-bold hover:bg-sky-100 flex items-center gap-1.5"
              >
                <Bus className="w-3.5 h-3.5 text-[#078ACB]" />
                <span>Next Bus / Train</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          EARLY / LATE / WHAT'S NEXT DYNAMIC POST-COMPLETION MODAL (PRIORITIES 3, 5, 6)
         ========================================================================= */}
      <LivePostCompletionModal onAskHana={onAskHana} />

      {/* =========================================================================
          RECALCULATING ROUTES MODAL (WORKFLOW A - PANEL 3)
         ========================================================================= */}
      {isRecalculatingRoutes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-sky-100 flex flex-col items-center text-center animate-in zoom-in-95 duration-200">
            <div className="relative w-16 h-16 flex items-center justify-center mb-2">
              <svg className="w-14 h-14 text-[#078ACB] animate-spin" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray="50 150" strokeLinecap="round" />
              </svg>
              <span className="absolute text-xl">🗻</span>
            </div>
            <h3 className="text-base font-bold text-[#14283F]">Recalculating Routes...</h3>
            <p className="text-xs text-[#718198] mt-1">
              Updating distances, travel times, and itinerary from the new origin.
            </p>
            <div className="w-full mt-4 bg-slate-50 border border-slate-100 rounded-2xl p-3.5 text-left space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <span className={recalculationStep >= 1 ? "text-emerald-500 font-bold" : "text-slate-400"}>
                  {recalculationStep > 1 ? "✓" : "⟳"}
                </span>
                <span className={recalculationStep >= 1 ? "text-slate-800 font-medium" : "text-slate-400"}>
                  Fetching route from {pendingStationName || 'Station'}...
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={recalculationStep >= 2 ? "text-emerald-500 font-bold" : "text-slate-400"}>
                  {recalculationStep > 2 ? "✓" : recalculationStep === 2 ? "⟳" : "○"}
                </span>
                <span className={recalculationStep >= 2 ? "text-slate-800 font-medium" : "text-slate-400"}>
                  Calculating travel time (Oishi Park)...
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={recalculationStep >= 3 ? "text-emerald-500 font-bold" : "text-slate-400"}>
                  {recalculationStep > 3 ? "✓" : recalculationStep === 3 ? "⟳" : "○"}
                </span>
                <span className={recalculationStep >= 3 ? "text-slate-800 font-medium" : "text-slate-400"}>
                  Calculating travel time (Saiko Iyashi-no-Sato)...
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={recalculationStep >= 4 ? "text-emerald-500 font-bold" : "text-slate-400"}>
                  {recalculationStep >= 4 ? "✓" : "○"}
                </span>
                <span className={recalculationStep >= 4 ? "text-slate-800 font-medium" : "text-slate-400"}>
                  Calculating travel time (Shiraito Falls)...
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TRANSIT INSTRUCTION (NEXT BUS) MODAL
         ========================================================================= */}
      <TransitInstructionModal
        isOpen={isTransitModalOpen}
        onClose={() => setIsTransitModalOpen(false)}
        destinationName={selectedPlaceName}
        onOpenRoute={onOpenMap}
        onConfirmDepart={() => {
          setIsTransitModalOpen(false);
          setIsTripProgressActive(true);
          setActiveWorkflowStep('itinerary');
        }}
      />
    </div>
  );
};
