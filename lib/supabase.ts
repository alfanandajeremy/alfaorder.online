import { createClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Product = {
  id: string;
  name: string;
  photo_url: string | null;
  price: number;
  stock_quantity: number;
  user_id: string;
  created_at: string;
  updated_at: string;
};

export type Order = {
  id: string;
  customer_name: string;
  delivery_date: string;
  status: 'belum_bayar' | 'sudah_bayar' | 'sedang_dibuat' | 'diantar_belum_bayar';
  total_price: number;
  user_id: string;
  created_at: string;
  updated_at: string;
};

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  price_per_item: number;
  created_at: string;
};

export type OrderWithItems = Order & {
  order_items: (OrderItem & { products: Product })[];
};

export type Invoice = {
  id: string;
  invoice_number: string;
  order_id: string;
  user_id: string;
  customer_name: string;
  total_price: number;
  issued_at: string;
  created_at: string;
};

export type InvoiceWithOrder = Invoice & {
  orders: OrderWithItems;
};
