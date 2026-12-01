import React, { useEffect, useState } from 'react';
import { useTrip } from '../context/TripContext';
import { NearbyDiscoveryResponse, NearbyPlaceSuggestion } from '../utils/liveItineraryEngine';
import {
  Sparkles,
  X,
  MapPin,
  Clock,
  Check,
  ArrowRight,
  RotateCcw,
  Coffee,
  ShoppingBag,
  Eye,
  Leaf,
  PauseCircle,
  ChevronRight,
} from 'lucide-react';

interface LivePostCompletionModalProps {
  onAskHana?: (prompt: string) => void;
}

const NEARBY_FILTER_TABS = [
  { id: 'all', label: 'All Nearby' },
  { id: 'viewpoint', label: 'Viewpoints' },
  { id: 'hidden_gem', label: 'Hidden Gems' },
  { id: 'cafe', label: 'Local Cafés' },
  { id: 'shop', label: 'Souvenir Shops' },
  { id: 'park', label: 'Parks' },
  { id: 'food', label: 'Local Food' },
];

export const LivePostCompletionModal: React.FC<LivePostCompletionModalProps> = ({ onAskHana }) => {
  const {
    postCompletionModal,
    closePostCompletionModal,
    fetchNearbyFromCurrentStop,
    recalculateLiveItinerary,
    livePlan,
    stepTimers,
  } = useTrip();

  const [activeKind, setActiveKind] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [nearbyData, setNearbyData] = useState<NearbyDiscoveryResponse | null>(null);
  const [accumulatedItems, setAccumulatedItems] = useState<NearbyPlaceSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  useEffect(() => {
    if (!postCompletionModal?.isOpen) return;
    setActiveKind('all');
    setPage(1);
  }, [postCompletionModal?.isOpen, postCompletionModal?.completedStep.step_id]);

  useEffect(() => {
    if (!postCompletionModal?.isOpen) return;
    let mounted = true;
    const load = async () => {
      setIsLoading(true);
      const res = await fetchNearbyFromCurrentStop({
        placeId: postCompletionModal.completedStep.place_id,
        lat: postCompletionModal.completedStep.lat,
        lon: postCompletionModal.completedStep.lon,
        name: postCompletionModal.completedStep.location_name,
        kind: activeKind,
        page,
        pageSize: 4,
        remainingMinutes: postCompletionModal.remainingTripMinutes,
      });
      if (!mounted) return;
      setNearbyData(res);
      setAccumulatedItems((prev) => {
        if (page === 1) return res.items;
        const existingIds = new Set(prev.map((x) => x.place_id));
        return [...prev, ...res.items.filter((x) => !existingIds.has(x.place_id))];
      });
      setIsLoading(false);
    };
    load();
    return () => {
      mounted = false;
    };
  }, [
    activeKind,
    fetchNearbyFromCurrentStop,
    page,
    postCompletionModal?.completedStep.lat,
    postCompletionModal?.completedStep.location_name,
    postCompletionModal?.completedStep.lon,
    postCompletionModal?.completedStep.place_id,
    postCompletionModal?.isOpen,
    postCompletionModal?.remainingTripMinutes,
  ]);

  if (!postCompletionModal || !postCompletionModal.isOpen) return null;

  const { mode, completedStep, deltaMinutes, remainingTripMinutes, completionTokyoHHMM } =
    postCompletionModal;

  const nextPlannedSight = livePlan.steps.find(
    (s) =>
      s.step_number > completedStep.step_number &&
      s.step_type === 'SIGHTSEEING' &&
      (stepTimers[s.step_id]?.status || s.status || 'upcoming') === 'upcoming'
  );

  const handleAddPlace = async (place: NearbyPlaceSuggestion) => {
    setIsApplying(true);
    await recalculateLiveItinerary('add_stop', {
      targetPlaceId: place.place_id,
      targetPlaceName: place.name_en,
      targetMinutes: place.suggested_visit_minutes,
      nowTimeHHMM: completionTokyoHHMM,
    });
    setIsApplying(false);
    closePostCompletionModal();
    if (onAskHana) {
      onAskHana(
        `I finished ${completedStep.location_name} at ${completionTokyoHHMM} JST and added ${place.name_en} (${place.distance_km} km away) to my live itinerary.`
      );
    }
  };

  const handleReplaceNext = async (place: NearbyPlaceSuggestion) => {
    setIsApplying(true);
    await recalculateLiveItinerary('replace_next', {
      targetPlaceId: place.place_id,
      targetPlaceName: place.name_en,
      targetMinutes: place.suggested_visit_minutes,
      nowTimeHHMM: completionTokyoHHMM,
    });
    setIsApplying(false);
    closePostCompletionModal();
    if (onAskHana) {
      onAskHana(
        `I replaced my next stop with ${place.name_en} after completing ${completedStep.location_name}.`
      );
    }
  };

  const handleContinueOriginal = async () => {
    setIsApplying(true);
    await recalculateLiveItinerary('continue', {
      nowTimeHHMM: completionTokyoHHMM,
    });
    setIsApplying(false);
    closePostCompletionModal();
  };

  const handleRecalculateWholeDay = async () => {
    setIsApplying(true);
    await recalculateLiveItinerary('recalculate', {
      nowTimeHHMM: completionTokyoHHMM,
      autoAdjustOptional: true,
    });
    setIsApplying(false);
    closePostCompletionModal();
  };

  const handleTakeBreak = async () => {
    setIsApplying(true);
    await recalculateLiveItinerary('add_break', {
      targetMinutes: Math.min(25, Math.max(15, remainingTripMinutes > 45 ? 20 : 15)),
      breakTitle: `Rest & Refreshment Break near ${completedStep.location_name}`,
      nowTimeHHMM: completionTokyoHHMM,
    });
    setIsApplying(false);
    closePostCompletionModal();
  };

  const hl = nearbyData?.whats_next_highlights;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-3xl w-full overflow-hidden flex flex-col max-h-[88vh]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-completion-title"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#F8FAFC] border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                mode === 'early'
                  ? 'bg-emerald-100 text-emerald-700'
                  : mode === 'late'
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-sky-100 text-[#078ACB]'
              }`}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 id="post-completion-title" className="text-base sm:text-lg font-bold text-[#14283F]">
                {mode === 'early'
                  ? `You are ${deltaMinutes} minutes ahead!`
                  : mode === 'late'
                  ? `What's next? (Schedule adjusted +${Math.abs(deltaMinutes)} min)`
                  : `What's next after ${completedStep.location_name}?`}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {mode === 'early'
                  ? `You finished ${completedStep.location_name} earlier than planned (${completionTokyoHHMM} JST • ${remainingTripMinutes} min left in trip). Would you like to explore somewhere nearby?`
                  : `Current position: ${completedStep.location_name} (${completionTokyoHHMM} JST • ${remainingTripMinutes} min remaining in your trip budget).`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePostCompletionModal}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Priority 5: Context-Aware "What's next?" Options A–G */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              What's Next — Quick Actions from {completedStep.location_name}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {/* Option A */}
              <button
                type="button"
                disabled={isApplying}
                onClick={handleContinueOriginal}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-[#078ACB] bg-white hover:bg-sky-50/50 text-left flex items-center justify-between transition-all"
              >
                <span className="flex items-center gap-2 font-semibold text-[#14283F] truncate">
                  <ArrowRight className="w-3.5 h-3.5 text-[#078ACB] shrink-0" />
                  <span className="truncate">
                    A. Continue to {nextPlannedSight ? nextPlannedSight.location_name : 'return station'}
                  </span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {/* Option B */}
              {hl?.hidden_gem && (
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => handleAddPlace(hl.hidden_gem!)}
                  className="p-2.5 rounded-xl border border-emerald-200 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50 text-left flex items-center justify-between transition-all"
                >
                  <span className="flex items-center gap-2 font-semibold text-emerald-950 truncate">
                    <Leaf className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      B. Hidden gem: {hl.hidden_gem.name_en} ({hl.hidden_gem.distance_km} km)
                    </span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                </button>
              )}

              {/* Option C */}
              {hl?.viewpoint && (
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => handleAddPlace(hl.viewpoint!)}
                  className="p-2.5 rounded-xl border border-slate-200 hover:border-[#078ACB] bg-white hover:bg-sky-50/50 text-left flex items-center justify-between transition-all"
                >
                  <span className="flex items-center gap-2 font-semibold text-[#14283F] truncate">
                    <Eye className="w-3.5 h-3.5 text-[#078ACB] shrink-0" />
                    <span className="truncate">
                      C. Viewpoint: {hl.viewpoint.name_en} ({hl.viewpoint.distance_km} km)
                    </span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              )}

              {/* Option D */}
              <button
                type="button"
                disabled={isApplying}
                onClick={() => {
                  if (hl?.cafe) {
                    setActiveKind('cafe');
                    setPage(1);
                  } else {
                    handleTakeBreak();
                  }
                }}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-[#078ACB] bg-white hover:bg-sky-50/50 text-left flex items-center justify-between transition-all"
              >
                <span className="flex items-center gap-2 font-semibold text-[#14283F] truncate">
                  <Coffee className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">
                    D. Try a local café{hl?.cafe ? ` (${hl.cafe.name_en})` : ' break'}
                  </span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {/* Option E */}
              {hl?.shop && (
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => {
                    setActiveKind('shop');
                    setPage(1);
                  }}
                  className="p-2.5 rounded-xl border border-slate-200 hover:border-[#078ACB] bg-white hover:bg-sky-50/50 text-left flex items-center justify-between transition-all"
                >
                  <span className="flex items-center gap-2 font-semibold text-[#14283F] truncate">
                    <ShoppingBag className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="truncate">
                      E. Souvenir & craft shop ({hl.shop.name_en})
                    </span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              )}

              {/* Option F */}
              <button
                type="button"
                disabled={isApplying}
                onClick={handleRecalculateWholeDay}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-[#078ACB] bg-white hover:bg-sky-50/50 text-left flex items-center justify-between transition-all"
              >
                <span className="flex items-center gap-2 font-semibold text-[#14283F] truncate">
                  <RotateCcw className="w-3.5 h-3.5 text-[#078ACB] shrink-0" />
                  <span className="truncate">F. Recalculate my entire remaining day</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {/* Option G */}
              <button
                type="button"
                disabled={isApplying}
                onClick={handleTakeBreak}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-[#078ACB] bg-white hover:bg-sky-50/50 text-left flex items-center justify-between transition-all"
              >
                <span className="flex items-center gap-2 font-semibold text-[#14283F] truncate">
                  <PauseCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">G. Take a 20-min rest break here</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>

          {/* Category Filter Tabs for Real Nearby Places */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {NEARBY_FILTER_TABS.map((tab) => {
                const count =
                  tab.id === 'all'
                    ? nearbyData?.total_matching
                    : nearbyData?.category_counts?.[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveKind(tab.id);
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                      activeKind === tab.id
                        ? 'bg-[#078ACB] text-white border-[#078ACB]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                    {typeof count === 'number' ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>

            {/* Nearby Destination Cards */}
            {isLoading && page === 1 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Searching verified nearby places within your {remainingTripMinutes}-minute remaining window...
              </div>
            ) : accumulatedItems.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                No feasible places in this category fit within your remaining {remainingTripMinutes} minutes (including travel time and opening hours). Try "All Nearby" or continue your original plan.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {accumulatedItems.map((item) => (
                  <div
                    key={item.place_id}
                    className="rounded-2xl border border-[#E1EAF1] bg-white overflow-hidden shadow-2xs flex flex-col justify-between hover:border-[#078ACB] transition-all"
                  >
                    <div>
                      <div className="relative h-32 bg-slate-100 overflow-hidden">
                        <img
                          src={item.image_url}
                          alt={item.name_en}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              'https://images.unsplash.com/photo-1490806843957-31f4c9a91c65?auto=format&fit=crop&w=600&q=80';
                          }}
                        />
                        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                          {item.discovery_type === 'HIDDEN_GEM' && (
                            <span className="bg-emerald-600/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                              Hidden Gem
                            </span>
                          )}
                          <span className="bg-[#14283F]/80 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                            {item.distance_km} km away
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 space-y-1.5 text-xs">
                        <div>
                          <h4 className="font-bold text-[#14283F] text-sm leading-tight">
                            {item.name_en}
                          </h4>
                          <span className="text-[11px] text-slate-500">{item.name_ja}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          <span className="flex items-center gap-1 font-medium text-[#078ACB]">
                            <MapPin className="w-3 h-3" />
                            {item.transport_option}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            Suggested: {item.suggested_visit_minutes} min
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pt-0.5">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold border ${
                              item.open.status === 'open'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {item.open.status === 'open' ? 'Open' : item.open.status} •{' '}
                            {item.open.note}
                          </span>
                          <span className="font-semibold text-slate-600">{item.cost_label}</span>
                        </div>

                        <div className="text-[10px] text-slate-500">
                          Crowd: <strong>{item.crowd.level_label}</strong> ({item.crowd.source})
                        </div>

                        {item.facility_highlights.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {item.facility_highlights.slice(0, 2).map((fh, i) => (
                              <span
                                key={i}
                                className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded"
                              >
                                {fh}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-3 pt-0 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isApplying}
                        onClick={() => handleAddPlace(item)}
                        className="flex-1 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Add to my itinerary</span>
                      </button>
                      <button
                        type="button"
                        disabled={isApplying}
                        onClick={() => handleReplaceNext(item)}
                        className="py-2 px-2.5 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-[#078ACB] text-[11px] font-bold transition-colors"
                      >
                        Replace next
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Action 5: Show more nearby places */}
            {nearbyData?.has_more && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-4 py-2 rounded-xl border border-[#078ACB] text-[#078ACB] bg-sky-50/60 hover:bg-sky-100 text-xs font-bold transition-colors"
                >
                  {isLoading ? 'Loading more...' : 'Show more nearby places'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions: Skip suggestions / Continue original plan */}
        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={closePostCompletionModal}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-50 transition-colors"
          >
            Skip suggestions
          </button>

          <button
            type="button"
            disabled={isApplying}
            onClick={handleContinueOriginal}
            className="px-5 py-2.5 rounded-xl bg-[#078ACB] hover:bg-[#0672A7] text-white text-xs font-bold transition-colors shadow-sm flex items-center gap-1.5"
          >
            <span>Continue original plan</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
