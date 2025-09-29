-- Initialization SQL that creates schema and example data.
-- This runs on first startup of the Postgres container (via docker-entrypoint-initdb.d).

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE SCHEMA IF NOT EXISTS ketraco;

-- Create tables
CREATE TABLE IF NOT EXISTS ketraco.lines (
  id SERIAL PRIMARY KEY,
  name TEXT,
  voltage INTEGER,
  status TEXT,
  geom GEOMETRY(LineString, 4326)
);

CREATE TABLE IF NOT EXISTS ketraco.towers (
  id SERIAL PRIMARY KEY,
  tower_id TEXT,
  structure_type TEXT,
  status TEXT,
  geom GEOMETRY(Point, 4326)
);

CREATE TABLE IF NOT EXISTS ketraco.substations (
  id SERIAL PRIMARY KEY,
  name TEXT,
  capacity_mva DOUBLE PRECISION,
  voltage INTEGER,
  geom GEOMETRY(Point, 4326)
);

CREATE TABLE IF NOT EXISTS ketraco.corridors (
  id SERIAL PRIMARY KEY,
  line_id INTEGER REFERENCES ketraco.lines(id),
  corridor_width_m DOUBLE PRECISION,
  geom GEOMETRY(Polygon, 4326)
);

-- Sample geometry (very small example points and a line in Kenya)
INSERT INTO ketraco.substations (name, capacity_mva, voltage, geom)
VALUES ('Nairobi South SS', 150, 220, ST_SetSRID(ST_Point(36.8219, -1.2921), 4326))
ON CONFLICT DO NOTHING;

INSERT INTO ketraco.towers (tower_id, structure_type, status, geom)
VALUES ('T-0001', 'lattice', 'in_service', ST_SetSRID(ST_Point(36.9, -1.3), 4326))
ON CONFLICT DO NOTHING;

INSERT INTO ketraco.lines (name, voltage, status, geom)
VALUES ('Nairobi-Mombasa sample', 220, 'in_service',
  ST_SetSRID(
    ST_MakeLine(
      ST_Point(36.8219, -1.2921),
      ST_Point(39.6682, -4.0435)
    ), 4326)
)
ON CONFLICT DO NOTHING;
