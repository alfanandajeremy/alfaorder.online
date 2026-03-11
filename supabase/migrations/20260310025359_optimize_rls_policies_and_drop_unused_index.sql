/*
  # Optimize RLS policies and drop unused index

  1. Performance Optimization
    - All RLS policies on `products`, `orders`, and `order_items` tables are updated
      to use `(select auth.uid())` instead of `auth.uid()` directly
    - This prevents re-evaluation of the auth function for each row, improving query performance at scale

  2. Cleanup
    - Drop unused index `idx_order_items_order_id` on `order_items` table

  3. Tables affected
    - `products` (4 policies: SELECT, INSERT, UPDATE, DELETE)
    - `orders` (4 policies: SELECT, INSERT, UPDATE, DELETE)
    - `order_items` (4 policies: SELECT, INSERT, UPDATE, DELETE)
*/

-- ============================================
-- PRODUCTS TABLE - Recreate all 4 policies
-- ============================================

DROP POLICY IF EXISTS "Owner can read own products" ON products;
CREATE POLICY "Owner can read own products"
  ON products FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner can insert own products" ON products;
CREATE POLICY "Owner can insert own products"
  ON products FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner can update own products" ON products;
CREATE POLICY "Owner can update own products"
  ON products FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner can delete own products" ON products;
CREATE POLICY "Owner can delete own products"
  ON products FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ============================================
-- ORDERS TABLE - Recreate all 4 policies
-- ============================================

DROP POLICY IF EXISTS "Owner can read own orders" ON orders;
CREATE POLICY "Owner can read own orders"
  ON orders FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner can insert own orders" ON orders;
CREATE POLICY "Owner can insert own orders"
  ON orders FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner can update own orders" ON orders;
CREATE POLICY "Owner can update own orders"
  ON orders FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Owner can delete own orders" ON orders;
CREATE POLICY "Owner can delete own orders"
  ON orders FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ============================================
-- ORDER_ITEMS TABLE - Recreate all 4 policies
-- ============================================

DROP POLICY IF EXISTS "Owner can read own order items" ON order_items;
CREATE POLICY "Owner can read own order items"
  ON order_items FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = order_items.order_id
    AND orders.user_id = (select auth.uid())
  ));

DROP POLICY IF EXISTS "Owner can insert own order items" ON order_items;
CREATE POLICY "Owner can insert own order items"
  ON order_items FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = order_items.order_id
    AND orders.user_id = (select auth.uid())
  ));

DROP POLICY IF EXISTS "Owner can update own order items" ON order_items;
CREATE POLICY "Owner can update own order items"
  ON order_items FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = order_items.order_id
    AND orders.user_id = (select auth.uid())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = order_items.order_id
    AND orders.user_id = (select auth.uid())
  ));

DROP POLICY IF EXISTS "Owner can delete own order items" ON order_items;
CREATE POLICY "Owner can delete own order items"
  ON order_items FOR DELETE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = order_items.order_id
    AND orders.user_id = (select auth.uid())
  ));

-- ============================================
-- DROP UNUSED INDEX
-- ============================================

DROP INDEX IF EXISTS idx_order_items_order_id;
