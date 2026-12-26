-- D-03: a later, cheaper date may cost less than the original deposit.
ALTER TABLE bookings
  DROP CONSTRAINT bookings_check1,
  ADD CONSTRAINT positive_original_deposit CHECK (deposit >= 0),
  ADD CONSTRAINT original_hold_cap CHECK (status <> 'hold' OR deposit <= total);
