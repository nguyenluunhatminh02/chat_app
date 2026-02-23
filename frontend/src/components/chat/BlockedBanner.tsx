import { Ban, AlertCircle } from 'lucide-react';
import { cn } from '../../utils/cn';

interface BlockedBannerProps {
  type: 'blocker' | 'blocked';
  userName?: string;
  onUnblock?: () => void;
  className?: string;
}

export function BlockedBanner({ type, userName, onUnblock, className }: BlockedBannerProps) {
  const isBlocker = type === 'blocker';

  return (
    <div className={cn(
      'px-4 py-3 bg-muted/50 border-t border-border flex items-center justify-between',
      className
    )}>
      <div className="flex items-center gap-3">
        {isBlocker ? (
          <Ban className="w-4 h-4 text-muted-foreground" />
        ) : (
          <AlertCircle className="w-4 h-4 text-muted-foreground" />
        )}
        <div>
          <p className="text-sm font-medium text-foreground">
            {isBlocker ? 'You blocked this person' : 'You cannot message this person'}
          </p>
          <p className="text-xs text-muted-foreground">
            {isBlocker
              ? `You won't be able to message each other or see each other's messages.`
              : `${userName || 'This person'} has restricted their messaging.`
            }
          </p>
        </div>
      </div>

      {isBlocker && onUnblock && (
        <button
          onClick={onUnblock}
          className="px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 rounded-md transition-colors"
        >
          Unblock
        </button>
      )}
    </div>
  );
}
