import { useState, useEffect } from 'react';
import { Bell, BellOff, X } from 'lucide-react';

/**
 * Component to show notification permission status and prompt
 * Shows a banner if notifications are not enabled
 */
export function NotificationBanner() {
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [dismissed, setDismissed] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if ('Notification' in window) {
      setPermission(Notification.permission);
    }
  }, []);

  const requestPermission = async () => {
    if (!('Notification' in window)) {
      return;
    }

    setLoading(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      
      if (result === 'granted') {
        // Permission granted, the push hook will handle subscription
        setDismissed(true);
      }
    } catch (error) {
      console.error('Failed to request notification permission:', error);
    } finally {
      setLoading(false);
    }
  };

  // Don't show if:
  // - Notifications not supported
  // - Permission already granted
  // - User dismissed
  if (!('Notification' in window) || permission === 'granted' || dismissed) {
    return null;
  }

  // Don't show if permission denied (user explicitly blocked)
  if (permission === 'denied') {
    return (
      <div className="bg-gray-50 border-b border-gray-200 px-4 py-2">
        <div className="flex items-center">
          <BellOff className="h-4 w-4 text-gray-400 mr-2 flex-shrink-0" />
          <p className="flex-1 text-xs text-gray-500">
            Notifications blocked. Enable in browser settings for message alerts.
          </p>
          <button
            onClick={() => setDismissed(true)}
            className="ml-2 flex-shrink-0 text-gray-400 hover:text-gray-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  // Show enable banner if permission is 'default' (not yet asked)
  return (
    <div className="bg-blue-50 border-b border-blue-200 px-4 py-2">
      <div className="flex items-center">
        <Bell className="h-4 w-4 text-blue-500 mr-2 flex-shrink-0" />
        <p className="flex-1 text-xs text-blue-700">
          Enable notifications to get message alerts.
        </p>
        <button
          onClick={requestPermission}
          disabled={loading}
          className="ml-2 px-3 py-1 bg-blue-500 text-white text-xs font-medium rounded hover:bg-blue-600 disabled:opacity-50"
        >
          {loading ? '...' : 'Enable'}
        </button>
        <button
          onClick={() => setDismissed(true)}
          className="ml-2 flex-shrink-0 text-blue-400 hover:text-blue-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
