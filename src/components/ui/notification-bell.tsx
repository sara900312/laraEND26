import React, { useState, useEffect } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { notificationService } from '@/services/notificationService';
import { NotificationData } from '@/types/notification';
import { useLanguage } from '@/contexts/LanguageContext';
import { formatDistanceToNow } from 'date-fns';
import { ar } from 'date-fns/locale';

interface NotificationBellProps {
  userId: string;
  className?: string;
}

export function NotificationBell({ userId, className }: NotificationBellProps) {
  const { language } = useLanguage();
  const [notifications, setNotifications] = useState<NotificationData[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (userId) {
      loadNotifications();
      loadUnreadCount();

      // Auto-refresh every 30 seconds
      const interval = setInterval(() => {
        loadUnreadCount();
      }, 30000);

      return () => clearInterval(interval);
    }
  }, [userId]);

  // Demo data for testing when database tables don't exist
  const addDemoData = () => {
    const demoNotifications: NotificationData[] = [
      {
        id: 'demo-1',
        recipient_type: 'admin',
        recipient_id: userId,
        message: 'طلب جديد من العميل أحمد محمد',
        prompt: {
          title: 'طلب جديد',
          message: 'طلب جديد من العميل أحمد محمد',
          type: 'admin',
          order_id: 'order-123',
          order_code: 'ORD-001',
          url: '/admin/orders/order-123'
        },
        created_at: new Date().toISOString(),
        read: false,
        sent: true
      },
      {
        id: 'demo-2',
        recipient_type: 'admin',
        recipient_id: userId,
        message: 'تم تأكيد طلب رقم ORD-002',
        prompt: {
          title: 'تأكيد طلب',
          message: 'تم ��أكيد طلب رقم ORD-002',
          type: 'admin',
          order_id: 'order-124',
          order_code: 'ORD-002',
          url: '/admin/orders/order-124'
        },
        created_at: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
        read: true,
        sent: true
      }
    ];

    setNotifications(demoNotifications);
    setUnreadCount(demoNotifications.filter(n => !n.read).length);
  };

  const loadNotifications = async () => {
    setIsLoading(true);
    try {
      console.log('🔔 Loading notifications for user:', userId);
      const data = await notificationService.getNotificationHistory(userId, 20);
      console.log('🔔 Received notifications:', data?.length || 0, 'items');

      if (Array.isArray(data)) {
        setNotifications(data);
      } else {
        console.warn('🔔 Invalid notifications data:', typeof data, data);
        setNotifications([]);
      }
    } catch (error) {
      console.error('🔔 Failed to load notifications:', {
        error,
        message: error?.message,
        userId
      });
      setNotifications([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadUnreadCount = async () => {
    try {
      console.log('🔔 Loading unread count for user:', userId);
      const count = await notificationService.getUnreadNotificationsCount(userId);
      console.log('🔔 Received unread count:', count, typeof count);

      if (typeof count === 'number') {
        setUnreadCount(count);
      } else {
        console.warn('🔔 Invalid count type:', typeof count, count);
        setUnreadCount(0);
      }
    } catch (error) {
      console.error('🔔 Failed to load unread count:', {
        error,
        message: error?.message,
        stack: error?.stack,
        userId
      });
      setUnreadCount(0);
    }
  };

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      const success = await notificationService.markNotificationAsRead(notificationId);
      if (success) {
        setNotifications(prev =>
          prev.map(n => n.id === notificationId ? { ...n, read: true } : n)
        );
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  };

  const handleNotificationClick = (notification: NotificationData) => {
    if (!notification.read && notification.id) {
      handleMarkAsRead(notification.id);
    }
    
    // Navigate to the notification URL if available
    if (notification.prompt?.url) {
      window.location.href = notification.prompt.url;
    }
  };

  const formatNotificationTime = (dateString: string) => {
    const date = new Date(dateString);
    return formatDistanceToNow(date, {
      addSuffix: true,
      locale: language === 'ar' ? ar : undefined
    });
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={`relative ${className}`}
          onClick={() => setIsOpen(!isOpen)}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 w-5 rounded-full p-0 flex items-center justify-center text-xs"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="border-b p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">
              {language === 'ar' ? 'الإشعارات' : 'Notifications'}
            </h3>
            {unreadCount > 0 && (
              <Badge variant="secondary">
                {unreadCount} {language === 'ar' ? 'جديد' : 'new'}
              </Badge>
            )}
          </div>
        </div>
        
        <ScrollArea className="h-80">
          {isLoading ? (
            <div className="flex items-center justify-center h-20">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
              <Bell className="h-8 w-8 mb-2" />
              <p className="text-sm mb-3">
                {language === 'ar' ? 'لا توجد إشعارات' : 'No notifications'}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={addDemoData}
                className="text-xs"
              >
                {language === 'ar' ? 'تحميل بيانات تجريبية' : 'Load Demo Data'}
              </Button>
              <p className="text-xs text-muted-foreground mt-2 text-center max-w-[200px]">
                {language === 'ar'
                  ? 'قم بتطبيق migration قاعدة البيانات أولاً للاستخدام الحقيقي'
                  : 'Apply database migration first for real usage'}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {notifications.map((notification) => (
                <div
                  key={notification.id || `${notification.created_at}-${notification.message}`}
                  className={`p-3 border-b cursor-pointer hover:bg-muted/50 transition-colors ${
                    !notification.read ? 'bg-muted/30' : ''
                  }`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-medium line-clamp-1">
                          {notification.prompt?.title || 'إشعار'}
                        </h4>
                        {!notification.read && (
                          <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {notification.message}
                      </p>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">
                          {notification.created_at && formatNotificationTime(notification.created_at)}
                        </span>
                        <div className="flex gap-1">
                          {notification.prompt?.order_code && (
                            <Badge variant="outline" className="text-xs">
                              #{notification.prompt.order_code}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    {!notification.read && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (notification.id) {
                            handleMarkAsRead(notification.id);
                          }
                        }}
                      >
                        <Check className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
        
        <div className="border-t p-2 space-y-1">
          {notifications.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs"
              onClick={() => {
                // Navigate to full notifications page
                setIsOpen(false);
              }}
            >
              {language === 'ar' ? 'عرض جميع الإشعارات' : 'View all notifications'}
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            className="w-full text-xs"
            onClick={async () => {
              try {
                const success = await notificationService.createTestNotification(userId);
                if (success) {
                  // Refresh data
                  await loadNotifications();
                  await loadUnreadCount();
                }
              } catch (error) {
                console.error('Failed to create test notification:', error);
              }
            }}
          >
            {language === 'ar' ? 'إنشاء إشعار تجريبي' : 'Create Test Notification'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="w-full text-xs"
            onClick={() => {
              setIsOpen(false);
              window.location.href = '/notification-test';
            }}
          >
            {language === 'ar' ? 'صفحة الاختبار' : 'Test Page'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
