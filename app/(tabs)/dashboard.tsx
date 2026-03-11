import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { supabase, OrderWithItems } from '@/lib/supabase';
import {
  TrendingUp,
  ShoppingCart,
  DollarSign,
  Clock,
  CircleCheck as CheckCircle,
  Package,
  Truck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react-native';

type PeriodFilter = 'today' | 'week' | 'month' | 'all';

export default function DashboardPage() {
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [showRecentOrders, setShowRecentOrders] = useState(true);

  useEffect(() => {
    fetchOrders();

    const channel = supabase
      .channel('orders-changes-dashboard')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => fetchOrders()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchOrders = async () => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*, products(*))')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      console.error('Error fetching orders:', error);
    }
  };

  const getFilteredOrders = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    return orders.filter((order) => {
      const orderDate = new Date(order.created_at);
      switch (period) {
        case 'today':
          return orderDate >= today;
        case 'week': {
          const weekAgo = new Date(today);
          weekAgo.setDate(weekAgo.getDate() - 7);
          return orderDate >= weekAgo;
        }
        case 'month': {
          const monthAgo = new Date(today);
          monthAgo.setMonth(monthAgo.getMonth() - 1);
          return orderDate >= monthAgo;
        }
        default:
          return true;
      }
    });
  };

  const filtered = getFilteredOrders();

  const totalRevenue = filtered.reduce((sum, o) => sum + o.total_price, 0);
  const totalOrders = filtered.length;
  const totalItems = filtered.reduce(
    (sum, o) => sum + (o.order_items?.reduce((s, oi) => s + oi.quantity, 0) || 0),
    0
  );
  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  const statusCounts = {
    belum_bayar: filtered.filter((o) => o.status === 'belum_bayar').length,
    sudah_bayar: filtered.filter((o) => o.status === 'sudah_bayar').length,
    sedang_dibuat: filtered.filter((o) => o.status === 'sedang_dibuat').length,
    diantar_belum_bayar: filtered.filter((o) => o.status === 'diantar_belum_bayar').length,
  };

  const statusRevenue = {
    belum_bayar: filtered.filter((o) => o.status === 'belum_bayar').reduce((s, o) => s + o.total_price, 0),
    sudah_bayar: filtered.filter((o) => o.status === 'sudah_bayar').reduce((s, o) => s + o.total_price, 0),
    sedang_dibuat: filtered.filter((o) => o.status === 'sedang_dibuat').reduce((s, o) => s + o.total_price, 0),
    diantar_belum_bayar: filtered.filter((o) => o.status === 'diantar_belum_bayar').reduce((s, o) => s + o.total_price, 0),
  };

  const productSales: Record<string, { name: string; qty: number; revenue: number }> = {};
  filtered.forEach((order) => {
    order.order_items?.forEach((oi) => {
      const pid = oi.product_id;
      if (!productSales[pid]) {
        productSales[pid] = {
          name: oi.products?.name || 'Produk dihapus',
          qty: 0,
          revenue: 0,
        };
      }
      productSales[pid].qty += oi.quantity;
      productSales[pid].revenue += oi.quantity * oi.price_per_item;
    });
  });

  const topProducts = Object.values(productSales)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const formatCurrency = (val: number) => `Rp ${val.toLocaleString('id-ID')}`;

  const periodLabels: Record<PeriodFilter, string> = {
    today: 'Hari Ini',
    week: '7 Hari',
    month: '30 Hari',
    all: 'Semua',
  };

  const formatDateShort = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
    });
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      belum_bayar: 'Belum Bayar',
      sudah_bayar: 'Sudah Bayar',
      sedang_dibuat: 'Sedang Dibuat',
      diantar_belum_bayar: 'Diantar',
    };
    return labels[status] || status;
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

  const statusBarMax = Math.max(...Object.values(statusCounts), 1);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.periodFilter}>
        {(['today', 'week', 'month', 'all'] as PeriodFilter[]).map((p) => (
          <TouchableOpacity
            key={p}
            style={[styles.periodChip, period === p && styles.periodChipActive]}
            onPress={() => setPeriod(p)}>
            <Text style={[styles.periodChipText, period === p && styles.periodChipTextActive]}>
              {periodLabels[p]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.statsGrid}>
        <View style={[styles.statCard, { backgroundColor: '#eff6ff' }]}>
          <View style={[styles.statIcon, { backgroundColor: '#dbeafe' }]}>
            <DollarSign size={20} color="#2563eb" />
          </View>
          <Text style={styles.statValue}>{formatCurrency(totalRevenue)}</Text>
          <Text style={styles.statLabel}>Total Pendapatan</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: '#f0fdf4' }]}>
          <View style={[styles.statIcon, { backgroundColor: '#dcfce7' }]}>
            <ShoppingCart size={20} color="#16a34a" />
          </View>
          <Text style={styles.statValue}>{totalOrders}</Text>
          <Text style={styles.statLabel}>Total Pesanan</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: '#fefce8' }]}>
          <View style={[styles.statIcon, { backgroundColor: '#fef9c3' }]}>
            <Package size={20} color="#ca8a04" />
          </View>
          <Text style={styles.statValue}>{totalItems}</Text>
          <Text style={styles.statLabel}>Total Item</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: '#fdf2f8' }]}>
          <View style={[styles.statIcon, { backgroundColor: '#fce7f3' }]}>
            <TrendingUp size={20} color="#db2777" />
          </View>
          <Text style={styles.statValue}>{formatCurrency(Math.round(avgOrderValue))}</Text>
          <Text style={styles.statLabel}>Rata-rata / Order</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Status Pesanan</Text>
        <View style={styles.statusGrid}>
          {[
            { key: 'belum_bayar', icon: Clock, color: '#f59e0b', bg: '#fffbeb' },
            { key: 'sudah_bayar', icon: CheckCircle, color: '#10b981', bg: '#f0fdf4' },
            { key: 'sedang_dibuat', icon: Package, color: '#3b82f6', bg: '#eff6ff' },
            { key: 'diantar_belum_bayar', icon: Truck, color: '#ec4899', bg: '#fdf2f8' },
          ].map((s) => {
            const Icon = s.icon;
            const count = statusCounts[s.key as keyof typeof statusCounts];
            const revenue = statusRevenue[s.key as keyof typeof statusRevenue];
            const barWidth = Math.max((count / statusBarMax) * 100, 4);

            return (
              <View key={s.key} style={[styles.statusItem, { backgroundColor: s.bg }]}>
                <View style={styles.statusItemHeader}>
                  <Icon size={18} color={s.color} />
                  <Text style={[styles.statusItemLabel, { color: s.color }]}>
                    {getStatusLabel(s.key)}
                  </Text>
                  <Text style={[styles.statusItemCount, { color: s.color }]}>{count}</Text>
                </View>
                <View style={styles.statusBar}>
                  <View
                    style={[
                      styles.statusBarFill,
                      { width: `${barWidth}%`, backgroundColor: s.color },
                    ]}
                  />
                </View>
                <Text style={styles.statusRevenue}>{formatCurrency(revenue)}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {topProducts.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Produk Terlaris</Text>
          {topProducts.map((product, idx) => (
            <View key={idx} style={styles.productRow}>
              <View style={[styles.rankBadge, idx === 0 && styles.rankBadgeFirst]}>
                <Text style={[styles.rankText, idx === 0 && styles.rankTextFirst]}>
                  {idx + 1}
                </Text>
              </View>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{product.name}</Text>
                <Text style={styles.productQty}>{product.qty} terjual</Text>
              </View>
              <Text style={styles.productRevenue}>{formatCurrency(product.revenue)}</Text>
            </View>
          ))}
        </View>
      )}

      <TouchableOpacity
        style={styles.recentHeader}
        onPress={() => setShowRecentOrders(!showRecentOrders)}>
        <Text style={styles.sectionTitle}>Pesanan Terbaru</Text>
        {showRecentOrders ? (
          <ChevronUp size={20} color="#6b7280" />
        ) : (
          <ChevronDown size={20} color="#6b7280" />
        )}
      </TouchableOpacity>

      {showRecentOrders &&
        filtered.slice(0, 10).map((order) => {
          const itemCount = order.order_items?.reduce((s, oi) => s + oi.quantity, 0) || 0;
          const statusColor = getStatusColor(order.status);

          return (
            <View key={order.id} style={styles.recentCard}>
              <View style={styles.recentCardHeader}>
                <View>
                  <Text style={styles.recentCustomer}>{order.customer_name}</Text>
                  <Text style={styles.recentMeta}>
                    {formatDateShort(order.created_at)} -- {itemCount} item
                  </Text>
                </View>
                <View style={styles.recentRight}>
                  <Text style={styles.recentPrice}>{formatCurrency(order.total_price)}</Text>
                  <View style={[styles.recentStatus, { backgroundColor: statusColor + '20' }]}>
                    <Text style={[styles.recentStatusText, { color: statusColor }]}>
                      {getStatusLabel(order.status)}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          );
        })}

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },
  contentContainer: {
    padding: 16,
  },
  periodFilter: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  periodChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  periodChipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  periodChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6b7280',
  },
  periodChipTextActive: {
    color: '#ffffff',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: 12,
    padding: 16,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  statusGrid: {
    gap: 8,
  },
  statusItem: {
    borderRadius: 12,
    padding: 14,
  },
  statusItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  statusItemLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  statusItemCount: {
    fontSize: 20,
    fontWeight: '800',
  },
  statusBar: {
    height: 6,
    backgroundColor: 'rgba(0,0,0,0.06)',
    borderRadius: 3,
    marginBottom: 6,
  },
  statusBarFill: {
    height: 6,
    borderRadius: 3,
  },
  statusRevenue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
    gap: 12,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rankBadgeFirst: {
    backgroundColor: '#fbbf24',
  },
  rankText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6b7280',
  },
  rankTextFirst: {
    color: '#ffffff',
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 2,
  },
  productQty: {
    fontSize: 12,
    color: '#6b7280',
  },
  productRevenue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563eb',
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  recentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
  },
  recentCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  recentCustomer: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  recentMeta: {
    fontSize: 12,
    color: '#9ca3af',
  },
  recentRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  recentPrice: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2563eb',
  },
  recentStatus: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  recentStatusText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
