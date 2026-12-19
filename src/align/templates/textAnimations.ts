export const TEXT_ANIMATIONS = [
  { id: 'cursor-scramble', name: 'Cursor Scramble', module: 'cursorScramble', className: 'CursorScramble', css: 'cursor-scramble' },
  { id: 'proofread', name: 'Proofread', module: 'proofread', className: 'Proofread', css: 'proofread' },
  { id: 'telegram', name: 'Telegram', module: 'telegram', className: 'Telegram', css: 'telegram' },
  { id: 'loupe', name: 'Loupe', module: 'loupe', className: 'Loupe', css: 'loupe' },
  { id: 'overtype', name: 'Overtype', module: 'overtype', className: 'Overtype', css: 'overtype' },
  { id: 'autocomplete', name: 'Autocomplete', module: 'autocomplete', className: 'Autocomplete', css: 'autocomplete' },
  { id: 'multi-cursor', name: 'Multi-cursor', module: 'multiCursor', className: 'MultiCursor', css: 'multi-cursor' },
  { id: 'swipe', name: 'Swipe', module: 'swipe', className: 'Swipe', css: 'swipe' },
  { id: 't9', name: 'T9', module: 't9', className: 'T9', css: 't9' },
  { id: 'find-all', name: 'Find All', module: 'findAll', className: 'FindAll', css: 'find-all' },
  { id: 'collaborators', name: 'Collaborators', module: 'collaborators', className: 'Collaborators', css: 'collaborators' },
  { id: 'live-captions', name: 'Live Captions', module: 'liveCaptions', className: 'LiveCaptions', css: 'live-captions' },
  { id: 'voice-note', name: 'Voice Note', module: 'voiceNote', className: 'VoiceNote', css: 'voice-note' },
  { id: 'speed-reader', name: 'Speed Reader', module: 'speedReader', className: 'SpeedReader', css: 'speed-reader' },
  { id: 'screen-reader', name: 'Screen Reader', module: 'screenReader', className: 'ScreenReader', css: 'screen-reader' },
  { id: 'filament', name: 'Filament', module: 'filament', className: 'Filament', css: 'filament' },
  { id: 'photocopy', name: 'Photocopy', module: 'photocopy', className: 'Photocopy', css: 'photocopy' },
  { id: 'photon', name: 'Photon', module: 'photon', className: 'Photon', css: 'photon' },
  { id: 'caustics', name: 'Caustics', module: 'caustics', className: 'Caustics', css: 'caustics' },
] as const;

export type TextAnimationId = typeof TEXT_ANIMATIONS[number]['id'];
export const isTextAnimation = (id: string): id is TextAnimationId =>
  TEXT_ANIMATIONS.some(effect => effect.id === id);
