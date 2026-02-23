import { memo, useEffect, useState } from 'react';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useI18n } from '../../lib/i18n';

interface ConnectionStatusProps {
  isConnected: boolean;
}

export const ConnectionStatus = memo(function ConnectionStatus({ isConnected }: ConnectionStatusProps) {
  const { t } = useI18n();
  const [showBanner, setShowBanner] = useState(false);
  const [wasDisconnected, setWasDisconnected] = useState(false);

  useEffect(() => {
    if (!isConnected) {
      setShowBanner(true);
      setWasDisconnected(true);
    } else if (wasDisconnected) {
      const timer = setTimeout(() => {
        setShowBanner(false);
        setWasDisconnected(false);
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [isConnected, wasDisconnected]);

  if (!showBanner) return null;

  return (
    <div
      className={cn(
        'flex items-center justify-center gap-2 border-b px-4 py-2 text-sm font-medium transition-all',
        isConnected ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white',
      )}
    >
      {isConnected ? <CheckCircle2 className="h-4 w-4" /> : <LoaderCircle className="h-4 w-4 animate-spin" />}
      <span>{isConnected ? 'Connected' : t('errors.reconnecting')}</span>
    </div>
  );
});

interface OnlineIndicatorProps {
  isOnline: boolean;
  size?: 'sm' | 'md' | 'lg';
  showPulse?: boolean;
  className?: string;
}

export const OnlineIndicator = memo(function OnlineIndicator({
  isOnline,
  size = 'sm',
  showPulse = true,
  className,
}: OnlineIndicatorProps) {
  const sizeClasses = {
    sm: 'h-2.5 w-2.5',
    md: 'h-3 w-3',
    lg: 'h-4 w-4',
  };

  return (
    <span className={cn('relative inline-flex', className)}>
      <span
        className={cn(
          'rounded-full border-2 border-background',
          sizeClasses[size],
          isOnline ? 'bg-emerald-500' : 'bg-muted-foreground/60',
        )}
      />
      {isOnline && showPulse && (
        <span className={cn('absolute inset-0 animate-ping rounded-full bg-emerald-400/80', sizeClasses[size])} />
      )}
    </span>
  );
});

interface UserAvatarWithStatusProps {
  name: string;
  avatarUrl?: string | null;
  isOnline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const UserAvatarWithStatus = memo(function UserAvatarWithStatus({
  name,
  avatarUrl,
  isOnline = false,
  size = 'md',
}: UserAvatarWithStatusProps) {
  const sizeClasses = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-lg',
  };

  return (
    <div className="relative inline-flex shrink-0">
      {avatarUrl ? (
        <img src={avatarUrl} alt={name} className={cn('rounded-full object-cover ring-1 ring-border', sizeClasses[size])} loading="lazy" />
      ) : (
        <div
          className={cn(
            'flex items-center justify-center rounded-full bg-primary/15 font-semibold text-primary ring-1 ring-border',
            sizeClasses[size],
          )}
        >
          {name.charAt(0).toUpperCase()}
        </div>
      )}
      <span className="absolute -bottom-0.5 -right-0.5">
        <OnlineIndicator isOnline={isOnline} size={size === 'lg' ? 'md' : 'sm'} />
      </span>
    </div>
  );
});
