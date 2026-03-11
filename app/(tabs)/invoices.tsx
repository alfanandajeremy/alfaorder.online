import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import { supabase, Invoice, OrderWithItems } from '@/lib/supabase';
import { FileText, X, Download, Printer } from 'lucide-react-native';

type InvoiceWithOrder = Invoice & {
  orders: OrderWithItems;
};

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceWithOrder[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceWithOrder | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  useEffect(() => {
    fetchInvoices();

    const channel = supabase
      .channel('invoices-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'invoices' },
        () => {
          fetchInvoices();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchInvoices = async () => {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select('*, orders(*, order_items(*, products(*)))')
        .order('issued_at', { ascending: false });

      if (error) throw error;
      setInvoices((data as InvoiceWithOrder[]) || []);
    } catch (error) {
      console.error('Error fetching invoices:', error);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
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

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      belum_bayar: '#f59e0b',
      sudah_bayar: '#10b981',
      sedang_dibuat: '#3b82f6',
      diantar_belum_bayar: '#ec4899',
    };
    return colors[status] || '#6b7280';
  };

  const printInvoice = (invoice: InvoiceWithOrder) => {
    if (Platform.OS !== 'web') return;

    const order = invoice.orders;
    const items = order?.order_items || [];

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Invoice ${invoice.invoice_number}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 40px; color: #1f2937; max-width: 800px; margin: 0 auto; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; padding-bottom: 20px; border-bottom: 3px solid #2563eb; }
          .title { font-size: 32px; font-weight: 800; color: #2563eb; letter-spacing: -0.5px; }
          .invoice-number { font-size: 14px; color: #6b7280; margin-top: 4px; }
          .meta { text-align: right; }
          .meta-label { font-size: 12px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; }
          .meta-value { font-size: 14px; font-weight: 600; color: #111827; margin-bottom: 8px; }
          .section { margin-bottom: 24px; }
          .section-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #6b7280; margin-bottom: 8px; }
          .customer-name { font-size: 20px; font-weight: 700; color: #111827; }
          table { width: 100%; border-collapse: collapse; margin: 24px 0; }
          th { background: #f3f4f6; padding: 12px 16px; text-align: left; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #6b7280; border-bottom: 2px solid #e5e7eb; }
          th:last-child, td:last-child { text-align: right; }
          td { padding: 14px 16px; border-bottom: 1px solid #f3f4f6; font-size: 14px; }
          .total-row { border-top: 2px solid #2563eb; }
          .total-row td { padding-top: 16px; font-size: 18px; font-weight: 800; color: #2563eb; }
          .footer { margin-top: 48px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 12px; color: #9ca3af; }
          .status { display: inline-block; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 600; }
          @media print { body { padding: 20px; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="title">INVOICE</div>
            <div class="invoice-number">${invoice.invoice_number}</div>
          </div>
          <div class="meta">
            <div class="meta-label">Tanggal Invoice</div>
            <div class="meta-value">${formatDate(invoice.issued_at)}</div>
            <div class="meta-label">Tanggal Kirim</div>
            <div class="meta-value">${order ? formatDate(order.delivery_date) : '-'}</div>
          </div>
        </div>
        <div class="section">
          <div class="section-title">Pelanggan</div>
          <div class="customer-name">${invoice.customer_name}</div>
        </div>
        <table>
          <thead>
            <tr>
              <th>No</th>
              <th>Produk</th>
              <th>Qty</th>
              <th>Harga Satuan</th>
              <th>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((item, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${item.products?.name || 'Produk dihapus'}</td>
                <td>${item.quantity}</td>
                <td>Rp ${item.price_per_item.toLocaleString('id-ID')}</td>
                <td>Rp ${(item.quantity * item.price_per_item).toLocaleString('id-ID')}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="4">TOTAL</td>
              <td>Rp ${invoice.total_price.toLocaleString('id-ID')}</td>
            </tr>
          </tbody>
        </table>
        <div class="footer">
          <p>Terima kasih atas pesanan Anda</p>
        </div>
      </body>
      </html>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => printWindow.print(), 500);
    }
  };

  const renderInvoice = ({ item }: { item: InvoiceWithOrder }) => {
    const order = item.orders;
    const statusColor = order ? getStatusColor(order.status) : '#6b7280';

    return (
      <TouchableOpacity
        style={styles.invoiceCard}
        onPress={() => {
          setSelectedInvoice(item);
          setModalVisible(true);
        }}>
        <View style={styles.invoiceHeader}>
          <View style={[styles.iconContainer, { backgroundColor: '#dbeafe' }]}>
            <FileText size={24} color="#2563eb" />
          </View>
          <View style={styles.invoiceInfo}>
            <Text style={styles.invoiceNumber}>{item.invoice_number}</Text>
            <Text style={styles.invoiceCustomer}>{item.customer_name}</Text>
            <Text style={styles.invoiceDate}>{formatDateTime(item.issued_at)}</Text>
          </View>
        </View>
        <View style={styles.invoiceFooter}>
          <Text style={styles.invoiceTotal}>Rp {item.total_price.toLocaleString('id-ID')}</Text>
          {order && (
            <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
              <Text style={[styles.statusText, { color: statusColor }]}>
                {getStatusLabel(order.status)}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={invoices}
        renderItem={renderInvoice}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <FileText size={64} color="#d1d5db" />
            <Text style={styles.emptyText}>Belum ada invoice</Text>
            <Text style={styles.emptySubtext}>
              Invoice otomatis dibuat saat status pesanan diubah ke "Sedang Dibuat"
            </Text>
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
              <Text style={styles.modalTitle}>Detail Invoice</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <X size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>

            {selectedInvoice && (
              <ScrollView style={styles.modalBody}>
                <View style={styles.invoiceBanner}>
                  <Text style={styles.bannerTitle}>INVOICE</Text>
                  <Text style={styles.bannerNumber}>{selectedInvoice.invoice_number}</Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Pelanggan</Text>
                  <Text style={styles.detailValue}>{selectedInvoice.customer_name}</Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Tanggal Invoice</Text>
                  <Text style={styles.detailValue}>{formatDateTime(selectedInvoice.issued_at)}</Text>
                </View>

                {selectedInvoice.orders && (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Tanggal Kirim</Text>
                    <Text style={styles.detailValue}>
                      {(() => {
                        const [y, m, d] = selectedInvoice.orders.delivery_date.split('-').map(Number);
                        return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        });
                      })()}
                    </Text>
                  </View>
                )}

                <Text style={styles.itemsTitle}>Detail Item</Text>

                {selectedInvoice.orders?.order_items?.map((oi, idx) => (
                  <View key={oi.id} style={styles.itemRow}>
                    <Text style={styles.itemIndex}>{idx + 1}.</Text>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName}>{oi.products?.name || 'Produk dihapus'}</Text>
                      <Text style={styles.itemMeta}>
                        {oi.quantity} x Rp {oi.price_per_item.toLocaleString('id-ID')}
                      </Text>
                    </View>
                    <Text style={styles.itemSubtotal}>
                      Rp {(oi.quantity * oi.price_per_item).toLocaleString('id-ID')}
                    </Text>
                  </View>
                ))}

                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>TOTAL</Text>
                  <Text style={styles.totalValue}>
                    Rp {selectedInvoice.total_price.toLocaleString('id-ID')}
                  </Text>
                </View>

                {Platform.OS === 'web' && (
                  <TouchableOpacity
                    style={styles.printButton}
                    onPress={() => printInvoice(selectedInvoice)}>
                    <Printer size={20} color="#ffffff" />
                    <Text style={styles.printButtonText}>Cetak Invoice</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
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
  listContent: {
    padding: 16,
  },
  invoiceCard: {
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
  invoiceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  invoiceInfo: {
    flex: 1,
  },
  invoiceNumber: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2563eb',
    marginBottom: 2,
  },
  invoiceCustomer: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 2,
  },
  invoiceDate: {
    fontSize: 12,
    color: '#9ca3af',
  },
  invoiceFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  invoiceTotal: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2563eb',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 100,
    paddingHorizontal: 40,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#6b7280',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#9ca3af',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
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
  invoiceBanner: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    padding: 20,
    marginBottom: 24,
    alignItems: 'center',
  },
  bannerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 2,
  },
  bannerNumber: {
    fontSize: 14,
    color: '#93c5fd',
    marginTop: 4,
  },
  detailRow: {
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
  itemsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginTop: 24,
    marginBottom: 12,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f9fafb',
  },
  itemIndex: {
    fontSize: 14,
    color: '#9ca3af',
    width: 24,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 2,
  },
  itemMeta: {
    fontSize: 12,
    color: '#6b7280',
  },
  itemSubtotal: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    marginTop: 8,
    borderTopWidth: 2,
    borderTopColor: '#2563eb',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#2563eb',
  },
  printButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    borderRadius: 8,
    padding: 16,
    marginTop: 24,
    marginBottom: 20,
  },
  printButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});
