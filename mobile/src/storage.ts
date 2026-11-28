import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Language, SavedCaseSummary } from './types';

const KEYS = {
  LANGUAGE: 'goldenhour.lang.v1',
  API_URL_OVERRIDE: 'goldenhour.api_url.v1',
  TIMER_START_MS: 'goldenhour.timer_start.v1',
  CHECKLIST_STATE: 'goldenhour.checklist.v1',
  CASE_HISTORY: 'goldenhour.history.v1',
} as const;

const MAX_HISTORY_ITEMS = 10;

export async function loadLanguage(): Promise<Language> {
  try {
    const val = await AsyncStorage.getItem(KEYS.LANGUAGE);
    return val === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

export async function saveLanguage(lang: Language): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.LANGUAGE, lang);
  } catch {
    // Best-effort preference persistence
  }
}

export async function loadApiUrlOverride(): Promise<string> {
  try {
    const val = await AsyncStorage.getItem(KEYS.API_URL_OVERRIDE);
    return (val || '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export async function saveApiUrlOverride(url: string): Promise<void> {
  try {
    const cleaned = url.trim().replace(/\/+$/, '');
    if (!cleaned) {
      await AsyncStorage.removeItem(KEYS.API_URL_OVERRIDE);
    } else {
      await AsyncStorage.setItem(KEYS.API_URL_OVERRIDE, cleaned);
    }
  } catch {
    // Ignore storage write error
  }
}

export async function loadTimerStartMs(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.TIMER_START_MS);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveTimerStartMs(ts: number): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.TIMER_START_MS, String(ts));
  } catch {
    // Ignore
  }
}

export async function loadChecklistState(): Promise<Record<number, boolean>> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.CHECKLIST_STATE);
    if (!raw) return {};
    return JSON.parse(raw) as Record<number, boolean>;
  } catch {
    return {};
  }
}

export async function saveChecklistState(state: Record<number, boolean>): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.CHECKLIST_STATE, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export async function loadCaseHistory(): Promise<SavedCaseSummary[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.CASE_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedCaseSummary[]) : [];
  } catch {
    return [];
  }
}

export async function saveCaseToHistory(entry: SavedCaseSummary): Promise<SavedCaseSummary[]> {
  const existing = await loadCaseHistory();
  const filtered = existing.filter((item) => item.executionId !== entry.executionId);
  const next = [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  try {
    await AsyncStorage.setItem(KEYS.CASE_HISTORY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export async function clearCaseHistory(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEYS.CASE_HISTORY);
  } catch {
    // Ignore
  }
}
