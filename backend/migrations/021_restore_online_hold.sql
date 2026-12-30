ALTER TABLE bookings DROP CHECK ck_bookings_8,
  ADD CONSTRAINT ck_bookings_8 CHECK (
    status <> 'PENDING' OR (source = 'ONLINE' AND hold_expires_at IS NOT NULL)
  );
