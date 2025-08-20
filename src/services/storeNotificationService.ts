import { supabase } from '@/integrations/supabase/client';
import { handleSupabaseError } from '@/utils/errorHandler';

interface StoreNotificationData {
  storeId: string;
  title: string;
  message: string;
  type: 'order_assigned' | 'order_reminder' | 'system' | 'general';
  orderId?: string;
  orderCode?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
}

class StoreNotificationService {
  private baseUrl = 'https://wkzjovhlljeaqzoytpeb.supabase.co/functions/v1';

  async sendNotification(data: StoreNotificationData): Promise<boolean> {
    try {
      // إرسال الإشعار مباشرة إلى جدول notifications
      const { error } = await supabase
        .from('notifications')
        .insert({
          recipient_type: 'store',
          recipient_id: data.storeId,
          message: data.message,
          prompt: {
            title: data.title,
            message: data.message,
            type: 'store',
            order_id: data.orderId,
            order_code: data.orderCode,
            url: data.orderId ? `/store/orders/${data.orderId}` : '/store/dashboard',
            action_required: data.type === 'order_assigned' || data.type === 'order_reminder',
            priority: data.priority || 'medium'
          },
          created_at: new Date().toISOString(),
          read: false,
          sent: true
        });

      if (error) {
        console.error('❌ Supabase error in send store notification:', {
          message: error.message || 'Unknown error',
          details: error.details || 'No details available',
          hint: error.hint || 'No hint available',
          code: error.code || 'No code available',
          data
        });
        handleSupabaseError(error, 'send store notification', data);
        return false;
      }

      console.log('✅ Store notification sent successfully:', data);
      return true;
    } catch (error) {
      console.error('❌ Error sending store notification:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : 'No stack trace',
        data
      });
      return false;
    }
  }

  // إشعار طلب جديد للمتجر
  async notifyNewOrder(storeId: string, orderCode: string, customerName: string, orderId?: string): Promise<boolean> {
    return await this.sendNotification({
      storeId,
      title: 'طلب جديد وصل!',
      message: `وصل طلب جديد رقم ${orderCode} من العميل ${customerName}. يرجى المراجعة والرد سريعاً.`,
      type: 'order_assigned',
      orderId,
      orderCode,
      priority: 'high'
    });
  }

  // تذكير للمتجر بطلب لم يتم الرد عليه
  async sendOrderReminder(storeId: string, orderCode: string, orderId?: string): Promise<boolean> {
    return await this.sendNotification({
      storeId,
      title: 'تذكير: طلب في انتظار الرد',
      message: `الطلب رقم ${orderCode} لا يزال في انتظار ردكم. يرجى المراجعة والرد في أقرب وقت.`,
      type: 'order_reminder',
      orderId,
      orderCode,
      priority: 'urgent'
    });
  }

  // إشعار نظام للمتجر
  async sendSystemNotification(storeId: string, title: string, message: string): Promise<boolean> {
    return await this.sendNotification({
      storeId,
      title,
      message,
      type: 'system',
      priority: 'medium'
    });
  }

  // إشعار عام للمتجر
  async sendGeneralNotification(storeId: string, title: string, message: string): Promise<boolean> {
    return await this.sendNotification({
      storeId,
      title,
      message,
      type: 'general',
      priority: 'low'
    });
  }

  // إشعار جماعي لجميع المتاجر
  async sendBroadcastNotification(title: string, message: string, type: 'system' | 'general' = 'general'): Promise<number> {
    try {
      // الحصول على جميع المتاجر
      const { data: stores, error } = await supabase
        .from('stores')
        .select('id');

      if (error || !stores) {
        console.error('❌ Failed to get stores for broadcast:', {
          error: error?.message || JSON.stringify(error) || String(error),
          details: error?.details || 'No details available',
          hint: error?.hint || 'No hint available'
        });
        return 0;
      }

      let successCount = 0;
      
      // إرسال إشعار لكل متجر
      for (const store of stores) {
        const success = await this.sendNotification({
          storeId: store.id,
          title,
          message,
          type,
          priority: type === 'system' ? 'high' : 'medium'
        });
        
        if (success) successCount++;
      }

      console.log(`📢 Broadcast notification sent to ${successCount}/${stores.length} stores`);
      return successCount;
    } catch (error) {
      console.error('❌ Error sending broadcast notification:', error);
      return 0;
    }
  }

  // تشغيل إشعارات تلقائية للطلبات الجديدة
  async processOrderAssignment(orderId: string, orderCode: string, storeId: string, customerName: string): Promise<void> {
    try {
      console.log(`📱 Processing order assignment notification: ${orderCode} → Store ${storeId}`);
      
      await this.notifyNewOrder(storeId, orderCode, customerName, orderId);
      
      // إعداد تذكير تلقائي بعد 10 دقائق إذا لم يتم ��لرد
      setTimeout(async () => {
        try {
          // التحقق من حالة الطلب
          const { data: order } = await supabase
            .from('orders')
            .select('store_response_status')
            .eq('id', orderId)
            .single();

          // إرسال تذكير فقط إذا لم يتم الرد بعد
          if (!order?.store_response_status) {
            await this.sendOrderReminder(storeId, orderCode, orderId);
            console.log(`⏰ Reminder sent for order ${orderCode}`);
          }
        } catch (error) {
          console.error('❌ Error checking order status for reminder:', error);
        }
      }, 10 * 60 * 1000); // 10 دقائق

    } catch (error) {
      console.error('❌ Error processing order assignment notification:', error);
    }
  }

  // الحصول على إحصائيات الإشعارات للمتجر
  async getNotificationStats(storeId: string): Promise<{
    total: number;
    unread: number;
    byType: Record<string, number>;
  }> {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('read, prompt')
        .eq('recipient_id', storeId)
        .eq('recipient_type', 'store');

      if (error || !data) {
        return { total: 0, unread: 0, byType: {} };
      }

      const stats = {
        total: data.length,
        unread: data.filter(n => !n.read).length,
        byType: {} as Record<string, number>
      };

      // إحصائيات حسب النوع
      data.forEach(notification => {
        const type = notification.prompt?.type || 'general';
        stats.byType[type] = (stats.byType[type] || 0) + 1;
      });

      return stats;
    } catch (error) {
      console.error('❌ Error getting notification stats:', {
        error: error instanceof Error ? error.message : JSON.stringify(error) || String(error),
        stack: error instanceof Error ? error.stack : 'No stack trace',
        storeId
      });
      return { total: 0, unread: 0, byType: {} };
    }
  }

  // تنظيف الإشعارات القديمة (أكثر من 30 يوم)
  async cleanupOldNotifications(): Promise<number> {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const { data, error } = await supabase
        .from('notifications')
        .delete()
        .eq('recipient_type', 'store')
        .lt('created_at', thirtyDaysAgo.toISOString())
        .select('id');

      if (error) {
        console.error('❌ Error cleaning up old notifications:', {
          error: error?.message || JSON.stringify(error) || String(error),
          details: error?.details || 'No details available'
        });
        return 0;
      }

      const deletedCount = data?.length || 0;
      console.log(`🧹 Cleaned up ${deletedCount} old store notifications`);
      return deletedCount;
    } catch (error) {
      console.error('❌ Error cleaning up old notifications:', {
        error: error instanceof Error ? error.message : JSON.stringify(error) || String(error),
        stack: error instanceof Error ? error.stack : 'No stack trace'
      });
      return 0;
    }
  }
}

// تصدير مثيل واحد من الخدمة
export const storeNotificationService = new StoreNotificationService();

// معالج الأحداث التلقائي للطلبات الجد��دة
export const handleOrderAssignmentNotification = async (
  orderId: string, 
  orderCode: string, 
  storeId: string, 
  customerName: string
) => {
  await storeNotificationService.processOrderAssignment(orderId, orderCode, storeId, customerName);
};

// دالة مساعدة لإرسال إشعار اختبار
export const sendTestNotification = async (storeId: string) => {
  return await storeNotificationService.sendNotification({
    storeId,
    title: 'إشعار تجريبي',
    message: `هذا إشعار تج��يبي تم إرساله في ${new Date().toLocaleTimeString('ar')}`,
    type: 'general',
    priority: 'low'
  });
};
