-- Adjacent reservations can share a checkout date. Physical occupation still
-- requires the previous party to leave before another party receives the unit.
ALTER TABLE bookings ADD CONSTRAINT one_active_party_per_room
  EXCLUDE USING gist (room_id WITH =)
  WHERE (status = 'checked_in' AND pool <> 'spa')
  DEFERRABLE INITIALLY IMMEDIATE;
