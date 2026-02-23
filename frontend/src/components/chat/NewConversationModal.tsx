// NewConversationModal.tsx
import { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogClose,
} from '../ui/dialog';
// DialogClose still used in footer Cancel button
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { cn } from '../../utils/cn';
import { useUsers } from '../../hooks/useUsers';
import { useAppContext } from '../../hooks/useAppContext';
import { useConversations } from '../../hooks/useConversations';
import { Check, Users } from 'lucide-react';
import type { User, Conversation } from '../../types';

function getInitials(name: string) {
  const parts = (name || '').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name || 'U').slice(0, 2).toUpperCase();
}

interface NewConversationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateConversation: (
    type: 'DIRECT' | 'GROUP',
    members: string[],
    title?: string
  ) => Promise<void>;
}

export function NewConversationModal({
  open,
  onOpenChange,
  onCreateConversation,
}: NewConversationModalProps) {
  // data
  const { data: users = [] } = useUsers();
  const { currentUserId } = useAppContext();
  const { data: conversations = [] } = useConversations(currentUserId);

  const typedUsers = users as User[];
  const typedConversations = conversations as Conversation[];

  // state
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [groupTitle, setGroupTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  // reset state khi modal đóng
  useEffect(() => {
    if (!open) {
      setSelectedUsers([]);
      setGroupTitle('');
      setSearchQuery('');
      setLoading(false);
    }
  }, [open]);

  const availableUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return typedUsers
      .filter((u) => u.id !== currentUserId)
      .filter((u) =>
        q
          ? (u.name || '').toLowerCase().includes(q) ||
            (u.email || '').toLowerCase().includes(q)
          : true
      );
  }, [typedUsers, currentUserId, searchQuery]);

  const toggleUser = (userId: string) => {
    setSelectedUsers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleCreate = async () => {
    if (selectedUsers.length === 0) return;
    setLoading(true);
    try {
      if (selectedUsers.length === 1) {
        // check DIRECT exists
        const existingDirect = typedConversations.find(
          (conv) =>
            conv.type === 'DIRECT' &&
            conv.members.length === 2 &&
            conv.members.some((m) => m.userId === selectedUsers[0]) &&
            conv.members.some((m) => m.userId === currentUserId)
        );

        if (existingDirect) {
          // đóng modal, parent có thể chuyển chọn hội thoại sẵn có
          onOpenChange(false);
          await onCreateConversation('DIRECT', selectedUsers);
          return;
        }
        await onCreateConversation('DIRECT', selectedUsers);
      } else {
        await onCreateConversation('GROUP', selectedUsers, groupTitle || undefined);
      }
      onOpenChange(false);
    } catch (e) {
      console.error('Failed to create conversation:', e);
    } finally {
      setLoading(false);
    }
  };

  const isGroup = selectedUsers.length > 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!p-0 gap-0 flex flex-col w-[95vw] max-w-[480px] max-h-[85vh] overflow-hidden bg-background border border-border">
        {/* Header */}
        <div className="flex items-center gap-3 px-5 pt-5 pb-4 border-b border-border bg-background rounded-t-lg">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10 flex-shrink-0">
            <Users className="w-4 h-4 text-primary" />
          </div>
          <DialogTitle className="text-base font-semibold text-foreground">
            New Conversation
          </DialogTitle>
        </div>

        {/* Search + Filters */}
        <div className="px-5 py-3 bg-background border-b border-border space-y-2">
          <Input
            type="text"
            placeholder="Search users..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-muted/50 border-border"
          />

          {isGroup && (
            <Input
              type="text"
              placeholder="Group name (optional)"
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              className="bg-muted/50 border-border"
            />
          )}

          <p className="text-xs text-muted-foreground">
            {selectedUsers.length === 0 ? (
              'Select users to start a conversation'
            ) : (
              <span className="text-primary font-medium">
                {selectedUsers.length === 1
                  ? '1 user selected'
                  : `${selectedUsers.length} users selected`}
                {isGroup && ' · Group chat'}
              </span>
            )}
          </p>
        </div>

        {/* User list */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 bg-background">
          {availableUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Users className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">{searchQuery ? 'No users found' : 'No users available'}</p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {availableUsers.map((user) => {
                const isSelected = selectedUsers.includes(user.id);
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => toggleUser(user.id)}
                    className={cn(
                      'w-full rounded-lg px-3 py-2.5 flex items-center gap-3 text-left transition-colors',
                      'hover:bg-accent',
                      isSelected && 'bg-primary/5 hover:bg-primary/10'
                    )}
                  >
                    <Avatar className="h-9 w-9 flex-shrink-0">
                      <AvatarFallback className="text-xs font-bold bg-primary/10 text-primary">
                        {getInitials(user.name || user.email || 'U')}
                      </AvatarFallback>
                    </Avatar>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {user.name || 'Unknown User'}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                    </div>

                    <div
                      className={cn(
                        'flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all',
                        isSelected
                          ? 'bg-primary border-primary'
                          : 'border-border'
                      )}
                    >
                      {isSelected && <Check className="w-3 h-3 text-primary-foreground" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-2 px-5 py-4 border-t border-border bg-background rounded-b-lg">
          <DialogClose asChild>
            <Button variant="outline" className="flex-1" disabled={loading}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            onClick={handleCreate}
            disabled={selectedUsers.length === 0 || loading}
            className="flex-1"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full animate-spin" />
                Creating...
              </span>
            ) : (
              'Create'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
