import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  Image,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { supabase, Product } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { Plus, Trash2, X, Image as ImageIcon, Pencil } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';

export default function StockManagement() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    photo_url: '',
    price: '',
    stock_quantity: '',
  });

  useEffect(() => {
    fetchProducts();

    const channel = supabase
      .channel('products-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        () => {
          fetchProducts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchProducts = async () => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProducts(data || []);
    } catch (error) {
      console.error('Error fetching products:', error);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({ name: '', photo_url: '', price: '', stock_quantity: '' });
    setEditingProduct(null);
  };

  const openAddModal = () => {
    resetForm();
    setModalVisible(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      photo_url: product.photo_url || '',
      price: String(product.price),
      stock_quantity: String(product.stock_quantity),
    });
    setModalVisible(true);
  };

  const pickImage = async () => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Error', 'Izin akses galeri diperlukan untuk memilih foto');
        return;
      }
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setFormData({ ...formData, photo_url: result.assets[0].uri });
    }
  };

  const uploadImage = async (uri: string): Promise<string | null> => {
    if (!user) return null;
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      const contentType = blob.type && blob.type !== 'application/octet-stream' ? blob.type : 'image/jpeg';
      const ext = contentType === 'image/png' ? 'png' : 'jpg';
      const filePath = `${user.id}/${Date.now()}.${ext}`;
      const arrayBuffer = await blob.arrayBuffer();

      const { error } = await supabase.storage
        .from('product-images')
        .upload(filePath, arrayBuffer, { contentType, upsert: true });

      if (error) throw error;

      const { data: urlData } = supabase.storage
        .from('product-images')
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (error) {
      console.error('Error uploading image:', error);
      return null;
    }
  };

  const saveProduct = async () => {
    if (!formData.name || !formData.price || !formData.stock_quantity) {
      Alert.alert('Error', 'Mohon isi semua field yang diperlukan');
      return;
    }

    const price = parseFloat(formData.price);
    const stockQty = parseInt(formData.stock_quantity);

    if (isNaN(price) || price < 0) {
      Alert.alert('Error', 'Harga tidak valid');
      return;
    }
    if (isNaN(stockQty) || stockQty < 0) {
      Alert.alert('Error', 'Jumlah stok tidak valid');
      return;
    }

    try {
      let photoUrl = formData.photo_url || null;

      const needsUpload = photoUrl && (photoUrl.startsWith('blob:') || photoUrl.startsWith('data:') || photoUrl.startsWith('file:') || !photoUrl.startsWith('http'));
      if (photoUrl && needsUpload) {
        const uploaded = await uploadImage(photoUrl);
        if (uploaded) {
          photoUrl = uploaded;
        } else {
          Alert.alert('Error', 'Gagal mengunggah foto');
          return;
        }
      }

      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update({
            name: formData.name,
            photo_url: photoUrl,
            price,
            stock_quantity: stockQty,
          })
          .eq('id', editingProduct.id);

        if (error) throw error;
        Alert.alert('Sukses', 'Produk berhasil diperbarui');
      } else {
        const { error } = await supabase.from('products').insert([
          {
            name: formData.name,
            photo_url: photoUrl,
            price,
            stock_quantity: stockQty,
            user_id: user?.id,
          },
        ]);

        if (error) throw error;
        Alert.alert('Sukses', 'Produk berhasil ditambahkan');
      }

      setModalVisible(false);
      resetForm();
    } catch (error) {
      console.error('Error saving product:', error);
      Alert.alert('Error', editingProduct ? 'Gagal memperbarui produk' : 'Gagal menambahkan produk');
    }
  };

  const deleteProduct = async (id: string, name: string) => {
    if (Platform.OS === 'web') {
      const confirmed = window.confirm(`Apakah Anda yakin ingin menghapus ${name}?`);
      if (!confirmed) return;
      try {
        const { error } = await supabase
          .from('products')
          .delete()
          .eq('id', id);
        if (error) throw error;
      } catch (error) {
        console.error('Error deleting product:', error);
        window.alert('Gagal menghapus produk');
      }
    } else {
      Alert.alert(
        'Konfirmasi',
        `Apakah Anda yakin ingin menghapus ${name}?`,
        [
          { text: 'Batal', style: 'cancel' },
          {
            text: 'Hapus',
            style: 'destructive',
            onPress: async () => {
              try {
                const { error } = await supabase
                  .from('products')
                  .delete()
                  .eq('id', id);
                if (error) throw error;
              } catch (error) {
                console.error('Error deleting product:', error);
                Alert.alert('Error', 'Gagal menghapus produk');
              }
            },
          },
        ]
      );
    }
  };

  const renderProduct = ({ item }: { item: Product }) => (
    <View style={styles.productCard}>
      {item.photo_url && item.photo_url.startsWith('http') ? (
        <Image
          source={{ uri: item.photo_url }}
          style={styles.productImage}
        />
      ) : (
        <View style={[styles.productImage, styles.imagePlaceholder]}>
          <ImageIcon size={28} color="#9ca3af" />
        </View>
      )}
      <View style={styles.productInfo}>
        <Text style={styles.productName}>{item.name}</Text>
        <Text style={styles.productPrice}>Rp {item.price.toLocaleString('id-ID')}</Text>
        <Text style={[styles.productStock, item.stock_quantity < 10 && styles.lowStock]}>
          Stok: {item.stock_quantity}
        </Text>
      </View>
      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={styles.editButton}
          onPress={() => openEditModal(item)}>
          <Pencil size={18} color="#2563eb" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => deleteProduct(item.id, item.name)}>
          <Trash2 size={18} color="#ef4444" />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={products}
        renderItem={renderProduct}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Belum ada produk</Text>
            <Text style={styles.emptySubtext}>Tambah produk baru dengan tombol + di bawah</Text>
          </View>
        }
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={openAddModal}>
        <Plus size={28} color="#ffffff" />
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setModalVisible(false);
          resetForm();
        }}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
              </Text>
              <TouchableOpacity onPress={() => {
                setModalVisible(false);
                resetForm();
              }}>
                <X size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              <Text style={styles.label}>Nama Barang *</Text>
              <TextInput
                style={styles.input}
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
                placeholder="Masukkan nama barang"
              />

              <Text style={styles.label}>Foto Produk</Text>
              <TouchableOpacity style={styles.imagePickerButton} onPress={pickImage}>
                {formData.photo_url ? (
                  <Image source={{ uri: formData.photo_url }} style={styles.previewImage} />
                ) : (
                  <View style={styles.imagePickerPlaceholder}>
                    <ImageIcon size={32} color="#9ca3af" />
                    <Text style={styles.imagePickerText}>Pilih dari Galeri</Text>
                  </View>
                )}
              </TouchableOpacity>

              <Text style={styles.label}>Harga *</Text>
              <TextInput
                style={styles.input}
                value={formData.price}
                onChangeText={(text) => setFormData({ ...formData, price: text })}
                placeholder="0"
                keyboardType="numeric"
              />

              <Text style={styles.label}>Jumlah Stok *</Text>
              <TextInput
                style={styles.input}
                value={formData.stock_quantity}
                onChangeText={(text) => setFormData({ ...formData, stock_quantity: text })}
                placeholder="0"
                keyboardType="numeric"
              />

              <TouchableOpacity style={styles.saveButton} onPress={saveProduct}>
                <Text style={styles.saveButtonText}>
                  {editingProduct ? 'Perbarui Produk' : 'Simpan Produk'}
                </Text>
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
  productCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  productImage: {
    width: 80,
    height: 80,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
  },
  imagePlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  productInfo: {
    flex: 1,
    marginLeft: 12,
  },
  productName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  productPrice: {
    fontSize: 14,
    color: '#2563eb',
    fontWeight: '500',
    marginBottom: 4,
  },
  productStock: {
    fontSize: 14,
    color: '#10b981',
  },
  lowStock: {
    color: '#ef4444',
  },
  actionButtons: {
    gap: 12,
    alignItems: 'center',
  },
  editButton: {
    padding: 8,
  },
  deleteButton: {
    padding: 8,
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
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#9ca3af',
    textAlign: 'center',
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
  imagePickerButton: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },
  imagePickerPlaceholder: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
  },
  imagePickerText: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 8,
  },
  previewImage: {
    width: '100%',
    height: 200,
    resizeMode: 'cover',
  },
});
