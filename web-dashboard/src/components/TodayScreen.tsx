import React, { useState, useMemo } from 'react';
import {
  SubjectMeta,
  SyllabusTopic,
  PYQQuestion,
  StudyTask,
  Flashcard,
  PomodoroSession,
  VideoResource,
  PdfResource
} from '../types';
import {
  getExamUrgencyColor,
  sortSubjectsByExamUrgency,
  storageService
} from '../utils/storageService';
import { TactileSubjectBook } from './TactileSubjectBook';
import { LiveCountdown } from './LiveCountdown';
import { EditExamDateModal } from './EditExamDateModal';
import { useTheme } from '../contexts/ThemeContext';
import { soundEngine } from '../utils/soundEngine';
import {
  BookOpen,
  Timer,
  Brain,
  Plus,
  Clock,
  Zap,
  Sparkles,
  FileText,
  ArrowUpRight
} from 'lucide-react';

interface TodayScreenProps {
  subjects: SubjectMeta[];
  topics: SyllabusTopic[];
  questions: PYQQuestion[];
  tasks: StudyTask[];
  flashcards: Flashcard[];
  pomodoroLogs: PomodoroSession[];
  videos?: VideoResource[];
  pdfs?: PdfResource[];
  onToggleTopicCompleted: (topicId: string) => void;
  onSelectSubject: (subjectId: string, unitId?: string) => void;
  onNavigateView: (view: any) => void;
  onShowToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onOpenAddSubject?: () => void;
  onEditSubject?: (subject: SubjectMeta) => void;
  onOpenBackup?: () => void;
  onReorderSubjects?: (subjects: SubjectMeta[]) => void;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  subjects,
  topics,
  questions,
  flashcards,
  pomodoroLogs,
  pdfs = [],
  onSelectSubject,
  onNavigateView,
  onShowToast,
  onOpenAddSubject,
  onEditSubject,
  onReorderSubjects
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'liquid-light';

  // Exam date modal state
  const [editingDateSubject, setEditingDateSubject] = useState<SubjectMeta | null>(null);

  // Sorted subjects strictly by closest exam countdown first = VOLUME 01
  const displaySubjects = useMemo(() => {
    return sortSubjectsByExamUrgency(subjects);
  }, [subjects]);

  // Strict Zero-Leakage Subject-Scoped Syllabus Math
  const activeSubjectIds = useMemo(() => new Set(subjects.map(s => s.id)), [subjects]);
  const activeTopics = useMemo(
    () => topics.filter(t => activeSubjectIds.has(t.subjectId)),
    [topics, activeSubjectIds]
  );
  const totalTopics = activeTopics.length;
  const completedTopics = activeTopics.filter(t => t.completed).length;
  const overallPercent = totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100);

  // Scoped PDFs count for current exam profile
  const activePdfs = useMemo(
    () => (pdfs || []).filter(p => activeSubjectIds.has(p.subjectId)),
    [pdfs, activeSubjectIds]
  );

  // Scoped Flashcards due today
  const todayStr = new Date().toISOString().split('T')[0];
  const dueFlashcards = useMemo(
    () =>
      flashcards.filter(
        c =>
          (activeSubjectIds.size > 0 ? activeSubjectIds.has(c.subjectId) : false) &&
          (!c.nextReviewDate || c.nextReviewDate <= todayStr)
      ),
    [flashcards, activeSubjectIds, todayStr]
  );

  // Focus time today
  const todayMinutes = useMemo(
    () =>
      pomodoroLogs
        .filter(l => l.date === todayStr)
        .reduce((sum, l) => sum + (Number(l.minutes) || 0), 0),
    [pomodoroLogs, todayStr]
  );

  // Animated SVG Mastery Ring geometry
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference - (overallPercent / 100) * ringCircumference;

  // Priority #1 Next Exam
  const nextSubject = useMemo(() => {
    return sortSubjectsByExamUrgency(subjects).find(s => {
      if (!s.examDate || !s.examDate.trim()) return false;
      const u = getExamUrgencyColor(s.examDate);
      return u.hasDate && u.fractionalDays > 0;
    });
  }, [subjects]);

  const nextExamUrgency = nextSubject?.examDate ? getExamUrgencyColor(nextSubject.examDate) : null;

  // Smart 3-Step Priority Study Queue (strictly scoped to current exam subjects)
  const priorityMissions = useMemo(() => {
    const missions: Array<{
      stepNumber: string;
      subjectId: string;
      subjectName: string;
      accentColor: string;
      unitId?: string;
      unitTitle: string;
      title: string;
      reason: string;
      badge: string;
      actionText: string;
    }> = [];

    if (displaySubjects.length === 0) return missions;

    const urgentSub = displaySubjects[0];
    const urgentTopics = activeTopics.filter(t => t.subjectId === urgentSub.id);
    const urgentUnits = urgentSub.units || [];

    let bestUnit1: { unitId?: string; title: string; weakCount: number } = {
      unitId: urgentUnits[0]?.id,
      title: urgentUnits[0]?.title || 'Core Chapter 1',
      weakCount: 0
    };

    urgentUnits.forEach(u => {
      const uTopics = urgentTopics.filter(t => t.unitId === u.id);
      const weak = uTopics.filter(t => t.mastery === 'weak' || !t.completed).length;
      if (weak >= bestUnit1.weakCount) {
        bestUnit1 = { unitId: u.id, title: u.title, weakCount: weak };
      }
    });

    const urgentDays = urgentSub.examDate
      ? Math.max(0, Math.ceil((new Date(urgentSub.examDate).getTime() - Date.now()) / (1000 * 3600 * 24)))
      : null;
    const daysLabel = urgentDays !== null ? `Exam in ${urgentDays}d` : 'Target Exam';

    missions.push({
      stepNumber: '01',
      subjectId: urgentSub.id,
      subjectName: urgentSub.name,
      accentColor: urgentSub.accentColor,
      unitId: bestUnit1.unitId,
      unitTitle: bestUnit1.title,
      title: `${urgentSub.name} • ${bestUnit1.title}`,
      reason: `${bestUnit1.weakCount > 0 ? `${bestUnit1.weakCount} Weak Topics` : 'High Priority'} • ${daysLabel}`,
      badge: '🚨 Exam Proximity',
      actionText: 'Study Chapter →'
    });

    const scopedQuestions = questions.filter(q => activeSubjectIds.has(q.subjectId));
    const highProbQuestions = scopedQuestions.filter(q => q.isHighProbability && q.userStatus !== 'mastered');
    const targetQ = highProbQuestions[0] || scopedQuestions.find(q => q.userStatus !== 'mastered');

    if (targetQ) {
      const qSub = subjects.find(s => s.id === targetQ.subjectId) || urgentSub;
      missions.push({
        stepNumber: '02',
        subjectId: qSub.id,
        subjectName: qSub.name,
        accentColor: qSub.accentColor,
        unitId: targetQ.unitId,
        unitTitle: targetQ.unitTitle || 'University PYQs',
        title: `University PYQ: ${targetQ.question.slice(0, 42)}...`,
        reason: `${targetQ.marks} Marks • Asked ${targetQ.repeatCount}x in Exams`,
        badge: '🔥 Repeat PYQ',
        actionText: 'Practice PYQs →'
      });
    } else {
      const secondSub = displaySubjects[1] || displaySubjects[0];
      missions.push({
        stepNumber: '02',
        subjectId: secondSub.id,
        subjectName: secondSub.name,
        accentColor: secondSub.accentColor,
        unitId: secondSub.units?.[0]?.id,
        unitTitle: secondSub.units?.[0]?.title || 'Chapter 1',
        title: `${secondSub.name} Core Revision`,
        reason: 'Master core definitions & chapter topics',
        badge: '🔥 Core Revision',
        actionText: 'Open Chapter →'
      });
    }

    const unreadPdf = activePdfs.find(p => !p.isRead) || activePdfs[0];
    if (unreadPdf) {
      const pdfSub = subjects.find(s => s.id === unreadPdf.subjectId) || urgentSub;
      missions.push({
        stepNumber: '03',
        subjectId: pdfSub.id,
        subjectName: pdfSub.name,
        accentColor: pdfSub.accentColor,
        unitId: unreadPdf.unitId,
        unitTitle: unreadPdf.fileName,
        title: `Dossier: ${unreadPdf.fileName}`,
        reason: `${unreadPdf.fileSize} • Open in Adaptive Reader`,
        badge: '📄 Chapter PDF',
        actionText: 'Read PDF →'
      });
    } else {
      const thirdSub = displaySubjects[2] || displaySubjects[0];
      missions.push({
        stepNumber: '03',
        subjectId: thirdSub.id,
        subjectName: thirdSub.name,
        accentColor: thirdSub.accentColor,
        unitId: thirdSub.units?.[1]?.id || thirdSub.units?.[0]?.id,
        unitTitle: thirdSub.units?.[1]?.title || 'Chapter 2',
        title: 'Active Recall Flashcard Sprint',
        reason: `${dueFlashcards.length} Cards Ready for Review`,
        badge: '🃏 Flashcards',
        actionText: 'Review Cards →'
      });
    }

    return missions.slice(0, 3);
  }, [displaySubjects, activeTopics, questions, activePdfs, subjects, activeSubjectIds, dueFlashcards.length]);

  const handleUpdateSubjectColor = (subjectId: string, colorHex: string) => {
    const updated = subjects.map(s => (s.id === subjectId ? { ...s, accentColor: colorHex } : s));
    storageService.saveSubjects(updated);
    onReorderSubjects?.(updated);
    soundEngine.playSwitchClick();
    onShowToast('Book cover cloth updated! 🎨', 'success');
  };

  const handleSaveExamDate = (newDate: string) => {
    if (!editingDateSubject) return;
    const updated = subjects.map(s => (s.id === editingDateSubject.id ? { ...s, examDate: newDate } : s));
    storageService.saveSubjects(updated);
    onReorderSubjects?.(updated);
    setEditingDateSubject(null);
    soundEngine.playUploadSuccess();
    onShowToast('Exam target date saved! 📅', 'success');
  };

  return (
    <div className="w-full space-y-6 sm:space-y-8 animate-fade-in pb-16 select-none">

      {/* =========================================================================
          1. MODERN 2026 BENTO HERO SECTION (Craft + Linear + Stripe Press)
          ========================================================================= */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">

        {/* BENTO TILE 1 (Left 6 Cols): Editorial Studio Overview */}
        <div
          className="xl:col-span-6 rounded-3xl p-6 sm:p-7 border relative overflow-hidden flex flex-col justify-between gap-5 transition-all"
          style={{
            backgroundColor: isLight ? '#F4EFE2' : '#1A1A1A',
            borderColor: isLight ? '#D8D0BE' : '#2E2D29',
            boxShadow: isLight
              ? 'inset 0 1px 0 rgba(250,250,250,0.8), 0 8px 24px -8px rgba(47,47,47,0.06)'
              : 'inset 0 1px 0 rgba(232,229,222,0.06), 0 12px 32px -10px rgba(0,0,0,0.65)'
          }}
        >
          {/* Subtle Warm Ambient Gradient Glow */}
          <div
            className="absolute -top-24 -right-24 w-64 h-64 rounded-full pointer-events-none opacity-25"
            style={{
              background: isLight
                ? 'radial-gradient(circle, rgba(180,83,9,0.22) 0%, transparent 70%)'
                : 'radial-gradient(circle, rgba(250,204,21,0.16) 0%, transparent 70%)'
            }}
          />

          <div className="relative z-10 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold uppercase tracking-widest bg-[#B45309]/10 dark:bg-[#FACC15]/10 text-[#B45309] dark:text-[#FACC15] border border-[#B45309]/25 dark:border-[#FACC15]/25">
                Architectural Study Desk
              </span>
              <span className="text-xs font-mono text-[#78736A] dark:text-[#807C74] tabular-nums">
                {subjects.length} {subjects.length === 1 ? 'Volume' : 'Volumes'} • {completedTopics}/{totalTopics} Topics
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-display font-bold tracking-tight text-[#2F2F2F] dark:text-[#E8E5DE] leading-[1.12]">
              Personal Academic Command Center
            </h1>

            <p className="text-xs sm:text-sm text-[#524F48] dark:text-[#A6A29A] max-w-xl font-sans leading-relaxed">
              Tactile 3D hardcover volumes sorted by exam proximity. Open any volume to inspect chapters, adaptive PDFs, diagrams, and active-recall decks.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
            {onOpenAddSubject && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSwitchClick();
                  onOpenAddSubject();
                }}
                className="px-4 py-2 rounded-xl bg-[#2F2F2F] text-[#F5F5F5] dark:bg-[#FACC15] dark:text-[#121212] hover:opacity-95 font-sans font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>{subjects.length === 0 ? 'Create First Subject Book' : 'Add Subject Book'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playSwitchClick();
                onNavigateView('pdf');
              }}
              className="px-3.5 py-2 rounded-xl border border-[#D8D0BE] dark:border-[#2E2D29] bg-[#FAFAFA] dark:bg-[#22211E] hover:border-[#B45309] dark:hover:border-[#FACC15] text-[#2F2F2F] dark:text-[#E8E5DE] font-sans font-semibold text-xs flex items-center gap-1.5 transition-all active:scale-95"
            >
              <FileText className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
              <span>PDF Studio</span>
            </button>
          </div>
        </div>

        {/* BENTO TILE 2 (Middle 3 Cols): Next Exam Countdown Chronometer */}
        <div
          onClick={() => nextSubject && onSelectSubject(nextSubject.id)}
          className={`xl:col-span-3 rounded-3xl p-6 border relative overflow-hidden flex flex-col justify-between gap-4 transition-all ${
            nextSubject ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#B45309] dark:hover:border-[#FACC15]' : ''
          }`}
          style={{
            backgroundColor: isLight ? '#FAFAFA' : '#1A1A1A',
            borderColor: isLight ? '#D8D0BE' : '#2E2D29',
            boxShadow: isLight
              ? '0 8px 24px -8px rgba(47,47,47,0.06)'
              : '0 12px 32px -10px rgba(0,0,0,0.65)'
          }}
          title={nextSubject ? `Open ${nextSubject.name}` : 'No upcoming exam scheduled'}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#B45309] dark:text-[#FACC15] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Next Exam Up</span>
            </span>
            {nextSubject && (
              <ArrowUpRight className="w-4 h-4 text-[#78736A] dark:text-[#A6A29A]" />
            )}
          </div>

          {nextSubject ? (
            <div className="space-y-3">
              <div>
                <h2 className="text-lg sm:text-xl font-serif font-bold text-[#2F2F2F] dark:text-[#E8E5DE] line-clamp-2 leading-snug">
                  {nextSubject.name}
                </h2>
                <p className="text-[11px] font-mono text-[#78736A] dark:text-[#A6A29A] mt-1">
                  {nextExamUrgency?.formattedExamDate || 'Scheduled'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-[#EAE4D5] dark:bg-[#121212] border border-[#D8D0BE] dark:border-[#2E2D29] flex items-center justify-center">
                <LiveCountdown examDate={nextSubject.examDate} compact={true} />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 my-auto py-2">
              <div className="text-base font-serif font-bold text-[#524F48] dark:text-[#A6A29A]">
                No Exam Scheduled
              </div>
              <p className="text-xs font-sans text-[#78736A] dark:text-[#807C74]">
                Add a subject and set its exam date to activate live chronometer tracking.
              </p>
            </div>
          )}
        </div>

        {/* BENTO TILE 3 (Right 3 Cols): Minimalist KPI Tiles + Animated SVG Mastery Ring */}
        <div className="xl:col-span-3 grid grid-cols-3 xl:grid-cols-1 gap-3">
          {/* KPI 1: Syllabus Mastery Ring */}
          <div
            className="col-span-3 sm:col-span-1 xl:col-span-1 rounded-2xl p-4 border flex items-center justify-between gap-3 transition-all"
            style={{
              backgroundColor: isLight ? '#F4EFE2' : '#1A1A1A',
              borderColor: isLight ? '#D8D0BE' : '#2E2D29'
            }}
          >
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#78736A] dark:text-[#A6A29A]">
                Syllabus Mastery
              </div>
              <div className="text-xl font-mono font-extrabold text-[#15803D] dark:text-[#4ADE80] tabular-nums mt-0.5">
                {overallPercent}%
              </div>
              <div className="text-[11px] font-mono text-[#524F48] dark:text-[#A6A29A] tabular-nums">
                {completedTopics} of {totalTopics} topics
              </div>
            </div>

            <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
              <svg className="w-14 h-14 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke={isLight ? '#D8D0BE' : '#2E2D29'}
                  strokeWidth="6"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke={isLight ? '#15803D' : '#4ADE80'}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <span className="absolute text-[10px] font-mono font-black text-[#2F2F2F] dark:text-[#E8E5DE] tabular-nums">
                {overallPercent}%
              </span>
            </div>
          </div>

          {/* KPI 2 & 3 Row */}
          <div className="col-span-3 sm:col-span-2 xl:col-span-1 grid grid-cols-2 gap-3">
            <div
              onClick={() => {
                soundEngine.playSwitchClick();
                onNavigateView('timer');
              }}
              className="rounded-2xl p-4 border cursor-pointer hover:border-[#B45309] dark:hover:border-[#FACC15] transition-all flex flex-col justify-between active:scale-95"
              style={{
                backgroundColor: isLight ? '#FAFAFA' : '#1A1A1A',
                borderColor: isLight ? '#D8D0BE' : '#2E2D29'
              }}
              title="Open Focus Timer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold uppercase text-[#78736A] dark:text-[#A6A29A]">
                  Focus Today
                </span>
                <Timer className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FACC15]" />
              </div>
              <div className="text-lg font-mono font-extrabold text-[#2F2F2F] dark:text-[#E8E5DE] tabular-nums mt-1">
                {todayMinutes}m
              </div>
            </div>

            <div
              onClick={() => {
                soundEngine.playSwitchClick();
                onNavigateView('flashcards');
              }}
              className="rounded-2xl p-4 border cursor-pointer hover:border-[#15803D] dark:hover:border-[#4ADE80] transition-all flex flex-col justify-between active:scale-95"
              style={{
                backgroundColor: isLight ? '#FAFAFA' : '#1A1A1A',
                borderColor: isLight ? '#D8D0BE' : '#2E2D29'
              }}
              title="Review Due Flashcards"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold uppercase text-[#78736A] dark:text-[#A6A29A]">
                  Cards Ready
                </span>
                <Brain className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
              </div>
              <div className="text-lg font-mono font-extrabold text-[#15803D] dark:text-[#4ADE80] tabular-nums mt-1">
                {dueFlashcards.length}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          2. TODAY'S PRIORITY STUDY QUEUE (Only shown when active subjects exist)
          ========================================================================= */}
      {priorityMissions.length > 0 && (
        <div
          className="w-full rounded-3xl p-5 sm:p-6 border transition-colors space-y-4"
          style={{
            backgroundColor: isLight ? '#F4EFE2' : '#1A1A1A',
            borderColor: isLight ? '#D8D0BE' : '#2E2D29'
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[#B45309] text-[#F5F5F5] dark:bg-[#FACC15] dark:text-[#121212] font-bold flex items-center justify-center">
                <Zap className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-mono font-black uppercase tracking-wider text-[#B45309] dark:text-[#FACC15]">
                Today&apos;s Priority Study Queue
              </span>
            </div>
            <span className="text-[11px] font-mono text-[#78736A] dark:text-[#807C74]">
              {priorityMissions.length} Targeted Missions
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {priorityMissions.map(mission => (
              <div
                key={mission.stepNumber}
                onClick={() => {
                  soundEngine.playBookOpen();
                  onSelectSubject(mission.subjectId, mission.unitId);
                }}
                className="p-4 rounded-2xl border cursor-pointer hover:-translate-y-0.5 hover:border-[#B45309] dark:hover:border-[#FACC15] transition-all flex flex-col justify-between gap-3 group bg-[#FAFAFA] dark:bg-[#22211E] border-[#D8D0BE] dark:border-[#2E2D29]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-md bg-[#B45309]/10 dark:bg-[#FACC15]/10 text-[#B45309] dark:text-[#FACC15] border border-[#B45309]/25 dark:border-[#FACC15]/25">
                      STEP {mission.stepNumber}
                    </span>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#EAE4D5] dark:bg-[#1A1A1A] text-[#524F48] dark:text-[#A6A29A]">
                      {mission.badge}
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm font-sans font-bold text-[#2F2F2F] dark:text-[#E8E5DE] line-clamp-1 group-hover:text-[#B45309] dark:group-hover:text-[#FACC15] transition-colors">
                    {mission.title}
                  </div>
                  <div className="text-[11px] text-[#78736A] dark:text-[#A6A29A] line-clamp-1 font-mono">
                    {mission.reason}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-[#EAE4D5] dark:border-[#2E2D29] text-xs font-bold text-[#B45309] dark:text-[#FACC15]">
                  <span className="text-[11px] font-mono flex items-center gap-1.5 text-[#524F48] dark:text-[#A6A29A]">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: mission.accentColor }} />
                    {mission.subjectName}
                  </span>
                  <span className="flex items-center gap-1 group-hover:translate-x-1 transition-transform text-[11px]">
                    {mission.actionText}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          3. HARDCOVER SUBJECT LIBRARY HEADER
          ========================================================================= */}
      <div className="w-full flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-extrabold uppercase tracking-wider text-[#B45309] dark:text-[#FACC15] flex items-center gap-1.5">
            <BookOpen className="w-4 h-4" />
            <span>Hardcover Subject Library</span>
          </span>
          {displaySubjects.length > 0 && (
            <span className="text-xs font-mono text-[#78736A] dark:text-[#807C74]">
              (Sorted by Closest Exam First)
            </span>
          )}
        </div>

        {onOpenAddSubject && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playSwitchClick();
              onOpenAddSubject();
            }}
            className="px-3.5 py-1.5 rounded-xl border border-[#D8D0BE] dark:border-[#2E2D29] bg-[#F4EFE2] dark:bg-[#1A1A1A] hover:border-[#B45309] dark:hover:border-[#FACC15] text-[#2F2F2F] dark:text-[#E8E5DE] font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs active:scale-95"
          >
            <Plus className="w-4 h-4 text-[#B45309] dark:text-[#FACC15]" />
            <span>Add Subject</span>
          </button>
        )}
      </div>

      {/* =========================================================================
          4. EMPTY STATE (0 Subjects, 0%, 0 of 0 topics, 0 PDFs) OR 3D SHELF
          ========================================================================= */}
      {displaySubjects.length === 0 ? (
        <div
          className="w-full p-10 sm:p-14 text-center rounded-3xl border border-dashed flex flex-col items-center justify-center gap-4 transition-colors"
          style={{
            backgroundColor: isLight ? '#F4EFE2' : '#1A1A1A',
            borderColor: isLight ? '#D8D0BE' : '#2E2D29'
          }}
        >
          <div className="w-16 h-16 rounded-2xl bg-[#B45309]/10 dark:bg-[#FACC15]/10 border border-[#B45309]/25 dark:border-[#FACC15]/25 flex items-center justify-center">
            <Sparkles className="w-8 h-8 text-[#B45309] dark:text-[#FACC15]" />
          </div>

          <div className="space-y-1.5 max-w-md">
            <h3 className="text-xl sm:text-2xl font-display font-bold text-[#2F2F2F] dark:text-[#E8E5DE]">
              A Fresh Exam Shelf Awaits
            </h3>
            <p className="text-xs sm:text-sm font-sans text-[#524F48] dark:text-[#A6A29A] leading-relaxed">
              This exam profile starts completely clean with zero pre-filled subjects, topics, or stray PDFs.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono text-[#78736A] dark:text-[#A6A29A] tabular-nums">
            <span className="px-2.5 py-1 rounded-lg bg-[#EAE4D5] dark:bg-[#22211E] border border-[#D8D0BE] dark:border-[#2E2D29]">
              0 Subjects
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#EAE4D5] dark:bg-[#22211E] border border-[#D8D0BE] dark:border-[#2E2D29]">
              0% Syllabus Completed
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#EAE4D5] dark:bg-[#22211E] border border-[#D8D0BE] dark:border-[#2E2D29]">
              0 of 0 Topics
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#EAE4D5] dark:bg-[#22211E] border border-[#D8D0BE] dark:border-[#2E2D29]">
              {activePdfs.length} PDFs
            </span>
          </div>

          {onOpenAddSubject && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playSwitchClick();
                onOpenAddSubject();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#2F2F2F] text-[#F5F5F5] dark:bg-[#FACC15] dark:text-[#121212] font-sans font-bold text-xs sm:text-sm hover:opacity-95 shadow-md transition-all active:scale-95 mt-1 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create Your First Subject Book</span>
            </button>
          )}
        </div>
      ) : (
        <div
          className="grid gap-7 sm:gap-9 pt-2 items-stretch"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))' }}
        >
          {displaySubjects.map((subject, idx) => (
            <TactileSubjectBook
              key={subject.id}
              subject={subject}
              volumeIndex={idx}
              topics={activeTopics}
              onOpenBook={(subId, unitId) => onSelectSubject(subId, unitId)}
              onEditExamDate={sub => setEditingDateSubject(sub)}
              onEditSubject={onEditSubject}
              onUpdateSubjectColor={handleUpdateSubjectColor}
            />
          ))}
        </div>
      )}

      {/* 5. MODAL: EDIT EXAM TARGET DATE */}
      {editingDateSubject && (
        <EditExamDateModal
          subject={editingDateSubject}
          isOpen={!!editingDateSubject}
          onClose={() => setEditingDateSubject(null)}
          onSave={handleSaveExamDate}
        />
      )}
    </div>
  );
};
