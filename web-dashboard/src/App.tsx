import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  SubjectMeta, 
  PYQQuestion, 
  StudyTask, 
  VideoResource, 
  PdfResource, 
  SyllabusTopic, 
  TopicMastery, 
  Flashcard, 
  PomodoroSession,
  ExamSession
} from './types';
import { storageService } from './utils/storageService';
import { ThemeProvider } from './contexts/ThemeContext';
import { Navbar, MainNavView } from './components/Navbar';
import { TodayScreen } from './components/TodayScreen';
import { SyllabusTrackerView } from './components/SyllabusTrackerView';
import { FocusTimerView } from './components/FocusTimerView';
import { FlashcardsView } from './components/FlashcardsView';
import { YouTubeVaultView } from './components/YouTubeVaultView';
import { CommandCenterOverview } from './components/CommandCenterOverview';
import { SubjectWorkspace } from './components/SubjectWorkspace';
import { AddSubjectModal } from './components/AddSubjectModal';
import { EditSubjectModal } from './components/EditSubjectModal';
import { BackupModal } from './components/BackupModal';
import { MobileBottomNav, ExtendedNavView } from './components/MobileBottomNav';
import { Toast, ToastMessage } from './components/Toast';
import { SearchIndexItem } from './utils/searchService';
import { CommandSubHeader } from './components/CommandSubHeader';
import { InstallAppModal } from './components/InstallAppModal';
import { OpenBookBinder } from './components/OpenBookBinder';
import { getBookClothColor } from './utils/bookColors';
import { syncExamPdfMetadata } from './utils/pdfStorageService';
import { soundEngine } from './utils/soundEngine';
import confetti from 'canvas-confetti';
import { Sparkles } from 'lucide-react';

// ==========================================
// URL HASH ROUTER HELPERS (Single Source of Truth)
// Supports: #/subject/:subjectId, #/subject/:subjectId/unit/:unitId, #/subject/:subjectId/workspace, #/:view
// ==========================================
function parseHash(hash: string): { view?: MainNavView; subjectId?: string; unitId?: string } {
  if (!hash) return {};
  const hashWithoutQuery = hash.split('?')[0];
  const clean = hashWithoutQuery.replace(/^#\/?/, '').trim();
  if (!clean || clean === 'today') {
    return { view: 'today' };
  }
  const parts = clean.split('/').filter(Boolean);

  // Format: subject/:subjectId/unit/:unitId
  // Format: subject/:subjectId/workspace
  // Format: subject/:subjectId
  if (parts[0] === 'subject' && parts[1]) {
    const subjectId = decodeURIComponent(parts[1]);
    let unitId = 'all';
    let view: MainNavView = 'syllabus';
    if (parts[2] === 'unit' && parts[3]) {
      unitId = decodeURIComponent(parts[3]);
    } else if (parts[2] === 'workspace') {
      view = 'workspace';
    }
    return { view, subjectId, unitId };
  }

  const validViews: MainNavView[] = ['today', 'syllabus', 'workspace', 'timer', 'flashcards', 'vault', 'overview'];
  const viewCandidate = parts[0] as MainNavView;
  if (validViews.includes(viewCandidate)) {
    return { view: viewCandidate };
  }

  return {};
}

function buildHash(view: MainNavView, subjectId?: string, unitId?: string): string {
  if (view === 'today') {
    return '#/today';
  }
  if ((view === 'syllabus' || view === 'workspace') && subjectId) {
    if (view === 'workspace') {
      return `#/subject/${encodeURIComponent(subjectId)}/workspace`;
    }
    if (unitId && unitId !== 'all') {
      return `#/subject/${encodeURIComponent(subjectId)}/unit/${encodeURIComponent(unitId)}`;
    }
    return `#/subject/${encodeURIComponent(subjectId)}`;
  }
  return `#/${view}`;
}

function DashboardContent() {
  const tabIdRef = useRef<string>(Math.random().toString(36).substring(2, 9));

  // 1. Multiple Exams State (Requirement 3)
  const [examSessions, setExamSessions] = useState<ExamSession[]>(() => storageService.getExamSessions());
  const [activeExamId, setActiveExamId] = useState<string>(() => storageService.getActiveExam());

  // 2. Core Study Data Scoped to Active Exam (Zero Data Loss on 'mid-sem')
  const [subjects, setSubjects] = useState<SubjectMeta[]>(() => storageService.getSubjects(activeExamId));
  const [questions, setQuestions] = useState<PYQQuestion[]>(() => storageService.getQuestions(activeExamId));
  const [tasks, setTasks] = useState<StudyTask[]>(() => storageService.getTasks(activeExamId));
  const [videos, setVideos] = useState<VideoResource[]>(() => storageService.getVideos(activeExamId));
  const [pdfs, setPdfs] = useState<PdfResource[]>(() => storageService.getPdfs(activeExamId));
  const [topics, setTopics] = useState<SyllabusTopic[]>(() => {
    storageService.normalizeAndDeduplicateData(activeExamId);
    return storageService.getTopics(undefined, activeExamId);
  });
  const [flashcards, setFlashcards] = useState<Flashcard[]>(() => storageService.getFlashcards(undefined, activeExamId));
  const [pomodoroLogs, setPomodoroLogs] = useState<PomodoroSession[]>(() => storageService.getPomodoroLogs(activeExamId));

  // Initial navigation state parsed from URL Hash -> localStorage -> fallback
  const initialHash = parseHash(typeof window !== 'undefined' ? window.location.hash : '');

  // Active navigation view: default to 'today' (Dashboard screen) or URL hash
  const [currentView, setCurrentView] = useState<MainNavView>(() => {
    if (initialHash.view) return initialHash.view;
    const saved = localStorage.getItem('exam_hub_v3_current_view') as MainNavView;
    const validViews: MainNavView[] = ['today', 'syllabus', 'workspace', 'timer', 'flashcards', 'vault', 'overview'];
    return (saved && validViews.includes(saved)) ? saved : 'today';
  });

  // Currently focused subject & unit: strictly preserves selected subject across refreshes/reloads
  const [activeSubjectId, setActiveSubjectId] = useState<string>(() => {
    const candidate = initialHash.subjectId || localStorage.getItem('exam_hub_v3_active_subject');
    const initialSubs = storageService.getSubjects(activeExamId);
    if (candidate && initialSubs.some(s => s.id === candidate)) {
      return candidate;
    }
    return initialSubs[0]?.id || '';
  });
  const [activeUnitId, setActiveUnitId] = useState<string>(() => {
    return initialHash.unitId || localStorage.getItem('exam_hub_v3_active_unit') || 'all';
  });
  const [activePdfIdForReader, setActivePdfIdForReader] = useState<string | undefined>(undefined);
  const [highlightedTopicId, setHighlightedTopicId] = useState<string | undefined>(undefined);

  // Redirect removed or legacy views cleanly to active screens (zero data loss)
  useEffect(() => {
    if (currentView === ('pyqs' as any)) {
      setCurrentView('syllabus');
    } else if (currentView === ('pdf' as any)) {
      setCurrentView('today');
    }
  }, [currentView]);

  // Modal states
  const [isAddSubjectOpen, setIsAddSubjectOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectMeta | null>(null);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [dataRevision, setDataRevision] = useState<number>(0);
  const [bookReveal, setBookReveal] = useState<{
    key: number;
    name: string;
    code?: string;
    hex: string;
    spineHex: string;
    foilColor: string;
    phase: 'ready' | 'open';
  } | null>(null);
  const revealTimeoutRef = useRef<number | null>(null);
  const revealRafRef = useRef<number | null>(null);

  const finishBookReveal = useCallback((expectedKey?: number) => {
    if (revealTimeoutRef.current) {
      window.clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = null;
    }
    if (revealRafRef.current) {
      window.cancelAnimationFrame(revealRafRef.current);
      revealRafRef.current = null;
    }
    setBookReveal(prev => {
      if (!prev) return null;
      if (expectedKey !== undefined && prev.key !== expectedKey) return prev;
      return null;
    });
  }, []);

  const triggerBookReveal = useCallback((subjectId: string) => {
    const targetSub = subjects.find(s => s.id === subjectId);
    if (!targetSub) return;

    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const cloth = getBookClothColor(targetSub.accentColor);
    const key = Date.now();
    if (revealTimeoutRef.current) {
      window.clearTimeout(revealTimeoutRef.current);
      revealTimeoutRef.current = null;
    }
    if (revealRafRef.current) {
      window.cancelAnimationFrame(revealRafRef.current);
      revealRafRef.current = null;
    }

    // Frame 0: Mount reveal & OpenBookBinder behind closed cover panels
    setBookReveal({
      key,
      name: targetSub.name,
      code: targetSub.code,
      hex: cloth.hex,
      spineHex: cloth.spineHex,
      foilColor: cloth.foilColor,
      phase: 'ready'
    });

    // Double RAF ensures OpenBookBinder layout & paint complete BEFORE GPU slide begins (zero dropped frames)
    revealRafRef.current = window.requestAnimationFrame(() => {
      revealRafRef.current = window.requestAnimationFrame(() => {
        revealRafRef.current = null;
        setBookReveal(prev => (prev && prev.key === key ? { ...prev, phase: 'open' } : prev));
      });
    });

    // Fallback cleanup in case transitionend doesn't fire (e.g., background tab)
    revealTimeoutRef.current = window.setTimeout(() => {
      finishBookReveal(key);
    }, 550);
  }, [subjects, finishBookReveal]);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showSyncSuccessBanner, setShowSyncSuccessBanner] = useState(false);

  // Toast feedback
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // PWA Native Install Prompt Capture
  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const showToast = useCallback((text: string, type: 'success' | 'info' | 'error' = 'info') => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    setToasts(prev => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  useEffect(() => {
    const handleUpdate = () => {
      showToast('Update available! Reload to apply latest changes. 🔄', 'info');
    };
    window.addEventListener('pyq-app-update-available', handleUpdate);
    return () => window.removeEventListener('pyq-app-update-available', handleUpdate);
  }, [showToast]);

  // Global Keyboard Shortcuts: 'N' opens note/chapter dossier
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        if (currentView !== 'syllabus' && activeSubjectId) {
          setCurrentView('syllabus');
          showToast('Opened Chapter Dossier & Notes (Shortcut: N) 📝', 'info');
        } else {
          showToast('Chapter Dossier & Notes active (Shortcut: N) 📝', 'info');
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [currentView, activeSubjectId, showToast]);

  // Strict Exam-Scoped PDF Metadata & IndexedDB Binary Check (Never leaks/injects unrelated PDFs)
  useEffect(() => {
    let isMounted = true;
    syncExamPdfMetadata(activeExamId, subjects).then(synced => {
      if (isMounted) {
        setPdfs(synced);
      }
    }).catch(err => console.warn('PDF Sync Notice:', err));

    return () => { isMounted = false; };
  }, [activeExamId, subjects, dataRevision]);

  // Reload all data when active exam changes or fresh backup is imported
  const reloadExamData = useCallback((examId: string, options?: { ignoreHash?: boolean }) => {
    const subs = storageService.getSubjects(examId);
    setSubjects(subs);
    setQuestions(storageService.getQuestions(examId));
    setTasks(storageService.getTasks(examId));
    setVideos(storageService.getVideos(examId));
    setPdfs(storageService.getPdfs(examId));
    storageService.normalizeAndDeduplicateData(examId);
    setTopics(storageService.getTopics(undefined, examId));
    setFlashcards(storageService.getFlashcards(undefined, examId));
    setPomodoroLogs(storageService.getPomodoroLogs(examId));

    // Strictly keep activeSubjectId scoped to subs in this exam (empty = '')
    setActiveSubjectId(prev => {
      if (subs.length === 0) {
        localStorage.removeItem('exam_hub_v3_active_subject');
        return '';
      }
      const hashParsed = options?.ignoreHash
        ? {}
        : parseHash(typeof window !== 'undefined' ? window.location.hash : '');
      const candidateId = options?.ignoreHash
        ? (localStorage.getItem('exam_hub_v3_active_subject') || '')
        : (hashParsed.subjectId || prev || localStorage.getItem('exam_hub_v3_active_subject') || '');
      const found = subs.find(s => s.id === candidateId);
      if (found) {
        localStorage.setItem('exam_hub_v3_active_subject', found.id);
        return found.id;
      }
      const fallback = subs[0]?.id || '';
      if (fallback) {
        localStorage.setItem('exam_hub_v3_active_subject', fallback);
      }
      return fallback;
    });
  }, []);

  // Cross-Tab Broadcast Helper (Lightweight Native Web BroadcastChannel)
  const broadcastLiveState = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const bc = new BroadcastChannel('study_os_channel');
        bc.postMessage({ 
          type: 'LOCAL_DATA_CHANGED', 
          senderId: tabIdRef.current,
          timestamp: Date.now() 
        });
        bc.close();
      }
    } catch {}
  }, []);

  // Listen for multi-tab updates
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    const bc = new BroadcastChannel('study_os_channel');
    bc.onmessage = (event) => {
      // Ignore broadcast messages from this exact tab to prevent self-reinitialization
      if (event.data?.senderId && event.data.senderId === tabIdRef.current) {
        return;
      }
      if (event.data?.type === 'LOCAL_DATA_CHANGED') {
        const active = storageService.getActiveExam();
        setActiveExamId(active);
        reloadExamData(active);
      }
    };
    return () => {
      bc.close();
    };
  }, [reloadExamData]);

  // Sync URL hash and localStorage whenever activeSubjectId, activeUnitId, or currentView changes
  useEffect(() => {
    try {
      localStorage.setItem('exam_hub_v3_current_view', currentView);
      if (activeSubjectId) {
        localStorage.setItem('exam_hub_v3_active_subject', activeSubjectId);
      }
      localStorage.setItem('exam_hub_v3_active_unit', activeUnitId);

      const targetHash = buildHash(currentView, activeSubjectId, activeUnitId);
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    } catch {}
  }, [currentView, activeSubjectId, activeUnitId]);

  // Handle browser Back / Forward navigation (popstate / hashchange)
  useEffect(() => {
    const handleLocationChange = () => {
      const parsed = parseHash(window.location.hash);
      if (parsed.view) {
        setCurrentView(parsed.view);
      }
      if (parsed.subjectId) {
        const currentSubs = storageService.getSubjects(activeExamId);
        if (currentSubs.some(s => s.id === parsed.subjectId)) {
          setActiveSubjectId(parsed.subjectId);
          localStorage.setItem('exam_hub_v3_active_subject', parsed.subjectId);
        }
      }
      if (parsed.unitId) {
        setActiveUnitId(parsed.unitId);
        localStorage.setItem('exam_hub_v3_active_unit', parsed.unitId);
      }
    };

    window.addEventListener('hashchange', handleLocationChange);
    window.addEventListener('popstate', handleLocationChange);
    return () => {
      window.removeEventListener('hashchange', handleLocationChange);
      window.removeEventListener('popstate', handleLocationChange);
    };
  }, [activeExamId]);

  // Fast 1-Click JSON Backup & Smart Sync Handlers
  const handleFastExport = useCallback(() => {
    try {
      storageService.exportBackup();
      showToast('📦 Study OS backup exported successfully!', 'success');
    } catch (err: any) {
      showToast(`Export failed: ${err?.message || err}`, 'error');
    }
  }, [showToast]);

  const handleFastImport = useCallback((jsonStr: string) => {
    try {
      const res = storageService.importFullAppState(jsonStr);
      if (res.success) {
        setExamSessions(storageService.getExamSessions());
        const active = storageService.getActiveExam();
        setActiveExamId(active);
        setActiveUnitId('all');
        setActivePdfIdForReader(undefined);
        setCurrentView('today');
        reloadExamData(active, { ignoreHash: true });
        setDataRevision(r => r + 1);
        setShowSyncSuccessBanner(true);
        showToast('✨ Study OS data imported & merged successfully!', 'success');
        try {
          confetti({
            particleCount: 90,
            spread: 75,
            origin: { y: 0.55 }
          });
        } catch {}
      } else {
        showToast(`Import error: ${res.message}`, 'error');
      }
    } catch (err: any) {
      showToast(`Failed to parse backup file: ${err?.message || err}`, 'error');
    }
  }, [reloadExamData, showToast]);

  // Listen for master state imported (from BackupModal, fast import, or BroadcastChannel)
  useEffect(() => {
    const handleMasterStateImported = () => {
      setExamSessions(storageService.getExamSessions());
      const activeExam = storageService.getActiveExam();
      setActiveExamId(activeExam);
      reloadExamData(activeExam, { ignoreHash: true });
      setDataRevision(r => r + 1);
    };

    const handleQrSynced = () => {
      handleMasterStateImported();
      setShowSyncSuccessBanner(true);
      try {
        confetti({
          particleCount: 90,
          spread: 75,
          origin: { y: 0.55 }
        });
      } catch {}
    };

    window.addEventListener('pyq-master-state-imported', handleMasterStateImported);
    window.addEventListener('pyq-qr-state-synced', handleQrSynced);

    return () => {
      window.removeEventListener('pyq-master-state-imported', handleMasterStateImported);
      window.removeEventListener('pyq-qr-state-synced', handleQrSynced);
    };
  }, [reloadExamData]);

  const handleSelectView = (view: MainNavView) => {
    setCurrentView(view);
    const targetHash = buildHash(view, activeSubjectId, activeUnitId);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  };

  // Exam switcher handlers (Requirement 3)
  const handleSelectExam = (examId: string) => {
    storageService.setActiveExam(examId);
    setActiveExamId(examId);
    reloadExamData(examId);
    const session = examSessions.find(e => e.id === examId);
    showToast(`Switched to: ${session?.name || examId}`, 'info');
    broadcastLiveState();
  };

  const handleAddExam = (name: string) => {
    const newSession = storageService.addExamSession(name);
    setExamSessions(storageService.getExamSessions());
    setActiveExamId(newSession.id);
    reloadExamData(newSession.id);
    showToast(`Created exam: "${name}"! 🎓`, 'success');
    broadcastLiveState();
  };

  const handleRenameExam = (examId: string, newName: string) => {
    const updated = storageService.renameExamSession(examId, newName);
    setExamSessions(updated);
    showToast(`Renamed exam to "${newName}"`, 'success');
    broadcastLiveState();
  };

  const handleDeleteExam = (examId: string) => {
    const updated = storageService.deleteExamSession(examId);
    setExamSessions(updated);
    const nextExam = storageService.getActiveExam();
    setActiveExamId(nextExam);
    reloadExamData(nextExam);
    showToast('Exam deleted.', 'info');
    broadcastLiveState();
  };

  // Find active subject object
  const activeSubject = subjects.find(s => s.id === activeSubjectId) || subjects[0];

  // Calculate due flashcards count for mobile badge
  const todayDateStr = new Date().toISOString().split('T')[0];
  const dueFlashcardsCount = useMemo(() => {
    return flashcards.filter(c => !c.nextReviewDate || c.nextReviewDate <= todayDateStr).length;
  }, [flashcards, todayDateStr]);

  // ==========================================
  // SUBJECT HANDLERS (Requirement 4: Edit subject name & exam date)
  // ==========================================
  const handleSelectSubject = (id: string, unitId?: string) => {
    setActiveSubjectId(id);
    const uId = unitId || 'all';
    setActiveUnitId(uId);
    localStorage.setItem('exam_hub_v3_active_subject', id);
    localStorage.setItem('exam_hub_v3_active_unit', uId);
    const targetHash = buildHash('syllabus', id, uId);
    try {
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    } catch {}
  };

  // Search navigation handlers
  const handleNavigateToTopic = (subId: string, unitId: string, topicId: string) => {
    handleSelectSubject(subId, unitId);
    setHighlightedTopicId(topicId);
    setCurrentView('syllabus');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => {
      setHighlightedTopicId(undefined);
    }, 4500);
  };

  const handleNavigateToSubject = (subId: string) => {
    handleSelectSubject(subId);
    setCurrentView('syllabus');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateToSearchResult = (item: SearchIndexItem) => {
    if (item.examId && item.examId !== activeExamId) {
      handleSelectExam(item.examId);
    }
    handleSelectSubject(item.subjectId, item.unitId);

    if (item.type === 'flashcard') {
      setCurrentView('flashcards');
    } else if (item.type === 'task') {
      setCurrentView('today');
    } else {
      setCurrentView('syllabus');
    }

    if (item.type === 'topic') {
      setHighlightedTopicId(item.id);
      setTimeout(() => {
        setHighlightedTopicId(undefined);
      }, 4500);
    }

    // Scroll to element after view renders and flash highlight
    setTimeout(() => {
      let targetEl: HTMLElement | null = null;
      if (item.type === 'topic') {
        targetEl = document.getElementById(`topic-${item.id}`);
      } else if (item.type === 'unit') {
        targetEl = document.getElementById(`unit-${item.unitId || item.id}`);
      } else if (item.type === 'subject') {
        targetEl = document.getElementById(`subject-${item.subjectId}`);
      } else if (item.type === 'pyq') {
        targetEl = document.getElementById(`q-${item.id}`) || document.getElementById(`pyq-${item.id}`);
      }

      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.classList.add('ring-4', 'ring-emerald-500', 'ring-offset-2', 'transition-all', 'duration-500');
        setTimeout(() => {
          targetEl?.classList.remove('ring-4', 'ring-emerald-500', 'ring-offset-2');
        }, 3000);
      }
    }, 200);
  };

  const handleSelectSubjectAndOpenWorkspace = (id: string, unitId?: string) => {
    setActiveSubjectId(id);
    const uId = unitId || 'all';
    setActiveUnitId(uId);
    localStorage.setItem('exam_hub_v3_active_subject', id);
    localStorage.setItem('exam_hub_v3_active_unit', uId);
    setCurrentView('workspace');
    window.location.hash = `#/subject/${encodeURIComponent(id)}/workspace`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddSubject = (newSubject: SubjectMeta) => {
    const updated = storageService.addSubject(newSubject, activeExamId);
    setSubjects(updated);
    setActiveSubjectId(newSubject.id);
    setActiveUnitId('all');
    localStorage.setItem('exam_hub_v3_active_subject', newSubject.id);
    setTopics(storageService.getTopics(undefined, activeExamId));
    setIsAddSubjectOpen(false);
    setCurrentView('syllabus');
    showToast(`Created subject "${newSubject.name}"! 🚀`, 'success');
    broadcastLiveState();
  };

  const handleUpdateSubject = (updatedSubject: SubjectMeta) => {
    const updated = storageService.updateSubject(updatedSubject, activeExamId);
    setSubjects(updated);
    setTopics(storageService.getTopics(undefined, activeExamId));
    showToast(`Updated "${updatedSubject.name}"!`, 'success');
    broadcastLiveState();
  };

  const handleDeleteSubject = (id: string) => {
    const updated = storageService.deleteSubject(id, activeExamId);
    setSubjects(updated);
    setQuestions(storageService.getQuestions(activeExamId));
    setTasks(storageService.getTasks(activeExamId));
    setVideos(storageService.getVideos(activeExamId));
    setPdfs(storageService.getPdfs(activeExamId));
    setTopics(storageService.getTopics(undefined, activeExamId));
    setFlashcards(storageService.getFlashcards(undefined, activeExamId));
    if (activeSubjectId === id) {
      if (updated.length > 0) {
        setActiveSubjectId(updated[0].id);
        localStorage.setItem('exam_hub_v3_active_subject', updated[0].id);
      } else {
        setActiveSubjectId('');
        localStorage.removeItem('exam_hub_v3_active_subject');
      }
    }
    showToast('Subject deleted.', 'info');
    broadcastLiveState();
  };

  const handleReorderSubjects = (reordered: SubjectMeta[]) => {
    storageService.saveSubjects(reordered, activeExamId);
    setSubjects(reordered);
    broadcastLiveState();
  };

  // ==========================================
  // UNIT HANDLERS (Requirement 5: Custom unit title/number, rename, delete, reorder)
  // ==========================================
  const handleAddUnit = (subjectId: string, unitLabel: string, unitTitle?: string, initialTopics?: string[]) => {
    const updated = storageService.addUnit(subjectId, unitLabel, unitTitle, activeExamId, initialTopics);
    setSubjects(updated);
    if (initialTopics && initialTopics.length > 0) {
      setTopics(storageService.getTopics(undefined, activeExamId));
    }
    broadcastLiveState();
  };

  const handleRenameUnit = (subjectId: string, unitId: string, newLabel: string, newTitle?: string) => {
    const updated = storageService.renameUnit(subjectId, unitId, newLabel, newTitle, activeExamId);
    setSubjects(updated);
    broadcastLiveState();
  };

  const handleDeleteUnit = (subjectId: string, unitId: string) => {
    const updated = storageService.deleteUnit(subjectId, unitId, activeExamId);
    setSubjects(updated);
    setTopics(storageService.getTopics(undefined, activeExamId));
    broadcastLiveState();
  };

  const handleReorderUnit = (subjectId: string, unitId: string, direction: 'up' | 'down') => {
    const updated = storageService.reorderUnit(subjectId, unitId, direction, activeExamId);
    setSubjects(updated);
    broadcastLiveState();
  };

  // ==========================================
  // SYLLABUS TOPIC HANDLERS (Requirement 6: Videos, Weak/Okay/Strong, Checkbox)
  // Scoped strictly by topicId, unitId, and subjectId
  // ==========================================
  const handleToggleTopicCompleted = (topicId: string, unitId?: string, subjectId?: string) => {
    const prevTopic = topics.find(t => t.id === topicId && (!unitId || t.unitId === unitId));
    const updated = storageService.toggleTopicCompleted(topicId, activeExamId, unitId, subjectId);
    setTopics(updated);
    if (prevTopic && !prevTopic.completed) {
      soundEngine.playTopicMastered();
    } else {
      soundEngine.playSwitchClick();
    }
    broadcastLiveState();
  };

  const handleSetTopicMastery = (topicId: string, mastery: TopicMastery, unitId?: string, subjectId?: string) => {
    const updated = storageService.setTopicMastery(topicId, mastery, activeExamId, unitId, subjectId);
    setTopics(updated);
    if (mastery === 'strong') {
      soundEngine.playTopicMastered();
    } else {
      soundEngine.playSwitchClick();
    }
    showToast(`Marked topic as ${mastery.toUpperCase()}`, 'info');
    broadcastLiveState();
  };

  const handleAddTopic = (topic: SyllabusTopic) => {
    const updated = storageService.addTopic(topic, activeExamId);
    setTopics(updated);
    broadcastLiveState();
  };

  const handleAddTopics = (newTopics: SyllabusTopic[]) => {
    const updated = storageService.addTopics(newTopics, activeExamId);
    setTopics(updated);
    broadcastLiveState();
  };

  const handleDeleteTopic = (topicId: string, unitId?: string, subjectId?: string) => {
    const updated = storageService.deleteTopic(topicId, activeExamId, unitId, subjectId);
    setTopics(updated);
    showToast('Topic removed from syllabus.', 'info');
    broadcastLiveState();
  };

  const handleAddTopicVideo = (topicId: string, videoUrl: string) => {
    const updated = storageService.addTopicVideo(topicId, videoUrl, activeExamId);
    setTopics(updated);
    broadcastLiveState();
  };

  const handleRemoveTopicVideo = (topicId: string, videoUrl: string) => {
    const updated = storageService.removeTopicVideo(topicId, videoUrl, activeExamId);
    setTopics(updated);
    broadcastLiveState();
  };

  const handleUpdateTopicTitle = (topicId: string, newTitle: string, unitId?: string, subjectId?: string) => {
    const updated = storageService.updateTopicTitle(topicId, newTitle, activeExamId, unitId, subjectId);
    setTopics(updated);
    showToast('Topic title updated!', 'success');
    broadcastLiveState();
  };

  const handleReorderTopics = (reorderedTopics: SyllabusTopic[]) => {
    const updated = storageService.reorderTopics(reorderedTopics, activeExamId);
    setTopics(updated);
    broadcastLiveState();
  };

  // ==========================================
  // QUESTION HANDLERS
  // ==========================================
  const handleToggleMastered = (id: string) => {
    const updated = storageService.toggleQuestionMastered(id, activeExamId);
    setQuestions(updated);
    soundEngine.playTopicMastered();
    broadcastLiveState();
  };

  const handleSaveAnswer = (id: string, answer: string, score: number) => {
    const updated = questions.map(q => {
      if (q.id === id) {
        return { ...q, lastAttemptAnswer: answer, lastAttemptScore: score };
      }
      return q;
    });
    setQuestions(updated);
    storageService.saveQuestions(updated, activeExamId);
    broadcastLiveState();
  };

  const handleAddQuestion = (q: PYQQuestion) => {
    const updated = storageService.addQuestion(q, activeExamId);
    setQuestions(updated);
    setTopics(storageService.getTopics(undefined, activeExamId));
    showToast('Question saved to subject PYQ bank! 🔥', 'success');
    broadcastLiveState();
  };

  // ==========================================
  // FOCUS TIMER / POMODORO HANDLERS
  // ==========================================
  const handleLogPomodoro = (subjectId: string, minutes: number) => {
    const updated = storageService.logPomodoroSession(subjectId, minutes, activeExamId);
    setPomodoroLogs(updated);
    const subName = subjects.find(s => s.id === subjectId)?.name || 'Subject';
    showToast(`Logged ${minutes} min focus session for ${subName}! 🔥`, 'success');
    broadcastLiveState();
  };

  const handleResetPomodoro = () => {
    storageService.resetPomodoroLogs(activeExamId);
    setPomodoroLogs([]);
    showToast('Focus timer data reset to 0 mins.', 'info');
    broadcastLiveState();
  };

  // ==========================================
  // FLASHCARD HANDLERS
  // ==========================================
  const handleAddFlashcard = (card: Flashcard) => {
    const updated = storageService.addFlashcard(card, activeExamId);
    setFlashcards(updated);
    showToast('Flashcard saved! 🧠', 'success');
    broadcastLiveState();
  };

  const handleUpdateFlashcard = (card: Flashcard) => {
    const updated = storageService.updateFlashcard(card, activeExamId);
    setFlashcards(updated);
    showToast('Flashcard updated!', 'success');
    broadcastLiveState();
  };

  const handleReviewCard = (cardId: string, rating: 'hard' | 'good' | 'easy') => {
    const updated = storageService.reviewFlashcard(cardId, rating, activeExamId);
    setFlashcards(updated);
    broadcastLiveState();
  };

  const handleDeleteFlashcard = (cardId: string) => {
    const updated = storageService.deleteFlashcard(cardId, activeExamId);
    setFlashcards(updated);
    showToast('Flashcard deleted.', 'info');
    broadcastLiveState();
  };

  // ==========================================
  // VIDEO HANDLERS (YOUTUBE VAULT)
  // ==========================================
  const handleAddVideo = useCallback((video: VideoResource) => {
    const updated = storageService.addVideo(video, activeExamId);
    setVideos(updated);
    showToast('Lecture saved to YouTube Vault! 🎥', 'success');
    broadcastLiveState();
  }, [activeExamId, showToast, broadcastLiveState]);

  const handleUpdateVideoNotes = useCallback((id: string, notes: string) => {
    const updated = storageService.updateVideoNotes(id, notes, activeExamId);
    setVideos(updated);
    broadcastLiveState();
  }, [activeExamId, broadcastLiveState]);

  const handleToggleVideoWatched = useCallback((id: string) => {
    const updated = storageService.toggleVideoWatched(id, activeExamId);
    setVideos(updated);
    broadcastLiveState();
  }, [activeExamId, broadcastLiveState]);

  const handleDeleteVideo = useCallback((id: string) => {
    const updated = storageService.deleteVideo(id, activeExamId);
    setVideos(updated);
    showToast('Video removed from Vault.', 'info');
    broadcastLiveState();
  }, [activeExamId, showToast, broadcastLiveState]);

  // ==========================================
  // PDF HANDLERS
  // ==========================================
  const handleAddPdf = (pdf: PdfResource) => {
    const updated = storageService.addPdf(pdf, activeExamId);
    setPdfs(updated);
    soundEngine.playUploadSuccess();
    showToast('PDF saved to notes! 📄', 'success');
    broadcastLiveState();
  };

  const handleUpdatePdf = (pdf: PdfResource) => {
    const updated = pdfs.map(p => p.id === pdf.id ? pdf : p);
    storageService.savePdfs(updated, activeExamId);
    setPdfs(updated);
    broadcastLiveState();
  };

  const handleDeletePdf = (id: string) => {
    const updated = storageService.deletePdf(id, activeExamId);
    setPdfs(updated);
    showToast('Document removed.', 'info');
    broadcastLiveState();
  };

  // Task Handlers for Workspace
  const handleToggleTask = (id: string) => {
    const updated = storageService.toggleTask(id, activeExamId);
    setTasks(updated);
    broadcastLiveState();
  };

  const handleAddTask = (text: string, unitId?: string, unitNum?: number) => {
    const newTask: StudyTask = {
      id: `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      subjectId: activeSubjectId,
      unitId,
      unit: unitNum,
      text,
      completed: false,
      isMission: false,
      category: 'custom',
      createdAt: Date.now()
    };
    const updated = storageService.addTask(newTask, activeExamId);
    setTasks(updated);
    showToast('Task added to checklist!', 'success');
    broadcastLiveState();
  };

  const handleDeleteTask = (id: string) => {
    const updated = storageService.deleteTask(id, activeExamId);
    setTasks(updated);
    broadcastLiveState();
  };

  const handleMoveItemToUnit = (
    type: 'task' | 'video' | 'pdf' | 'question', 
    itemId: string, 
    targetUnitId: string, 
    targetUnitNumber?: number
  ) => {
    storageService.moveItemToUnit(type, itemId, targetUnitId, targetUnitNumber);
    if (type === 'task') setTasks(storageService.getTasks(activeExamId));
    if (type === 'video') setVideos(storageService.getVideos(activeExamId));
    if (type === 'pdf') setPdfs(storageService.getPdfs(activeExamId));
    broadcastLiveState();
  };

  const handleDataReloaded = useCallback(() => {
    const nextExamId = storageService.getActiveExam();
    setExamSessions(storageService.getExamSessions());
    setActiveExamId(nextExamId);
    setActiveUnitId('all');
    setActivePdfIdForReader(undefined);
    setCurrentView('today');
    try {
      if (window.location.hash !== '#/today') {
        window.history.replaceState(null, '', '#/today');
      }
    } catch {}
    reloadExamData(nextExamId, { ignoreHash: true });
    setDataRevision(r => r + 1);
    broadcastLiveState();
  }, [reloadExamData, broadcastLiveState]);

  return (
    <div className="relative min-h-screen w-full bg-[#F5F5F5] dark:bg-[#121212] text-paper-ink dark:text-night-text transition-colors duration-200">
      <div className="relative z-10 w-full min-h-screen">
        {/* ROW 1: Studio Hardcover Navigation Bar */}
        <Navbar
          currentView={currentView}
          onSelectView={handleSelectView}
          onOpenBackup={() => setIsBackupModalOpen(true)}
          onOpenAddSubject={() => setIsAddSubjectOpen(true)}
          onOpenInstallApp={() => setIsInstallModalOpen(true)}
        />

        {/* ROW 2: Dedicated Hero Command & Filter Bar (Exam Type Pills + Global Spotlight Search) */}
        <CommandSubHeader
          examSessions={examSessions}
          activeExamId={activeExamId}
          onSelectExam={handleSelectExam}
          onAddExam={handleAddExam}
          onRenameExam={handleRenameExam}
          onDeleteExam={handleDeleteExam}
          subjects={subjects}
          topics={topics}
          questions={questions}
          tasks={tasks}
          videos={videos}
          pdfs={pdfs}
          flashcards={flashcards}
          onNavigateToSearchResult={handleNavigateToSearchResult}
        />

        {/* Full-State Synchronized Celebratory Banner */}
        {showSyncSuccessBanner && (
          <div className="w-full px-4 sm:px-7 pt-3 animate-fade-slide-up">
            <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-emerald-950 border border-emerald-500 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-400 to-amber-400 text-black flex items-center justify-center shrink-0 font-bold shadow-md">
                  <Sparkles className="w-5 h-5 text-black" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-extrabold text-white tracking-tight flex items-center gap-2">
                    <span>✨ Full website state successfully synced from connected device!</span>
                  </h4>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Your subjects, syllabus completion status, exam dates, timers, and flashcards are now 100% up to date and in sync across all devices.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSyncSuccessBanner(false)}
                className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all border border-white/20 self-end sm:self-center shrink-0 active:scale-95"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

      {/* Main Content Area: 100% corner-to-corner full viewport width (16px 28px edge padding) */}
      <main className="w-full px-4 sm:px-7 py-4 pb-28 md:pb-12 box-border">
        
        {/* VIEW 1: TODAY / DASHBOARD SCREEN (Tactile 3D Hardcover Bookshelf Desk) */}
        {currentView === 'today' && (
          <TodayScreen
            subjects={subjects}
            topics={topics}
            questions={questions}
            tasks={tasks}
            flashcards={flashcards}
            pomodoroLogs={pomodoroLogs}
            videos={videos}
            pdfs={pdfs}
            onToggleTopicCompleted={handleToggleTopicCompleted}
            onSelectSubject={(id, unitId) => {
              triggerBookReveal(id);
              handleSelectSubject(id, unitId);
              setCurrentView('syllabus');
              if (window.scrollY > 0) {
                window.scrollTo({ top: 0, behavior: 'auto' });
              }
            }}
            onNavigateView={setCurrentView}
            onShowToast={showToast}
            onOpenAddSubject={() => setIsAddSubjectOpen(true)}
            onEditSubject={(sub) => setEditingSubject(sub)}
            onOpenBackup={() => setIsBackupModalOpen(true)}
            onReorderSubjects={handleReorderSubjects}
          />
        )}

        {/* VIEW 2 & 9: OPEN BOOK BINDER (Stable per-subject + dataRevision key preserves zero post-reveal flash while refreshing on import) */}
        {(currentView === 'syllabus' || currentView === 'workspace') && (
          activeSubject ? (
            <div
              key={`${activeSubject.id}-${dataRevision}`}
              style={
                bookReveal
                  ? {
                      transform: bookReveal.phase === 'open' ? 'scale3d(1, 1, 1)' : 'scale3d(0.96, 0.96, 1)',
                      opacity: bookReveal.phase === 'open' ? 1 : 0.72,
                      transition:
                        bookReveal.phase === 'open'
                          ? 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out'
                          : 'none',
                      willChange: 'transform, opacity'
                    }
                  : undefined
              }
            >
              <OpenBookBinder
                subject={activeSubject}
                initialUnitId={activeUnitId}
                initialPdfId={activePdfIdForReader}
                topics={topics}
                questions={questions}
                videos={videos}
                pdfs={pdfs}
                onSelectUnit={(unitId) => handleSelectSubject(activeSubject.id, unitId)}
                onToggleTopicCompleted={handleToggleTopicCompleted}
                onSetTopicMastery={handleSetTopicMastery}
                onAddTopic={handleAddTopic}
                onAddTopics={handleAddTopics}
                onDeleteTopic={handleDeleteTopic}
                onUpdateTopicTitle={handleUpdateTopicTitle}
                onReorderTopics={handleReorderTopics}
                onAddUnit={handleAddUnit}
                onRenameUnit={handleRenameUnit}
                onDeleteUnit={handleDeleteUnit}
                onAddVideo={handleAddVideo}
                onToggleVideoWatched={handleToggleVideoWatched}
                onDeleteVideo={handleDeleteVideo}
                onAddPdf={handleAddPdf}
                onUpdatePdf={handleUpdatePdf}
                onDeletePdf={handleDeletePdf}
                onAddQuestion={handleAddQuestion}
                onToggleQuestionMastered={handleToggleMastered}
                onSaveQuestionAnswer={handleSaveAnswer}
                onAddFlashcard={handleAddFlashcard}
                onBackToShelf={() => {
                  setActivePdfIdForReader(undefined);
                  handleSelectView('today');
                }}
                onShowToast={showToast}
              />
            </div>
          ) : (
            <SyllabusTrackerView
              subjects={subjects}
              activeSubjectId={activeSubjectId}
              activeExamId={activeExamId}
              highlightedTopicId={highlightedTopicId}
              onSelectSubject={handleSelectSubject}
              topics={topics}
              onToggleTopicCompleted={handleToggleTopicCompleted}
              onSetTopicMastery={handleSetTopicMastery}
              onAddTopic={handleAddTopic}
              onAddTopics={handleAddTopics}
              onDeleteTopic={handleDeleteTopic}
              onUpdateTopicTitle={handleUpdateTopicTitle}
              onReorderTopics={handleReorderTopics}
              onAddTopicVideo={handleAddTopicVideo}
              onRemoveTopicVideo={handleRemoveTopicVideo}
              onAddUnit={handleAddUnit}
              onRenameUnit={handleRenameUnit}
              onDeleteUnit={handleDeleteUnit}
              onReorderUnit={handleReorderUnit}
              onOpenAddSubject={() => setIsAddSubjectOpen(true)}
              onEditSubject={(sub) => setEditingSubject(sub)}
              onShowToast={showToast}
            />
          )
        )}

        {/* VIEW 4: FOCUS TIMER / POMODORO (25/5) */}
        {currentView === 'timer' && (
          <FocusTimerView
            subjects={subjects}
            activeSubjectId={activeSubjectId}
            pomodoroLogs={pomodoroLogs}
            onLogSession={handleLogPomodoro}
            onResetTimerData={handleResetPomodoro}
            onShowToast={showToast}
          />
        )}

        {/* VIEW 5: FLASHCARDS / SPACED REPETITION */}
        {currentView === 'flashcards' && (
          <FlashcardsView
            subjects={subjects}
            activeSubjectId={activeSubjectId}
            flashcards={flashcards}
            onAddFlashcard={handleAddFlashcard}
            onUpdateFlashcard={handleUpdateFlashcard}
            onReviewCard={handleReviewCard}
            onDeleteFlashcard={handleDeleteFlashcard}
            onShowToast={showToast}
          />
        )}

        {/* VIEW 6: YOUTUBE VAULT */}
        <div className={currentView === 'vault' ? 'block' : 'hidden'} key="pyq-vault-view-wrapper">
          <YouTubeVaultView
            subjects={subjects}
            activeSubjectId={activeSubjectId}
            videos={videos}
            pdfs={pdfs}
            onAddVideo={handleAddVideo}
            onUpdateVideoNotes={handleUpdateVideoNotes}
            onToggleVideoWatched={handleToggleVideoWatched}
            onDeleteVideo={handleDeleteVideo}
            onAddPdf={handleAddPdf}
            onDeletePdf={handleDeletePdf}
            onUpdatePdf={handleUpdatePdf}
            onOpenPdfInReader={(pdf) => {
              handleSelectSubject(pdf.subjectId, pdf.unitId);
              setActivePdfIdForReader(pdf.id);
              setCurrentView('syllabus');
            }}
            onShowToast={showToast}
            isViewActive={currentView === 'vault'}
          />
        </div>

        {/* VIEW 7: ALL SUBJECTS GRID OVERVIEW */}
        {currentView === 'overview' && (
          <CommandCenterOverview
            subjects={subjects}
            questions={questions}
            tasks={tasks}
            onSelectSubject={handleSelectSubjectAndOpenWorkspace}
            onOpenAddSubject={() => setIsAddSubjectOpen(true)}
            onUpdateSubject={handleUpdateSubject}
            onDeleteSubject={handleDeleteSubject}
            onReorderSubjects={handleReorderSubjects}
          />
        )}



      </main>

      {/* ARCHITECTURAL SPLIT-COVER REVEAL OVERLAY (Isolated GPU compositor layer outside <main>) */}
      {bookReveal && (
        <div
          key={bookReveal.key}
          aria-hidden="true"
          className="fixed inset-0 z-[80] pointer-events-none overflow-hidden flex"
          style={{ contain: 'layout style paint' }}
        >
          {/* Left Half Cover Sliding Left */}
          <div
            className="w-1/2 h-full relative flex items-center justify-end pr-6 border-r"
            style={{
              backgroundColor: bookReveal.hex,
              borderColor: `${bookReveal.foilColor}55`,
              backgroundImage:
                'radial-gradient(circle at 25% 30%, rgba(255,255,255,0.12) 0%, transparent 65%), linear-gradient(90deg, rgba(0,0,0,0.32) 0%, transparent 18%, rgba(0,0,0,0.22) 100%)',
              transform: bookReveal.phase === 'open' ? 'translate3d(-104%, 0, 0)' : 'translate3d(0, 0, 0)',
              opacity: bookReveal.phase === 'open' ? 0 : 1,
              transition:
                bookReveal.phase === 'open'
                  ? 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out 180ms'
                  : 'none',
              willChange: 'transform, opacity',
              backfaceVisibility: 'hidden'
            }}
          >
            <div
              className="w-4 h-full absolute left-0 top-0 bottom-0"
              style={{ backgroundColor: bookReveal.spineHex }}
            />
            <div
              className="p-6 rounded-l-2xl border-y border-l max-w-xs text-right"
              style={{ borderColor: `${bookReveal.foilColor}44` }}
            >
              {bookReveal.code && (
                <div
                  className="text-xs font-mono font-black tracking-widest uppercase mb-1"
                  style={{ color: bookReveal.foilColor }}
                >
                  {bookReveal.code}
                </div>
              )}
              <div className="text-xl sm:text-2xl font-display font-bold text-[#FAFAFA] line-clamp-2">
                {bookReveal.name}
              </div>
            </div>
          </div>

          {/* Right Half Cover Sliding Right */}
          <div
            className="w-1/2 h-full relative flex items-center justify-start pl-6 border-l"
            onTransitionEnd={(e) => {
              if (e.target === e.currentTarget && e.propertyName === 'transform') {
                finishBookReveal(bookReveal.key);
              }
            }}
            style={{
              backgroundColor: bookReveal.hex,
              borderColor: `${bookReveal.foilColor}55`,
              backgroundImage:
                'radial-gradient(circle at 75% 30%, rgba(255,255,255,0.12) 0%, transparent 65%), linear-gradient(270deg, rgba(0,0,0,0.28) 0%, transparent 18%, rgba(0,0,0,0.2) 100%)',
              transform: bookReveal.phase === 'open' ? 'translate3d(104%, 0, 0)' : 'translate3d(0, 0, 0)',
              opacity: bookReveal.phase === 'open' ? 0 : 1,
              transition:
                bookReveal.phase === 'open'
                  ? 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out 180ms'
                  : 'none',
              willChange: 'transform, opacity',
              backfaceVisibility: 'hidden'
            }}
          >
            <div
              className="p-6 rounded-r-2xl border-y border-r max-w-xs text-left"
              style={{ borderColor: `${bookReveal.foilColor}44` }}
            >
              <div
                className="text-xs font-mono font-bold uppercase tracking-widest mb-1"
                style={{ color: bookReveal.foilColor }}
              >
                Opening Volume
              </div>
              <div className="text-sm font-mono text-white/80">
                Index &amp; Chapter Spread
              </div>
            </div>
          </div>

          {/* Soft Center Spine Crease Shadow */}
          <div
            className="fixed top-0 bottom-0 left-1/2 w-10 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.5) 50%, transparent 100%)',
              transform: 'translate3d(-50%, 0, 0)',
              opacity: bookReveal.phase === 'open' ? 0 : 0.75,
              transition: bookReveal.phase === 'open' ? 'opacity 240ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
              willChange: 'opacity'
            }}
          />
        </div>
      )}

      {/* Mobile Bottom Navigation (Persistent on mobile screens with Liquid Glass Dock) */}
      <MobileBottomNav
        currentView={currentView as ExtendedNavView}
        onSelectView={(view) => handleSelectView(view as MainNavView)}
        onOpenBackup={() => setIsBackupModalOpen(true)}
        onOpenInstallApp={() => setIsInstallModalOpen(true)}
        dueFlashcardsCount={dueFlashcardsCount}
      />

      {/* Modal: Add Subject (Single instance opened only from Dashboard/Syllabus + Add Subject button) */}
      <AddSubjectModal
        isOpen={isAddSubjectOpen}
        onClose={() => setIsAddSubjectOpen(false)}
        onAdd={handleAddSubject}
      />

      {/* Modal: Edit Subject (Requirement 4: Edit subject name & exam date) */}
      <EditSubjectModal
        subject={editingSubject}
        isOpen={!!editingSubject}
        onClose={() => setEditingSubject(null)}
        onUpdate={handleUpdateSubject}
        onDelete={handleDeleteSubject}
      />

      {/* Modal: Backup and Restore JSON */}
      <BackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        onDataReloaded={handleDataReloaded}
        onShowToast={showToast}
      />

      {/* Smart Device-Aware Install App Modal (PWA / iOS Safari / Desktop QR) */}
      <InstallAppModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
        deferredPrompt={deferredPrompt}
        onPromptHandled={() => setDeferredPrompt(null)}
        onShowToast={showToast}
      />

      {/* Toast Feedback */}
      <Toast toasts={toasts} onDismiss={dismissToast} />

      </div>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <DashboardContent />
    </ThemeProvider>
  );
}

export default App;
