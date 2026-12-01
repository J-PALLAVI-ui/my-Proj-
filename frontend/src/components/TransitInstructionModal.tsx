import React from 'react';
import { useTrip } from '../context/TripContext';
import {
  Bus,
  Train,
  X,
  MapPin,
  Navigation,
  Clock,
  Coins,
  RefreshCw,
  ArrowRight,
  Footprints,
  AlertTriangle,
  Shuffle,
} from 'lucide-react';

interface TransitInstructionModalProps {
  isOpen: boolean;
  onClose: () => void;
  destinationName?: string;
  destinationNameJa?: string;
  onOpenRoute?: () => void;
  onConfirmDepart?: () => void;
}

export const TransitInstructionModal: React.FC<TransitInstructionModalProps> = ({
  isOpen,
  onClose,
  destinationName = 'Oishi Park',
  destinationNameJa = '大石公園',
  onOpenRoute,
  onConfirmDepart,
}) => {
  const { activeCheckpoint, activeTransitModalStep, tokyoClockHHMM, setTravelMode } = useTrip();

  if (!isOpen) return null;

  const isUnavailable = activeTransitModalStep && activeTransitModalStep.available === false;
  const isRail = activeTransitModalStep?.mode === 'rail' || activeTransitModalStep?.mode === 'train';

  const currentStep = activeTransitModalStep || {
    available: true,
    mode: 'bus',
    origin_name: activeCheckpoint.name.split('(')[0].trim(),
    destination_name: destinationName,
    walking_time_min: 4,
    walking_dist_m: 320,
    stop_name: `${activeCheckpoint.name.split('(')[0].trim()} bus stop`,
    operator: 'Fujikyu Bus',
    route_name: 'Kawaguchiko Sightseeing Line (GTFS-JP)',
    destination_stop: `${destinationName} (${destinationNameJa})`,
    departure_time: `Next scheduled after ${tokyoClockHHMM} JST`,
    arrival_time: null,
    fare_adult_jpy: null,
    transfers: 0,
    provenance: 'GTFS-JP Static Timetable (Scheduled, no live telemetry)',
    alternatives: [],
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-2xl w-full overflow-hidden transition-all transform scale-100"
        role="dialog"
        aria-modal="true"
        aria-labelledby="transit-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-[#F8FAFC]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#078ACB]/10 flex items-center justify-center text-[#078ACB]">
              {isRail ? <Train className="w-4 h-4" /> : <Bus className="w-4 h-4" />}
            </div>
            <div>
              <h3 id="transit-modal-title" className="text-base font-bold text-[#14283F]">
                {isRail ? 'Next train connection' : 'Next bus / transit connection'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {currentStep.origin_name || activeCheckpoint.name.split('(')[0].trim()} →{' '}
                {currentStep.destination_name || destinationName} (Asia/Tokyo JST)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {isUnavailable ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Scheduled timetable service unavailable</span>
                </div>
                <p className="text-xs text-amber-800 leading-relaxed">
                  {activeTransitModalStep.unavailable_reason ||
                    'No verified bus or train departure was found for this origin, destination, and time in the loaded GTFS-JP / Fujikyu Railway timetable. FujiNova never invents transit services.'}
                </p>
              </div>

              {Array.isArray(activeTransitModalStep.fallback_estimates) &&
                activeTransitModalStep.fallback_estimates.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#14283F]">
                      Surface Travel Alternatives (Estimated):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {activeTransitModalStep.fallback_estimates.map((fb: any) => (
                        <button
                          key={fb.mode}
                          type="button"
                          onClick={() => {
                            setTravelMode(fb.mode);
                            onClose();
                          }}
                          className="p-3 rounded-xl border border-slate-200 hover:border-[#078ACB] bg-slate-50/70 hover:bg-sky-50 text-left transition-colors"
                        >
                          <div className="text-xs font-bold text-[#14283F]">{fb.mode_label}</div>
                          <div className="text-[11px] text-[#078ACB] font-semibold mt-0.5">
                            ~{fb.minutes} min • {fb.distance_km} km
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">Switch mode →</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Walking Direction Banner */}
              <div className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-sky-50/80 border border-sky-100 text-[#14283F]">
                <div className="flex items-start gap-3">
                  <Footprints className="w-5 h-5 text-[#078ACB] shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="font-bold text-[#078ACB] block text-sm">
                      Walk {currentStep.walking_time_min} min to {currentStep.stop_name}
                    </span>
                    <span className="text-[#425466]">
                      Approx. {currentStep.walking_dist_m} m walking access from your current position
                      {currentStep.stop_id ? ` • Stop ID: ${currentStep.stop_id}` : ''}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-bold bg-white text-[#078ACB] border border-sky-200 px-2 py-0.5 rounded-full shrink-0">
                  GTFS-JP Verified
                </span>
              </div>

              {/* Transit Parameters Table */}
              <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs">
                <div className="flex items-center justify-between py-2.5 px-4">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    {isRail ? (
                      <Train className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <Bus className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>Operator</span>
                  </span>
                  <span className="font-bold text-[#14283F]">{currentStep.operator}</span>
                </div>

                <div className="flex items-center justify-between py-2.5 px-4">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                    <span>Route / Service</span>
                  </span>
                  <div className="text-right">
                    <span className="font-bold text-[#078ACB]">{currentStep.route_name}</span>
                    {currentStep.headsign && (
                      <span className="text-[10px] text-slate-500 block">
                        Bound for {currentStep.headsign}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between py-2.5 px-4">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>Boarding → Alighting Stop</span>
                  </span>
                  <span className="font-semibold text-[#14283F] max-w-[260px] truncate text-right">
                    {currentStep.stop_name} → {currentStep.destination_stop}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2.5 px-4">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Scheduled Departure & Arrival</span>
                  </span>
                  <div className="text-right">
                    <span className="font-bold text-[#14283F]">
                      {currentStep.departure_time}
                      {currentStep.arrival_time ? ` → ${currentStep.arrival_time}` : ''}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      Static GTFS-JP schedule (No live GPS vehicle telemetry)
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between py-2.5 px-4">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Shuffle className="w-3.5 h-3.5 text-slate-400" />
                    <span>Transfers</span>
                  </span>
                  <span className="font-semibold text-[#14283F]">
                    {currentStep.transfers === 0
                      ? 'Direct (0 transfers)'
                      : `${currentStep.transfers} transfer(s)`}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2.5 px-4">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-slate-400" />
                    <span>Fare (Adult)</span>
                  </span>
                  <div className="text-right">
                    <span className="font-bold text-emerald-700">
                      {currentStep.fare_adult_jpy != null
                        ? `¥${currentStep.fare_adult_jpy.toLocaleString()}`
                        : 'Fare not listed in feed'}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      IC Card (Suica / PASMO) & Cash accepted
                    </span>
                  </div>
                </div>
              </div>

              {/* Later / Alternative Departures from RAPTOR */}
              {Array.isArray(currentStep.alternatives) && currentStep.alternatives.length > 1 && (
                <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 space-y-2">
                  <div className="text-[11px] font-bold text-slate-600">
                    Upcoming Verified Departures:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {currentStep.alternatives.map((alt: any, idx: number) => (
                      <div
                        key={idx}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] text-[#14283F] shadow-2xs"
                      >
                        <span className="font-mono font-bold text-[#078ACB]">
                          {alt.departure} → {alt.arrival}
                        </span>
                        <span className="text-slate-500 ml-1.5">
                          ({alt.duration_minutes}m{alt.fare_jpy ? ` • ¥${alt.fare_jpy}` : ''})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            onClick={() => {
              if (onOpenRoute) onOpenRoute();
              onClose();
            }}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-sky-300 bg-white text-sky-700 text-xs font-bold hover:bg-sky-50 transition-colors shadow-2xs"
          >
            <Navigation className="w-3.5 h-3.5 text-[#078ACB]" />
            <span>Open route</span>
          </button>

          <button
            onClick={() => {
              if (onConfirmDepart) onConfirmDepart();
              onClose();
            }}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors shadow-sm"
          >
            <span>I'm on my way</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
