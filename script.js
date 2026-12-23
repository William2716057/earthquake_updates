const API = 'https://api.geonet.org.nz/quake?MMI=';
const REFRESH_MS = 60_000;
const $ = id => document.getElementById(id);

const map = L.map('map').fitBounds([[-47.5, 166], [-34, 179]]);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

const layer = L.layerGroup().addTo(map);
let request = 0;

const colour = m => m >= 5 ? '#c4162a' : m >= 4 ? '#e8590c' : m >= 3 ? '#d99a00' : '#00808f';

const when = t => new Date(t).toLocaleString('en-NZ', {
    timeZone: 'Pacific/Auckland', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'
});

function bars(id, values, buckets) {
    const counts = buckets.map(([, test]) => values.filter(test).length);
    const top = Math.max(1, ...counts);
    $(id).replaceChildren(...buckets.map(([name], i) => {
        const row = document.createElement('div');
        row.className = 'bar';
        row.innerHTML = `<span>${name}</span><span><i style="width:${counts[i] / top * 100}%"></i></span><span>${counts[i]}</span>`;
        return row;
    }));
}

function render(quakes) {
    const mags = quakes.map(q => q.mag);
    const depths = quakes.map(q => q.depth).sort((a, b) => a - b);
    const mid = Math.floor(depths.length / 2);
    const median = depths.length % 2 ? depths[mid] : (depths[mid - 1] + depths[mid]) / 2;

    $('count').textContent = quakes.length;
    $('day').textContent = quakes.filter(q => Date.now() - new Date(q.time) < 864e5).length;
    $('max').textContent = quakes.length ? Math.max(...mags).toFixed(1) : '-';
    $('depth').textContent = quakes.length ? `${Math.round(median)} km` : '-';

    bars('magBars', mags, [
        ['Under 3', m => m < 3], ['3 to 3.9', m => m >= 3 && m < 4],
        ['4 to 4.9', m => m >= 4 && m < 5], ['5 and up', m => m >= 5]
    ]);
    bars('depthBars', depths, [
        ['0-15 km', d => d < 15], ['15-40 km', d => d >= 15 && d < 40],
        ['40-100 km', d => d >= 40 && d < 100], ['100+ km', d => d >= 100]
    ]);

    layer.clearLayers();
    $('list').replaceChildren();

    quakes.forEach((q, i) => {
        const text = `M${q.mag.toFixed(1)}, ${q.locality}, ${Math.round(q.depth)} km deep, ${when(q.time)}`;
        const popup = document.createElement('span');
        popup.textContent = text;

        const marker = L.circleMarker(q.position, {
            radius: Math.max(4, q.mag * q.mag * 0.8),
            color: colour(q.mag), weight: i === 0 ? 4 : 1, fillOpacity: 0.5
        }).bindPopup(popup).addTo(layer);

        if (i >= 20) return;
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.innerHTML = '<strong></strong><span><span></span><span class="meta"></span></span>';
        button.querySelector('strong').textContent = q.mag.toFixed(1);
        button.querySelector('strong').style.color = colour(q.mag);
        button.querySelector('span span').textContent = q.locality;
        button.querySelector('.meta').textContent = `${when(q.time)}, ${Math.round(q.depth)} km deep`;
        button.onclick = () => {
            map.flyTo(q.position, 9);
            marker.openPopup();
        };
        item.append(button);
        $('list').append(item);
    });
}

async function load() {
    const id = ++request;
    try {
        const res = await fetch(API + $('mmi').value, {
            headers: { Accept: 'application/vnd.geo+json;version=2' }
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (id !== request) return; // a newer request has replaced this one

        const quakes = data.features
            .filter(f => f.properties.quality !== 'deleted')
            .map(({ properties: p, geometry: g }) => {
                const [lon, lat] = g.coordinates;
                return {
                    time: p.time, mag: p.magnitude, depth: p.depth, locality: p.locality,
                    position: [lat, lon < 0 ? lon + 360 : lon] // keeps the Chathams east of NZ
                };
            })
            .sort((a, b) => new Date(b.time) - new Date(a.time));

        render(quakes);
        $('status').textContent = `Updated ${when(Date.now())}. Checks every minute.`;
    } catch (err) {
        if (id !== request) return;
        $('status').textContent = `Couldn't reach GeoNet (${err.message}). Trying again within a minute.`;
    }
}

$('mmi').onchange = load;
$('refresh').onclick = load;
load();
setInterval(load, REFRESH_MS);