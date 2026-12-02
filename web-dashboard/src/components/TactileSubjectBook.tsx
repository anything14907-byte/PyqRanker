import React, { useState } from 'react';
import { SubjectMeta, SyllabusTopic } from '../types';
import { BOOK_CLOTH_COLORS, getBookClothColor } from '../utils/bookColors';
import { LiveCountdown } from './LiveCountdown';
import { soundEngine } from '../utils/soundEngine';
import {
  BookOpen,
  Calendar,
  Edit3,
  Layers,
  ChevronRight,
  Palette
} from 'lucide-react';
import {
  formatUnitDisplayName,
  getUnitShortBadge,
  getExamUrgencyColor,
  sortUnitsByNumber
} from '../utils/storageService';

interface TactileSubjectBookProps {
  subject: SubjectMeta;
  volumeIndex: number;
  topics: SyllabusTopic[];
  onOpenBook: (subjectId: string, unitId?: string) => void;
  onEditExamDate: (subject: SubjectMeta) => void;
  onEditSubject?: (subject: SubjectMeta) => void;
  onUpdateSubjectColor: (subjectId: string, colorHex: string) => void;
}

export const TactileSubjectBook: React.FC<TactileSubjectBookProps> = ({
  subject,
  volumeIndex,
  topics,
  onOpenBook,
  onEditExamDate,
  onEditSubject,
  onUpdateSubjectColor
}) => {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const cloth = getBookClothColor(subject.accentColor);

  // Subject topics & mastery counts (strictly scoped to subject.id)
  const subTopics = topics.filter(t => t.subjectId === subject.id);
  const totalTopics = subTopics.length;
  const completedTopics = subTopics.filter(t => t.completed).length;
  const weakCount = subTopics.filter(t => t.mastery === 'weak').length;
  const okayCount = subTopics.filter(t => t.mastery === 'okay').length;
  const strongCount = subTopics.filter(t => t.mastery === 'strong').length;
  const progressPct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

  // Metallic Foil Volume Number: VOL. 01
  const volumeBadge = `VOL. ${String(volumeIndex + 1).padStart(2, '0')}`;

  // Chapters sorted strictly 1, 2, 3, 4...
  const units = sortUnitsByNumber(subject.units || []);

  // Exam urgency scale
  const examUrgency = subject.examDate ? getExamUrgencyColor(subject.examDate) : null;
  const hasExamDate = !!(examUrgency && examUrgency.hasDate && examUrgency.fractionalDays > 0);
  const isPast = !!(examUrgency && examUrgency.hasDate && examUrgency.fractionalDays <= 0);

  let urgencyAccent = '#A6A29A';
  let isCriticallyUrgent = false;

  if (hasExamDate) {
    if (examUrgency.fractionalDays > 15) {
      urgencyAccent = '#4ADE80';
    } else if (examUrgency.fractionalDays >= 5) {
      urgencyAccent = '#FACC15';
    } else {
      urgencyAccent = '#FB923C';
      isCriticallyUrgent = true;
    }
  } else if (isPast) {
    urgencyAccent = '#78736A';
  }

  // Synchronized 3D Book Opening Choreography + Realistic Web Audio Foley
  const handleBookClick = (unitId?: string) => {
    if (isOpening) return;
    setIsOpening(true);
    soundEngine.playBookOpen();
    setTimeout(() => {
      onOpenBook(subject.id, unitId);
      setIsOpening(false);
    }, 440);
  };

  return (
    <div
      className="relative group select-none w-full flex flex-col justify-end"
      style={{ perspective: '1600px' }}
    >
      {/* 3D HARDCOVER BOOK BODY (Fixed Uniform 430px Height) */}
      <div
        className={`relative w-full rounded-r-2xl rounded-l-md cursor-pointer flex transition-all duration-300 ease-out ${
          isOpening
            ? '-translate-y-[10px] scale-[1.03]'
            : 'hover:-translate-y-2 hover:[transform:rotateY(-8deg)]'
        }`}
        style={{
          transformStyle: 'preserve-3d',
          height: '430px',
          minHeight: '430px',
          maxHeight: '430px',
          boxShadow: isOpening
            ? '18px 30px 48px -10px rgba(0, 0, 0, 0.55), 4px 8px 14px rgba(0, 0, 0, 0.3)'
            : '10px 20px 32px -10px rgba(0, 0, 0, 0.45), 2px 4px 8px rgba(0, 0, 0, 0.25)'
        }}
        onClick={() => handleBookClick()}
      >
        {/* Tactile Embossed Spine & Hinge Groove */}
        <div
          className="w-7 sm:w-8 shrink-0 rounded-l-md flex flex-col items-center justify-between py-5 border-r border-black/35 relative z-30 h-full"
          style={{
            backgroundColor: cloth.spineHex,
            backgroundImage:
              'linear-gradient(to right, rgba(0,0,0,0.55) 0%, transparent 38%, rgba(255,255,255,0.14) 76%, rgba(0,0,0,0.3) 100%)',
            boxShadow: 'inset 5px 0 10px rgba(0,0,0,0.45)'
          }}
        >
          <span
            className="text-[9px] font-mono font-bold tracking-widest uppercase opacity-85 writing-mode-vertical rotate-180"
            style={{ color: cloth.foilColor }}
          >
            {volumeBadge}
          </span>

          <div className="flex flex-col gap-8 w-full px-1">
            <div className="h-[1.5px] bg-black/45" />
            <div className="h-[1.5px] bg-black/45" />
            <div className="h-[1.5px] bg-black/45" />
          </div>

          <span
            className="text-[10px] font-mono font-extrabold tracking-wider writing-mode-vertical rotate-180 truncate max-h-[80px]"
            style={{ color: cloth.foilColor }}
          >
            {subject.code || 'VOLUME'}
          </span>
        </div>

        {/* Cover Stage Wrapper holding Inner Cream Flyleaf + Hinged 3D Front Cover */}
        <div className="flex-1 relative h-full" style={{ transformStyle: 'preserve-3d' }}>
          {/* Inner Cream Flyleaf Revealed During 3D Cover Swing */}
          <div
            className="absolute inset-0 rounded-r-xl p-6 flex flex-col justify-between border-y border-r border-[#D8D0BE]"
            style={{
              backgroundColor: '#F4EFE2',
              boxShadow: 'inset 8px 0 18px rgba(47,47,47,0.12)'
            }}
          >
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#B45309]">
              {volumeBadge} • Opening Spread
            </div>
            <div className="space-y-1.5">
              <div className="text-xl font-display font-bold text-[#2F2F2F] leading-tight">
                {subject.name}
              </div>
              <div className="text-xs font-mono text-[#78736A]">
                {units.length} Chapters • {totalTopics} Topics
              </div>
            </div>
            <div className="h-[2px] w-16 bg-[#B45309]/40 rounded-full" />
          </div>

          {/* Hinged Front Hardcover Panel (Rotates -165deg in 3D on open) */}
          <div
            className="relative w-full h-full rounded-r-xl p-4 sm:p-5 flex flex-col justify-between z-20 border-y border-r border-white/10 overflow-hidden"
            style={{
              backgroundColor: cloth.hex,
              backgroundImage:
                'radial-gradient(circle at 80% 20%, rgba(255,255,255,0.13) 0%, transparent 60%), linear-gradient(135deg, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.2) 100%)',
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.22), inset -2px 0 4px rgba(0,0,0,0.32)',
              transformOrigin: 'left center',
              backfaceVisibility: 'hidden',
              transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
              transform: isOpening ? 'rotateY(-165deg)' : 'rotateY(0deg)'
            }}
          >
            {/* Color Swatch Picker */}
            {showColorPicker && (
              <div
                onClick={e => e.stopPropagation()}
                className="absolute top-14 left-4 right-4 z-40 p-2.5 rounded-xl bg-[#1A1A1A] border border-[#2E2D29] shadow-2xl flex flex-wrap gap-2 items-center justify-center animate-fade-in"
              >
                {BOOK_CLOTH_COLORS.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onUpdateSubjectColor(subject.id, c.hex);
                      setShowColorPicker(false);
                    }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-125 ${
                      subject.accentColor === c.hex ? 'border-[#FACC15] scale-110 shadow-md' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.name}
                  />
                ))}
              </div>
            )}

            {/* ZONE 1: HEADER ZONE (104px fixed) */}
            <div className="h-[104px] min-h-[104px] max-h-[104px] flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/15">
                <div className="flex items-center gap-2">
                  <span
                    className="text-[10.5px] font-mono font-black tracking-widest uppercase px-2 py-0.5 rounded bg-black/30"
                    style={{ color: cloth.foilColor }}
                  >
                    {volumeBadge}
                  </span>
                  {subject.code && (
                    <span className="text-[10px] font-mono font-bold text-white/75 truncate max-w-[85px]">
                      {subject.code}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      soundEngine.playSwitchClick();
                      setShowColorPicker(!showColorPicker);
                    }}
                    className="p-1.5 rounded-lg bg-black/25 hover:bg-black/45 text-white/80 hover:text-white transition-colors"
                    title="Change Book-Cloth Color"
                  >
                    <Palette className="w-3.5 h-3.5" />
                  </button>

                  {onEditSubject && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        soundEngine.playSwitchClick();
                        onEditSubject(subject);
                      }}
                      className="p-1.5 rounded-lg bg-black/25 hover:bg-black/45 text-white/80 hover:text-white transition-colors"
                      title="Edit Subject Name & Settings"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="my-auto pt-1">
                <h3
                  className="text-lg sm:text-xl font-display font-bold text-[#FAFAFA] tracking-tight leading-snug line-clamp-2 break-words"
                  style={{ textShadow: '0 2px 4px rgba(0,0,0,0.45)' }}
                  title={subject.name}
                >
                  {subject.name}
                </h3>

                <div className="flex items-center gap-2 mt-1 text-[11px] text-white/80 font-mono tabular-nums">
                  <Layers className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                  <span>{units.length} Chapters</span>
                  <span>•</span>
                  <span>{totalTopics} Topics</span>
                </div>
              </div>
            </div>

            {/* ZONE 2: 2-ROW RECESSED CHRONOMETER TIMER BAND (78px fixed, zero truncation) */}
            <div
              onClick={e => {
                e.stopPropagation();
                soundEngine.playSwitchClick();
                onEditExamDate(subject);
              }}
              className="w-full h-[78px] min-h-[78px] max-h-[78px] px-3 py-2 rounded-xl cursor-pointer transition-all duration-200 group/band hover:scale-[1.01] active:scale-[0.99] flex flex-col justify-between overflow-hidden"
              style={{
                backgroundColor: 'rgba(18, 18, 18, 0.52)',
                borderLeft: `4px solid ${urgencyAccent}`,
                boxShadow: 'inset 0 2px 5px rgba(0, 0, 0, 0.4)'
              }}
              title="Click to edit exam target date & time"
            >
              {/* Row 1: Full Uncut Exam Date + Edit Date */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${isCriticallyUrgent ? 'animate-pulse' : ''}`}
                    style={{
                      backgroundColor: urgencyAccent,
                      boxShadow: `0 0 8px ${urgencyAccent}`
                    }}
                  />
                  <span className="text-[10.5px] font-mono font-bold text-[#FAFAFA] whitespace-nowrap overflow-visible flex items-center gap-1">
                    <Calendar className="w-3 h-3 opacity-75 shrink-0" />
                    <span>
                      {hasExamDate
                        ? examUrgency.formattedExamDate
                        : isPast
                        ? 'Exam Finished'
                        : 'No Target Date Set'}
                    </span>
                  </span>
                </div>

                <span className="text-[10px] font-mono font-bold text-white/55 group-hover/band:text-[#FACC15] flex items-center gap-1 shrink-0 transition-colors">
                  <span>Edit Date</span>
                  <span>✎</span>
                </span>
              </div>

              {/* Row 2: Centered Recessed Countdown Clock */}
              <div
                className="w-full py-1 px-2 rounded-lg font-mono text-[11px] sm:text-xs font-black tracking-wider tabular-nums flex items-center justify-center"
                style={{
                  backgroundColor: 'rgba(18, 18, 18, 0.6)',
                  color: urgencyAccent
                }}
              >
                {hasExamDate ? (
                  <LiveCountdown examDate={subject.examDate} compact={true} />
                ) : isPast ? (
                  <span className="text-[#A6A29A] font-bold">Exam Finished</span>
                ) : (
                  <span className="text-[#FACC15] font-bold">+ Set Target Countdown</span>
                )}
              </div>
            </div>

            {/* ZONE 3: MASTERY BAR & OPEN BOOK CTA (108px fixed) */}
            <div className="h-[108px] min-h-[108px] max-h-[108px] pt-2 border-t border-white/15 flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-[#FAFAFA] font-bold">{progressPct}% Mastered</span>
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className="px-1.5 py-0.5 rounded bg-black/30 text-[#FB923C]" title="Weak topics">
                    {weakCount} W
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-black/30 text-[#FACC15]" title="Okay topics">
                    {okayCount} O
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-black/30 text-[#4ADE80]" title="Strong topics">
                    {strongCount} S
                  </span>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden flex">
                {totalTopics > 0 ? (
                  <>
                    <div
                      className="h-full bg-[#4ADE80] transition-all duration-500"
                      style={{ width: `${(strongCount / totalTopics) * 100}%` }}
                    />
                    <div
                      className="h-full bg-[#FACC15] transition-all duration-500"
                      style={{ width: `${(okayCount / totalTopics) * 100}%` }}
                    />
                    <div
                      className="h-full bg-[#FB923C] transition-all duration-500"
                      style={{ width: `${(weakCount / totalTopics) * 100}%` }}
                    />
                  </>
                ) : (
                  <div className="h-full bg-white/15 w-full" />
                )}
              </div>

              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  handleBookClick();
                }}
                className="w-full h-[38px] rounded-xl bg-black/40 hover:bg-black/60 active:scale-95 text-[#FAFAFA] font-sans font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm"
              >
                <BookOpen className="w-4 h-4 text-[#FACC15]" />
                <span>{isOpening ? 'Opening Volume...' : 'Open Book'}</span>
                <ChevronRight className="w-4 h-4 opacity-75 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>

        {/* 3D Stacked Paper Block Edge */}
        <div
          className="w-5 shrink-0 rounded-r-md border-y border-r border-stone-400/40 h-full"
          style={{
            background: 'repeating-linear-gradient(90deg, #F4EFE2, #F4EFE2 2px, #EAE4D5 2px, #EAE4D5 4px)',
            boxShadow:
              'inset 3px 0 5px rgba(26,26,26,0.22), 2px 0 0 #D8D0BE, 3px 0 0 #C4BAA6, 5px 0 0 #D8D0BE, 6px 0 0 #C4BAA6'
          }}
        />

        {/* Crisp Die-Cut Side Chapter Tabs (Ch 1 - Ch 4) */}
        <aside
          aria-label="Chapter navigation tabs"
          className="absolute -right-7 top-4 bottom-4 max-h-[360px] flex flex-col justify-start gap-1.5 z-20 overflow-hidden"
        >
          {units.slice(0, 4).map((u, uIdx) => (
            <button
              key={u.id}
              type="button"
              onClick={e => {
                e.stopPropagation();
                handleBookClick(u.id);
              }}
              className="px-1.5 py-1 rounded-r-md text-[10px] font-mono font-extrabold border-y border-r transition-all hover:translate-x-1 active:scale-95 shadow-md text-[#2F2F2F] shrink-0"
              style={{
                backgroundColor: uIdx % 2 === 0 ? '#FDE68A' : '#FED7AA',
                borderColor: '#B45309',
                boxShadow: '2px 2px 5px rgba(0,0,0,0.2)'
              }}
              title={`Open ${formatUnitDisplayName(u)}`}
            >
              <span>{getUnitShortBadge(u)}</span>
            </button>
          ))}
          {units.length > 4 && (
            <span
              className="text-[9px] font-mono font-extrabold text-[#FACC15] bg-[#1A1A1A] px-1 py-0.5 rounded-sm shadow-xs border border-[#FACC15]/40 ml-0.5 text-center shrink-0"
              title={`${units.length - 4} more chapters`}
            >
              +{units.length - 4}
            </span>
          )}
        </aside>
      </div>
    </div>
  );
};
