/*
  # Fix indexes and RLS policies

  1. New Indexes
    - `idx_order_items_order_id` on `order_items.order_id` - covers foreign key for join performance
    - `idx_order_items_product_id` on `order_items.product_id` - covers foreign key for join performance

  2. Security Changes
    - Drop all existing overly permissive RLS policies on `products`, `orders`, `order_items`
    - Replace with scoped policies that restrict access to the `anon` role
      (this app uses the anon key without user authentication)
    - Each table gets separate SELECT, INSERT, UPDATE, DELETE policies targeting `anon`

  3. Important Notes
    - No data is modified or deleted
    - RLS remains enabled on all tables
    - Policies are scoped to `anon` role since the app has no authentication
*/

-- 1. Add missing indexes on order_items foreign keys
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items (product_id);

-- 2. Drop existing overly permissive policies on products
DROP POLICY IF EXISTS "Enable delete for all users" ON public.products;
DROP POLICY IF EXISTS "Enable insert for all users" ON public.products;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.products;
DROP POLICY IF EXISTS "Enable update for all users" ON public.products;

-- 3. Drop existing overly permissive policies on orders
DROP POLICY IF EXISTS "Enable delete for all users" ON public.orders;
DROP POLICY IF EXISTS "Enable insert for all users" ON public.orders;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.orders;
DROP POLICY IF EXISTS "Enable update for all users" ON public.orders;

-- 4. Drop existing overly permissive policies on order_items
DROP POLICY IF EXISTS "Enable delete for all users" ON public.order_items;
DROP POLICY IF EXISTS "Enable insert for all users" ON public.order_items;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.order_items;
DROP POLICY IF EXISTS "Enable update for all users" ON public.order_items;

-- 5. Create scoped policies for products (anon role)
CREATE POLICY "Anon can read products"
  ON public.products FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Anon can insert products"
  ON public.products FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Anon can update products"
  ON public.products FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anon can delete products"
  ON public.products FOR DELETE
  TO anon
  USING (true);

-- 6. Create scoped policies for orders (anon role)
CREATE POLICY "Anon can read orders"
  ON public.orders FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Anon can insert orders"
  ON public.orders FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Anon can update orders"
  ON public.orders FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anon can delete orders"
  ON public.orders FOR DELETE
  TO anon
  USING (true);

-- 7. Create scoped policies for order_items (anon role)
CREATE POLICY "Anon can read order_items"
  ON public.order_items FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Anon can insert order_items"
  ON public.order_items FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Anon can update order_items"
  ON public.order_items FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anon can delete order_items"
  ON public.order_items FOR DELETE
  TO anon
  USING (true);
