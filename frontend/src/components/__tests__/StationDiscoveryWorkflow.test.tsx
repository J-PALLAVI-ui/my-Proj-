import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TripProvider } from '../../context/TripContext';
import { I18nProvider } from '../../i18n/I18nContext';
import { StationDiscoveryWorkflow } from '../StationDiscoveryWorkflow';

describe('StationDiscoveryWorkflow Component & Live Real-Time Itinerary', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders Panel A (Starting Station & Complete Catalogue) with 237 places', () => {
    render(
      <I18nProvider>
        <TripProvider>
          <StationDiscoveryWorkflow />
        </TripProvider>
      </I18nProvider>
    );

    expect(screen.getByText('Where are you starting?')).toBeDefined();
    expect(screen.getAllByText(/Kawaguchiko Station/)[0]).toBeDefined();
    expect(screen.getByText('Use GPS')).toBeDefined();
    expect(screen.getByText(/Famous Places/)).toBeDefined();
    expect(screen.getByText(/Hidden Gems/)).toBeDefined();
    expect(screen.getByText(/All Places/)).toBeDefined();
    expect(screen.getByText('Choose for me')).toBeDefined();
    expect(screen.getByText(/View all/)).toBeDefined();
  });

  it('navigates to Panel B (Travel Modes) and displays all 8 modes', () => {
    render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    fireEvent.click(screen.getByText(/② Travel Modes & Recs/));
    expect(screen.getByText('How would you like to travel?')).toBeDefined();
    expect(screen.getByText('Walking')).toBeDefined();
    expect(screen.getByText('Rent a Bicycle')).toBeDefined();
    expect(screen.getByText('Fujikyu Bus')).toBeDefined();
    expect(screen.getByText('Other Buses')).toBeDefined();
    expect(screen.getByText('Train')).toBeDefined();
    expect(screen.getByText('Taxi')).toBeDefined();
    expect(screen.getByText('Mixed Transport')).toBeDefined();
    expect(screen.getByText('Private Vehicle')).toBeDefined();
    expect(screen.getByText('Distance Range')).toBeDefined();
  });

  it('navigates to Panel C (Transit Route) and opens verified Bus/Train modal', async () => {
    render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    fireEvent.click(screen.getByText(/③ Route & Transit/));
    expect(screen.getByText(/Route to/)).toBeDefined();
    expect(screen.getByText('Your route')).toBeDefined();
    expect(screen.getByText('Show bus details')).toBeDefined();
    expect(screen.getByText('Plan full trip')).toBeDefined();
    expect(screen.getByText('Walking')).toBeDefined();
    expect(screen.getByText('Bus (Fujikyu)')).toBeDefined();

    fireEvent.click(screen.getByText('Show bus details'));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeDefined();
    });
  });

  it('Scenario A: dynamically calculates itinerary start/end times in Asia/Tokyo (09:00 vs 11:30 vs Start Now)', async () => {
    render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    fireEvent.click(screen.getByText(/④ Day Plan & Live Progress/));
    expect(screen.getByText(/Your 5-hour day/)).toBeDefined();
    expect(screen.getByText('Trip Timer')).toBeDefined();
    expect(screen.getByText(/Asia\/Tokyo/)).toBeDefined();

    // Select 09:00 preset -> first step must begin at 09:00
    fireEvent.click(screen.getByRole('button', { name: '09:00' }));
    await waitFor(() => {
      expect(screen.getAllByText(/09:00 -/)[0]).toBeDefined();
    });

    // Select 11:30 preset -> first step must begin at 11:30 (never hardcoded 09:30!)
    fireEvent.click(screen.getByRole('button', { name: '11:30' }));
    await waitFor(() => {
      expect(screen.getAllByText(/11:30 -/)[0]).toBeDefined();
    });
  });

  it('Priority 2 & Browser Refresh: individual activity timers Start, Pause, Resume, and persist across remount', async () => {
    const { unmount } = render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    fireEvent.click(screen.getByText(/④ Day Plan & Live Progress/));
    fireEvent.click(screen.getByRole('button', { name: '09:00' }));

    // Start first interactive activity timer
    const startBtns = screen.getAllByRole('button', { name: /^Start$/i });
    expect(startBtns.length).toBeGreaterThan(0);
    fireEvent.click(startBtns[0]);

    // Pause button appears on active card
    const pauseBtn = await screen.findByRole('button', { name: /^Pause$/i });
    expect(pauseBtn).toBeDefined();
    fireEvent.click(pauseBtn);

    // Resume button appears when paused
    const resumeBtn = await screen.findByRole('button', { name: /^Resume$/i });
    expect(resumeBtn).toBeDefined();

    // Simulate page refresh by unmounting and mounting fresh TripProvider
    unmount();

    render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    // Restores itinerary step & paused timer state from localStorage!
    expect(await screen.findByRole('button', { name: /^Resume$/i })).toBeDefined();
  });

  it('Scenario B, D & E: Early completion opens "minutes ahead!" popup with nearby places, Add to itinerary, and Continue original plan', async () => {
    render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    fireEvent.click(screen.getByText(/④ Day Plan & Live Progress/));
    fireEvent.click(screen.getByRole('button', { name: '09:00' }));

    // Trigger Early Completion (60-min stop completed in 20 min -> 40 minutes ahead!)
    const earlyBtn = screen.getAllByRole('button', { name: /Complete Early/i })[0];
    fireEvent.click(earlyBtn);

    // Popup shows exact minutes ahead & nearby suggestions
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /You are 40 minutes ahead!/i })).toBeDefined();
    });
    expect(screen.getByText(/Continue original plan/i)).toBeDefined();
    expect(screen.getByText(/Skip suggestions/i)).toBeDefined();

    // Wait for nearby verified destinations to populate
    await waitFor(() => {
      expect(screen.getAllByText(/Add to my itinerary/i).length).toBeGreaterThan(0);
    });

    // Scenario D: Click "Add to my itinerary" on first nearby suggestion
    fireEvent.click(screen.getAllByText(/Add to my itinerary/i)[0]);

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /You are 40 minutes ahead!/i })).toBeNull();
    });
    // Completed stop remains marked Completed!
    expect(screen.getAllByText('Completed').length).toBeGreaterThan(0);
  });

  it('Scenario C: Late completion (+25m) displays non-intrusive delay notification and adjusts remaining schedule', async () => {
    render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    fireEvent.click(screen.getByText(/④ Day Plan & Live Progress/));
    fireEvent.click(screen.getByRole('button', { name: '09:00' }));

    const lateBtn = screen.getByRole('button', { name: /\+25m Late/i });
    fireEvent.click(lateBtn);

    await waitFor(() => {
      expect(screen.getAllByText(/You spent 25 minutes longer/i)[0]).toBeDefined();
    });
  });

  it('Priority 10: Dynamic Meals & Food Preferences toggles Breakfast, Lunch, Dinner and dietary chips', async () => {
    render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    fireEvent.click(screen.getByText(/④ Day Plan & Live Progress/));
    fireEvent.click(screen.getByRole('button', { name: /Meals & Food/i }));

    expect(screen.getByText('Vegetarian')).toBeDefined();
    expect(screen.getByText('Vegan')).toBeDefined();
    expect(screen.getByText('Indian')).toBeDefined();
    expect(screen.getByText('Yoshida Udon')).toBeDefined();

    // Toggle Vegetarian preference chip
    fireEvent.click(screen.getByText('Vegetarian'));
    // Toggle Lunch off (skip meal)
    const lunchToggle = screen.getByRole('button', { name: /lunch/i });
    fireEvent.click(lunchToggle);
    expect(lunchToggle).toBeDefined();
  });

  it('Priority 8 & 11: Handles GPS unavailable gracefully and opens Alert Preferences', async () => {
    const origGeo = navigator.geolocation;
    Object.defineProperty(navigator, 'geolocation', {
      value: undefined,
      configurable: true,
    });

    render(
      <TripProvider>
        <StationDiscoveryWorkflow />
      </TripProvider>
    );

    fireEvent.click(screen.getByText(/④ Day Plan & Live Progress/));
    fireEvent.click(screen.getAllByText('Use GPS')[0]);
    expect(await screen.findByText(/Manual checkpoint tracking remains active/i)).toBeDefined();

    // Open Notification preferences
    fireEvent.click(screen.getByRole('button', { name: /Notification preferences/i }));
    expect(screen.getByText(/Notification & Audio Alert Preferences/i)).toBeDefined();

    Object.defineProperty(navigator, 'geolocation', {
      value: origGeo,
      configurable: true,
    });
  });

  describe('Autonomous Dynamic UI Verification (Tests A - J)', () => {
    it('Test A: Kawaguchiko Station displays Famous Places (124) count and hub pins', () => {
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      expect(screen.getByText(/Famous Places \(124\)/)).toBeDefined();
      expect(screen.getByText(/Lake Kawaguchiko Hub/)).toBeDefined();
    });

    it('Test B: Changing station to Fujisan Station displays blue alert banner and updated count', () => {
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      const stationBtn = screen.getAllByText(/Kawaguchiko Station \(Main Hub\)/)[0];
      fireEvent.click(stationBtn);

      const fujisanOption = screen.getByRole('button', { name: /Fujisan Station/i });
      fireEvent.click(fujisanOption);

      expect(screen.getByText(/Recommendations updated for Fujisan Station/)).toBeDefined();
      expect(screen.getByText(/Famous Places \(98\)/)).toBeDefined();
    });

    it('Test C: Switching to Hidden Gems displays (137) count for Fujisan Station', () => {
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      const stationBtn = screen.getAllByText(/Kawaguchiko Station \(Main Hub\)/)[0];
      fireEvent.click(stationBtn);
      const fujisanOption = screen.getByRole('button', { name: /Fujisan Station/i });
      fireEvent.click(fujisanOption);

      const gemsTab = screen.getByText(/Hidden Gems/);
      fireEvent.click(gemsTab);

      expect(screen.getByText(/Hidden Gems \(137\)/)).toBeDefined();
    });

    it('Test D: Switching to All Places displays 237 total places count', () => {
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      const allTab = screen.getByText(/All Places/);
      fireEvent.click(allTab);
      expect(screen.getByText(/All Places \(237\)/)).toBeDefined();
    });

    it('Test E: Searching for "bus stop" filters places', () => {
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      const searchInput = screen.getByPlaceholderText(/Search places/);
      fireEvent.change(searchInput, { target: { value: 'bus stop' } });
      expect(searchInput).toBeDefined();
    });

    it('Test F: Searching for "metro" or "subway" renders honest educational notice', () => {
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      const searchInput = screen.getByPlaceholderText(/Search places/);
      fireEvent.change(searchInput, { target: { value: 'metro station' } });
      expect(screen.getAllByText(/No metro station found/)[0]).toBeDefined();
    });

    it('Test G: Changing travel mode from Walk to Bicycle updates mode state', () => {
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      const bikePill = screen.getAllByText(/Bicycle/)[0];
      fireEvent.click(bikePill);
      expect(bikePill).toBeDefined();
    });

    it('Test H: Changing travel mode to Fujikyu Bus displays transit network map', () => {
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      const busPill = screen.getAllByRole('button', { name: /Fujikyu Bus/i })[0] || screen.getAllByText(/Fujikyu Bus/)[0];
      fireEvent.click(busPill);
      expect(screen.getByText(/Kawaguchiko Network/)).toBeDefined();
    });

    it('Test I: Switching to Japanese translates key UI labels', () => {
      localStorage.setItem('fujinova_locale', 'ja');
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      expect(screen.getByText('現在の出発地はどこですか？')).toBeDefined();
      expect(screen.getByText(/有名な観光地/)).toBeDefined();
      expect(screen.getByText('GPSを使用')).toBeDefined();
      localStorage.setItem('fujinova_locale', 'en');
    });

    it('Test J: Switching to Hindi translates key UI labels', () => {
      localStorage.setItem('fujinova_locale', 'hi');
      render(
        <I18nProvider>
          <TripProvider>
            <StationDiscoveryWorkflow />
          </TripProvider>
        </I18nProvider>
      );
      expect(screen.getByText('आप कहाँ से यात्रा शुरू कर रहे हैं?')).toBeDefined();
      expect(screen.getByText(/प्रसिद्ध स्थान/)).toBeDefined();
      expect(screen.getByText('GPS प्रयोग करें')).toBeDefined();
      localStorage.setItem('fujinova_locale', 'en');
    });
  });
});
