import { useState } from 'react';
import { Users } from 'lucide-react';
import { useWorkspaces, useCreateWorkspace, useWorkspaceMembers } from '../../hooks/useWorkspaces';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { AddMemberModal } from './AddMemberModal';
import { WorkspaceMembersPanel } from './WorkspaceMembersPanel';
import { toast } from 'react-hot-toast';

export function WorkspaceSelector() {
  const { data: workspaces, isLoading } = useWorkspaces();
  const createMutation = useCreateWorkspace();
  const [showCreate, setShowCreate] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [newName, setNewName] = useState('');
  
  const currentWorkspaceId = localStorage.getItem('x-workspace-id') || 'ws_default';
  const { data: currentMembers } = useWorkspaceMembers(currentWorkspaceId);

  const handleSelect = (workspaceId: string) => {
    localStorage.setItem('x-workspace-id', workspaceId);
    window.location.reload(); // Reload to apply workspace filter
  };

  const handleCreate = async () => {
    if (!newName.trim()) {
      toast.error('Please enter a workspace name');
      return;
    }
    try {
      const ws = await createMutation.mutateAsync(newName.trim());
      toast.success(`Workspace "${newName.trim()}" created!`);
      setNewName('');
      setShowCreate(false);
      handleSelect(ws.id);
    } catch (error) {
      console.error('Failed to create workspace:', error);
      const message = (error as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message 
        || (error as Error)?.message 
        || 'Failed to create workspace';
      toast.error(message);
    }
  };

  if (isLoading) {
    return (
      <div className="p-4 border-b border-border bg-muted/30">
        <div className="h-8 bg-muted rounded animate-pulse"></div>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center gap-2 px-1 py-1.5 bg-muted/60 rounded-lg">
        <button
          onClick={() => setShowMembers(true)}
          className="flex-1 flex items-center gap-2 px-2 py-1 text-xs font-medium text-foreground hover:bg-accent rounded transition-colors truncate"
          title="View workspace members"
        >
          <Users className="w-3.5 h-3.5 text-primary flex-shrink-0" />
          <span className="truncate">{workspaces?.find(w => w.id === currentWorkspaceId)?.name || 'Workspace'}</span>
          {currentMembers && (
            <span className="text-muted-foreground text-[10px]">({currentMembers.length})</span>
          )}
        </button>
        <button
          onClick={() => setShowAddMember(true)}
          className="text-[10px] px-1.5 py-0.5 text-primary hover:bg-primary/10 rounded transition-colors flex-shrink-0"
          title="Add member"
        >
          +
        </button>
      </div>

      {/* Create Workspace Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Create New Workspace</DialogTitle>
          </DialogHeader>
          <div className="pt-2 space-y-4">
            <div>
              <label className="block mb-1.5 text-sm font-medium text-foreground">
                Workspace Name
              </label>
              <Input
                placeholder="e.g., Marketing Team, Engineering"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                autoFocus
                className="w-full"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button 
                variant="ghost" 
                onClick={() => {
                  setShowCreate(false);
                  setNewName('');
                }}
              >
                Cancel
              </Button>
              <Button 
                onClick={handleCreate} 
                disabled={!newName.trim() || createMutation.isPending}
              >
                {createMutation.isPending ? 'Creating...' : 'Create Workspace'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Member Modal */}
      <AddMemberModal
        workspaceId={currentWorkspaceId}
        open={showAddMember}
        onOpenChange={setShowAddMember}
      />

      {/* Members Panel */}
      {showMembers && (
        <WorkspaceMembersPanel
          workspaceId={currentWorkspaceId}
          onClose={() => setShowMembers(false)}
        />
      )}
    </>
  );
}
