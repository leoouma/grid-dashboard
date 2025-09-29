// app.js - frontend logic (separate file)
// Comments explain each section and function.
// Adjust API_BASE if API is hosted at another host/port.

const API_BASE = '/api'; // relative path (nginx frontend proxies to api container in compose)

// Initialize the Leaflet map centered on Kenya
const map = L.map('map').setView([-1.28333, 36.81667], 6);

// Add base tiles (OpenStreetMap)
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
  maxZoom: 19, attribution: '© OpenStreetMap contributors'
}).addTo(map);

// Prepare layers: lines, towers, substations, corridors
let linesLayer = L.geoJSON(null, {
  style: feature => {
    const v = feature.properties.voltage || 0;
    const color = v >= 500 ? '#cc0000' : (v >= 220 ? '#ff8c00' : '#2e8b57');
    return { color, weight: Math.max(2, v/100) };
  },
  onEachFeature: (f, layer) => {
    layer.bindPopup('<strong>' + (f.properties.name || 'Line') + '</strong><br/>Voltage: ' + f.properties.voltage);
  }
}).addTo(map);

let towersCluster = L.markerClusterGroup();
let towersLayer = L.geoJSON(null, {
  pointToLayer: (f, latlng) => L.marker(latlng)
});
towersCluster.addLayer(towersLayer);
map.addLayer(towersCluster);

let subsLayer = L.geoJSON(null, {
  pointToLayer: (f, latlng) => L.circleMarker(latlng, {radius:6, fill:true, fillOpacity:0.9})
}).addTo(map);

let corridorsLayer = L.geoJSON(null, {
  style: { color: '#2e7d32', fillOpacity: 0.3 }
}).addTo(map);

// Load GeoJSON layers from API
function loadGeoJSONs() {
  $('#mapStatus').text('Loading layers...');
  $.getJSON(API_BASE + '/lines.geojson', data => {
    linesLayer.clearLayers();
    linesLayer.addData(data);
    map.fitBounds(linesLayer.getBounds());
  }).fail(()=>console.warn('lines load failed'));

  $.getJSON(API_BASE + '/towers.geojson', data => {
    towersCluster.clearLayers();
    towersLayer.clearLayers();
    towersLayer.addData(data);
  }).fail(()=>console.warn('towers load failed'));

  $.getJSON(API_BASE + '/substations.geojson', data => {
    subsLayer.clearLayers();
    subsLayer.addData(data);
  }).fail(()=>console.warn('substations load failed'));

  $.getJSON(API_BASE + '/corridors.geojson', data => {
    corridorsLayer.clearLayers();
    corridorsLayer.addData(data);
  }).fail(()=>console.warn('corridors load failed'));

  $('#mapStatus').text('Layers loaded');
}

// Load stats and charts
function loadStats() {
  $.getJSON(API_BASE + '/stats', data => {
    $('#towersCount').text(data.towers_count);
    $('#subsCount').text(data.substations_count);
    $('#corrCount').text(data.corridors_count);
    $('#linesLength').text((data.total_lines_m/1000).toFixed(1) + ' km');
  });

  // Load chart-ready aggregated data
  $.getJSON(API_BASE + '/voltage-breakdown', data => {
    const labels = data.map(d => d.voltage || 'Unknown');
    const values = data.map(d => Number(d.count));
    renderVoltageChart(labels, values);
  });

  $.getJSON(API_BASE + '/designation-counts', data => {
    const labels = data.map(d => d.designation);
    const values = data.map(d => Number(d.count));
    renderDesignationChart(labels, values);
  });
}

// Charts using Chart.js
let vChart = null;
function renderVoltageChart(labels, values) {
  if(vChart) vChart.destroy();
  vChart = new Chart(document.getElementById('voltageChart'), {
    type: 'doughnut',
    data: { labels, datasets: [{ data: values }] },
    options: { plugins: { legend: { position: 'right' } } }
  });
}

let designationChart = null;
function renderDesignationChart(labels, values) {
  if(designationChart) designationChart.destroy();
  designationChart = new Chart(document.getElementById('designationChart'), {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Count', data: values }] },
    options: { indexAxis: 'y' }
  });
}

// UI events
$('#regionsList').on('click', '.list-item', function(){ 
  const f = $(this).data('filter');
  if(f === 'all') {
    if(linesLayer.getBounds().isValid()) map.fitBounds(linesLayer.getBounds());
  } else if(f === 'nairobi') {
    map.setView([-1.286389,36.817223],11);
  }
});

// Initial load
$(document).ready(()=> {
  loadGeoJSONs();
  loadStats();
  // periodic refresh of stats
  setInterval(()=>{ loadStats(); }, 60*1000);
});
