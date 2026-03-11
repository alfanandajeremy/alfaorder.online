import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  Alert,
} from 'react-native';
import { supabase, OrderWithItems } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { CircleCheck as CheckCircle, Clock, Package, Truck, X } from 'lucide-react-native';

type StatusOption = {
  value: 'belum_bayar' | 'sudah_bayar' | 'sedang_dibuat' | 'diantar_belum_bayar';
  label: string;
  color: string;
  icon: any;
};

const STATUS_OPTIONS: StatusOption[] = [
  {
    value: 'belum_bayar',
    label: 'Belum Bayar',
    color: '#f59e0b',
    icon: Clock,
  },
  {
    value: 'sudah_bayar',
    label: 'Sudah Bayar',
    color: '#10b981',
    icon: CheckCircle,
  },
  {
    value: 'sedang_dibuat',
    label: 'Sedang Dibuat',
    color: '#3b82f6',
    icon: Package,
  },
  {
    value: 'diantar_belum_bayar',
    label: 'Diantar - Belum Bayar',
    color: '#ec4899',
    icon: Truck,
  },
];

export default function OrderStatus() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderWithItems | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string | null>(null);

  useEffect(() => {
    fetchOrders();

    const ordersChannel = supabase
      .channel('orders-changes-status')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    const orderItemsChannel = supabase
      .channel('order-items-changes-status')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items' },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(orderItemsChannel);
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

  const generateInvoiceNumber = async (): Promise<string> => {
    const today = new Date();
    const dateStr = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const prefix = `INV-${dateStr}-`;

    const { data } = await supabase
      .from('invoices')
      .select('invoice_number')
      .like('invoice_number', `${prefix}%`)
      .order('invoice_number', { ascending: false })
      .limit(1);

    let seq = 1;
    if (data && data.length > 0) {
      const lastNum = parseInt(data[0].invoice_number.split('-').pop() || '0', 10);
      seq = lastNum + 1;
    }

    return `${prefix}${String(seq).padStart(3, '0')}`;
  };

  const createInvoiceForOrder = async (order: OrderWithItems) => {
    if (!user) return;

    const { data: existing } = await supabase
      .from('invoices')
      .select('id')
      .eq('order_id', order.id)
      .maybeSingle();

    if (existing) return;

    const invoiceNumber = await generateInvoiceNumber();

    await supabase.from('invoices').insert({
      invoice_number: invoiceNumber,
      order_id: order.id,
      user_id: user.id,
      customer_name: order.customer_name,
      total_price: order.total_price,
    });
  };

  const updateOrderStatus = async (
    orderId: string,
    newStatus: 'belum_bayar' | 'sudah_bayar' | 'sedang_dibuat' | 'diantar_belum_bayar'
  ) => {
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: newStatus })
        .eq('id', orderId);

      if (error) throw error;

      if (newStatus === 'sedang_dibuat' && selectedOrder) {
        await createInvoiceForOrder(selectedOrder);
      }

      Alert.alert('Sukses', 'Status pesanan berhasil diubah');
      setModalVisible(false);
    } catch (error) {
      console.error('Error updating order status:', error);
      Alert.alert('Error', 'Gagal mengubah status pesanan');
    }
  };

  const getStatusOption = (status: string) => {
    return STATUS_OPTIONS.find((opt) => opt.value === status) || STATUS_OPTIONS[0];
  };

  const filteredOrders = filterStatus
    ? orders.filter((order) => order.status === filterStatus)
    : orders;

  const renderOrder = ({ item }: { item: OrderWithItems }) => {
    const statusOption = getStatusOption(item.status);
    const Icon = statusOption.icon;
    const itemCount = item.order_items?.reduce((sum, oi) => sum + oi.quantity, 0) || 0;

    return (
      <TouchableOpacity
        style={styles.orderCard}
        onPress={() => {
          setSelectedOrder(item);
          setModalVisible(true);
        }}>
        <View style={styles.orderHeader}>
          <View style={[styles.statusIcon, { backgroundColor: statusOption.color + '20' }]}>
            <Icon size={24} color={statusOption.color} />
          </View>
          <View style={styles.orderInfo}>
            <Text style={styles.customerName}>{item.customer_name}</Text>
            <Text style={styles.orderMeta}>
              {itemCount} item • Rp {item.total_price.toLocaleString('id-ID')}
            </Text>
            <Text style={styles.orderDate}>
              Kirim: {(() => {
                const [y, m, d] = item.delivery_date.split('-').map(Number);
                return new Date(y, m - 1, d).toLocaleDateString('id-ID');
              })()}
            </Text>
          </View>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusOption.color + '20' }]}>
          <Text style={[styles.statusText, { color: statusOption.color }]}>
            {statusOption.label}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderStatusFilter = ({ item }: { item: StatusOption }) => {
    const isActive = filterStatus === item.value;
    const Icon = item.icon;

    return (
      <TouchableOpacity
        style={[
          styles.filterChip,
          isActive && { backgroundColor: item.color + '20', borderColor: item.color },
        ]}
        onPress={() => setFilterStatus(isActive ? null : item.value)}>
        <Icon size={16} color={isActive ? item.color : '#6b7280'} />
        <Text
          style={[
            styles.filterChipText,
            isActive && { color: item.color, fontWeight: '600' },
          ]}>
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={STATUS_OPTIONS}
        renderItem={renderStatusFilter}
        keyExtractor={(item) => item.value}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterList}
      />

      <FlatList
        data={filteredOrders}
        renderItem={renderOrder}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <CheckCircle size={64} color="#d1d5db" />
            <Text style={styles.emptyText}>Tidak ada pesanan</Text>
          </View>
        }
      />

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Ubah Status Pesanan</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <X size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>

            {selectedOrder && (
              <View style={styles.modalBody}>
                <View style={styles.orderDetail}>
                  <Text style={styles.detailLabel}>Pemesan</Text>
                  <Text style={styles.detailValue}>{selectedOrder.customer_name}</Text>
                </View>

                <View style={styles.orderDetail}>
                  <Text style={styles.detailLabel}>Total</Text>
                  <Text style={styles.detailValue}>
                    Rp {selectedOrder.total_price.toLocaleString('id-ID')}
                  </Text>
                </View>

                <View style={styles.orderDetail}>
                  <Text style={styles.detailLabel}>Tanggal Kirim</Text>
                  <Text style={styles.detailValue}>
                    {(() => {
                      const [y, m, d] = selectedOrder.delivery_date.split('-').map(Number);
                      return new Date(y, m - 1, d).toLocaleDateString('id-ID');
                    })()}
                  </Text>
                </View>

                <Text style={styles.sectionTitle}>Pilih Status Baru</Text>

                {STATUS_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const isActive = selectedOrder.status === option.value;

                  return (
                    <TouchableOpacity
                      key={option.value}
                      style={[
                        styles.statusOption,
                        isActive && { borderColor: option.color, backgroundColor: option.color + '10' },
                      ]}
                      onPress={() => updateOrderStatus(selectedOrder.id, option.value)}>
                      <View
                        style={[styles.statusOptionIcon, { backgroundColor: option.color + '20' }]}>
                        <Icon size={24} color={option.color} />
                      </View>
                      <Text
                        style={[
                          styles.statusOptionText,
                          isActive && { color: option.color, fontWeight: '600' },
                        ]}>
                        {option.label}
                      </Text>
                      {isActive && <CheckCircle size={20} color={option.color} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },
  filterList: {
    padding: 16,
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    marginRight: 8,
  },
  filterChipText: {
    fontSize: 14,
    color: '#6b7280',
  },
  listContent: {
    padding: 16,
    paddingTop: 0,
  },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  orderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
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
  orderMeta: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 2,
  },
  orderDate: {
    fontSize: 12,
    color: '#9ca3af',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    alignSelf: 'flex-start',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  modalBody: {
    padding: 20,
  },
  orderDetail: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  detailLabel: {
    fontSize: 14,
    color: '#6b7280',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginTop: 24,
    marginBottom: 12,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    marginBottom: 12,
  },
  statusOptionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusOptionText: {
    flex: 1,
    fontSize: 16,
    color: '#374151',
  },
});
