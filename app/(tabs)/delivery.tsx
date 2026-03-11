import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TouchableOpacity,
} from 'react-native';
import { supabase, OrderWithItems } from '@/lib/supabase';
import { Calendar, MapPin } from 'lucide-react-native';

type DeliverySection = {
  title: string;
  data: OrderWithItems[];
};

export default function DeliverySchedule() {
  const [sections, setSections] = useState<DeliverySection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDeliverySchedule();

    const ordersChannel = supabase
      .channel('orders-changes-delivery')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          fetchDeliverySchedule();
        }
      )
      .subscribe();

    const orderItemsChannel = supabase
      .channel('order-items-changes-delivery')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items' },
        () => {
          fetchDeliverySchedule();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(orderItemsChannel);
    };
  }, []);

  const fetchDeliverySchedule = async () => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*, products(*))')
        .order('delivery_date', { ascending: true });

      if (error) throw error;

      const groupedOrders = (data || []).reduce((acc, order) => {
        const date = order.delivery_date;
        if (!acc[date]) {
          acc[date] = [];
        }
        acc[date].push(order);
        return acc;
      }, {} as Record<string, OrderWithItems[]>);

      const sectionsData = Object.entries(groupedOrders).map(([date, orders]) => ({
        title: date,
        data: orders,
      }));

      setSections(sectionsData);
    } catch (error) {
      console.error('Error fetching delivery schedule:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const [year, month, day] = dateString.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    const today = new Date();
    const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const tomorrowOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

    if (date.getTime() === todayOnly.getTime()) {
      return 'Hari Ini';
    } else if (date.getTime() === tomorrowOnly.getTime()) {
      return 'Besok';
    } else {
      return date.toLocaleDateString('id-ID', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      belum_bayar: '#f59e0b',
      sudah_bayar: '#10b981',
      sedang_dibuat: '#3b82f6',
      diantar_belum_bayar: '#ec4899',
    };
    return colors[status] || '#6b7280';
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      belum_bayar: 'Belum Bayar',
      sudah_bayar: 'Sudah Bayar',
      sedang_dibuat: 'Sedang Dibuat',
      diantar_belum_bayar: 'Diantar - Belum Bayar',
    };
    return labels[status] || status;
  };

  const renderSectionHeader = ({ section }: { section: DeliverySection }) => (
    <View style={styles.sectionHeader}>
      <Calendar size={20} color="#2563eb" />
      <Text style={styles.sectionTitle}>{formatDate(section.title)}</Text>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{section.data.length}</Text>
      </View>
    </View>
  );

  const renderOrder = ({ item }: { item: OrderWithItems }) => {
    const itemCount = item.order_items?.reduce((sum, oi) => sum + oi.quantity, 0) || 0;
    return (
      <View style={styles.orderCard}>
        <View style={styles.orderHeader}>
          <View style={styles.orderInfo}>
            <Text style={styles.customerName}>{item.customer_name}</Text>
            <Text style={styles.orderItems}>{itemCount} item</Text>
          </View>
          <View style={styles.orderRight}>
            <Text style={styles.orderPrice}>
              Rp {item.total_price.toLocaleString('id-ID')}
            </Text>
            <View
              style={[
                styles.statusIndicator,
                { backgroundColor: getStatusColor(item.status) },
              ]}
            />
          </View>
        </View>
        <View style={styles.orderFooter}>
          <MapPin size={14} color="#6b7280" />
          <Text style={styles.statusLabel}>{getStatusLabel(item.status)}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <SectionList
        sections={sections}
        renderSectionHeader={renderSectionHeader}
        renderItem={renderOrder}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        stickySectionHeadersEnabled={true}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Calendar size={64} color="#d1d5db" />
            <Text style={styles.emptyText}>Belum ada jadwal pengiriman</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },
  listContent: {
    paddingBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    flex: 1,
  },
  badge: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 24,
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  orderCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  orderInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  orderItems: {
    fontSize: 14,
    color: '#6b7280',
  },
  orderRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  orderPrice: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2563eb',
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  orderFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  statusLabel: {
    fontSize: 14,
    color: '#6b7280',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 100,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#6b7280',
    marginTop: 16,
  },
});
