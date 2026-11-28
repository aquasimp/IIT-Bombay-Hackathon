import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => {
  const RN = jest.requireActual('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => (
      <RN.View>{children}</RN.View>
    ),
    SafeAreaView: ({ children, style }: { children: React.ReactNode; style?: unknown }) => (
      <RN.View style={style}>{children}</RN.View>
    ),
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Heavy: 'heavy', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
}));

jest.mock('expo-sharing', () => ({
  useIncomingShare: () => ({ sharedPayloads: [], clearSharedPayloads: jest.fn() }),
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioRecorder: () => ({
    prepareToRecordAsync: jest.fn(async () => undefined),
    record: jest.fn(),
    stop: jest.fn(async () => undefined),
    uri: 'file:///memo.m4a',
  }),
  useAudioRecorderState: () => ({
    canRecord: true,
    isRecording: false,
    durationMillis: 0,
    fileSize: 0,
    mediaServicesDidReset: false,
    url: null,
  }),
  useAudioPlayer: () => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(async () => undefined),
  }),
  useAudioPlayerStatus: () => ({
    playing: false,
    didJustFinish: false,
    currentTime: 0,
    duration: 12,
  }),
}));

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class MockFile {
    uri = 'file:///cache/doc.pdf';
    static downloadFileAsync: jest.Mock = jest.fn(async () => ({ uri: 'file:///cache/doc.pdf' }));
  },
}));

import * as Clipboard from 'expo-clipboard';
import App from '../App';
import { CaseResultsView } from '../src/components/CaseResultsView';
import { QuickRead1930Card } from '../src/components/QuickRead1930Card';

describe('GoldenHour Android & iOS UI', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('renders 3 one-click synthetic scenarios and toggles English / Hindi', async () => {
    const screen = await render(<App />);

    await waitFor(() => {
      expect(screen.getByText('GoldenHour')).toBeTruthy();
    });

    expect(screen.getByText('1. Digital Arrest UPI Debit')).toBeTruthy();
    expect(screen.getByText('2. Fake KYC Mule-Linked Debit')).toBeTruthy();
    expect(screen.getByText('3. Legitimate Normal UPI Payment')).toBeTruthy();
    expect(screen.getByText('CALL 1930')).toBeTruthy();

    await fireEvent.press(screen.getByText('हिन्दी'));

    await waitFor(() => {
      expect(screen.getByText('1. डिजिटल अरेस्ट यूपीआई डेबिट')).toBeTruthy();
      expect(screen.getByText('1930 कॉल करें')).toBeTruthy();
    });

    await screen.unmount();
  });

  test('QuickRead1930Card copies UTR field and all fields to native clipboard', async () => {
    const screen = await render(
      <QuickRead1930Card
        title="1930 Quick-Read"
        hint="Copy fields"
        copyLabel="Copy"
        copiedLabel="Copied"
        copyAllLabel="Copy All"
        openPortalLabel="Open cybercrime.gov.in"
        call1930Label="CALL 1930"
        quickRead={{
          mobile: '+919876501234',
          bank_or_app: 'PhonePe',
          amount_inr: 48500,
          timestamp: '28 Nov 2026, 10:42 AM',
          utr_rrn: '433219847512',
          fraudster_vpa_or_account: 'rbi.verify.desk@okaxis',
          ifsc: 'UTIB0000421',
        }}
      />
    );

    expect(screen.getByText('433219847512')).toBeTruthy();
    await fireEvent.press(screen.getByText('Copy All'));
    await waitFor(() => {
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
        expect.stringContaining('433219847512')
      );
    });
    await screen.unmount();
  });

  test('CaseResultsView handles LOW verdict gating and HIGH syndicate ring display', async () => {
    const lowView = await render(
      <CaseResultsView
        lang="en"
        onError={jest.fn()}
        activeCase={{
          executionId: 'gh-low-1',
          status: 'COMPLETED',
          verdict: 'LOW',
          pdfs_optional: true,
          quick_read_1930: { utr_rrn: '433219901442', amount_inr: 185 },
          mule_graph: { status: 'done', matched: false, syndicate_ring: false, matches: [] },
          ses_alert: { sent: false, skipped_reason: 'verdict_low' },
          polly: { voice: 'Kajal', engine: 'neural', script: 'Calm confirmation script' },
        }}
      />
    );
    expect(lowView.getByText('LOW RISK')).toBeTruthy();
    expect(lowView.getByText(/OPTIONAL/)).toBeTruthy();
    expect(lowView.getByText(/SKIPPED \(verdict_low\)/)).toBeTruthy();
    await lowView.unmount();

    const highView = await render(
      <CaseResultsView
        lang="en"
        onError={jest.fn()}
        activeCase={{
          executionId: 'gh-high-1',
          status: 'COMPLETED',
          verdict: 'HIGH',
          pdfs_optional: false,
          quick_read_1930: { utr_rrn: '433219847512', amount_inr: 48500 },
          mule_graph: { status: 'done', matched: true, syndicate_ring: true, matches: [] },
          ses_alert: { sent: true, message_id: 'ses-1' },
        }}
      />
    );
    expect(highView.getByText('HIGH RISK · SYNDICATE RING')).toBeTruthy();
    expect(highView.getByText(/SENT \(ses-1\)/)).toBeTruthy();
    await highView.unmount();
  });
});
