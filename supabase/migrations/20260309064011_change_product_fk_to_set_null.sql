/*
  # Change order_items product FK to SET NULL

  1. Changes
    - Alter foreign key `order_items_product_id_fkey` from RESTRICT to SET NULL
    - Make `product_id` column nullable so it can be set to NULL when a product is deleted
  
  2. Why
    - Allows products to be deleted even if they were used in past orders
    - Order history is preserved with product_id set to NULL
*/

ALTER TABLE order_items ALTER COLUMN product_id DROP NOT NULL;

ALTER TABLE order_items DROP CONSTRAINT order_items_product_id_fkey;

ALTER TABLE order_items
  ADD CONSTRAINT order_items_product_id_fkey
  FOREIGN KEY (product_id) REFERENCES products(id)
  ON DELETE SET NULL;
