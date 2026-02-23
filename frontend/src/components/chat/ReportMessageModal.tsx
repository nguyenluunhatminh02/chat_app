import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { useCreateReport } from '../../hooks/useModeration';
import { useAppContext } from '../../hooks/useAppContext';
import type { ReportReason } from '../../lib/moderation';
import { CheckCircle2, Check } from 'lucide-react';

interface ReportMessageModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  messageId: string;
  messageContent?: string;
}

const REASONS: { value: ReportReason; label: string; icon: string }[] = [
  { value: 'SPAM', label: 'Spam', icon: '📧' },
  { value: 'ABUSE', label: 'Harassment or Abuse', icon: '⚠️' },
  { value: 'NSFW', label: 'Inappropriate Content (NSFW)', icon: '🔞' },
  { value: 'HARASSMENT', label: 'Bullying or Harassment', icon: '😡' },
  { value: 'OTHER', label: 'Other', icon: '❓' },
];

export function ReportMessageModal({
  open,
  onOpenChange,
  messageId,
  messageContent,
}: ReportMessageModalProps) {
  const { currentUserId } = useAppContext();
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const createReport = useCreateReport(currentUserId);

  const handleSubmit = async () => {
    if (!selectedReason) return;

    try {
      await createReport.mutateAsync({
        type: 'MESSAGE',
        targetMessageId: messageId,
        reason: selectedReason,
        details: details.trim() || undefined,
      });
      setSubmitted(true);
      setTimeout(() => {
        onOpenChange(false);
        setSubmitted(false);
        setSelectedReason(null);
        setDetails('');
      }, 2000);
    } catch (error) {
      console.error('Failed to submit report:', error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Report Message</DialogTitle>
        </DialogHeader>

        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-full bg-green-500/10 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-green-500" />
            </div>
            <h3 className="text-base font-semibold text-foreground">Report Submitted</h3>
            <p className="text-sm text-muted-foreground">
              Thank you for helping keep our community safe.
            </p>
          </div>
        ) : (
          <div className="space-y-4 pt-1">
            {/* Message Preview */}
            {messageContent && (
              <div className="bg-muted rounded-lg p-3 border border-border">
                <p className="text-xs font-medium text-muted-foreground mb-1">Message:</p>
                <p className="text-sm text-foreground line-clamp-3">{messageContent}</p>
              </div>
            )}

            {/* Reason Selection */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Why are you reporting this message? *
              </label>
              <div className="space-y-1.5">
                {REASONS.map((reason) => (
                  <button
                    key={reason.value}
                    type="button"
                    onClick={() => setSelectedReason(reason.value)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border-2 transition-all text-left ${
                      selectedReason === reason.value
                        ? 'border-destructive bg-destructive/8'
                        : 'border-border hover:border-border/60 hover:bg-accent'
                    }`}
                  >
                    <span className="text-lg">{reason.icon}</span>
                    <span className="text-sm font-medium text-foreground">{reason.label}</span>
                    {selectedReason === reason.value && (
                      <Check className="ml-auto w-4 h-4 text-destructive" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Additional Details */}
            <div>
              <label htmlFor="details" className="block text-sm font-medium text-foreground mb-1.5">
                Additional details (optional)
              </label>
              <Input
                id="details"
                type="text"
                placeholder="Provide more context..."
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 pt-1">
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="flex-1"
                disabled={createReport.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={!selectedReason || createReport.isPending}
                variant="destructive"
                className="flex-1"
              >
                {createReport.isPending ? 'Submitting...' : 'Submit Report'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
