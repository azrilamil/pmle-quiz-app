import {
  useState,
  useEffect,
  useRef,
  useCallback,
  lazy,
  Suspense,
  Component,
  type ReactNode,
} from 'react';
import type { Question } from './components/QuestionCard';
import QuizEngine from './components/QuizEngine';
import DashboardView from './components/DashboardView';
import BrowseView from './components/BrowseView';
import UtilityControls from './components/UtilityControls';
import KeyboardShortcutsModal from './components/KeyboardShortcutsModal';
import SyncModal, { type SyncStatus } from './components/SyncModal';
import AboutModal from './components/AboutModal';
import {
  AlertCircle,
  BarChart2,
  BookOpen,
  BrainCircuit,
  Cloud,
  CloudOff,
  HardDrive,
  Info,
  RefreshCw,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../convex/_generated/api';
import { loadQuestions } from './data/questionsLoader';
import { getStoredProgress, saveProgress } from './utils/spacedRepetition';
import type { ReviewData } from './utils/spacedRepetition';
import {
  isSyncDirty,
  markSyncDirty,
  mergeSyncPayloads,
  validateAndSanitizeSyncPayload,
  type SyncPayloadV2,
} from './utils/progressSync';
import {
  consumeMagicSyncHash,
  generateSyncKey,
  hashSyncKey,
  normalizeSyncKey,
} from './utils/syncCrypto';
import { applyServiceWorkerUpdate, SW_UPDATE_READY_EVENT } from './utils/pwaRegister';
import {
  getActiveSession,
  clearActiveSession,
  type PersistedActiveSession,
} from './utils/activeSession';
import {
  applyUiPreferences,
  getUiPreferences,
  saveUiPreferences,
  type UiPreferences,
} from './utils/preferences';
import {
  ACTIVE_MOCK_EXAM_KEY,
  MOCK_HISTORY_KEY,
  clearActiveMockExam,
  createMockExamSession,
  getActiveMockExam,
  getMockHistory,
  saveActiveMockExam,
  type MockHistoryEntry,
  type MockSelectionStrategy,
  type PersistedMockExam,
} from './utils/mockExam';

// Secondary tabs and MockExamEngine load on demand so the main bundle stays lean.
const WafView = lazy(() => import('./components/WafView'));
const ServicesView = lazy(() => import('./components/ServicesView'));
const FlashcardsView = lazy(() => import('./components/FlashcardsView'));
const MockExamEngine = lazy(() => import('./components/MockExamEngine'));

declare const __BUILD_VERSION__: string;

const SYNC_KEY_STORAGE = 'gcp_pmle_sync_key_v2';
const EXAM_DATE_STORAGE = 'gcp_pmle_exam_date';
const SYNC_DEBOUNCE_MS = 1500;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getStoredSyncKey(): string {
  try {
    return normalizeSyncKey(localStorage.getItem(SYNC_KEY_STORAGE) || '');
  } catch {
    return '';
  }
}

function getStoredExamDate(): string | null {
  try {
    const raw = localStorage.getItem(EXAM_DATE_STORAGE);
    return raw && ISO_DATE_RE.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

function persistExamDate(nextDate: string | null): void {
  try {
    if (nextDate && ISO_DATE_RE.test(nextDate)) {
      localStorage.setItem(EXAM_DATE_STORAGE, nextDate);
    } else {
      localStorage.removeItem(EXAM_DATE_STORAGE);
    }
  } catch {
    // Storage unavailable, ignore.
  }
}

function persistMockHistory(nextHistory: MockHistoryEntry[]): void {
  try {
    localStorage.setItem(MOCK_HISTORY_KEY, JSON.stringify(nextHistory));
  } catch {
    // Storage unavailable, ignore.
  }
}

interface SessionConfig {
  runKey: number;
  durationSeconds: number;
  maxNew: number;
  maxReview: number;
  sessionType: 'deep' | 'commute';
  customQuestionIds?: string[];
  overrideSections?: string[];
  resumeState?: PersistedActiveSession | null;
}

class SyncErrorBoundary extends Component<
  { onError: (msg: string) => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: Error) {
    console.error('Cloud sync query failed (falling back to local storage):', error);
    this.props.onError(error.message || 'Cloud sync unavailable');
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

function ConvexSyncSubscriber({
  keyHash,
  onData,
}: {
  keyHash: string;
  onData: (hash: string, data: string | null | undefined) => void;
}) {
  const remoteDataRaw = useQuery(
    api.pmleSync.getPublicProgress,
    keyHash ? { keyHash } : 'skip',
  );
  useEffect(() => {
    onData(keyHash, remoteDataRaw);
  }, [keyHash, remoteDataRaw, onData]);
  return null;
}

type AppTab = 'dashboard' | 'browse' | 'services' | 'waf' | 'flashcards';

function AppContent({
  questions,
  initialMagicToast,
  magicSyncKey,
}: {
  questions: Question[];
  initialMagicToast: string | null;
  magicSyncKey: string | null;
}) {
  const [prefs, setPrefs] = useState<UiPreferences>(() => getUiPreferences());
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);

  const [sessionConfig, setSessionConfig] = useState<SessionConfig | null>(null);
  const [savedSession, setSavedSession] = useState<PersistedActiveSession | null>(() =>
    getActiveSession(),
  );

  const [activeMockExam, setActiveMockExam] = useState<PersistedMockExam | null>(null);
  const [savedMockExam, setSavedMockExam] = useState<PersistedMockExam | null>(() =>
    getActiveMockExam(),
  );
  const [mockHistory, setMockHistory] = useState<MockHistoryEntry[]>(() => getMockHistory());

  const [progress, setProgress] = useState<Record<string, ReviewData>>(() => getStoredProgress());
  const [examDate, setExamDate] = useState<string | null>(() => getStoredExamDate());
  const [payloadUpdatedAt, setPayloadUpdatedAt] = useState<number>(() => Date.now());
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [selectedSections, setSelectedSections] = useState<string[]>(['1', '2', '3', '4', '5', '6']);

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const clearPreSelectedService = useCallback(() => {}, []);

  const [localSyncKey, setLocalSyncKey] = useState<string>(() => getStoredSyncKey());
  const [syncKeyCleared, setSyncKeyCleared] = useState(false);
  const syncKey = syncKeyCleared ? localSyncKey : localSyncKey || magicSyncKey || '';
  const [keyHashState, setKeyHashState] = useState<{ key: string; hash: string } | null>(null);
  const [dismissedMagicToast, setDismissedMagicToast] = useState(false);
  const magicSyncToast = dismissedMagicToast ? null : initialMagicToast;
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  );
  const [isSavingRemote, setIsSavingRemote] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [remoteLoadedFor, setRemoteLoadedFor] = useState<string | null>(null);
  const [syncRetryKey, setSyncRetryKey] = useState(0);

  const keyHash = syncKey && keyHashState?.key === syncKey ? keyHashState.hash : '';

  const saveRemoteProgress = useMutation(api.pmleSync.savePublicProgress);

  const progressRef = useRef(progress);
  const mockHistoryRef = useRef(mockHistory);
  const examDateRef = useRef(examDate);
  const syncKeyRef = useRef(syncKey);
  const keyHashRef = useRef(keyHash);
  const payloadUpdatedAtRef = useRef<number>(payloadUpdatedAt);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const applyingRemoteRef = useRef(false);

  useEffect(() => {
    progressRef.current = progress;
    mockHistoryRef.current = mockHistory;
    examDateRef.current = examDate;
    syncKeyRef.current = syncKey;
    keyHashRef.current = keyHash;
    payloadUpdatedAtRef.current = payloadUpdatedAt;
  }, [progress, mockHistory, examDate, syncKey, keyHash, payloadUpdatedAt]);

  // Derive SHA-256 keyHash whenever syncKey changes.
  useEffect(() => {
    if (!syncKey) return;
    let cancelled = false;
    hashSyncKey(syncKey)
      .then((hash) => {
        if (!cancelled) {
          setKeyHashState({ key: syncKey, hash });
        }
      })
      .catch((err) => {
        console.error('Failed to hash sync key:', err);
        if (!cancelled) {
          setSyncError('Invalid sync key');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [syncKey]);

  const buildCurrentPayload = useCallback((): SyncPayloadV2 => {
    return {
      version: 2,
      progress: progressRef.current,
      mockHistory: mockHistoryRef.current,
      examDate: examDateRef.current,
      updatedAt: payloadUpdatedAtRef.current,
    };
  }, []);

  const pushPayloadToRemote = useCallback(
    async (targetKeyHash: string, payload: SyncPayloadV2) => {
      setIsSavingRemote(true);
      try {
        await saveRemoteProgress({ keyHash: targetKeyHash, data: JSON.stringify(payload) });
        markSyncDirty(false);
        setSyncError(null);
      } catch (err) {
        markSyncDirty(true);
        setSyncError(err instanceof Error ? err.message : 'Cloud sync unavailable');
      } finally {
        setIsSavingRemote(false);
      }
    },
    [saveRemoteProgress],
  );

  const flushPendingSync = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const activeHash = keyHashRef.current;
    if (!activeHash || !isSyncDirty()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    await pushPayloadToRemote(activeHash, buildCurrentPayload());
  }, [buildCurrentPayload, pushPayloadToRemote]);

  const scheduleDebouncedSync = useCallback(() => {
    const now = Date.now();
    payloadUpdatedAtRef.current = now;
    setPayloadUpdatedAt(now);
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (!syncKeyRef.current) return;
    markSyncDirty(true);
    if (!keyHashRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void flushPendingSync();
    }, SYNC_DEBOUNCE_MS);
  }, [flushPendingSync]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    applyUiPreferences(prefs);
  }, [prefs]);

  const handleUpdatePrefs = useCallback((next: UiPreferences) => {
    setPrefs(next);
    saveUiPreferences(next);
  }, []);

  // Global '?' shortcut when outside active QuestionCard and modals
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (sessionConfig || activeMockExam || syncModalOpen || aboutModalOpen) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        return;
      }
      if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [sessionConfig, activeMockExam, syncModalOpen, aboutModalOpen]);

  const handleRemoteData = useCallback(
    (activeHash: string, remoteDataRaw: string | null | undefined) => {
      if (!activeHash) return;
      setRemoteLoadedFor(remoteDataRaw === undefined ? null : activeHash);
      if (remoteDataRaw === undefined) return;
      setSyncError(null);

      const localPayload = buildCurrentPayload();

      if (remoteDataRaw === null) {
        const hasLocalData =
          Object.keys(localPayload.progress).length > 0 ||
          localPayload.mockHistory.length > 0 ||
          localPayload.examDate !== null ||
          isSyncDirty();
        if (hasLocalData) {
          void pushPayloadToRemote(activeHash, localPayload);
        }
        return;
      }

      const remotePayload = validateAndSanitizeSyncPayload(remoteDataRaw);
      if (!remotePayload) {
        setSyncError('Remote sync payload could not be validated');
        return;
      }

      const merged = mergeSyncPayloads(localPayload, remotePayload);
      const localChanged =
        JSON.stringify(merged.progress) !== JSON.stringify(localPayload.progress) ||
        JSON.stringify(merged.mockHistory) !== JSON.stringify(localPayload.mockHistory) ||
        merged.examDate !== localPayload.examDate;

      if (localChanged) {
        applyingRemoteRef.current = true;
        progressRef.current = merged.progress;
        setProgress(merged.progress);
        saveProgress(merged.progress);

        mockHistoryRef.current = merged.mockHistory;
        setMockHistory(merged.mockHistory);
        persistMockHistory(merged.mockHistory);

        examDateRef.current = merged.examDate;
        setExamDate(merged.examDate);
        persistExamDate(merged.examDate);

        payloadUpdatedAtRef.current = merged.updatedAt;
        setPayloadUpdatedAt(merged.updatedAt);
        applyingRemoteRef.current = false;
      }

      const remoteNeedsPush =
        JSON.stringify(merged.progress) !== JSON.stringify(remotePayload.progress) ||
        JSON.stringify(merged.mockHistory) !== JSON.stringify(remotePayload.mockHistory) ||
        merged.examDate !== remotePayload.examDate;

      if (remoteNeedsPush) {
        void pushPayloadToRemote(activeHash, merged);
      } else {
        markSyncDirty(false);
      }
    },
    [buildCurrentPayload, pushPayloadToRemote],
  );

  const handleRetrySync = useCallback(() => {
    setSyncError(null);
    setRemoteLoadedFor(null);
    setSyncRetryKey((k) => k + 1);
  }, []);

  // Listen to progress updates from QuizEngine, FlashcardsView, BrowseView, DashboardView
  useEffect(() => {
    const handleProgressUpdate = (e: Event) => {
      if (applyingRemoteRef.current) return;
      const customEvent = e as CustomEvent<Record<string, ReviewData>>;
      if (customEvent.detail) {
        const nextProgress = customEvent.detail;
        progressRef.current = nextProgress;
        setProgress(nextProgress);
        scheduleDebouncedSync();
      }
    };

    window.addEventListener('gcp_pmle_progress_updated', handleProgressUpdate);
    return () => {
      window.removeEventListener('gcp_pmle_progress_updated', handleProgressUpdate);
    };
  }, [scheduleDebouncedSync]);

  // Flush pending sync on online & visibilitychange hidden
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void flushPendingSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingSync();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushPendingSync]);

  useEffect(() => {
    const handleSwUpdate = () => setUpdateAvailable(true);
    window.addEventListener(SW_UPDATE_READY_EVENT, handleSwUpdate);
    return () => window.removeEventListener(SW_UPDATE_READY_EVENT, handleSwUpdate);
  }, []);

  useEffect(() => {
    const checkVersion = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.version && data.version !== __BUILD_VERSION__) {
            setUpdateAvailable(true);
          }
        }
      } catch (e) {
        console.error('Failed to check app version:', e);
      }
    };

    checkVersion();
    const handleFocus = () => checkVersion();
    window.addEventListener('focus', handleFocus);
    const interval = setInterval(checkVersion, 3 * 60 * 1000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, []);

  const toggleSection = (id: string) => {
    setSelectedSections((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].sort(),
    );
  };

  const handleEnableSync = () => {
    const nextKey = generateSyncKey();
    try {
      localStorage.setItem(SYNC_KEY_STORAGE, nextKey);
    } catch {
      // Storage unavailable, keep in memory.
    }
    syncKeyRef.current = nextKey;
    setSyncKeyCleared(false);
    setSyncError(null);
    setRemoteLoadedFor(null);
    setLocalSyncKey(nextKey);
  };

  const handleLinkSyncKey = (normalizedKey: string) => {
    try {
      localStorage.setItem(SYNC_KEY_STORAGE, normalizedKey);
    } catch {
      // Storage unavailable, keep in memory.
    }
    syncKeyRef.current = normalizedKey;
    setSyncKeyCleared(false);
    setSyncError(null);
    setRemoteLoadedFor(null);
    setLocalSyncKey(normalizedKey);
  };

  const handleDisconnectSync = () => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    try {
      localStorage.removeItem(SYNC_KEY_STORAGE);
    } catch {
      // Ignore storage error.
    }
    markSyncDirty(false);
    syncKeyRef.current = '';
    keyHashRef.current = '';
    setSyncKeyCleared(true);
    setSyncError(null);
    setRemoteLoadedFor(null);
    setKeyHashState(null);
    setLocalSyncKey('');
  };

  const handleImportPayload = (merged: SyncPayloadV2) => {
    applyingRemoteRef.current = true;
    progressRef.current = merged.progress;
    setProgress(merged.progress);
    saveProgress(merged.progress);

    mockHistoryRef.current = merged.mockHistory;
    setMockHistory(merged.mockHistory);
    persistMockHistory(merged.mockHistory);

    examDateRef.current = merged.examDate;
    setExamDate(merged.examDate);
    persistExamDate(merged.examDate);
    applyingRemoteRef.current = false;

    scheduleDebouncedSync();
  };

  const handleResetAllProgress = () => {
    applyingRemoteRef.current = true;
    progressRef.current = {};
    setProgress({});
    saveProgress({});

    mockHistoryRef.current = [];
    setMockHistory([]);
    persistMockHistory([]);

    examDateRef.current = null;
    setExamDate(null);
    persistExamDate(null);

    clearActiveSession();
    setSavedSession(null);
    clearActiveMockExam();
    setSavedMockExam(null);
    try {
      localStorage.removeItem(ACTIVE_MOCK_EXAM_KEY);
    } catch {
      // Ignore storage error.
    }
    applyingRemoteRef.current = false;

    scheduleDebouncedSync();
  };

  const handleUpdateExamDate = (nextDate: string | null) => {
    examDateRef.current = nextDate;
    setExamDate(nextDate);
    persistExamDate(nextDate);
    scheduleDebouncedSync();
  };

  const startSession = (
    mins: number,
    maxNew: number,
    maxReview: number,
    sessionType: 'deep' | 'commute',
  ) => {
    if (selectedSections.length === 0) {
      alert('Please select at least one study section!');
      return;
    }
    setSessionConfig({
      runKey: Date.now(),
      durationSeconds: mins * 60,
      maxNew,
      maxReview,
      sessionType,
    });
  };

  const startCustomIdsSession = (questionIds: string[], durationSeconds = 0) => {
    if (questionIds.length === 0) return;
    setActiveMockExam(null);
    setSessionConfig({
      runKey: Date.now(),
      durationSeconds,
      maxNew: questionIds.length,
      maxReview: questionIds.length,
      sessionType: 'deep',
      customQuestionIds: questionIds,
    });
  };

  const startSectionDrill = (sectionId: string) => {
    setSessionConfig({
      runKey: Date.now(),
      durationSeconds: 0,
      maxNew: 15,
      maxReview: 15,
      sessionType: 'deep',
      overrideSections: [sectionId],
    });
  };

  const startMockExam = (questionCount: 50 | 60, strategy: MockSelectionStrategy) => {
    const created = createMockExamSession(questions, progress, {
      questionCount,
      strategy,
    });
    saveActiveMockExam(created);
    setSavedMockExam(created);
    setActiveMockExam(created);
  };

  const resetQuestionProgress = (id: string) => {
    if (window.confirm(`Reset study progress for question ${id}?`)) {
      const nextProgress = { ...progress };
      delete nextProgress[id];
      saveProgress(nextProgress);
      setProgress(nextProgress);
    }
  };

  const toggleQuestionBookmark = (id: string) => {
    const nextProgress = { ...progress };
    const existing = nextProgress[id]
      ? { ...nextProgress[id] }
      : {
          repetition: 0,
          interval: 1,
          easiness: 2.5,
          nextReviewDate: new Date().toISOString(),
        };
    if (existing.bookmarked) {
      delete existing.bookmarked;
    } else {
      existing.bookmarked = true;
    }
    nextProgress[id] = existing;
    saveProgress(nextProgress);
    setProgress(nextProgress);
  };

  const removeQuestionBookmark = (id: string) => {
    if (!progress[id]) return;
    const nextProgress = { ...progress };
    const updated = { ...nextProgress[id] };
    delete updated.bookmarked;
    nextProgress[id] = updated;
    saveProgress(nextProgress);
    setProgress(nextProgress);
  };

  if (activeMockExam) {
    return (
      <>
        <Suspense fallback={<p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>Loading mock exam...</p>}>
          <MockExamEngine
            questions={questions}
            initialExam={activeMockExam}
            onExit={() => {
              setActiveMockExam(null);
              setSavedMockExam(getActiveMockExam());
              setMockHistory(getMockHistory());
            }}
            onComplete={(entry) => {
              const nextHistory = [entry, ...mockHistoryRef.current.filter((item) => item.id !== entry.id)].slice(0, 50);
              mockHistoryRef.current = nextHistory;
              setMockHistory(nextHistory);
              setSavedMockExam(null);
              scheduleDebouncedSync();
            }}
            onDrillMissed={(missedIds) => startCustomIdsSession(missedIds, 0)}
            prefs={prefs}
            onUpdatePrefs={handleUpdatePrefs}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        </Suspense>
        <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      </>
    );
  }

  if (sessionConfig) {
    return (
      <>
        <QuizEngine
          key={sessionConfig.runKey}
          questions={questions}
          onExit={() => {
            setSessionConfig(null);
            setSavedSession(getActiveSession());
            setProgress(getStoredProgress());
          }}
          onRestartSession={() => {
            setSessionConfig((prev) =>
              prev
                ? {
                    ...prev,
                    runKey: Date.now(),
                    resumeState: null,
                  }
                : null,
            );
          }}
          durationSeconds={sessionConfig.durationSeconds}
          maxNew={sessionConfig.maxNew}
          maxReview={sessionConfig.maxReview}
          sessionType={sessionConfig.sessionType}
          selectedSections={sessionConfig.overrideSections ?? selectedSections}
          shuffleOptions={prefs.shuffleOptions}
          customQuestionIds={sessionConfig.customQuestionIds}
          resumeState={sessionConfig.resumeState}
          prefs={prefs}
          onUpdatePrefs={handleUpdatePrefs}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
        <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      </>
    );
  }

  const syncStatus: SyncStatus = !syncKey
    ? 'local'
    : !isOnline
      ? 'offline'
      : syncError
        ? 'error'
        : !keyHash || remoteLoadedFor !== keyHash || isSavingRemote
          ? 'syncing'
          : 'synced';

  const syncPillLabel =
    syncStatus === 'local'
      ? 'Local'
      : syncStatus === 'offline'
        ? 'Offline'
        : syncStatus === 'error'
          ? 'Sync Error'
          : syncStatus === 'syncing'
            ? 'Syncing'
            : 'Synced';

  const renderSyncIcon = () => {
    if (syncStatus === 'local') return <HardDrive size={14} />;
    if (syncStatus === 'offline') return <CloudOff size={14} />;
    if (syncStatus === 'error') return <AlertCircle size={14} />;
    if (syncStatus === 'syncing') return <RefreshCw size={14} className="animate-spin" />;
    return <Cloud size={14} />;
  };

  return (
    <div className="app-shell">
      {keyHash && (
        <SyncErrorBoundary key={`${keyHash}:${syncRetryKey}`} onError={(msg) => setSyncError(msg)}>
          <ConvexSyncSubscriber keyHash={keyHash} onData={handleRemoteData} />
        </SyncErrorBoundary>
      )}

      {/* Tablet & Desktop Top Navigation Bar (>= 768px) */}
      <nav className="desktop-top-nav" aria-label="Desktop Navigation">
        <div className="desktop-brand">
          <BrainCircuit size={19} color="var(--blue)" />
          <span>GCP PMLE Prep</span>
        </div>

        <div className="desktop-nav-tabs">
          <button
            type="button"
            className={`brutal-btn ${activeTab === 'dashboard' ? 'primary' : 'ghost'}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <BarChart2 size={15} />
            <span>Study</span>
          </button>
          <button
            type="button"
            className={`brutal-btn ${activeTab === 'browse' ? 'primary' : 'ghost'}`}
            onClick={() => setActiveTab('browse')}
          >
            <BookOpen size={15} />
            <span>Browse</span>
          </button>
          <button
            type="button"
            className={`brutal-btn ${activeTab === 'services' ? 'primary' : 'ghost'}`}
            onClick={() => setActiveTab('services')}
          >
            <Cloud size={15} />
            <span>Services</span>
          </button>
          <button
            type="button"
            className={`brutal-btn ${activeTab === 'flashcards' ? 'primary' : 'ghost'}`}
            onClick={() => setActiveTab('flashcards')}
          >
            <BrainCircuit size={15} />
            <span>Flashcards</span>
          </button>
          <button
            type="button"
            className={`brutal-btn ${activeTab === 'waf' ? 'primary' : 'ghost'}`}
            onClick={() => setActiveTab('waf')}
          >
            <Sliders size={15} />
            <span>Framework</span>
          </button>
        </div>

        <div className="desktop-nav-actions">
          <button
            type="button"
            className={`sync-pill-btn ${syncStatus}`}
            onClick={() => setSyncModalOpen(true)}
            aria-label={`Cloud sync status: ${syncPillLabel}`}
            title="Cloud Sync & Backup"
          >
            {renderSyncIcon()}
            <span>{syncPillLabel}</span>
          </button>

          <UtilityControls
            prefs={prefs}
            onUpdatePrefs={handleUpdatePrefs}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            compact
            hideFontScale
            hideShuffle
          />

          <button
            type="button"
            className="utility-btn"
            onClick={() => setAboutModalOpen(true)}
            aria-label="About and features"
            title="About & Features"
          >
            <Info size={15} />
          </button>
        </div>
      </nav>

      {/* Mobile Slim Sticky Top Bar (<= 767px) */}
      <header className="mobile-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
          <BrainCircuit size={19} color="var(--blue)" style={{ flexShrink: 0 }} />
          <span style={{ fontWeight: 700, fontSize: '0.86rem', whiteSpace: 'nowrap' }}>
            PMLE Prep
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
          <button
            type="button"
            className={`sync-pill-btn ${syncStatus}`}
            onClick={() => setSyncModalOpen(true)}
            aria-label={`Cloud sync status: ${syncPillLabel}`}
          >
            {renderSyncIcon()}
            <span>{syncPillLabel}</span>
          </button>
          <UtilityControls
            prefs={prefs}
            onUpdatePrefs={handleUpdatePrefs}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            compact
            hideFontScale
            hideShuffle
            hideShortcuts
          />
          <button
            type="button"
            className="utility-btn"
            onClick={() => setAboutModalOpen(true)}
            aria-label="About and features"
            title="About & Features"
          >
            <Info size={15} />
          </button>
        </div>
      </header>

      {/* Magic Sync Link Toast */}
      {magicSyncToast && (
        <div
          className="surface-card"
          role="status"
          style={{
            background: 'var(--green-bg)',
            borderColor: 'var(--green-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Cloud size={18} color="var(--green)" style={{ flexShrink: 0 }} />
            <span style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-color)' }}>
              {magicSyncToast}
            </span>
          </div>
          <button
            type="button"
            className="utility-btn"
            onClick={() => setDismissedMagicToast(true)}
            aria-label="Dismiss sync notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Update Available Banner */}
      {updateAvailable && (
        <div
          className="surface-card brutal-pulse"
          style={{
            background: 'var(--blue-bg)',
            borderColor: 'var(--blue)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            cursor: 'pointer',
          }}
          onClick={() => void applyServiceWorkerUpdate()}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Sparkles size={20} color="var(--blue)" style={{ flexShrink: 0 }} />
            <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              New update available! Tap to reload.
            </span>
          </div>
          <button
            type="button"
            className="brutal-btn primary"
            onClick={(e) => {
              e.stopPropagation();
              void applyServiceWorkerUpdate();
            }}
          >
            Reload
          </button>
        </div>
      )}

      {/* Main Views */}
      {activeTab === 'dashboard' && (
        <DashboardView
          questions={questions}
          progress={progress}
          selectedSections={selectedSections}
          onToggleSection={toggleSection}
          onSelectAllSections={() => setSelectedSections(['1', '2', '3', '4', '5', '6'])}
          onClearAllSections={() => setSelectedSections([])}
          savedSession={savedSession}
          onResumeSession={(saved) =>
            setSessionConfig({
              ...saved.config,
              runKey: Date.now(),
              durationSeconds:
                saved.config.durationSeconds > 0 && saved.remainingSeconds > 0
                  ? saved.remainingSeconds
                  : saved.config.durationSeconds,
              resumeState: saved,
            })
          }
          onDiscardSession={() => {
            clearActiveSession();
            setSavedSession(null);
          }}
          savedMockExam={savedMockExam}
          onResumeMockExam={() => {
            if (savedMockExam) setActiveMockExam(savedMockExam);
          }}
          onDiscardMockExam={() => {
            clearActiveMockExam();
            setSavedMockExam(null);
          }}
          onStartMockExam={startMockExam}
          mockHistory={mockHistory}
          onStartSession={startSession}
          onStartCustomIds={startCustomIdsSession}
          onDrillSection={startSectionDrill}
          examDate={examDate}
          onUpdateExamDate={handleUpdateExamDate}
          onRemoveBookmark={removeQuestionBookmark}
          onOpenAbout={() => setAboutModalOpen(true)}
        />
      )}

      {activeTab === 'browse' && (
        <BrowseView
          questions={questions}
          progress={progress}
          onToggleBookmark={toggleQuestionBookmark}
          onResetQuestion={resetQuestionProgress}
          onStartQuizMatches={(ids) => startCustomIdsSession(ids, 0)}
        />
      )}

      <Suspense fallback={<p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>Loading...</p>}>
        {activeTab === 'services' && (
          <ServicesView
            preSelectedServiceId={null}
            onClearPreSelected={clearPreSelectedService}
          />
        )}

        {activeTab === 'flashcards' && (
          <FlashcardsView
            progress={progress}
            onUpdateProgress={(newProgress) => {
              setProgress(newProgress);
              saveProgress(newProgress);
            }}
          />
        )}

        {activeTab === 'waf' && <WafView />}
      </Suspense>

      {/* Portfolio Footer (hidden during active quiz/mock sessions) */}
      <footer className="portfolio-footer">
        <div className="portfolio-footer-links">
          <span style={{ fontWeight: 600, color: 'var(--text-color)' }}>
            Built by Mohd Azril Amil • Google Cloud Certified PMLE (Dec 2026)
          </span>
          <button
            type="button"
            className="utility-btn"
            style={{ padding: '0.25rem 0.6rem', minHeight: '30px', fontSize: '0.78rem' }}
            onClick={() => setAboutModalOpen(true)}
          >
            About &amp; Features
          </button>
        </div>
        <div style={{ fontSize: '0.76rem' }}>
          Independent community study resource. Not affiliated with or endorsed by Google Cloud.
        </div>
      </footer>

      {/* Phone Bottom Thumb-Zone Navigation (<= 767px) */}
      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
          aria-current={activeTab === 'dashboard' ? 'page' : undefined}
        >
          <BarChart2 size={18} />
          <span>Study</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'browse' ? 'active' : ''}`}
          onClick={() => setActiveTab('browse')}
          aria-current={activeTab === 'browse' ? 'page' : undefined}
        >
          <BookOpen size={18} />
          <span>Browse</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'services' ? 'active' : ''}`}
          onClick={() => setActiveTab('services')}
          aria-current={activeTab === 'services' ? 'page' : undefined}
        >
          <Cloud size={18} />
          <span>Services</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'flashcards' ? 'active' : ''}`}
          onClick={() => setActiveTab('flashcards')}
          aria-current={activeTab === 'flashcards' ? 'page' : undefined}
        >
          <BrainCircuit size={18} />
          <span>Cards</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'waf' ? 'active' : ''}`}
          onClick={() => setActiveTab('waf')}
          aria-current={activeTab === 'waf' ? 'page' : undefined}
        >
          <Sliders size={18} />
          <span>Framework</span>
        </button>
      </nav>

      <SyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        syncKey={syncKey}
        syncStatus={syncStatus}
        syncError={syncError}
        currentPayload={{
          version: 2,
          progress,
          mockHistory,
          examDate,
          updatedAt: payloadUpdatedAt,
        }}
        onEnableSync={handleEnableSync}
        onLinkSyncKey={handleLinkSyncKey}
        onDisconnect={handleDisconnectSync}
        onRetrySync={handleRetrySync}
        onImportPayload={handleImportPayload}
        onResetAllProgress={handleResetAllProgress}
      />

      <AboutModal open={aboutModalOpen} onClose={() => setAboutModalOpen(false)} />

      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}

function App() {
  const [loaded, setLoaded] = useState<{ questions: Question[] | null; error: string | null }>({
    questions: null,
    error: null,
  });
  const [attempt, setAttempt] = useState(0);
  const [magicSyncState, setMagicSyncState] = useState<{ key: string | null; toast: string | null }>({
    key: null,
    toast: null,
  });

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const magicKey = consumeMagicSyncHash();
      if (magicKey) {
        try {
          localStorage.setItem(SYNC_KEY_STORAGE, magicKey);
        } catch {
          // Storage unavailable, keep in memory.
        }
        setMagicSyncState({
          key: magicKey,
          toast: 'Cloud Sync linked from magic link. Syncing your progress...',
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadQuestions()
      .then((questions) => {
        if (!cancelled) setLoaded({ questions, error: null });
      })
      .catch((err) => {
        console.error('Failed to load the question bank:', err);
        if (!cancelled) {
          setLoaded({
            questions: null,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (loaded.questions) {
    return (
      <AppContent
        questions={loaded.questions}
        magicSyncKey={magicSyncState.key}
        initialMagicToast={magicSyncState.toast}
      />
    );
  }

  return (
    <div className="app-shell" style={{ padding: '2rem', textAlign: 'center' }}>
      {loaded.error ? (
        <div className="surface-card" style={{ padding: '2rem' }}>
          <p style={{ marginBottom: '1rem' }}>Could not load the question bank. {loaded.error}</p>
          <button
            type="button"
            className="brutal-btn primary"
            onClick={() => {
              setLoaded({ questions: null, error: null });
              setAttempt((a) => a + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : (
        <p style={{ color: 'var(--text-muted)' }}>Loading question bank...</p>
      )}
    </div>
  );
}

export default App;
