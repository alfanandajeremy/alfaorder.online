/*
  # Create product-images storage bucket

  1. Storage
    - Create `product-images` bucket for storing product photos
    - Bucket is public so images can be displayed without auth tokens

  2. Security
    - Authenticated users can upload images
    - Authenticated users can update their own images
    - Authenticated users can delete their own images
    - Anyone can view images (public bucket)
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can upload product images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'product-images');

CREATE POLICY "Anyone can view product images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'product-images');

CREATE POLICY "Authenticated users can update own product images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'product-images' AND (select auth.uid())::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'product-images');

CREATE POLICY "Authenticated users can delete own product images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'product-images' AND (select auth.uid())::text = (storage.foldername(name))[1]);
