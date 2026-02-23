import { memo, useMemo } from 'react';
import { cn } from '../../utils/cn';
import { formatTime } from '../../utils/helpers';
import type { User } from '../../types';
import { DevBoundary } from '../DevTools';
import { useQuery } from '@tanstack/react-query';
import * as api from '../../lib/api';
import type { PresenceResponse } from '../../lib/api';
import { UnreadBadge } from './UnreadBadge';
import { useUnreadCount } from '../../hooks/useReads';
import { Users } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';

interface ConversationItemProps {
  id: string;
  title?: string;
  avatarUrl?: string | null;
  type: 'DIRECT' | 'GROUP';
  members: { userId: string }[];
  lastMessage?: {
    content: string;
    createdAt: string;
    user: User;
  };
  isSelected: boolean;
  onClick: () => void;
  users: User[];
  currentUserId: string;
}

export const ConversationItem = memo(function ConversationItem({
  id,
  title,
  avatarUrl,
  type,
  members,
  lastMessage,
  isSelected,
  onClick,
  users,
  currentUserId,
}: ConversationItemProps) {
  const otherUserId = useMemo(
    () =>
      type === 'DIRECT'
        ? members.find((m) => m.userId !== currentUserId)?.userId ?? null
        : null,
    [type, members, currentUserId],
  );

  const shouldTrackPresence =
    type === 'DIRECT' && Boolean(otherUserId) && isSelected;

  const presenceQueryKey = useMemo(
    () => ['presence', otherUserId] as const,
    [otherUserId],
  );

  const { data: presenceData } = useQuery<PresenceResponse>({
    queryKey: presenceQueryKey,
    queryFn: () => {
      if (!otherUserId) {
        throw new Error('otherUserId is required for presence lookup');
      }
      return api.getPresence(otherUserId);
    },
    enabled: shouldTrackPresence,
    refetchInterval: shouldTrackPresence ? 15000 : false,
    staleTime: 15000,
  });

  const isOnline = presenceData?.online ?? false;

  // Use proper hook with includeSelf=false to exclude own messages
  const { data: unreadData } = useUnreadCount(id, false);
  const unreadCount = unreadData?.count || 0;

  const memberCount = members.length;

  const displayTitle = useMemo(() => {
    if (title) {
      return title;
    }

    if (type === 'DIRECT') {
      const otherUser = otherUserId
        ? users.find((u) => u.id === otherUserId)
        : undefined;
      return otherUser?.name || otherUser?.email || 'Unknown User';
    }

    return `Group Chat (${memberCount})`;
  }, [title, type, users, otherUserId, memberCount]);

  const lastMessagePreview = useMemo(() => {
    if (!lastMessage || !lastMessage.content) return 'No messages yet';

    if (lastMessage.content.startsWith('{')) {
      try {
        const parsed = JSON.parse(lastMessage.content);
        if (parsed.filename) {
          return `📎 ${parsed.filename}`;
        }
      } catch {
        // ignore parsing errors and fall back to raw content
      }
    }

    return lastMessage.content.length > 50
      ? `${lastMessage.content.substring(0, 50)}...`
      : lastMessage.content;
  }, [lastMessage]);

  const initials = useMemo(() => {
    const words = displayTitle.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return displayTitle.substring(0, 2).toUpperCase();
  }, [displayTitle]);

  const avatarGradient = useMemo(() => {
    const hash = displayTitle
      .split('')
      .reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const gradients = [
      'from-violet-500 to-purple-600',
      'from-blue-500 to-cyan-600',
      'from-emerald-500 to-teal-600',
      'from-amber-500 to-orange-600',
      'from-rose-500 to-pink-600',
      'from-indigo-500 to-blue-600',
    ];
    return gradients[hash % gradients.length];
  }, [displayTitle]);

  return (
    <DevBoundary 
          name="ConversationItem" 
          filePath="src/components/chat/ConversationItem.tsx"
        >
    <div
      className={cn(
        'group relative flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors duration-100 rounded-lg mx-1.5 my-0.5',
        'hover:bg-accent',
        isSelected && 'bg-accent'
      )}
      onClick={onClick}
    >
      {/* Avatar */}
      <div className="relative flex-shrink-0">
        <Avatar className="h-10 w-10">
          {avatarUrl && type === 'GROUP' && <AvatarImage src={avatarUrl} alt={displayTitle} />}
          <AvatarFallback
            className={cn(
              'text-white text-[13px] font-semibold bg-gradient-to-br',
              avatarGradient,
            )}
          >
            {initials}
          </AvatarFallback>
        </Avatar>
        {/* Online dot - DIRECT only */}
        {type === 'DIRECT' && isOnline && (
          <span className="absolute bottom-0 right-0 w-3 h-3 border-2 border-card rounded-full bg-green-500" />
        )}
      </div>
      
      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-0.5">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <h3 className={cn(
              'text-[14px] font-medium truncate',
              unreadCount > 0 && 'font-semibold'
            )}>
              {displayTitle}
            </h3>
            {type === 'GROUP' && (
              <Users className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
            )}
          </div>
          <div className="flex items-center flex-shrink-0 gap-1.5 ml-2">
            {lastMessage && (
              <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                {formatTime(lastMessage.createdAt)}
              </span>
            )}
            <UnreadBadge conversationId={id} />
          </div>
        </div>
        
        <p className={cn(
          'text-[13px] truncate text-muted-foreground',
          unreadCount > 0 && 'text-foreground font-medium'
        )}>
          {lastMessagePreview}
        </p>
      </div>
    </div>
    </DevBoundary>
  );
});
