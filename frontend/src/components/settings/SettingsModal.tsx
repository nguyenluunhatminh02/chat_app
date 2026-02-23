import { useState, useEffect } from 'react';
import { useTheme } from 'next-themes';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { Switch } from '../ui/switch';
import { Label } from '../ui/label';
import { Separator } from '../ui/separator';
import { Bell, BellOff, Moon, Sun, Settings as SettingsIcon, AlertTriangle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { LanguageSelector } from './LanguageSelector';
import { useI18n } from '../../lib/i18n';

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId: string;
}

export function SettingsModal({
  open,
  onOpenChange,
  currentUserId,
}: SettingsModalProps) {
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>('default');
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();

  // Load settings from localStorage
  useEffect(() => {
    const savedNotifications = localStorage.getItem(`notifications-${currentUserId}`);
    
    if (savedNotifications !== null) {
      setNotificationsEnabled(savedNotifications === 'true');
    }

    // Check browser notification permission
    if ('Notification' in window) {
      setPushPermission(Notification.permission);
    }
  }, [currentUserId]);

  const handleToggleNotifications = async () => {
    if (!notificationsEnabled && 'Notification' in window) {
      // Requesting permission to enable notifications
      const permission = await Notification.requestPermission();
      setPushPermission(permission);
      
      if (permission === 'granted') {
        setNotificationsEnabled(true);
        localStorage.setItem(`notifications-${currentUserId}`, 'true');
        toast.success('Notifications enabled!');
      } else if (permission === 'denied') {
        toast.error('Notification permission denied. Please enable in browser settings.');
      }
    } else {
      // Disabling notifications
      setNotificationsEnabled(!notificationsEnabled);
      localStorage.setItem(`notifications-${currentUserId}`, String(!notificationsEnabled));
      toast.success(notificationsEnabled ? 'Notifications disabled' : 'Notifications enabled');
    }
  };

  const handleToggleDarkMode = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    toast.success(newTheme === 'dark' ? 'Dark mode enabled' : 'Light mode enabled');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SettingsIcon className="w-4 h-4" />
            Settings
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 pt-2">
          {/* Notifications Section */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Notifications</h3>
            
            <div className="flex items-center justify-between p-3.5 bg-muted/50 rounded-lg border border-border">
              <div className="flex items-center gap-3">
                {notificationsEnabled ? (
                  <Bell className="w-4 h-4 text-primary" />
                ) : (
                  <BellOff className="w-4 h-4 text-muted-foreground" />
                )}
                <div>
                  <Label className="font-medium text-foreground">Push Notifications</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {pushPermission === 'granted' 
                      ? 'Receive notifications for new messages'
                      : pushPermission === 'denied'
                      ? 'Permission denied - enable in browser settings'
                      : 'Click to enable push notifications'}
                  </p>
                </div>
              </div>
              <Switch
                checked={notificationsEnabled}
                onCheckedChange={() => handleToggleNotifications()}
              />
            </div>

            {pushPermission === 'denied' && (
              <div className="flex items-start gap-2 text-xs text-amber-600 bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                <span>Notifications are blocked. Enable them in your browser settings for this site.</span>
              </div>
            )}
          </div>

          <Separator />

          {/* Appearance Section */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Appearance</h3>
            
            <div className="flex items-center justify-between p-3.5 bg-muted/50 rounded-lg border border-border">
              <div className="flex items-center gap-3">
                {theme === 'dark' ? (
                  <Moon className="w-4 h-4 text-primary" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
                <div>
                  <Label className="font-medium text-foreground">Dark Mode</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {theme === 'dark' ? 'Dark theme enabled' : 'Light theme enabled'}
                  </p>
                </div>
              </div>
              <Switch
                checked={theme === 'dark'}
                onCheckedChange={() => handleToggleDarkMode()}
              />
            </div>
          </div>

          <Separator />

          {/* Language Section */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('common.language')}</h3>
            <LanguageSelector />
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-4 border-t border-border">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
