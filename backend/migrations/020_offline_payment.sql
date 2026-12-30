ALTER TABLE bookings DROP CHECK ck_bookings_8,
  ADD CONSTRAINT ck_bookings_8 CHECK (
    status <> 'PENDING' OR (source IN ('ONLINE','OFFLINE') AND hold_expires_at IS NOT NULL)
  );
