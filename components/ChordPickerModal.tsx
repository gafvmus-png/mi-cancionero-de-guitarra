import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CloseIcon } from './icons';
import { UI_STRINGS } from '../constants/es';
import { UserPrefs } from '../types';

interface ChordPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectChord: (chord: string) => void;
  prefs: UserPrefs;
}

const notesSharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const notesFlat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const QUALITIES = [
  { display: 'Mayor', value: '' },
  { display: 'Menor', value: 'm' },
  { display: 'Aum', value: 'aug' },
  { display: 'Dim', value: 'dim' },
  { display: 'Sus2', value: 'sus2' },
  { display: 'Sus4', value: 'sus4' },
];

const EXTENSIONS = ['7', 'maj7', '6', '9', 'add9', '11', '13'];

const BuilderSection: React.FC<{ title: string, children: React.ReactNode }> = ({ title, children }) => (
  <div className="mb-4">
    <h3 className="text-sm font-semibold text-slate-400 mb-2 uppercase tracking-wider">{title}</h3>
    <div className="flex flex-wrap gap-2">
      {children}
    </div>
  </div>
);

export const ChordPickerModal: React.FC<ChordPickerModalProps> = ({ isOpen, onClose, onSelectChord, prefs }) => {
  const [root, setRoot] = useState<string | null>(null);
  const [quality, setQuality] = useState<string>('');
  const [extensions, setExtensions] = useState<Set<string>>(new Set());
  const [bass, setBass] = useState<string | null>(null);

  const rootNotes = prefs.notation === 'flats' ? notesFlat : notesSharp;

  const builtChord = useMemo(() => {
    if (!root) return '';
    const extensionStr = EXTENSIONS.filter(ext => extensions.has(ext)).join('');
    const bassStr = bass ? `/${bass}` : '';
    return `${root}${quality}${extensionStr}${bassStr}`;
  }, [root, quality, extensions, bass]);

  const handleExtensionToggle = (ext: string) => {
    setExtensions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(ext)) {
        newSet.delete(ext);
      } else {
        // Conflicting extensions logic
        if (ext === '7' && newSet.has('maj7')) newSet.delete('maj7');
        if (ext === 'maj7' && newSet.has('7')) newSet.delete('7');
        if (ext === 'sus2' && newSet.has('sus4')) newSet.delete('sus4');
        if (ext === 'sus4' && newSet.has('sus2')) newSet.delete('sus2');
        newSet.add(ext);
      }
      return newSet;
    });
  };

  const resetBuilder = () => {
    setRoot(null);
    setQuality('');
    setExtensions(new Set());
    setBass(null);
  };
  
  const handleInsert = () => {
    if (builtChord) {
      onSelectChord(builtChord);
      onClose(); // Reset is handled by useEffect on isOpen change
    }
  };

  useEffect(() => {
    if (isOpen) {
      resetBuilder();
    }
  }, [isOpen]);

  const renderButton = (
    value: string,
    stateValue: string | null,
    setter: (val: string | null) => void,
    isToggle: boolean = false
  ) => {
    const isActive = isToggle ? stateValue === value : stateValue === value;
    return (
      <button
        onClick={() => {
            if (isToggle && stateValue === value) {
                setter(null);
            } else {
                setter(value);
            }
        }}
        className={`py-2 px-3 text-sm rounded-lg font-mono font-semibold transition-colors duration-150 min-w-[40px]
          ${isActive ? 'bg-sky-600 text-white scale-105' : 'bg-slate-700 text-slate-100 hover:bg-slate-600'}`}
      >
        {value || 'Maj'}
      </button>
    );
  };
  
  const renderToggleButton = (
    value: string,
    stateSet: Set<string>,
    handler: (val: string) => void,
  ) => {
    const isActive = stateSet.has(value);
    return (
      <button
        onClick={() => handler(value)}
        className={`py-2 px-3 text-sm rounded-lg font-mono font-semibold transition-colors duration-150
          ${isActive ? 'bg-sky-600 text-white scale-105' : 'bg-slate-700 text-slate-100 hover:bg-slate-600'}`}
      >
        {value}
      </button>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="chord-builder-title"
        >
          <motion.div
            className="bg-slate-800 rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col"
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            onClick={e => e.stopPropagation()}
          >
            <header className="flex items-center justify-between p-4 border-b border-slate-700 flex-shrink-0">
              <h2 id="chord-builder-title" className="text-lg font-semibold text-sky-400">{UI_STRINGS.CHORD_BUILDER_TITLE}</h2>
              <button onClick={onClose} className="p-1 rounded-full text-slate-400 hover:bg-slate-700" aria-label={UI_STRINGS.CLOSE_MODAL_ARIA_LABEL}>
                <CloseIcon />
              </button>
            </header>
            
            <div className="p-4 bg-slate-900/50 text-center flex-shrink-0">
              <span className="font-mono text-3xl font-bold text-white h-10 block">{builtChord || '...'}</span>
            </div>

            <div className="p-6 overflow-y-auto">
              <BuilderSection title={UI_STRINGS.CHORD_BUILDER_ROOT_NOTE}>
                {rootNotes.map(note => renderButton(note, root, setRoot))}
              </BuilderSection>
              
              <BuilderSection title={UI_STRINGS.CHORD_BUILDER_QUALITY}>
                {QUALITIES.map(q => renderButton(q.value, quality, setQuality))}
              </BuilderSection>

              <BuilderSection title={UI_STRINGS.CHORD_BUILDER_EXTENSIONS}>
                {EXTENSIONS.map(ext => renderToggleButton(ext, extensions, handleExtensionToggle))}
              </BuilderSection>

              <BuilderSection title={UI_STRINGS.CHORD_BUILDER_BASS}>
                {rootNotes.map(note => renderButton(note, bass, setBass, true))}
              </BuilderSection>
            </div>

            <footer className="flex justify-between items-center p-4 border-t border-slate-700 flex-shrink-0 bg-slate-800/50 rounded-b-xl">
              <button onClick={resetBuilder} className="px-4 py-2 text-sm font-semibold text-slate-200 bg-slate-600 hover:bg-slate-500 rounded-lg transition-colors">
                {UI_STRINGS.CHORD_BUILDER_CLEAR}
              </button>
              <button onClick={handleInsert} disabled={!builtChord} className="px-6 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors disabled:bg-slate-600 disabled:cursor-not-allowed">
                {UI_STRINGS.CHORD_BUILDER_INSERT}
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
