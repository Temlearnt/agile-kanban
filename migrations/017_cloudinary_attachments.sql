-- Allow Cloudinary-backed card attachments up to 25 MB.
-- Keep the existing object_storage value so previously uploaded S3/R2 files remain readable.
ALTER TABLE flowboard_item_attachments
  DROP CONSTRAINT IF EXISTS flowboard_item_attachments_size_bytes_check;

ALTER TABLE flowboard_item_attachments
  DROP CONSTRAINT IF EXISTS flowboard_item_attachments_size_check;

ALTER TABLE flowboard_item_attachments
  ADD CONSTRAINT flowboard_item_attachments_size_check
  CHECK (
    size_bytes > 0 AND (
      (storage_provider = 'inline_db' AND size_bytes <= 3145728)
      OR (storage_provider IN ('object_storage', 'cloudinary') AND size_bytes <= 26214400)
    )
  );
