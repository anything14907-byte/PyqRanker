import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Timer,
  Brain,
  Video,
  FileText,
  Database,
  Library
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { StudioLampSwitch } from './StudioLampSwitch';
import { soundEngine } from '../utils/soundEngine';

export type MainNavView =
  | 'today'
  | 'syllabus'
  | 'pyqs'
  | 'timer'
  | 'flashcards'
  | 'vault'
  | 'pdf'
  | 'overview'
  | 'workspace';

interface NavbarProps {
  currentView: MainNavView;
  onSelectView: (view: MainNavView) => void;
  onOpenBackup: () => void;
  onOpenAddSubject?: () => void;
  onOpenInstallApp?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onSelectView,
  onOpenBackup
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'liquid-light';
  const [isMuted, setIsMuted] = useState<boolean>(() => soundEngine.isMuted());

  useEffect(() => {
    return soundEngine.subscribeMute(setIsMuted);
  }, []);

  const navItems: { id: MainNavView; label: string; icon: React.ReactNode }[] = [
    { id: 'today', label: 'Bookshelf', icon: <Library className="w-3.5 h-3.5" /> },
    { id: 'syllabus', label: 'Open Book', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'timer', label: 'Focus Timer', icon: <Timer className="w-3.5 h-3.5" /> },
    { id: 'flashcards', label: 'Flashcards', icon: <Brain className="w-3.5 h-3.5" /> },
    { id: 'vault', label: 'Vault', icon: <Video className="w-3.5 h-3.5" /> },
    { id: 'pdf', label: 'PDF Studio', icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  const handleNavClick = (view: MainNavView) => {
    onSelectView(view);
  };

  return (
    <header
      className="sticky top-0 z-40 w-full max-w-[100vw] border-b print:hidden transition-colors select-none"
      style={{
        backgroundColor: isLight ? '#F4EFE2' : '#121212',
        borderColor: isLight ? '#D8D0BE' : '#2E2D29',
        boxShadow: isLight
          ? '0 1px 0 rgba(250, 250, 250, 0.7), 0 4px 16px rgba(47, 47, 47, 0.04)'
          : '0 4px 20px rgba(0, 0, 0, 0.45)'
      }}
    >
      <div className="w-full px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-4">

        {/* LEFT: 2026 Editorial Studio Mark */}
        <div
          onPointerDown={() => soundEngine.playSwitchClick()}
          onClick={() => handleNavClick('today')}
          className="flex items-center gap-2.5 cursor-pointer select-none group shrink-0"
          title="Study OS — 2026 Academic Studio"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#B45309] via-[#524F48] to-[#D97706] dark:from-[#FACC15] dark:via-[#4ADE80] dark:to-[#EAB308] p-[1.5px] shadow-sm group-hover:scale-105 transition-transform">
            <div className="w-full h-full bg-[#1A1A1A] rounded-[10px] flex items-center justify-center">
              <BookOpen className="w-4 h-4 text-[#FACC15]" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-lg sm:text-xl font-display italic font-bold tracking-tight text-[#2F2F2F] dark:text-[#E8E5DE]">
              Study<span className="not-italic font-serif font-extrabold text-[#B45309] dark:text-[#FACC15]">OS</span>
            </span>
            <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/12 text-[#B45309] dark:text-[#FACC15] border border-[#D8D0BE] dark:border-[#2E2D29] tracking-widest uppercase">
              Studio 26
            </span>
          </div>
        </div>

        {/* CENTER: Floating Pill-Segmented Navigation */}
        <nav className="hidden md:flex flex-1 justify-center items-center min-w-0">
          <div
            className="flex items-center gap-1 p-1 rounded-2xl border shrink-0 transition-colors"
            style={{
              backgroundColor: isLight ? '#EAE4D5' : '#1A1A1A',
              borderColor: isLight ? '#D8D0BE' : '#2E2D29'
            }}
          >
            {navItems.map(item => {
              const isActive =
                currentView === item.id ||
                (item.id === 'syllabus' && currentView === ('workspace' as MainNavView));
              return (
                <button
                  key={item.id}
                  type="button"
                  onPointerDown={() => soundEngine.playSwitchClick()}
                  onClick={() => handleNavClick(item.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-sans font-bold flex items-center gap-1.5 transition-all duration-200 shrink-0 active:scale-95 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#2F2F2F] text-[#F5F5F5] dark:bg-[#FACC15] dark:text-[#121212] shadow-sm'
                      : 'text-[#524F48] dark:text-[#A6A29A] hover:text-[#2F2F2F] dark:hover:text-[#E8E5DE] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className={isActive ? 'text-[#FACC15] dark:text-[#121212]' : 'opacity-75'}>
                    {item.icon}
                  </span>
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* RIGHT: Studio Utility Controls (Backup, Sound Mute/Unmute, Day/Night Switch) */}
        <div className="flex items-center gap-2 shrink-0">

          {/* Backup Pill */}
          <button
            type="button"
            onPointerDown={() => soundEngine.playSwitchClick()}
            onClick={() => onOpenBackup()}
            className="px-3 py-1.5 rounded-xl border border-[#D8D0BE] dark:border-[#2E2D29] bg-[#EAE4D5] dark:bg-[#1A1A1A] hover:border-[#B45309] dark:hover:border-[#FACC15] text-[#2F2F2F] dark:text-[#E8E5DE] text-xs font-mono font-bold transition-all flex items-center gap-1.5 active:scale-95 shadow-xs whitespace-nowrap"
            title="Import or Export Study OS JSON Backup"
          >
            <Database className="w-3.5 h-3.5 text-[#B45309] dark:text-[#FACC15]" />
            <span className="hidden lg:inline whitespace-nowrap">Backup</span>
          </button>

          {/* Prominent Sound Mute / Unmute Pill */}
          <button
            type="button"
            onPointerDown={() => soundEngine.toggleMute()}
            onClick={(e) => {
              if (e.detail === 0) soundEngine.toggleMute();
            }}
            className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold transition-all flex items-center gap-1.5 active:scale-95 shadow-xs whitespace-nowrap ${
              !isMuted
                ? 'border-[#15803D]/40 dark:border-[#4ADE80]/40 bg-[#15803D]/10 dark:bg-[#4ADE80]/10 text-[#15803D] dark:text-[#4ADE80]'
                : 'border-[#D8D0BE] dark:border-[#2E2D29] bg-[#EAE4D5] dark:bg-[#1A1A1A] text-[#78736A] dark:text-[#807C74]'
            }`}
            title={isMuted ? 'Unmute interactive studio sounds' : 'Mute all studio sound effects'}
            aria-label={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? (
              <span className="whitespace-nowrap">🔇 Muted</span>
            ) : (
              <span className="whitespace-nowrap">🔊 Sound</span>
            )}
          </button>

          {/* Studio Lamp Day / Night Switch */}
          <StudioLampSwitch />
        </div>

      </div>
    </header>
  );
};
