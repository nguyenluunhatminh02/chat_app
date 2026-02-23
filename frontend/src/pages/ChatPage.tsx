import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ConversationItem } from '../components/chat/ConversationItem';
import { MessageItem } from '../components/chat/MessageItem';
import { MessageInput } from '../components/chat/MessageInput';
const SearchModal = lazy(() => import('../components/chat/SearchModal').then(m => ({ default: m.SearchModal })));
import { TypingIndicator } from '../components/chat/TypingIndicator';
import { NewConversationModal } from '../components/chat/NewConversationModal';
const CreateGroupModal = lazy(() => import('../components/chat/CreateGroupModal').then(m => ({ default: m.CreateGroupModal })));
const ExportModal = lazy(() => import('../components/chat/ExportModal').then(m => ({ default: m.ExportModal })));
const GroupSettingsModal = lazy(() => import('../components/chat/GroupSettingsModal').then(m => ({ default: m.GroupSettingsModal })));
const PinnedMessagesPanel = lazy(() => import('../components/chat/PinnedMessagesPanel').then(m => ({ default: m.PinnedMessagesPanel })));
import { BlockedBanner } from '../components/chat/BlockedBanner';
const SettingsModal = lazy(() => import('../components/settings/SettingsModal').then(m => ({ default: m.SettingsModal })));
import { WorkspaceSelector } from '../components/chat/WorkspaceSelector';
import { ReadReceipts } from '../components/chat/ReadReceipts';
import { NotificationBanner } from '../components/NotificationBanner';
import { Button } from '../components/ui/button';
import { useAppContext } from '../hooks/useAppContext';
import { useUsers } from '../hooks/useUsers';
import { useConversations, useCreateConversation } from '../hooks/useConversations';
import { useMessages, useSendMessage } from '../hooks/useMessages';
import { useSearch, type SearchHit } from '../hooks/useSearch';
import { useTyping } from '../hooks/useTyping';
import { usePins } from '../hooks/usePins';
import { useBlockStatus } from '../hooks/useBlockStatus';
import { useMarkRead } from '../hooks/useReads';
import { generateId } from '../utils/helpers';
import { cn } from '../utils/cn';
import {
  filesPresignPut,
  r2DirectPut,
  filesComplete,
  filesPresignGet,
  filesCreateThumbnail,
  getPresence,
  updateMessage,
  deleteMessage,
  listReactions,
  toggleReaction,
  getThread,
  sendMessageIdempotent
} from '../lib/api';
import { unblockUser } from '../lib/moderation';
import { realtime } from '../lib/realtime';
import type { Conversation, ConversationMember, Message, User } from '../types';
import { Plus, Settings, Users, Search, MessageSquare, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useI18n } from '../lib/i18n';
import { ConnectionStatus } from '../components/ui/connection-status';
import { ConversationListSkeleton, MessageListSkeleton } from '../components/ui/skeleton';
import { NoConversations, NoMessages } from '../components/ui/empty-state';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../components/ui/tooltip';
import { Separator } from '../components/ui/separator';

// Dev-only logger to avoid console.log in production
 
const devLog = import.meta.env.DEV
  ? (...args: unknown[]) => console.log(...args)
  : (..._args: unknown[]) => {};

// Helper component to render messages with star/pin support
function MessagesRenderer({
  messages,
  getUserById,
  currentUserId,
  selectedConvId,
  handleEdit,
  handleDelete,
  handleToggleReaction,
  reactions,
  ensureReactions,
  replyCounts,
  handleOpenThread,
  openThreadId,
  threadMap,
  threadInput,
  setThreadInput,
  handleSendThreadReply,
}: {
  messages: Message[];
  getUserById: (userId: string) => User | undefined;
  currentUserId: string;
  selectedConvId: string;
  handleEdit: (messageId: string, newContent: string) => void;
  handleDelete: (messageId: string) => void;
  handleToggleReaction: (messageId: string, emoji: string) => void;
  reactions: Record<string, Record<string, string[]>>;
  ensureReactions: (messageId: string) => void;
  replyCounts: Record<string, number>;
  handleOpenThread: (messageId: string) => void;
  openThreadId: string | null;
  threadMap: Record<string, Message[]>;
  threadInput: string;
  setThreadInput: (value: string) => void;
  handleSendThreadReply: (parentId: string, content: string) => void;
}) {
  const { data: pinsData } = usePins(selectedConvId);

  const pinnedMessageIds = useMemo(() => {
    return new Set(pinsData?.items?.map(p => p.message.id) || []);
  }, [pinsData]);
  
  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;

  return (
    <div className="flex flex-col-reverse space-y-1">
      {messages.map((message: Message) => {
        const user = getUserById(message.senderId);
        const isPinned = pinnedMessageIds.has(message.id);
        const isLastMessage = lastMessage?.id === message.id;

        return (
          <div key={message.id}>
            <MessageItem
              message={message}
              user={user}
              isOwn={message.senderId === currentUserId}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onReact={emoji => handleToggleReaction(message.id, emoji)}
              reactions={reactions[message.id]}
              onEnsureReactions={() => ensureReactions(message.id)}
              replyCount={replyCounts[message.id] || 0}
              onOpenThread={() => handleOpenThread(message.id)}
              threadOpen={openThreadId === message.id}
              threadMessages={threadMap[message.id] || []}
              threadInput={threadInput}
              onThreadInputChange={setThreadInput}
              onSendThreadReply={() => handleSendThreadReply(message.id, threadInput)}
              getUserById={getUserById}
              currentUserId={currentUserId}
              isPinned={isPinned}
            />
            {isLastMessage && (
              <div className="mt-1 ml-12">
                <ReadReceipts messageId={message.id} getUserById={getUserById} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ChatPage() {
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  
  const {
    currentUserId,
    selectedConvId,
    setSelectedConvId,
    isConnected,
  } = useAppContext();

  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [newConvOpen, setNewConvOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [exportImportOpen, setExportImportOpen] = useState(false);
  const [showPinnedPanel, setShowPinnedPanel] = useState(false);
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  
  // Presence state
  const [peerPresence, setPeerPresence] = useState<{ online: boolean; lastSeen: string | null } | null>(null);
  
  // Reactions: messageId -> emoji -> userIds
  const [reactions, setReactions] = useState<Record<string, Record<string, string[]>>>({});
  
  // Thread state
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const [threadMap, setThreadMap] = useState<Record<string, Message[]>>({});
  const [threadInput, setThreadInput] = useState('');
  const [replyCounts, setReplyCounts] = useState<Record<string, number>>({});
  
  const searchHook = useSearch();
  
  // Typing indicator
  const { typingUsers, startTyping, stopTyping } = useTyping({
    conversationId: selectedConvId,
    currentUserId,
    enabled: !!selectedConvId && !!currentUserId,
  });

  // Keyboard shortcut for search (Ctrl/Cmd + K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const { data: users = [] } = useUsers();
  const { data: conversations = [], isLoading: conversationsLoading } = useConversations(currentUserId);
  const { data: messagesData, isLoading: messagesLoading, error: messagesError } = useMessages(selectedConvId);
  const sendMessageMutation = useSendMessage();
  const createConversationMutation = useCreateConversation();
  const markReadMutation = useMarkRead();
  
  // Conversations tracking (debug logging removed to reduce console noise)
  
  const selectedConv = useMemo(
    () => (conversations as Conversation[]).find((c: Conversation) => c.id === selectedConvId),
    [conversations, selectedConvId]
  );
  
  // Get peer user for DIRECT chat
  const getDirectPeer = useCallback((conv: Conversation | undefined): User | null => {
    if (!conv || conv.type !== 'DIRECT') return null;
    const otherId = conv.members.find((m: ConversationMember) => m.userId !== currentUserId)?.userId;
    return (users as User[]).find((u: User) => u.id === otherId) || null;
  }, [users, currentUserId]);

  // Get other user ID for DIRECT conversations (for block check)
  const otherUserId = useMemo(() => {
    if (!selectedConv || selectedConv.type !== 'DIRECT') return undefined;
    return selectedConv.members.find((m: ConversationMember) => m.userId !== currentUserId)?.userId;
  }, [selectedConv, currentUserId]);

  // Check block status for DIRECT conversations
  const { data: blockStatus } = useBlockStatus(currentUserId, otherUserId);
  const isBlocked = blockStatus?.blocked || false;
  const blockDirection = blockStatus?.direction || 'none';

  // Handle unblock action
  const handleUnblock = useCallback(async () => {
    if (!otherUserId || !currentUserId) return;
    try {
      await unblockUser(currentUserId, otherUserId);
      queryClient.invalidateQueries({ queryKey: ['blockStatus'] });
      queryClient.invalidateQueries({ queryKey: ['blocks'] });
    } catch (error) {
      console.error('Failed to unblock user:', error);
    }
  }, [currentUserId, otherUserId, queryClient]);
  
  type PresenceResponse = { online: boolean; lastSeen: string | null };
  type ReactionResponse = { emoji: string; userId: string };
  
  // Poll presence for DIRECT chat peer
  useEffect(() => {
    const peer = getDirectPeer(selectedConv);
    if (!peer?.id) {
      setPeerPresence(null);
      return;
    }
    
    let stopped = false;
    const loadPresence = async () => {
      try {
        const p = await getPresence(peer.id) as PresenceResponse;
        if (!stopped) {
          setPeerPresence({ 
            online: p.online, 
            lastSeen: p.lastSeen 
          });
        }
      } catch (err) {
        console.error('Failed to load presence:', err);
      }
    };
    
    loadPresence();
    const interval = setInterval(loadPresence, 20000); // Poll every 20s
    
    return () => {
      stopped = true;
      clearInterval(interval);
    };
  }, [selectedConv, users, currentUserId, getDirectPeer]);
  
  // Auto-mark-read effect (debounced 1s after viewing conversation)
  useEffect(() => {
    if (!selectedConvId || !messagesData || messagesLoading) return;
    
    const messages = messagesData as Message[];
    if (messages.length === 0) return;
    
    // Find the last message in the conversation
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.senderId === currentUserId) return;
    
    // Only mark as read if there's actually unread messages
    const hasUnread = messages.some(m => m.readBy?.some(r => r.userId === currentUserId) !== false);
    if (!hasUnread) return;
    
    const timer = setTimeout(() => {
      markReadMutation.mutate({
        conversationId: selectedConvId,
        opts: { messageId: lastMessage.id },
      });
    }, 1000);
    
    return () => clearTimeout(timer);
    // Removed markReadMutation from deps to avoid infinite loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConvId, messagesData, messagesLoading, currentUserId]);
  
  // Wire realtime events for automatic updates
  useEffect(() => {
    if (!currentUserId) return;
    
    // Message created - invalidate messages and conversations
    const handleMessageCreated = (event: { message?: Message }) => {
      const msg = event?.message;
      if (!msg) return;
      
      devLog('ðŸ”¥ Realtime: message.created', msg);
      
      // Invalidate messages for this conversation
      queryClient.invalidateQueries({ queryKey: ['messages', msg.conversationId] });
      
      // Invalidate conversations list (for last message update)
      queryClient.invalidateQueries({ queryKey: ['conversations', currentUserId] });
      
      // Invalidate unread count for this conversation (if message is from someone else)
      if (msg.senderId !== currentUserId) {
        queryClient.invalidateQueries({ queryKey: ['unread', msg.conversationId] });
      }
      
      // Update reply count if it's a thread reply
      if (msg.parentId) {
        const parentId = msg.parentId;
        setReplyCounts(prev => ({
          ...prev,
          [parentId]: (prev[parentId] || 0) + 1
        }));
        
        // Update thread map if thread is open
        if (openThreadId === parentId) {
          setThreadMap(prev => {
            const arr = prev[parentId] ?? [];
            const exists = arr.find(m => m.id === msg.id);
            if (exists) return prev;
            return {
              ...prev,
              [parentId]: [...arr, msg].sort(
                (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)
              )
            };
          });
        }
      }
    };
    
    // Message updated - invalidate messages
    const handleMessageUpdated = (event: { id?: string; content?: string; editedAt?: string }) => {
      const { id, content, editedAt } = event || {};
      if (!id) return;
      
      devLog('ðŸ”¥ Realtime: message.updated', { id, content, editedAt });
      
      // Invalidate messages for current conversation
      if (selectedConvId) {
        queryClient.invalidateQueries({ queryKey: ['messages', selectedConvId] });
      }
      
      // Update thread map if exists
      setThreadMap(prev => {
        const updated = { ...prev };
        for (const parentId of Object.keys(updated)) {
          updated[parentId] = updated[parentId].map(m =>
            m.id === id ? { ...m, content: content || m.content, editedAt } : m
          );
        }
        return updated;
      });
    };
    
    // Message deleted - invalidate messages
    const handleMessageDeleted = (event: { id?: string; deletedAt?: string; parentId?: string }) => {
      const { id, deletedAt, parentId } = event || {};
      if (!id) return;
      
      devLog('ðŸ”¥ Realtime: message.deleted', { id, deletedAt, parentId });
      
      // Invalidate messages for current conversation
      if (selectedConvId) {
        queryClient.invalidateQueries({ queryKey: ['messages', selectedConvId] });
      }
      
      // Clear reactions for deleted message
      setReactions(prev => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { [id]: _removed, ...rest } = prev;
        return rest;
      });
      
      // Update reply count
      if (parentId) {
        setReplyCounts(prev => ({
          ...prev,
          [parentId]: Math.max(0, (prev[parentId] || 0) - 1)
        }));
      }
      
      // Update thread map
      setThreadMap(prev => {
        const updated = { ...prev };
        for (const pid of Object.keys(updated)) {
          updated[pid] = updated[pid].map(m =>
            m.id === id
              ? { ...m, content: null, deletedAt: deletedAt || new Date().toISOString() }
              : m
          );
        }
        return updated;
      });
    };
    
    // Reaction added - update reactions state
    const handleReactionAdded = (event: { messageId?: string; userId?: string; emoji?: string }) => {
      const { messageId, userId, emoji } = event || {};
      if (!messageId || !emoji || !userId) return;
      
      devLog('ðŸ”¥ Realtime: reaction.added', { messageId, emoji, userId });
      
      setReactions(prev => {
        const forMsg = prev[messageId] ? { ...prev[messageId] } : {};
        const users = new Set(forMsg[emoji] || []);
        users.add(userId);
        forMsg[emoji] = Array.from(users);
        return { ...prev, [messageId]: forMsg };
      });
    };
    
    // Reaction removed - update reactions state
    const handleReactionRemoved = (event: { messageId?: string; userId?: string; emoji?: string }) => {
      const { messageId, userId, emoji } = event || {};
      if (!messageId || !emoji || !userId) return;
      
      devLog('ðŸ”¥ Realtime: reaction.removed', { messageId, emoji, userId });
      
      setReactions(prev => {
        const forMsg = prev[messageId] ? { ...prev[messageId] } : {};
        const arr = forMsg[emoji] || [];
        const next = arr.filter(u => u !== userId);
        
        if (next.length === 0) {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { [emoji]: _removed, ...rest } = forMsg;
          return { ...prev, [messageId]: rest };
        }
        
        return { ...prev, [messageId]: { ...forMsg, [emoji]: next } };
      });
    };
    
    // Pin event handlers
    const handlePinAdded = (data: { messageId: string }) => {
      devLog('ðŸ“Œ Pin added:', data);
      queryClient.invalidateQueries({ queryKey: ['pins', selectedConvId] });
    };

    const handlePinRemoved = (data: { messageId: string }) => {
      devLog('ðŸ“Œ Pin removed:', data);
      queryClient.invalidateQueries({ queryKey: ['pins', selectedConvId] });
    };

    const handleConversationRead = (data: { conversationId: string; messageId?: string }) => {
      devLog('ðŸ‘ï¸ Conversation read:', data);
      const { conversationId, messageId } = data;
      
      // Invalidate read receipts for this message
      if (messageId) {
        queryClient.invalidateQueries({ queryKey: ['readers', messageId] });
      }
      
      // Invalidate unread count for this conversation
      queryClient.invalidateQueries({ queryKey: ['unread', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['unreadSummary'] });
    };

    // Handle conversation created event
    const handleConversationCreated = (data: { conversation?: Conversation; memberIds?: string[] }) => {
      devLog('ðŸ”¥ Realtime: conversation.created', data);
      devLog('ðŸ“‹ Current userId:', currentUserId);
      devLog('ðŸ“‹ Is member?', data.memberIds?.includes(currentUserId));
      
      // Check if current user is a member
      const isMember = data.memberIds?.includes(currentUserId);
      if (isMember) {
        devLog('âœ… User is member, invalidating conversations query');
        // Invalidate AND refetch conversations list to show new conversation
        queryClient.invalidateQueries({ 
          queryKey: ['conversations', currentUserId],
          refetchType: 'active' 
        });
        // Force immediate refetch
        queryClient.refetchQueries({ 
          queryKey: ['conversations', currentUserId],
          exact: true 
        });
      } else {
        devLog('âŒ User is NOT a member, skipping invalidation');
      }
    };

    // Handle member removed event
    const handleMemberRemoved = (data: { conversationId: string; removedUserId: string; removedBy: string; memberIds: string[] }) => {
      devLog('ðŸ”¥ Realtime: member.removed', data);
      
      // If you were removed from the conversation
      if (data.removedUserId === currentUserId) {
        devLog('âŒ You were removed from conversation:', data.conversationId);
        
        // Clear selection if this was the selected conversation
        if (selectedConvId === data.conversationId) {
          setSelectedConvId(null);
        }
        
        // Refresh conversations list (conversation will disappear)
        queryClient.invalidateQueries({ queryKey: ['conversations', currentUserId] });
        
        // Show notification
        import('react-hot-toast').then(({ toast }) => {
          toast.error('You have been removed from the group');
        });
        return;
      }

      // If another member was removed, just refresh the conversation
      devLog('âœ… Member removed from conversation, refreshing data');
      queryClient.invalidateQueries({ queryKey: ['conversation', data.conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations', currentUserId] });
    };

    // Handle conversation updated event (avatar, title changes)
    const handleConversationUpdated = (data: { conversationId: string; avatarKey?: string; title?: string; memberIds: string[] }) => {
      devLog('ðŸ”¥ Realtime: conversation.updated', data);
      
      // Refresh conversation details
      queryClient.invalidateQueries({ queryKey: ['conversation', data.conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations', currentUserId] });
      
      // If avatar was updated, show success message
      if (data.avatarKey) {
        devLog('âœ… Avatar updated for conversation:', data.conversationId);
      }
      
      if (data.title) {
        devLog('âœ… Title updated for conversation:', data.conversationId);
      }
    };

    // Handle member added event
    const handleMemberAdded = (data: { conversationId: string; addedUserId: string; addedBy: string; memberIds: string[] }) => {
      devLog('ðŸ”¥ Realtime: member.added', data);
      
      // Refresh conversation details and conversations list
      queryClient.invalidateQueries({ queryKey: ['conversation', data.conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations', currentUserId] });
      
      devLog('âœ… Member added to conversation:', {
        conversationId: data.conversationId,
        addedUserId: data.addedUserId,
        addedBy: data.addedBy,
        totalMembers: data.memberIds.length
      });
    };

    // Register event handlers
    realtime.on('message.created', handleMessageCreated);
    realtime.on('message.updated', handleMessageUpdated);
    realtime.on('message.deleted', handleMessageDeleted);
    realtime.on('reaction.added', handleReactionAdded);
    realtime.on('reaction.removed', handleReactionRemoved);
    realtime.on('pin.added', handlePinAdded);
    realtime.on('pin.removed', handlePinRemoved);
    realtime.on('conversation.read', handleConversationRead);
    realtime.on('conversation.created', handleConversationCreated);
    realtime.on('member.removed', handleMemberRemoved);
    realtime.on('conversation.updated', handleConversationUpdated);
    realtime.on('member.added', handleMemberAdded);
    
    return () => {
      realtime.off('message.created', handleMessageCreated);
      realtime.off('message.updated', handleMessageUpdated);
      realtime.off('message.deleted', handleMessageDeleted);
      realtime.off('reaction.added', handleReactionAdded);
      realtime.off('reaction.removed', handleReactionRemoved);
      realtime.off('pin.added', handlePinAdded);
      realtime.off('pin.removed', handlePinRemoved);
      realtime.off('conversation.read', handleConversationRead);
      realtime.off('conversation.created', handleConversationCreated);
      realtime.off('member.removed', handleMemberRemoved);
      realtime.off('conversation.updated', handleConversationUpdated);
      realtime.off('member.added', handleMemberAdded);
    };
  }, [currentUserId, selectedConvId, queryClient, openThreadId, setSelectedConvId]);

  // Join conversation room when selected
  useEffect(() => {
    if (!selectedConvId || !currentUserId) return;
    
    realtime.joinConversation(selectedConvId);
    
    // Reset thread state when switching conversations
    setOpenThreadId(null);
    setThreadMap({});
    setReactions({});
    setReplyCounts({});
  }, [selectedConvId, currentUserId]);

  const messages = useMemo(() => (messagesData || []) as Message[], [messagesData]);

  // âŒ REMOVED: Duplicate mark-read effect (causes infinite loop)
  // Already handled by useEffect at line 278 with proper hasUnread check

  // Auto scroll is handled by flex-col-reverse layout
  
  // Debug logging (only in development, throttled)
  // Removed: was causing excessive console output on every render

  const handleSendMessage = async (content: string, parentId?: string) => {
    if (!selectedConvId || !currentUserId) return;

    const eventKey = generateId();
    
    await sendMessageMutation.mutateAsync({
      userId: currentUserId,
      data: {
        conversationId: selectedConvId,
        type: 'TEXT',
        content,
        parentId,
      },
      eventKey,
    });
  };

  const handleFileUpload = async (file: File) => {
    if (!selectedConvId || !currentUserId) return;

    try {
      devLog('ðŸ”¥ Starting file upload:', file.name, file.type, file.size);
      
      // 1. Get presigned PUT URL
      const presign = await filesPresignPut(file.name, file.type || 'application/octet-stream', file.size);
      devLog('ðŸ”¥ Got presigned URL:', presign);

      // 2. Upload directly to R2
      await r2DirectPut(presign, file);
      devLog('ðŸ”¥ Upload to R2 completed');

      // 3. Complete upload (sniff mime type)
      const completed = await filesComplete(presign.fileId);
      devLog('ðŸ”¥ File completed:', completed);

      // 4. Get file URL
      const { url } = await filesPresignGet(completed.key);
      devLog('ðŸ”¥ Got file URL:', url);

      // 5. Create thumbnail for images
      let thumbUrl: string | undefined;
      if (completed.mime.startsWith('image/')) {
        try {
          const thumb = await filesCreateThumbnail(presign.fileId, 512);
          thumbUrl = thumb.thumbUrl;
          devLog('ðŸ”¥ Generated thumbnail:', thumbUrl);
        } catch (e) {
          devLog('ðŸ”¥ Thumbnail generation failed (using original):', e);
        }
      }

      // 6. Send message with complete file info
      const isImage = completed.mime.startsWith('image/');
      const payload = {
        fileId: presign.fileId,
        key: completed.key,
        filename: file.name,
        mime: completed.mime,
        size: completed.size,
        url,
        thumbUrl,
      };
      
      devLog('ðŸ”¥ Sending message with payload:', payload);
      
      const eventKey = generateId();
      await sendMessageMutation.mutateAsync({
        userId: currentUserId,
        data: {
          conversationId: selectedConvId,
          type: isImage ? 'IMAGE' : 'FILE',
          content: JSON.stringify(payload),
        },
        eventKey,
      });
      
      devLog('ðŸ”¥ File upload completed successfully!');
    } catch (error) {
      console.error('ðŸ”¥ File upload failed:', error);
    }
  };

  // NEW: Handle voice message upload
  const handleVoiceUpload = async (
    file: File,
    meta: { duration: number },
  ) => {
    if (!selectedConvId || !currentUserId) return;

    try {
      devLog('ðŸŽ¤ Uploading voice message:', file.name, file.type, file.size);

      // Use voice endpoint for audio upload
      const formData = new FormData();
      formData.append('file', file, file.name || `voice-${Date.now()}.webm`);
      formData.append('conversationId', selectedConvId);
      formData.append('duration', `${Math.max(0, Math.round(meta.duration ?? 0))}`);

      const workspaceId = localStorage.getItem('x-workspace-id') || 'ws_default';
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'}/voice-messages`,
        {
          method: 'POST',
          headers: {
            'X-User-Id': currentUserId,
            'X-Workspace-Id': workspaceId,
          },
          body: formData,
        },
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Voice upload failed');
      }

      const data = await response.json();
      devLog('ðŸŽ¤ Voice message sent:', data);

      // Refresh messages
      queryClient.invalidateQueries({ queryKey: ['messages', selectedConvId] });
    } catch (error) {
      console.error('ðŸŽ¤ Voice upload failed:', error);
      alert(`Voice upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  // NEW: Handle paste image (PHáº¦N 30)
  const handlePasteImage = async (file: File) => {
    if (!selectedConvId || !currentUserId) return;

    try {
      devLog('ðŸ“‹ Pasting image:', file.name, file.type, file.size);

      // Use paste-image endpoint for fast upload
      const formData = new FormData();
      formData.append('file', file, file.name || 'paste.png');

      const workspaceId = localStorage.getItem('x-workspace-id') || 'ws_default';
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'}/messages/${selectedConvId}/paste-image`,
        {
          method: 'POST',
          headers: {
            'X-User-Id': currentUserId,
            'X-Workspace-Id': workspaceId,
          },
          body: formData,
        },
      );

      if (!response.ok) {
        throw new Error(`Paste failed: ${response.status}`);
      }

      // Message will arrive via WebSocket
      devLog('ðŸ“‹ Paste image uploaded successfully!');
    } catch (error) {
      console.error('ðŸ“‹ Paste image failed:', error);
    }
  };

  const handleSearch = async (query: string, scope: 'current' | 'all' = 'current') => {
    await searchHook.search(query, {
      conversationId: scope === 'current' && selectedConvId ? selectedConvId : undefined,
    });
    // Keep search modal open to show results
  };

  const handleJumpToMessage = async (hit: SearchHit) => {
    devLog('ðŸ” Jump to message:', hit);
    
    // Switch conversation if needed
    if (hit.conversationId !== selectedConvId) {
      setSelectedConvId(hit.conversationId);
    }
    
    // Close search
    setSearchOpen(false);
    
    // Wait for messages to load, then scroll
    setTimeout(() => {
      const messageElement = document.querySelector(`[data-message-id="${hit.id}"]`);
      if (messageElement) {
        messageElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        // Highlight the message
        messageElement.classList.add('ring-2', 'ring-yellow-400', 'ring-offset-2');
        setTimeout(() => {
          messageElement.classList.remove('ring-2', 'ring-yellow-400', 'ring-offset-2');
        }, 2000);
      }
    }, 500);
  };

  // Optimized user lookup with Map for O(1) access instead of O(n) find
  const userMap = useMemo(() => {
    const map = new Map<string, User>();
    (users as User[]).forEach(u => map.set(u.id, u));
    return map;
  }, [users]);

  const getUserById = useCallback((userId: string): User | undefined => {
    return userMap.get(userId);
  }, [userMap]);
  
  // Edit message handler
  const handleEdit = useCallback(async (messageId: string, newContent: string) => {
    try {
      await updateMessage(currentUserId, messageId, { content: newContent });
    } catch (error) {
      console.error('Failed to edit message:', error);
    }
  }, [currentUserId]);
  
  // Delete message handler
  const handleDelete = useCallback(async (messageId: string) => {
    try {
      await deleteMessage(currentUserId, messageId);
    } catch (error) {
      console.error('Failed to delete message:', error);
    }
  }, [currentUserId]);
  
  // Reactions handlers
  const ensureReactions = async (messageId: string) => {
    if (reactions[messageId]) return;
    try {
      const rows = await listReactions(messageId) as ReactionResponse[];
      const grouped: Record<string, string[]> = {};
      rows.forEach((r: ReactionResponse) => {
        if (!grouped[r.emoji]) grouped[r.emoji] = [];
        grouped[r.emoji].push(r.userId);
      });
      setReactions(prev => ({ ...prev, [messageId]: grouped }));
    } catch (error) {
      console.error('Failed to load reactions:', error);
    }
  };
  
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    // Check if message is deleted
    const msg = messages.find((m: Message) => m.id === messageId);
    if (msg?.deletedAt) return;
    
    const byMe = (reactions[messageId]?.[emoji] || []).includes(currentUserId);
    
    // Optimistic update
    setReactions(prev => {
      const msgMap = prev[messageId] ? { ...prev[messageId] } : {};
      const userSet = new Set(msgMap[emoji] || []);
      if (byMe) userSet.delete(currentUserId);
      else userSet.add(currentUserId);
      return { ...prev, [messageId]: { ...msgMap, [emoji]: Array.from(userSet) } };
    });
    
    try {
      await toggleReaction(currentUserId, { messageId, emoji });
    } catch (error) {
      console.error('Failed to toggle reaction:', error);
      // Rollback
      setReactions(prev => {
        const msgMap = prev[messageId] ? { ...prev[messageId] } : {};
        const userSet = new Set(msgMap[emoji] || []);
        if (byMe) userSet.add(currentUserId);
        else userSet.delete(currentUserId);
        return { ...prev, [messageId]: { ...msgMap, [emoji]: Array.from(userSet) } };
      });
    }
  };
  
  // Thread handlers
  const handleOpenThread = async (parentId: string) => {
    setOpenThreadId(cur => cur === parentId ? null : parentId);
    
    if (!threadMap[parentId]) {
      try {
        const rows = await getThread(parentId) as Message[];
        const ordered = [...rows].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
        setThreadMap(prev => ({ ...prev, [parentId]: ordered }));
        setReplyCounts(prev => ({ 
          ...prev, 
          [parentId]: ordered.filter(r => !r.deletedAt).length 
        }));
      } catch (error) {
        console.error('Failed to load thread:', error);
      }
    }
  };
  
  const handleSendThreadReply = async (parentId: string, text: string) => {
    if (!selectedConvId || !text.trim()) return;
    
    const tmpId = `tmp_thread_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const eventKey = generateId();
    
    // Optimistic add
    const optimistic: Partial<Message> = {
      id: tmpId,
      conversationId: selectedConvId,
      senderId: currentUserId,
      type: 'TEXT',
      content: text,
      parentId,
      createdAt: new Date().toISOString(),
    };
    
    setThreadMap(prev => {
      const arr = prev[parentId] || [];
      return { ...prev, [parentId]: [...arr, optimistic as Message] };
    });
    
    try {
      const real = await sendMessageIdempotent(
        currentUserId,
        {
          conversationId: selectedConvId,
          type: 'TEXT',
          content: text,
          parentId,
        },
        { key: eventKey }
      ) as Message;
      
      setThreadMap(prev => {
        const arr = prev[parentId] || [];
        return { ...prev, [parentId]: arr.map(m => m.id === tmpId ? real : m) };
      });
      
      // Don't increment here - realtime event will handle it
      setThreadInput('');
    } catch (error) {
      console.error('Failed to send thread reply:', error);
      // Remove optimistic
      setThreadMap(prev => {
        const arr = prev[parentId] || [];
        return { ...prev, [parentId]: arr.filter(m => m.id !== tmpId) };
      });
    }
  };

  // Create conversation handler with duplicate check
  const handleCreateConversation = async (
    type: 'DIRECT' | 'GROUP',
    members: string[],
    title?: string
  ) => {
    if (members.length === 0) return;

    // For DIRECT chats, check if conversation already exists
    if (type === 'DIRECT' && members.length === 1) {
      const existingDirect = (conversations as Conversation[]).find(
        (conv: Conversation) =>
          conv.type === 'DIRECT' &&
          conv.members.length === 2 &&
          conv.members.some((m: ConversationMember) => m.userId === members[0]) &&
          conv.members.some((m: ConversationMember) => m.userId === currentUserId)
      );

      if (existingDirect) {
        // Conversation exists, just select it
        setSelectedConvId(existingDirect.id);
        setNewConvOpen(false);
        return;
      }
    }

    // Create new conversation
    // Note: Backend automatically adds currentUserId, so only pass other members
    try {
      const result = await createConversationMutation.mutateAsync({
        type,
        title,
        members, // Don't add currentUserId - backend handles it
      });

      devLog('âœ… Group created:', result);

      // Select the new conversation and close modal
      if (result && typeof result === 'object' && 'id' in result) {
        const newConvId = (result as { id: string }).id;
        
        devLog('Step 1: Invalidating conversations cache...');
        
        // CRITICAL: Force immediate refetch before selecting
        await queryClient.invalidateQueries({ 
          queryKey: ['conversations', currentUserId],
          refetchType: 'active' 
        });
        
        devLog('Step 2: Waiting for backend transaction...');
        
        // Wait a bit for backend consistency (Prisma transaction)
        await new Promise(resolve => setTimeout(resolve, 200)); // Increased to 200ms
        
        devLog('Step 3: Refetching conversations...');
        
        // Force a manual refetch to be sure
        await queryClient.refetchQueries({ 
          queryKey: ['conversations', currentUserId],
          exact: true 
        });
        
        devLog('ðŸ”„ Step 4: Selecting new conversation...');
        
        // Check if conversation appears in list
        const updatedConvs = queryClient.getQueryData(['conversations', currentUserId]) as Conversation[];
        const newConvExists = updatedConvs?.some(c => c.id === newConvId);
        
        if (!newConvExists) {
          console.error('âŒ WARNING: New conversation not found in list!', {
            newConvId,
            totalConversations: updatedConvs?.length,
            conversationIds: updatedConvs?.map(c => c.id)
          });
        } else {
          devLog('âœ… Conversation found in list!');
        }
        
        // Now select the conversation
        setSelectedConvId(newConvId);
        setNewConvOpen(false);
        setCreateGroupOpen(false);
        
        devLog('âœ… Group should appear in sidebar now');
      }
    } catch (error) {
      console.error('âŒ Failed to create group:', error);
    }
  };

  if (!currentUserId) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <div className="text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
            <MessageSquare className="w-7 h-7 text-primary" />
          </div>
          <h2 className="text-xl font-semibold">Welcome to Chat</h2>
          <p className="text-sm text-muted-foreground">Please set your user ID to start chatting</p>
          <Button onClick={() => {/* TODO */}}>Select User</Button>
        </div>
      </div>
    );
  }

  return (
    <TooltipProvider>
    <div className="flex flex-col h-screen bg-background">
      {/* Connection Status Banner */}
      <ConnectionStatus isConnected={isConnected} />
      
      {/* Notification Banner */}
      <NotificationBanner />
      
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <div className={cn(
          "md:flex md:w-72 lg:w-[320px] bg-card border-r border-border flex-col z-50",
          "fixed md:relative inset-y-0 left-0 transform transition-transform duration-300 ease-out",
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}>
          {/* Sidebar Header */}
          <div className="flex flex-col gap-2 px-4 pt-4 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-primary" />
                <h1 className="text-lg font-semibold">Messages</h1>
              </div>
              <div className="flex items-center gap-1">
                {/* Mobile close */}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 md:hidden"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close menu"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </Button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setNewConvOpen(true)} aria-label="New direct chat">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>New direct chat</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCreateGroupOpen(true)} aria-label="Create group">
                      <Users className="w-4 h-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Create group</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
                      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSettingsOpen(true)} aria-label="Settings">
                      <Settings className="w-4 h-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Settings</TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Workspace Selector */}
            <WorkspaceSelector />

            {/* Search button */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center w-full gap-2 px-3 py-2 text-sm text-muted-foreground bg-muted hover:bg-muted/80 rounded-lg transition-colors"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span>Search messages</span>
              <kbd className="ml-auto hidden sm:inline-flex h-5 items-center gap-1 rounded border border-border bg-background px-1.5 text-[10px] font-medium text-muted-foreground">
                <span>⌘</span>K
              </kbd>
            </button>
          </div>
          <Separator />
        
          <div className="flex-1 overflow-y-auto py-2">
            {conversationsLoading ? (
              <ConversationListSkeleton count={6} />
            ) : (conversations as Conversation[]).length === 0 ? (
              <div className="flex items-center justify-center h-full px-4">
                <NoConversations onCreateNew={() => setNewConvOpen(true)} />
              </div>
            ) : (
              (conversations as Conversation[]).map((conv: Conversation) => (
                <ConversationItem
                  key={conv.id}
                  id={conv.id}
                  title={conv.title || undefined}
                  avatarUrl={conv.avatarUrl}
                  type={conv.type}
                  members={conv.members}
                  lastMessage={conv.lastMessage || undefined}
                  isSelected={conv.id === selectedConvId}
                  onClick={() => setSelectedConvId(conv.id)}
                  users={users as User[]}
                  currentUserId={currentUserId}
                />
              ))
            )}
          </div>
        </div>

        {/* Mobile Overlay */}
        {sidebarOpen && (
          <div 
            className="fixed inset-0 z-40 bg-black/50 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

      {/* Main Chat Area */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {!selectedConv ? (
          <div className="flex items-center justify-center h-full">
            {/* Mobile: show sidebar toggle */}
            <div className="text-center md:hidden space-y-4">
              <Button
                variant="outline"
                size="icon"
                className="w-14 h-14 rounded-2xl"
                onClick={() => setSidebarOpen(true)}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </Button>
              <p className="text-sm text-muted-foreground">{t('chat.viewConversations')}</p>
            </div>
            {/* Desktop: welcome state */}
            <div className="hidden md:flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                <MessageSquare className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-lg font-medium">{t('chat.selectConversation')}</p>
                <p className="text-sm text-muted-foreground mt-1">Choose a conversation from the sidebar</p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="flex items-center gap-3 px-4 py-2.5 bg-card border-b border-border">
              {/* Hamburger Menu - Mobile Only */}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 md:hidden"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                aria-label="Toggle menu"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </Button>
              
              <div className="flex-1 min-w-0">
                <h2 className="text-[15px] font-semibold truncate">
                  {selectedConv.title || 
                    (selectedConv.type === 'DIRECT' 
                      ? getUserById(selectedConv.members.find((m: ConversationMember) => m.userId !== currentUserId)?.userId || '')?.name || 'Direct Chat'
                      : selectedConv.title || 'Group Chat'
                    )
                  }
                </h2>
                {selectedConv.type === 'DIRECT' ? (
                  peerPresence && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {peerPresence.online ? (
                        <span className="text-green-500 font-medium">Active now</span>
                      ) : (
                        <>Last seen {peerPresence.lastSeen ? new Date(peerPresence.lastSeen).toLocaleString() : 'recently'}</>
                      )}
                    </p>
                  )
                ) : (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {selectedConv.members.length} members
                  </p>
                )}
              </div>
              
              {/* Header Action Buttons */}
              <div className="flex items-center gap-1">
                {selectedConv.type === 'GROUP' && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setGroupSettingsOpen(true)} aria-label="Group settings">
                        <Users className="w-4 h-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Group settings</TooltipContent>
                  </Tooltip>
                )}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setExportImportOpen(true)} aria-label="Export conversation">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Export conversation</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost" size="icon" className="h-8 w-8"
                      onMouseEnter={() => {
                        if (selectedConvId) {
                          queryClient.prefetchQuery({
                            queryKey: ['pins', selectedConvId, undefined],
                            queryFn: () => import('../lib/pins').then(m => m.listPins({ conversationId: selectedConvId })),
                          });
                        }
                      }}
                      onClick={() => setShowPinnedPanel(true)}
                      aria-label="Pinned messages"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                      </svg>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Pinned messages</TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Messages Area */}
            <div id="messages-container" className="flex flex-col-reverse flex-1 px-4 py-3 overflow-y-auto bg-background">
              {messagesLoading ? (
                <MessageListSkeleton count={8} />
              ) : messagesError ? (
                <div className="flex items-center justify-center flex-1">
                  <div className="text-center text-red-500 dark:text-red-400">
                    <p>Error: {messagesError.message}</p>
                  </div>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex items-center justify-center flex-1">
                  <NoMessages />
                </div>
              ) : (
                <MessagesRenderer
                  messages={messages}
                  getUserById={getUserById}
                  currentUserId={currentUserId}
                  selectedConvId={selectedConvId!}
                  handleEdit={handleEdit}
                  handleDelete={handleDelete}
                  handleToggleReaction={handleToggleReaction}
                  reactions={reactions}
                  ensureReactions={ensureReactions}
                  replyCounts={replyCounts}
                  handleOpenThread={handleOpenThread}
                  openThreadId={openThreadId}
                  threadMap={threadMap}
                  threadInput={threadInput}
                  setThreadInput={setThreadInput}
                  handleSendThreadReply={handleSendThreadReply}
                />
              )}
            </div>

            {/* Typing Indicator */}
            {typingUsers.length > 0 && (
              <TypingIndicator
                typingUserIds={typingUsers}
                users={users as User[]}
                currentUserId={currentUserId}
              />
            )}

            {/* Message Input or Blocked Banner */}
            {isBlocked ? (
              <BlockedBanner
                type={blockDirection === 'blocker' ? 'blocker' : 'blocked'}
                userName={getDirectPeer(selectedConv)?.name || 'User'}
                onUnblock={blockDirection === 'blocker' ? handleUnblock : undefined}
              />
            ) : (
              <MessageInput
                conversationId={selectedConvId}
                onSend={handleSendMessage}
                onFileUpload={handleFileUpload}
                onVoiceUpload={handleVoiceUpload}
                onPasteImage={handlePasteImage}
                disabled={sendMessageMutation.isPending}
                onTypingStart={startTyping}
                onTypingStop={stopTyping}
              />
            )}
          </>
        )}
      </div>

      {/* Search Modal with Results */}
      <Suspense fallback={null}>
      <SearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSearch={handleSearch}
        conversations={conversations as Conversation[]}
        selectedConvId={selectedConvId}
        searchLoading={searchHook.loading}
        searchResults={searchHook.results}
        searchTotal={searchHook.total}
        searchError={searchHook.error}
        onJumpToMessage={handleJumpToMessage}
  />
      </Suspense>

      {/* New Conversation Modal */}
      <NewConversationModal
        open={newConvOpen}
        onOpenChange={setNewConvOpen}
        onCreateConversation={handleCreateConversation}
      />

      {/* Create Group Modal */}
      <Suspense fallback={null}>
      <CreateGroupModal
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
      />
      </Suspense>

      {/* Export Modal (Import removed) */}
      {exportImportOpen && selectedConvId && (
        <Suspense fallback={null}>
        <ExportModal
          conversationId={selectedConvId}
          open={exportImportOpen}
          onOpenChange={setExportImportOpen}
        />
        </Suspense>
      )}

      {/* Pinned Messages Panel */}
      {showPinnedPanel && selectedConvId && (
        <Suspense fallback={null}>
        <PinnedMessagesPanel
          conversationId={selectedConvId}
          onClose={() => setShowPinnedPanel(false)}
          onMessageClick={(messageId) => {
            // Scroll to message
            const el = document.querySelector(`[data-message-id="${messageId}"]`);
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setShowPinnedPanel(false);
          }}
          getUserById={getUserById}
        />
        </Suspense>
      )}

      {/* Group Settings Modal */}
      {groupSettingsOpen && selectedConv && selectedConv.type === 'GROUP' && (
        <Suspense fallback={null}>
        <GroupSettingsModal
          open={groupSettingsOpen}
          onOpenChange={setGroupSettingsOpen}
          conversation={selectedConv}
          getUserById={getUserById}
          currentUserId={currentUserId}
          onUpdateGroup={async () => {
            // Invalidate conversations to refresh the UI
            await queryClient.invalidateQueries({ queryKey: ['conversations', currentUserId] });
          }}
        />
        </Suspense>
      )}

      {/* Settings Modal */}
      <Suspense fallback={null}>
      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        currentUserId={currentUserId}
      />
      </Suspense>

      </div>
    </div>
    </TooltipProvider>
  );
}
