-- Several employees may share the same role. Single-person fixtures are local examples.
ALTER TABLE staff DROP CONSTRAINT staff_role_key;
CREATE INDEX staff_by_role ON staff(role);
