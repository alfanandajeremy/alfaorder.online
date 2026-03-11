import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  Platform,
  Image,
} from 'react-native';
import { supabase, Product, OrderWithItems } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { Plus, X, Minus, ShoppingBag, Calendar, Trash2, Pencil, Package } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

type CartItem = {
  product: Product;
  quantity: number;
};

function WebDatePicker({ value, onChange }: { value: Date; onChange: (date: Date) => void }) {
  const formatForInput = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const todayStr = formatForInput(new Date());

  return (
    <View style={webDateStyles.container}>
      <Calendar size={20} color="#2563eb" />
      <input
        type="date"
        value={formatForInput(value)}
        min={todayStr}
        onChange={(e) => {
          const [y, m, d] = e.target.value.split('-').map(Number);
          onChange(new Date(y, m - 1, d));
        }}
        style={{
          flex: 1,
          border: 'none',
          outline: 'none',
          fontSize: 16,
          color: '#111827',
          backgroundColor: 'transparent',
          fontFamily: 'inherit',
          cursor: 'pointer',
          padding: 0,
        }}
      />
    </View>
  );
}

const webDateStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 12,
    backgroundColor: '#ffffff',
  },
});

export default function Orders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderWithItems | null>(null);

  useEffect(() => {
    fetchOrders();
    fetchProducts();

    const ordersChannel = supabase
      .channel('orders-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    const orderItemsChannel = supabase
      .channel('order-items-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items' },
        () => {
          fetchOrders();
        }
      )
      .subscribe();

    const productsChannel = supabase
      .channel('products-changes-orders')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        () => {
          fetchProducts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(orderItemsChannel);
      supabase.removeChannel(productsChannel);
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

  const fetchProducts = async () => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .gt('stock_quantity', 0)
        .order('name');

      if (error) throw error;
      setProducts(data || []);
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const addToCart = (product: Product) => {
    const existingItem = cart.find((item) => item.product.id === product.id);
    if (existingItem) {
      if (existingItem.quantity < product.stock_quantity) {
        setCart(
          cart.map((item) =>
            item.product.id === product.id
              ? { ...item, quantity: item.quantity + 1 }
              : item
          )
        );
      } else {
        Alert.alert('Stok Tidak Cukup', 'Jumlah melebihi stok yang tersedia');
      }
    } else {
      setCart([...cart, { product, quantity: 1 }]);
    }
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter((item) => item.product.id !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(
      cart.map((item) => {
        if (item.product.id === productId) {
          const newQuantity = item.quantity + delta;
          if (newQuantity <= 0) {
            return item;
          }
          if (newQuantity > item.product.stock_quantity) {
            Alert.alert('Stok Tidak Cukup', 'Jumlah melebihi stok yang tersedia');
            return item;
          }
          return { ...item, quantity: newQuantity };
        }
        return item;
      })
    );
  };

  const calculateTotal = () => {
    return cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  };

  const formatDateForDB = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatDateDisplay = (date: Date) => {
    return date.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const formatDateString = (dateStr: string) => {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) {
      setDeliveryDate(selectedDate);
    }
  };

  const createOrder = async () => {
    if (!customerName || cart.length === 0) {
      Alert.alert('Error', 'Mohon lengkapi semua data pesanan');
      return;
    }

    try {
      const totalPrice = calculateTotal();

      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert([
          {
            customer_name: customerName,
            delivery_date: formatDateForDB(deliveryDate),
            status: 'belum_bayar',
            total_price: totalPrice,
            user_id: user?.id,
          },
        ])
        .select()
        .single();

      if (orderError) throw orderError;

      const orderItems = cart.map((item) => ({
        order_id: orderData.id,
        product_id: item.product.id,
        quantity: item.quantity,
        price_per_item: item.product.price,
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItems);

      if (itemsError) throw itemsError;

      for (const item of cart) {
        const { data: freshProduct, error: fetchErr } = await supabase
          .from('products')
          .select('stock_quantity')
          .eq('id', item.product.id)
          .maybeSingle();

        if (fetchErr) throw fetchErr;
        if (!freshProduct) continue;

        const newStock = freshProduct.stock_quantity - item.quantity;
        const { error: stockError } = await supabase
          .from('products')
          .update({ stock_quantity: Math.max(0, newStock) })
          .eq('id', item.product.id);

        if (stockError) throw stockError;
      }

      Alert.alert('Sukses', 'Pesanan berhasil dibuat');
      setModalVisible(false);
      setCustomerName('');
      setDeliveryDate(new Date());
      setCart([]);
    } catch (error) {
      console.error('Error creating order:', error);
      Alert.alert('Error', 'Gagal membuat pesanan');
    }
  };

  const openEditModal = (order: OrderWithItems) => {
    setEditingOrder(order);
    setCustomerName(order.customer_name);
    const [y, m, d] = order.delivery_date.split('-').map(Number);
    setDeliveryDate(new Date(y, m - 1, d));
    const editCart: CartItem[] = order.order_items.map((oi) => ({
      product: oi.products || { id: oi.product_id, name: 'Produk dihapus', price: oi.price_per_item, stock_quantity: 0, photo_url: null, user_id: '', created_at: '', updated_at: '' },
      quantity: oi.quantity,
    }));
    setCart(editCart);
    setModalVisible(true);
  };

  const updateOrder = async () => {
    if (!editingOrder || !customerName || cart.length === 0) {
      Alert.alert('Error', 'Mohon lengkapi semua data pesanan');
      return;
    }

    try {
      const totalPrice = calculateTotal();

      const { error: orderError } = await supabase
        .from('orders')
        .update({
          customer_name: customerName,
          delivery_date: formatDateForDB(deliveryDate),
          total_price: totalPrice,
        })
        .eq('id', editingOrder.id);

      if (orderError) throw orderError;

      for (const oldItem of editingOrder.order_items) {
        const { data: freshProduct } = await supabase
          .from('products')
          .select('stock_quantity')
          .eq('id', oldItem.product_id)
          .maybeSingle();

        if (freshProduct) {
          await supabase
            .from('products')
            .update({ stock_quantity: freshProduct.stock_quantity + oldItem.quantity })
            .eq('id', oldItem.product_id);
        }
      }

      const { error: deleteItemsError } = await supabase
        .from('order_items')
        .delete()
        .eq('order_id', editingOrder.id);

      if (deleteItemsError) throw deleteItemsError;

      const orderItems = cart.map((item) => ({
        order_id: editingOrder.id,
        product_id: item.product.id,
        quantity: item.quantity,
        price_per_item: item.product.price,
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItems);

      if (itemsError) throw itemsError;

      for (const item of cart) {
        const { data: freshProduct } = await supabase
          .from('products')
          .select('stock_quantity')
          .eq('id', item.product.id)
          .maybeSingle();

        if (freshProduct) {
          await supabase
            .from('products')
            .update({ stock_quantity: Math.max(0, freshProduct.stock_quantity - item.quantity) })
            .eq('id', item.product.id);
        }
      }

      Alert.alert('Sukses', 'Pesanan berhasil diperbarui');
      setModalVisible(false);
      setEditingOrder(null);
      setCustomerName('');
      setDeliveryDate(new Date());
      setCart([]);
    } catch (error) {
      console.error('Error updating order:', error);
      Alert.alert('Error', 'Gagal memperbarui pesanan');
    }
  };

  const performDeleteOrder = async (order: OrderWithItems) => {
    try {
      for (const item of order.order_items) {
        const { data: freshProduct } = await supabase
          .from('products')
          .select('stock_quantity')
          .eq('id', item.product_id)
          .maybeSingle();

        if (freshProduct) {
          await supabase
            .from('products')
            .update({ stock_quantity: freshProduct.stock_quantity + item.quantity })
            .eq('id', item.product_id);
        }
      }

      const { error } = await supabase
        .from('orders')
        .delete()
        .eq('id', order.id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting order:', error);
      if (Platform.OS === 'web') {
        window.alert('Gagal menghapus pesanan');
      } else {
        Alert.alert('Error', 'Gagal menghapus pesanan');
      }
    }
  };

  const deleteOrder = async (order: OrderWithItems) => {
    if (Platform.OS === 'web') {
      const confirmed = window.confirm(`Hapus pesanan dari ${order.customer_name}?`);
      if (confirmed) {
        await performDeleteOrder(order);
      }
    } else {
      Alert.alert(
        'Konfirmasi',
        `Hapus pesanan dari ${order.customer_name}?`,
        [
          { text: 'Batal', style: 'cancel' },
          {
            text: 'Hapus',
            style: 'destructive',
            onPress: () => performDeleteOrder(order),
          },
        ]
      );
    }
  };

  const renderOrder = ({ item }: { item: OrderWithItems }) => {
    const itemCount = item.order_items?.reduce((sum, oi) => sum + oi.quantity, 0) || 0;
    return (
      <View style={styles.orderCard}>
        <View style={styles.orderHeader}>
          <View style={styles.orderHeaderLeft}>
            <Text style={styles.customerName}>{item.customer_name}</Text>
            <Text style={styles.orderDate}>{formatDateString(item.delivery_date)}</Text>
          </View>
          <View style={styles.orderActions}>
            <TouchableOpacity
              style={styles.editOrderButton}
              onPress={() => openEditModal(item)}>
              <Pencil size={18} color="#2563eb" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.deleteOrderButton}
              onPress={() => deleteOrder(item)}>
              <Trash2 size={18} color="#ef4444" />
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.orderDetails}>
          <Text style={styles.orderItems}>{itemCount} item</Text>
          {item.order_items?.map((oi) => (
            <Text key={oi.id} style={styles.orderItemDetail}>
              {oi.products?.name || 'Produk dihapus'} x{oi.quantity}
            </Text>
          ))}
        </View>
        <View style={styles.orderFooter}>
          <Text style={styles.orderPrice}>Rp {item.total_price.toLocaleString('id-ID')}</Text>
          <View style={[styles.statusBadge, getStatusStyle(item.status)]}>
            <Text style={styles.statusText}>{getStatusLabel(item.status)}</Text>
          </View>
        </View>
      </View>
    );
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

  const getStatusStyle = (status: string) => {
    const map: Record<string, any> = {
      belum_bayar: { backgroundColor: '#fef3c7' },
      sudah_bayar: { backgroundColor: '#d1fae5' },
      sedang_dibuat: { backgroundColor: '#dbeafe' },
      diantar_belum_bayar: { backgroundColor: '#fce7f3' },
    };
    return map[status] || {};
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={orders}
        renderItem={renderOrder}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <ShoppingBag size={64} color="#d1d5db" />
            <Text style={styles.emptyText}>Belum ada pesanan</Text>
          </View>
        }
      />

      <TouchableOpacity style={styles.fab} onPress={() => {
        setEditingOrder(null);
        setCustomerName('');
        setDeliveryDate(new Date());
        setCart([]);
        setModalVisible(true);
      }}>
        <Plus size={28} color="#ffffff" />
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setModalVisible(false);
          setEditingOrder(null);
        }}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingOrder ? 'Edit Pesanan' : 'Pesanan Baru'}</Text>
              <TouchableOpacity onPress={() => {
                setModalVisible(false);
                setEditingOrder(null);
              }}>
                <X size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              <Text style={styles.label}>Nama Pemesan *</Text>
              <TextInput
                style={styles.input}
                value={customerName}
                onChangeText={setCustomerName}
                placeholder="Masukkan nama pemesan"
              />

              <Text style={styles.label}>Tanggal Pengiriman *</Text>
              {Platform.OS === 'web' ? (
                <WebDatePicker
                  value={deliveryDate}
                  onChange={(date) => setDeliveryDate(date)}
                />
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.datePickerButton}
                    onPress={() => setShowDatePicker(true)}>
                    <Calendar size={20} color="#6b7280" />
                    <Text style={styles.datePickerText}>{formatDateDisplay(deliveryDate)}</Text>
                  </TouchableOpacity>
                  {showDatePicker && (
                    <DateTimePicker
                      value={deliveryDate}
                      mode="date"
                      display="default"
                      onChange={onDateChange}
                      minimumDate={new Date()}
                    />
                  )}
                </>
              )}

              <Text style={styles.sectionTitle}>Pilih Produk</Text>
              {products.map((product) => (
                <TouchableOpacity
                  key={product.id}
                  style={styles.productItem}
                  onPress={() => addToCart(product)}>
                  {product.photo_url ? (
                    <Image source={{ uri: product.photo_url }} style={styles.productImage} />
                  ) : (
                    <View style={styles.productImagePlaceholder}>
                      <Package size={20} color="#9ca3af" />
                    </View>
                  )}
                  <View style={styles.productItemInfo}>
                    <Text style={styles.productItemName}>{product.name}</Text>
                    <Text style={styles.productItemPrice}>
                      Rp {product.price.toLocaleString('id-ID')} | Stok: {product.stock_quantity}
                    </Text>
                  </View>
                  <Plus size={20} color="#2563eb" />
                </TouchableOpacity>
              ))}

              {cart.length > 0 && (
                <>
                  <Text style={styles.sectionTitle}>Keranjang</Text>
                  {cart.map((item) => (
                    <View key={item.product.id} style={styles.cartItem}>
                      <View style={styles.cartItemInfo}>
                        <Text style={styles.cartItemName}>{item.product.name}</Text>
                        <Text style={styles.cartItemPrice}>
                          Rp {(item.product.price * item.quantity).toLocaleString('id-ID')}
                        </Text>
                      </View>
                      <View style={styles.cartItemControls}>
                        <TouchableOpacity
                          style={styles.quantityButton}
                          onPress={() => updateQuantity(item.product.id, -1)}>
                          <Minus size={16} color="#6b7280" />
                        </TouchableOpacity>
                        <Text style={styles.quantityText}>{item.quantity}</Text>
                        <TouchableOpacity
                          style={styles.quantityButton}
                          onPress={() => updateQuantity(item.product.id, 1)}>
                          <Plus size={16} color="#6b7280" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.removeButton}
                          onPress={() => removeFromCart(item.product.id)}>
                          <X size={16} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}

                  <View style={styles.totalContainer}>
                    <Text style={styles.totalLabel}>Total:</Text>
                    <Text style={styles.totalAmount}>
                      Rp {calculateTotal().toLocaleString('id-ID')}
                    </Text>
                  </View>
                </>
              )}

              <TouchableOpacity style={styles.saveButton} onPress={editingOrder ? updateOrder : createOrder}>
                <Text style={styles.saveButtonText}>{editingOrder ? 'Perbarui Pesanan' : 'Buat Pesanan'}</Text>
              </TouchableOpacity>
            </ScrollView>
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
  listContent: {
    padding: 16,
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
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  orderHeaderLeft: {
    flex: 1,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  orderDate: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 2,
  },
  orderActions: {
    flexDirection: 'row',
    gap: 4,
  },
  editOrderButton: {
    padding: 8,
  },
  deleteOrderButton: {
    padding: 8,
  },
  orderDetails: {
    marginBottom: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  orderItems: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
    marginBottom: 4,
  },
  orderItemDetail: {
    fontSize: 13,
    color: '#6b7280',
    marginLeft: 8,
    marginTop: 2,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderPrice: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2563eb',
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
    color: '#374151',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2563eb',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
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
    maxHeight: '90%',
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
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#ffffff',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginTop: 24,
    marginBottom: 12,
  },
  productItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f9fafb',
    borderRadius: 8,
    marginBottom: 8,
    gap: 12,
  },
  productImage: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
  },
  productImagePlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  productItemInfo: {
    flex: 1,
  },
  productItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  productItemPrice: {
    fontSize: 12,
    color: '#6b7280',
  },
  cartItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f0f9ff',
    borderRadius: 8,
    marginBottom: 8,
  },
  cartItemInfo: {
    flex: 1,
  },
  cartItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  cartItemPrice: {
    fontSize: 12,
    color: '#2563eb',
  },
  cartItemControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quantityButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantityText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginHorizontal: 8,
  },
  removeButton: {
    marginLeft: 8,
    padding: 4,
  },
  totalContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 2,
    borderTopColor: '#e5e7eb',
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  totalAmount: {
    fontSize: 20,
    fontWeight: '700',
    color: '#2563eb',
  },
  saveButton: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 20,
  },
  saveButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 12,
    backgroundColor: '#ffffff',
  },
  datePickerText: {
    fontSize: 16,
    color: '#111827',
    flex: 1,
  },
});
