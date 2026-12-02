import React, { useState } from 'react';
import { SubjectFile } from '../types';
import { useTheme } from '../contexts/ThemeContext';
import { soundEngine } from '../utils/soundEngine';
import { 
  X, 
  Download, 
  ExternalLink, 
  Star, 
  CheckCircle2, 
  Circle, 
  FileText 
} from 'lucide-react';

interface PdfViewerModalProps {
  file: SubjectFile | null;
  onClose: () => void;
  onToggleImportant?: (id: string) => void;
  onToggleDone?: (id: string) => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  file,
  onClose,
  onToggleImportant,
  onToggleDone
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'liquid-light';
  const [isThemeColorSwapOn, setIsThemeColorSwapOn] = useState(true);
  const pdfVisualClass = !isLight && isThemeColorSwapOn ? 'pdf-night-swap' : 'pdf-day-normal';

  if (!file) return null;

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = file.dataUrl;
    link.download = file.name || 'document.pdf';
    link.click();
  };

  const handleOpenNewTab = () => {
    // Open in separate browser window/tab
    const win = window.open();
    if (win) {
      win.document.write(
        `<iframe src="${file.dataUrl}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#F5F5F5] dark:bg-[#121212] text-[#2F2F2F] dark:text-[#E8E5DE] animate-fade-in">
      
      {/* Header Bar */}
      <div className="h-16 px-4 sm:px-6 bg-[#F4EFE2] dark:bg-[#1A1A1A] border-b border-[#D8D0BE] dark:border-[#2E2D29] flex items-center justify-between gap-3 shrink-0">
        
        {/* Left: Title & Meta */}
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
          </div>

          <div className="overflow-hidden">
            <div className="truncate text-sm sm:text-base font-bold text-[#2F2F2F] dark:text-[#E8E5DE] max-w-[200px] sm:max-w-md">
              {file.name}
            </div>
            <div className="text-[11px] text-[#78736A] dark:text-[#A6A29A] flex items-center gap-2">
              {file.year && <span className="text-[#15803D] dark:text-[#4ADE80] font-mono font-bold">{file.year}</span>}
              {file.examType && <span>• {file.examType}</span>}
              {file.date && <span>• {file.date}</span>}
              <span>• {(file.size / 1024).toFixed(0)} KB</span>
            </div>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          {/* Theme Color Swap Toggle Pill */}
          <button
            type="button"
            onPointerDown={() => soundEngine.playSwitchClick()}
            onClick={() => setIsThemeColorSwapOn(prev => !prev)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold border transition-all active:scale-95 ${
              isThemeColorSwapOn
                ? 'bg-[#15803D] text-[#F5F5F5] dark:bg-[#4ADE80] dark:text-[#121212] border-transparent shadow-sm'
                : 'bg-[#EAE4D5] dark:bg-[#22211E] border-[#D8D0BE] dark:border-[#2E2D29] text-[#2F2F2F] dark:text-[#E8E5DE]'
            }`}
            title="Swap white PDF paper to black with white text in Night Mode (Light Mode remains untouched)"
          >
            🌓 Theme Color Swap: {isThemeColorSwapOn ? 'ON' : 'OFF'}
          </button>
          
          {/* Important */}
          {onToggleImportant && (
            <button
              onClick={() => onToggleImportant(file.id)}
              className={`p-2 rounded-xl border transition-colors ${
                file.isImportant 
                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' 
                  : 'bg-white/5 text-white/60 border-white/10 hover:text-white hover:bg-white/10'
              }`}
              title={file.isImportant ? 'Unmark Important' : 'Mark as Important'}
            >
              <Star className={`w-4 h-4 ${file.isImportant ? 'fill-amber-400' : ''}`} />
            </button>
          )}

          {/* Done */}
          {onToggleDone && (
            <button
              onClick={() => onToggleDone(file.id)}
              className={`p-2 rounded-xl border transition-colors ${
                file.isDone 
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' 
                  : 'bg-white/5 text-white/60 border-white/10 hover:text-white hover:bg-white/10'
              }`}
              title={file.isDone ? 'Mark as Not Done' : 'Mark as Done'}
            >
              {file.isDone ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
            </button>
          )}

          {/* Open in new tab */}
          <button
            onClick={handleOpenNewTab}
            className="p-2 rounded-xl bg-white/5 text-white/70 hover:text-white hover:bg-white/10 border border-white/10 transition-colors hidden sm:block"
            title="Open full page in new tab"
          >
            <ExternalLink className="w-4 h-4" />
          </button>

          {/* Download */}
          <button
            onClick={handleDownload}
            className="p-2 rounded-xl bg-white/5 text-white/70 hover:text-white hover:bg-white/10 border border-white/10 transition-colors"
            title="Download PDF"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Close */}
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-red-500/30 text-white hover:text-red-400 border border-white/20 transition-colors ml-2"
            title="Close viewer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

      </div>

      {/* Main PDF Embed Container */}
      <div className={`flex-1 w-full h-full p-2 sm:p-4 flex items-center justify-center ${
        !isLight && isThemeColorSwapOn ? 'bg-[#000000]' : 'bg-[#F5F5F5] dark:bg-[#121212]'
      }`}>
        <div className={`pdf-visual-frame w-full h-full rounded-xl overflow-hidden border border-[#D8D0BE] dark:border-[#2E2D29] shadow-2xl ${pdfVisualClass}`}>
          <iframe
            src={`${file.dataUrl}#toolbar=0&navpanes=0&view=FitH`}
            title={file.name}
            className="w-full h-full border-0"
          />
        </div>
      </div>

    </div>
  );
};
