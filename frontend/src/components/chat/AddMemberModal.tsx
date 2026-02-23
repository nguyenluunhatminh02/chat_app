import { useState } from 'react';
import { useAddWorkspaceMember, useWorkspaceMembers } from '../../hooks/useWorkspaces';
import { useUsers } from '../../hooks/useUsers';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { Check } from 'lucide-react';
import type { User } from '../../types';
import { toast } from 'react-hot-toast';

interface AddMemberModalProps {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddMemberModal({ workspaceId, open, onOpenChange }: AddMemberModalProps) {
  const { data: allUsers } = useUsers();
  const { data: members } = useWorkspaceMembers(workspaceId);
  const addMemberMutation = useAddWorkspaceMember();
  
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<'MEMBER' | 'ADMIN'>('MEMBER');

  // Filter out users who are already members
  const memberUserIds = new Set(members?.map(m => m.userId) || []);
  const availableUsers = (allUsers as User[])?.filter(u => !memberUserIds.has(u.id)) || [];
  
  // Filter by search query
  const filteredUsers = availableUsers.filter(u => 
    u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAdd = async () => {
    if (!selectedUserId) {
      toast.error('Please select a user');
      return;
    }
    
    try {
      await addMemberMutation.mutateAsync({
        workspaceId,
        userId: selectedUserId,
        role: selectedRole,
      });
      
      toast.success(`Member added as ${selectedRole}`);
      
      // Reset and close
      setSelectedUserId(null);
      setSearchQuery('');
      setSelectedRole('MEMBER');
      onOpenChange(false);
    } catch (error) {
      console.error('Failed to add member:', error);
      const message = (error as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message 
        || (error as Error)?.message 
        || 'Failed to add member';
      toast.error(message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-[500px] sm:w-full">
        <DialogHeader>
          <DialogTitle>Add Member to Workspace</DialogTitle>
        </DialogHeader>
        
        <div className="pt-2 space-y-4">
          {/* Search Input */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-foreground">
              Search Users
            </label>
            <Input
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
              className="w-full"
            />
          </div>

          {/* User List */}
          <div className="overflow-y-auto border border-border rounded-lg max-h-64">
            {filteredUsers.length === 0 ? (
              <div className="p-4 text-sm text-center text-muted-foreground">
                {searchQuery ? 'No users found' : 'No available users to add'}
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredUsers.map((user) => (
                  <button
                    key={user.id}
                    onClick={() => setSelectedUserId(user.id)}
                    className={`w-full text-left p-3 hover:bg-accent transition-colors ${
                      selectedUserId === user.id ? 'bg-primary/8 border-l-2 border-primary' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
                          {(user.name || user.email)[0].toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-foreground truncate">
                          {user.name || 'Unnamed User'}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {user.email}
                        </div>
                      </div>

                      {selectedUserId === user.id && (
                        <Check className="flex-shrink-0 w-4 h-4 text-primary" />
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Role Selection */}
          {selectedUserId && (
            <div>
              <label className="block mb-2 text-sm font-medium text-foreground">
                Role
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  onClick={() => setSelectedRole('MEMBER')}
                  className={`flex-1 px-4 py-2.5 rounded-lg border-2 transition-all text-left ${
                    selectedRole === 'MEMBER'
                      ? 'border-primary bg-primary/8 text-primary'
                      : 'border-border hover:border-border/80 text-foreground'
                  }`}
                >
                  <div className="font-medium text-sm">Member</div>
                  <div className="text-xs text-muted-foreground">Can view and participate</div>
                </button>
                <button
                  onClick={() => setSelectedRole('ADMIN')}
                  className={`flex-1 px-4 py-2.5 rounded-lg border-2 transition-all text-left ${
                    selectedRole === 'ADMIN'
                      ? 'border-primary bg-primary/8 text-primary'
                      : 'border-border hover:border-border/80 text-foreground'
                  }`}
                >
                  <div className="font-medium text-sm">Admin</div>
                  <div className="text-xs text-muted-foreground">Can add members</div>
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col justify-end gap-2 pt-2 border-t border-border sm:flex-row">
            <Button 
              variant="ghost" 
              onClick={() => {
                onOpenChange(false);
                setSelectedUserId(null);
                setSearchQuery('');
                setSelectedRole('MEMBER');
              }}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleAdd}
              disabled={!selectedUserId || addMemberMutation.isPending}
              className="w-full sm:w-auto"
            >
              {addMemberMutation.isPending ? 'Adding...' : 'Add Member'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
