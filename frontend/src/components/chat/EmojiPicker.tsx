import { memo, useState, useCallback, useRef, useEffect } from 'react';

const EMOJI_CATEGORIES = [
  {
    name: 'Smileys',
    icon: '😀',
    emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '🥲', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🫡', '🤐', '🤨', '😐', '😑', '😶', '🫥', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🥴', '😵', '🤯', '🥳', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬'],
  },
  {
    name: 'Gestures',
    icon: '👋',
    emojis: ['👋', '🤚', '🖐️', '✋', '🖖', '🫱', '🫲', '🫳', '🫴', '👌', '🤌', '🤏', '✌️', '🤞', '🫰', '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️', '🫵', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '🫶', '👐', '🤲', '🤝', '🙏', '💪', '🦾'],
  },
  {
    name: 'Hearts',
    icon: '❤️',
    emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '❤️‍🩹', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '♥️', '🫀'],
  },
  {
    name: 'Objects',
    icon: '🎉',
    emojis: ['🎉', '🎊', '🎈', '🎁', '🎀', '🏆', '🏅', '🥇', '🥈', '🥉', '⚽', '🏀', '🎮', '🎯', '🎲', '🔔', '🎵', '🎶', '🎤', '🎧', '📱', '💻', '⌨️', '🖥️', '📷', '📹', '🔍', '💡', '📚', '📝', '✏️', '📌', '📎', '🔗', '⏰', '🗓️'],
  },
  {
    name: 'Food',
    icon: '🍕',
    emojis: ['🍕', '🍔', '🍟', '🌭', '🍿', '🧂', '🥚', '🍳', '🥞', '🧇', '🥓', '🥩', '🍗', '🍖', '🌮', '🌯', '🥗', '🍝', '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🍤', '🍙', '🍚', '🎂', '🍰', '🧁', '🍩', '🍪', '🍫', '🍬', '☕', '🍵', '🧃', '🥤', '🍷', '🍻'],
  },
  {
    name: 'Nature',
    icon: '🌸',
    emojis: ['🌸', '💐', '🌹', '🌺', '🌻', '🌼', '🌷', '🌱', '🪴', '🌲', '🌳', '🌴', '🌵', '🍁', '🍂', '🍃', '☀️', '🌤️', '⛅', '🌥️', '🌦️', '🌧️', '⛈️', '🌩️', '🌈', '⭐', '🌟', '✨', '🔥', '💧', '🌊', '🐶', '🐱', '🐭', '🐼', '🦊', '🦁', '🐯', '🦄', '🐝'],
  },
  {
    name: 'Travel',
    icon: '✈️',
    emojis: ['✈️', '🚀', '🛸', '🚗', '🚕', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🛻', '🚚', '🚅', '🚂', '🛶', '⛵', '🚤', '🛥️', '🗺️', '🏔️', '⛰️', '🌋', '🗻', '🏕️', '🏖️', '🏜️', '🏝️', '🏞️', '🗼', '🗽', '🏠', '🏢', '🏥', '🏫'],
  },
  {
    name: 'Flags',
    icon: '🏁',
    emojis: ['🏁', '🚩', '🎌', '🏴', '🏳️', '🇺🇸', '🇬🇧', '🇫🇷', '🇩🇪', '🇯🇵', '🇰🇷', '🇨🇳', '🇻🇳', '🇹🇭', '🇮🇳', '🇧🇷', '🇦🇺', '🇨🇦', '🇪🇸', '🇮🇹', '🇷🇺', '🇲🇽', '🇵🇭', '🇮🇩', '🇸🇬'],
  },
];

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '👏', '🎉'];

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
  position?: 'top' | 'bottom';
}

export const EmojiPicker = memo(function EmojiPicker({ onSelect, onClose, position = 'top' }: EmojiPickerProps) {
  const [selectedCategory, setSelectedCategory] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleEmojiClick = useCallback((emoji: string) => {
    onSelect(emoji);
  }, [onSelect]);

  const filteredEmojis = searchQuery
    ? EMOJI_CATEGORIES.flatMap(c => c.emojis).filter(e => e.includes(searchQuery))
    : EMOJI_CATEGORIES[selectedCategory]?.emojis || [];

  return (
    <div
      ref={pickerRef}
      className={`absolute ${position === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'} right-0 z-50 w-80 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-600 overflow-hidden animate-slideUp`}
    >
      {/* Quick Reactions */}
      <div className="flex items-center gap-1 px-3 py-2 border-b border-gray-100 dark:border-gray-700">
        {QUICK_REACTIONS.map(emoji => (
          <button
            key={emoji}
            onClick={() => handleEmojiClick(emoji)}
            className="p-1.5 text-xl hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-all hover:scale-125 active:scale-95"
            title={emoji}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700">
        <input
          type="text"
          placeholder="Search emoji..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full px-3 py-1.5 text-sm bg-gray-100 dark:bg-gray-700 rounded-lg border-0 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-800 dark:text-gray-200 placeholder:text-gray-400"
          autoFocus
        />
      </div>

      {/* Category Tabs */}
      {!searchQuery && (
        <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-gray-100 dark:border-gray-700 overflow-x-auto no-scrollbar">
          {EMOJI_CATEGORIES.map((cat, i) => (
            <button
              key={cat.name}
              onClick={() => setSelectedCategory(i)}
              className={`p-1.5 text-lg rounded-lg transition-all shrink-0 ${
                selectedCategory === i
                  ? 'bg-indigo-100 dark:bg-indigo-900/50'
                  : 'hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
              title={cat.name}
            >
              {cat.icon}
            </button>
          ))}
        </div>
      )}

      {/* Emoji Grid */}
      <div className="h-56 overflow-y-auto p-2">
        {!searchQuery && (
          <div className="text-xs font-semibold text-gray-400 dark:text-gray-500 px-1 mb-1.5">
            {EMOJI_CATEGORIES[selectedCategory]?.name}
          </div>
        )}
        <div className="grid grid-cols-8 gap-0.5">
          {filteredEmojis.map((emoji, i) => (
            <button
              key={`${emoji}-${i}`}
              onClick={() => handleEmojiClick(emoji)}
              className="p-1.5 text-xl hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-all hover:scale-125 active:scale-90 text-center"
            >
              {emoji}
            </button>
          ))}
        </div>
        {filteredEmojis.length === 0 && searchQuery && (
          <div className="flex flex-col items-center justify-center h-full text-gray-400">
            <span className="text-3xl mb-2">🔍</span>
            <span className="text-sm">No emoji found</span>
          </div>
        )}
      </div>
    </div>
  );
});

// Compact inline reaction picker
export const QuickReactionBar = memo(function QuickReactionBar({ onSelect }: { onSelect: (emoji: string) => void }) {
  return (
    <div className="flex items-center gap-0.5 p-1 bg-white dark:bg-gray-800 rounded-full shadow-lg border border-gray-200 dark:border-gray-600">
      {QUICK_REACTIONS.map(emoji => (
        <button
          key={emoji}
          onClick={() => onSelect(emoji)}
          className="p-1 text-base hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-all hover:scale-125 active:scale-90"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
});
