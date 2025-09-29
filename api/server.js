/*
  Express API server for KETRACO Dashboard
  - Provides stats endpoint
  - Provides aggregated chart-ready endpoints:
    - /api/voltage-breakdown  -> breakdown counts by voltage
    - /api/designation-counts -> counts by designation (example)
  - Provides GeoJSON endpoints for layers
  Configuration via .env (see .env)
*/

const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Postgres connection pool - reads config from env
const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  database: process.env.PGDATABASE || 'ketra_db',
  port: process.env.PGPORT ? parseInt(process.env.PGPORT) : 5432
});

// Root health check
app.get('/', (req, res) => res.json({ ok: true }));

// Stats endpoint - basic KPIs
app.get('/api/stats', async (req, res) => {
  try {
    const q = `
      SELECT
        (SELECT COUNT(*) FROM ketraco.towers) AS towers_count,
        (SELECT COUNT(*) FROM ketraco.substations) AS substations_count,
        (SELECT COUNT(*) FROM ketraco.lines) AS lines_count,
        (SELECT COUNT(*) FROM ketraco.corridors) AS corridors_count,
        (SELECT COALESCE(SUM(ST_Length(ST_Transform(geom,21036))),0) FROM ketraco.lines) AS total_lines_m
    `;
    const r = await pool.query(q);
    res.json(r.rows[0]);
  } catch (err) {
    console.error('stats error', err);
    res.status(500).json({ error: 'db error' });
  }
});

/*
  Aggregated endpoint: voltage breakdown
  Returns array: [{ voltage: 220, count: 12, length_m: 12345 }, ...]
*/
app.get('/api/voltage-breakdown', async (req, res) => {
  try {
    const q = `
      SELECT voltage, COUNT(*) AS count,
             COALESCE(SUM(ST_Length(ST_Transform(geom,21036))),0) AS length_m
      FROM ketraco.lines
      GROUP BY voltage
      ORDER BY voltage;
    `;
    const r = await pool.query(q);
    res.json(r.rows);
  } catch (err) {
    console.error('voltage error', err);
    res.status(500).json({ error: 'db error' });
  }
});

/*
  Aggregated endpoint: designation counts
  This is a placeholder example. If you have a column such as "designation", replace table and column.
  Here we synthesize some example categories from corridors joins - in practice adjust to your schema.
*/
app.get('/api/designation-counts', async (req, res) => {
  try {
    // For demo: count corridors per line (as "designation" proxy)
    const q = `
      SELECT COALESCE(l.name, 'Unknown') AS designation, COUNT(c.id) AS count
      FROM ketraco.corridors c
      LEFT JOIN ketraco.lines l ON c.line_id = l.id
      GROUP BY l.name
      ORDER BY count DESC
      LIMIT 50;
    `;
    const r = await pool.query(q);
    res.json(r.rows);
  } catch (err) {
    console.error('designation error', err);
    res.status(500).json({ error: 'db error' });
  }
});

/*
  GeoJSON endpoints:
  - /api/lines.geojson
  - /api/towers.geojson
  - /api/substations.geojson
  - /api/corridors.geojson
  These endpoints return FeatureCollections built in SQL using ST_AsGeoJSON.
*/
async function featureCollection(query) {
  const r = await pool.query(query);
  return r.rows[0].geojson;
}

app.get('/api/lines.geojson', async (req, res) => {
  try {
    const q = `
      SELECT jsonb_build_object(
        'type','FeatureCollection',
        'features', jsonb_agg(feature)
      ) AS geojson
      FROM (
        SELECT jsonb_build_object(
          'type','Feature',
          'id', id,
          'geometry', ST_AsGeoJSON(geom)::jsonb,
          'properties', to_jsonb(row) - 'geom'
        ) AS feature
        FROM (
          SELECT id, name, voltage, status, geom FROM ketraco.lines
        ) row
      ) features;
    `;
    res.json(await featureCollection(q));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'db error' });
  }
});

app.get('/api/towers.geojson', async (req, res) => {
  try {
    const q = `
      SELECT jsonb_build_object(
        'type','FeatureCollection',
        'features', jsonb_agg(feature)
      ) AS geojson
      FROM (
        SELECT jsonb_build_object(
          'type','Feature',
          'id', id,
          'geometry', ST_AsGeoJSON(geom)::jsonb,
          'properties', to_jsonb(row) - 'geom'
        ) AS feature
        FROM (
          SELECT id, tower_id, structure_type, status, geom FROM ketraco.towers
        ) row
      ) features;
    `;
    res.json(await featureCollection(q));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'db error' });
  }
});

app.get('/api/substations.geojson', async (req, res) => {
  try {
    const q = `
      SELECT jsonb_build_object('type','FeatureCollection','features',jsonb_agg(feature)) AS geojson
      FROM (
        SELECT jsonb_build_object('type','Feature','id', id,'geometry', ST_AsGeoJSON(geom)::jsonb,'properties', to_jsonb(row) - 'geom') AS feature
        FROM (SELECT id, name, capacity_mva, voltage, geom FROM ketraco.substations) row
      ) features;
    `;
    res.json(await featureCollection(q));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'db error' });
  }
});

app.get('/api/corridors.geojson', async (req, res) => {
  try {
    const q = `
      SELECT jsonb_build_object('type','FeatureCollection','features',jsonb_agg(feature)) AS geojson
      FROM (
        SELECT jsonb_build_object('type','Feature','id', id,'geometry', ST_AsGeoJSON(geom)::jsonb,'properties', to_jsonb(row) - 'geom') AS feature
        FROM (SELECT id, line_id, corridor_width_m, geom FROM ketraco.corridors) row
      ) features;
    `;
    res.json(await featureCollection(q));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'db error' });
  }
});

// start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=>console.log(`API listening on ${PORT}`));
