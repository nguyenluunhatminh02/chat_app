import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { useBlockUser } from '../../hooks/useModeration';
import { useAppContext } from '../../hooks/useAppContext';
import { ShieldOff, AlertTriangle } from 'lucide-react';

interface BlockUserModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  userName: string;
}

export function BlockUserModal({
  open,
  onOpenChange,
  userId,
  userName,
}: BlockUserModalProps) {
  const { currentUserId } = useAppContext();
  const [blocked, setBlocked] = useState(false);
  const blockUser = useBlockUser(currentUserId);

  const handleBlock = async () => {
    try {
      await blockUser.mutateAsync({ blockedUserId: userId });
      setBlocked(true);
      setTimeout(() => {
        onOpenChange(false);
        setBlocked(false);
      }, 2000);
    } catch (error) {
      console.error('Failed to block user:', error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldOff className="w-4 h-4 text-destructive" />
            Block User
          </DialogTitle>
        </DialogHeader>

        {blocked ? (
          <div className="py-8 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center">
              <ShieldOff className="w-6 h-6 text-destructive" />
            </div>
            <h3 className="text-base font-semibold text-foreground">User Blocked</h3>
            <p className="text-sm text-muted-foreground">
              You won&apos;t receive messages from {userName} anymore.
            </p>
          </div>
        ) : (
          <div className="space-y-4 pt-1">
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-4">
              <div className="flex gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h4 className="font-medium text-foreground mb-1">Block {userName}?</h4>
                  <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                    <li>They can&apos;t send you direct messages</li>
                    <li>You won&apos;t see their messages in groups</li>
                    <li>They won&apos;t be notified</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="flex-1"
                disabled={blockUser.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={handleBlock}
                disabled={blockUser.isPending}
                variant="destructive"
                className="flex-1"
              >
                {blockUser.isPending ? 'Blocking...' : 'Block User'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
