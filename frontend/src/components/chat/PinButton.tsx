import { Pin } from 'lucide-react';
import { cn } from '../../utils/cn';
import { useAddPin, useRemovePin } from '../../hooks/usePins';

interface PinButtonProps {
  messageId: string;
  isPinned: boolean;
  canPin: boolean; // ADMIN/OWNER can pin
  canUnpin: boolean; // ADMIN/OWNER or original pinner can unpin
  className?: string;
}

export function PinButton({ messageId, isPinned, canPin, canUnpin, className }: PinButtonProps) {
  const addPin = useAddPin();
  const removePin = useRemovePin();

  const handleClick = () => {
    if (isPinned && canUnpin) {
      removePin.mutate(messageId);
    } else if (!isPinned && canPin) {
      addPin.mutate(messageId);
    }
  };

  const isLoading = addPin.isPending || removePin.isPending;
  const canInteract = isPinned ? canUnpin : canPin;

  if (!canInteract) return null;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isLoading}
      className={cn(
        'inline-flex items-center justify-center w-6 h-6 rounded-full transition-all',
        isPinned
          ? 'text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:text-blue-600'
          : 'text-gray-400 opacity-0 group-hover:opacity-100 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-600',
        isLoading && 'opacity-50 cursor-not-allowed',
        className
      )}
      title={isPinned ? 'Unpin message' : 'Pin message'}
      aria-label={isPinned ? 'Unpin message' : 'Pin message'}
      aria-pressed={isPinned}
    >
      <Pin className="w-4 h-4 shrink-0" strokeWidth={2} />
    </button>
  );
}
