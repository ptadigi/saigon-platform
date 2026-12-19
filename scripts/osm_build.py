#!/usr/bin/env python3
"""Build public/data/osm-city.json.gz from real OpenStreetMap data.

Downloads the OSM API map endpoint in ~1 km tiles covering a 5 km radius
around Tan Cang station (one-off build step; the page never calls OSM),
extracts roads / building footprints / water / parks / rail, converts
lat/lon to the scene's local metre axes and writes a compact static file.

Scene axes: station axis (+z, toward Suoi Tien) has a real bearing of
~81.6 degrees (measured from the OSM subway way through the station), so
model x = e*cos(B) - n*sin(B), model z = e*sin(B) + n*cos(B) with
(e, n) = local east/north metres from the station origin. No radial
compression: 1 model unit = 1 real metre.

Data: (c) OpenStreetMap contributors, ODbL 1.0.
https://www.openstreetmap.org/copyright
"""
import gzip
import hashlib
import json
import math
import os
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict

LAT0, LON0 = 10.79865, 106.72332  # Tan Cang station (OSM subway nodes)
BEARING = math.radians(81.6)
RADIUS = 5050.0
CACHE = os.path.join(os.path.dirname(__file__), '.osm-cache')
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'data', 'osm-city.json.gz')

M_PER_LAT = 110_600.0
M_PER_LON = 111_320.0 * math.cos(math.radians(LAT0))


def to_model(lat, lon):
    e = (lon - LON0) * M_PER_LON
    n = (lat - LAT0) * M_PER_LAT
    x = e * math.cos(BEARING) - n * math.sin(BEARING)
    z = e * math.sin(BEARING) + n * math.cos(BEARING)
    return x, z


# Hand-built near field (station, Vinhomes, Saigon Pearl, Manor, Pearl
# Plaza, riverfront) already covers this model-space rect; OSM buildings
# and roads inside it would double up, so they are excluded there.
KEEP_CLEAR = (-300.0, 430.0, -570.0, 370.0)  # x0, x1, z0, z1


def in_keep_clear(x, z):
    return KEEP_CLEAR[0] <= x <= KEEP_CLEAR[1] and KEEP_CLEAR[2] <= z <= KEEP_CLEAR[3]


ROAD_CLASS = {
    'motorway': 0, 'motorway_link': 1, 'trunk': 0, 'trunk_link': 1,
    'primary': 2, 'primary_link': 3, 'secondary': 3, 'secondary_link': 4,
    'tertiary': 4, 'tertiary_link': 5, 'unclassified': 5, 'residential': 5,
    'living_street': 6, 'service': 6, 'pedestrian': 6, 'footway': 7,
    'path': 7, 'cycleway': 7, 'track': 7, 'steps': 7,
}
ROAD_WIDTH = {0: 21, 1: 8, 2: 17, 3: 13, 4: 10.5, 5: 7, 6: 4.5, 7: 2.6}
NAMED_BRIDGES = ('Cầu Sài Gòn', 'Cầu Thủ Thiêm', 'Cầu Ba Son', 'Cầu Kinh Thanh Đa',
                 'Cầu Bình Lợi', 'Cầu vượt', 'Cầu Nguyễn Hữu Cảnh')


def fetch_tiles():
    os.makedirs(CACHE, exist_ok=True)
    dlat = 5050 / M_PER_LAT
    dlon = 5050 / M_PER_LON
    n = 10
    tiles = []
    for i in range(n):
        for j in range(n):
            lat_a = LAT0 - dlat + 2 * dlat * i / n
            lat_b = LAT0 - dlat + 2 * dlat * (i + 1) / n
            lon_a = LON0 - dlon + 2 * dlon * j / n
            lon_b = LON0 - dlon + 2 * dlon * (j + 1) / n
            cx, cz = to_model((lat_a + lat_b) / 2, (lon_a + lon_b) / 2)
            if math.hypot(cx, cz) > 5800:
                continue
            tiles.append((i, j, lon_a, lat_a, lon_b, lat_b))
    print(f'{len(tiles)} tiles')
    for i, j, lon_a, lat_a, lon_b, lat_b in tiles:
        path = os.path.join(CACHE, f'tile_{i}_{j}.osm')
        if os.path.exists(path) and os.path.getsize(path) > 1000:
            continue
        url = (f'https://api.openstreetmap.org/api/0.6/map?'
               f'bbox={lon_a:.6f},{lat_a:.6f},{lon_b:.6f},{lat_b:.6f}')
        for attempt in range(4):
            try:
                req = urllib.request.Request(
                    url, headers={'User-Agent': 'saigon-platform-osm-build/1.0'})
                with urllib.request.urlopen(req, timeout=90) as r:
                    data = r.read()
                if b'<osm' not in data[:200]:
                    raise ValueError(data[:200])
                with open(path, 'wb') as f:
                    f.write(data)
                print(f'tile {i}_{j}: {len(data)//1024} KB')
                break
            except Exception as e:  # noqa: BLE001
                print(f'tile {i}_{j} attempt {attempt}: {e}', file=sys.stderr)
                time.sleep(5 * (attempt + 1))
        else:
            raise SystemExit(f'failed tile {i}_{j}')
        time.sleep(0.4)  # be polite to the OSM API
    return [os.path.join(CACHE, f'tile_{i}_{j}.osm') for i, j, *_ in tiles]


def parse(paths):
    nodes = {}          # id -> (x, z) model metres
    ways = {}           # id -> (refs, tags)
    relations = {}      # id -> (members, tags)
    for path in paths:
        for _ev, el in ET.iterparse(path, events=('end',)):
            if el.tag == 'node':
                nid = int(el.get('id'))
                if nid not in nodes:
                    nodes[nid] = to_model(float(el.get('lat')), float(el.get('lon')))
            elif el.tag == 'way':
                wid = int(el.get('id'))
                if wid not in ways:
                    tags = {t.get('k'): t.get('v') for t in el.findall('tag')}
                    refs = [int(nd.get('ref')) for nd in el.findall('nd')]
                    ways[wid] = (refs, tags)
            elif el.tag == 'relation':
                rid = int(el.get('id'))
                if rid not in relations:
                    tags = {t.get('k'): t.get('v') for t in el.findall('tag')}
                    members = [(m.get('type'), int(m.get('ref')), m.get('role'))
                               for m in el.findall('member')]
                    relations[rid] = (members, tags)
            if el.tag in ('node', 'way', 'relation'):
                el.clear()
    print(f'nodes {len(nodes)} ways {len(ways)} relations {len(relations)}')
    return nodes, ways, relations


def way_points(refs, nodes):
    pts = [nodes[r] for r in refs if r in nodes]
    return pts if len(pts) >= 2 else None


def simplify(pts, tol):
    """Douglas-Peucker on (x, z) points."""
    if len(pts) <= 2:
        return pts
    if pts[0] == pts[-1] and len(pts) > 3:
        # Closed ring: split at the farthest point so DP has a real chord.
        far = max(range(1, len(pts) - 1),
                  key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
        return simplify(pts[:far + 1], tol)[:-1] + simplify(pts[far:], tol)
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, az = pts[a]
        bx, bz = pts[b]
        dx, dz = bx - ax, bz - az
        ln = math.hypot(dx, dz) or 1
        worst, wi = tol, -1
        for i in range(a + 1, b):
            d = abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / ln
            if d > worst:
                worst, wi = d, i
        if wi >= 0:
            keep[wi] = True
            stack.append((a, wi))
            stack.append((wi, b))
    return [p for p, k in zip(pts, keep) if k]


def clip_runs(pts, r_max=5250.0):
    """Split a polyline into runs inside r_max of the origin."""
    runs, cur = [], []
    for p in pts:
        if math.hypot(p[0], p[1]) <= r_max:
            cur.append(p)
        else:
            if len(cur) >= 2:
                runs.append(cur)
            cur = []
    if len(cur) >= 2:
        runs.append(cur)
    return runs


def poly_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % len(pts)]
        a += x1 * z2 - x2 * z1
    return a / 2


def join_rings(segments):
    """Join way segments (lists of points) into rings by endpoint matching."""
    segs = [list(s) for s in segments if len(s) >= 2]
    rings = []
    while segs:
        ring = segs.pop()
        changed = True
        while changed and (ring[0] != ring[-1] or len(ring) < 4):
            changed = False
            for i, s in enumerate(segs):
                if s[0] == ring[-1]:
                    ring.extend(s[1:])
                elif s[-1] == ring[-1]:
                    ring.extend(reversed(s[:-1]))
                elif s[-1] == ring[0]:
                    ring = s[:-1] + ring
                elif s[0] == ring[0]:
                    ring = list(reversed(s[1:])) + ring
                else:
                    continue
                segs.pop(i)
                changed = True
                break
        if len(ring) >= 4:
            rings.append(ring)
    return rings


def parse_float(v):
    try:
        return float(str(v).replace('m', '').strip().split(';')[0])
    except (ValueError, AttributeError):
        return None


def building_height(tags, area, seed):
    h = parse_float(tags.get('height'))
    if h and 2 < h < 500:
        return h, 'tag'
    levels = parse_float(tags.get('building:levels'))
    if levels and 0 < levels < 120:
        return levels * 3.2 + 1.2, 'levels'
    kind = tags.get('building', 'yes')
    r = (seed % 1000) / 1000
    if kind in ('house', 'detached', 'bungalow', 'hut', 'shed', 'garage'):
        return 5.5 + r * 4, 'guess'
    if kind in ('apartments', 'residential', 'dormitory'):
        base = 14 + r * 22 if area > 500 else 8 + r * 10
        return base, 'guess'
    if kind in ('office', 'commercial', 'retail', 'hotel'):
        return (18 + r * 38) if area > 600 else (9 + r * 14), 'guess'
    if kind in ('industrial', 'warehouse', 'factory'):
        return 8 + r * 5, 'guess'
    if kind in ('school', 'university', 'hospital', 'public', 'civic', 'government'):
        return 12 + r * 12, 'guess'
    if kind in ('church', 'temple', 'pagoda', 'mosque', 'cathedral', 'chapel'):
        return 12 + r * 8, 'guess'
    if area > 1200:
        return 16 + r * 30, 'guess'
    if area > 350:
        return 10 + r * 14, 'guess'
    return 6.5 + r * 8.5, 'guess'


def q(pts):
    out = []
    for x, z in pts:
        out.append(round(x * 2))
        out.append(round(z * 2))
    return out


def main():
    paths = fetch_tiles()
    nodes, ways, relations = parse(paths)

    roads, buildings, water, parks, rail = [], [], [], [], []
    stats = defaultdict(int)
    road_km = defaultdict(float)
    named_km = defaultdict(float)
    height_src = defaultdict(int)
    used_building_ways = set()

    def add_building(pts, tags, seed):
        if pts[0] == pts[-1]:
            pts = pts[:-1]
        if len(pts) < 3:
            return
        cx = sum(p[0] for p in pts) / len(pts)
        cz = sum(p[1] for p in pts) / len(pts)
        if math.hypot(cx, cz) > RADIUS or in_keep_clear(cx, cz):
            stats['buildings_skipped_near'] += 1
            return
        area = abs(poly_area(pts))
        if area < 12:
            return
        pts = simplify(pts + [pts[0]], 0.55)[:-1]
        if len(pts) < 3:
            return
        h, src = building_height(tags, area, seed)
        height_src[src] += 1
        buildings.append([round(h * 10), seed % 997, round(area)] + q(pts))

    # Relations first (multipolygon buildings / water / parks) so member
    # ways are not double-drawn as standalone buildings.
    for rid, (members, tags) in relations.items():
        if tags.get('type') not in ('multipolygon', 'building'):
            continue
        is_building = 'building' in tags and tags['building'] != 'no'
        is_water = tags.get('natural') == 'water' or tags.get('waterway') == 'riverbank'
        is_park = (tags.get('leisure') in ('park', 'pitch', 'garden', 'common')
                   or tags.get('landuse') in ('grass', 'forest', 'meadow', 'cemetery', 'recreation_ground')
                   or tags.get('natural') in ('wood', 'grassland'))
        if not (is_building or is_water or is_park):
            continue
        outer, inner = [], []
        for mtype, ref, role in members:
            if mtype != 'way' or ref not in ways:
                continue
            pts = way_points(ways[ref][0], nodes)
            if not pts:
                continue
            if role == 'inner':
                inner.append(pts)
            else:
                outer.append(pts)
                if is_building:
                    used_building_ways.add(ref)
        for ring in join_rings(outer):
            if is_building:
                add_building(ring, tags, rid)
            else:
                ring_s = simplify(ring, 3.5)
                cx = sum(p[0] for p in ring_s) / len(ring_s)
                cz = sum(p[1] for p in ring_s) / len(ring_s)
                if math.hypot(cx, cz) > RADIUS + 600:
                    continue
                (water if is_water else parks).append(q(ring_s))

    for wid, (refs, tags) in ways.items():
        pts = way_points(refs, nodes)
        if not pts:
            continue
        cx = sum(p[0] for p in pts) / len(pts)
        cz = sum(p[1] for p in pts) / len(pts)
        dist_c = math.hypot(cx, cz)

        hw = tags.get('highway')
        if hw in ROAD_CLASS and tags.get('tunnel') not in ('yes', 'building_passage'):
            layer = parse_float(tags.get('layer')) or 0
            if layer < 0:
                continue
            cls = ROAD_CLASS[hw]
            width = parse_float(tags.get('width'))
            lanes = parse_float(tags.get('lanes'))
            if not width and lanes:
                width = lanes * 3.2 + 1.2
            if not width:
                width = ROAD_WIDTH[cls]
            width = max(2.2, min(width, 34))
            bridge = 1 if tags.get('bridge') in ('yes', 'viaduct', 'aqueduct') else 0
            name = tags.get('name', '')
            if bridge and any(b in name for b in NAMED_BRIDGES):
                bridge = 2
            tol = 1.1 if cls <= 3 else 2.0 if cls <= 5 else 2.8
            for run in clip_runs(simplify(pts, tol)):
                mx = sum(p[0] for p in run) / len(run)
                mz = sum(p[1] for p in run) / len(run)
                if in_keep_clear(mx, mz) and cls >= 2:
                    continue
                length = sum(math.hypot(run[i + 1][0] - run[i][0],
                                        run[i + 1][1] - run[i][1])
                             for i in range(len(run) - 1))
                road_km[cls] += length / 1000
                if name:
                    named_km[name] += length / 1000
                roads.append([cls, round(width * 2), bridge] + q(run))
            continue

        if tags.get('railway') in ('subway', 'light_rail', 'rail', 'monorail') \
                and tags.get('tunnel') != 'yes':
            for run in clip_runs(simplify(pts, 2.5)):
                rail.append(q(run))
            continue

        if 'building' in tags and tags['building'] != 'no' and wid not in used_building_ways:
            if pts[0] == pts[-1] or len(pts) >= 4:
                add_building(pts, tags, wid)
            continue

        is_water = tags.get('natural') == 'water' or tags.get('waterway') == 'riverbank'
        is_park = (tags.get('leisure') in ('park', 'pitch', 'garden', 'common')
                   or tags.get('landuse') in ('grass', 'forest', 'meadow', 'cemetery', 'recreation_ground')
                   or tags.get('natural') in ('wood', 'grassland'))
        if (is_water or is_park) and len(pts) >= 4 and dist_c <= RADIUS + 600:
            ring = simplify(pts, 3.5)
            if abs(poly_area(ring)) > 200:
                (water if is_water else parks).append(q(ring))

    meta = {
        'source': 'OpenStreetMap contributors, ODbL 1.0',
        'origin': [LAT0, LON0],
        'bearingDeg': 81.6,
        'radiusM': 5000,
        'quantise': 'coords are model metres x2 (0.5 m steps); building height x10',
        'counts': {
            'buildings': len(buildings),
            'roadWays': len(roads),
            'waterPolys': len(water),
            'parkPolys': len(parks),
            'railWays': len(rail),
        },
        'roadKmByClass': {str(k): round(v, 1) for k, v in sorted(road_km.items())},
        'heightSource': dict(height_src),
        'namedRoadKm': {k: round(v, 2) for k, v in
                        sorted(named_km.items(), key=lambda kv: -kv[1])[:40]},
    }
    payload = {'meta': meta, 'buildings': buildings, 'roads': roads,
               'water': water, 'parks': parks, 'rail': rail}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    raw = json.dumps(payload, separators=(',', ':')).encode()
    with gzip.open(OUT, 'wb', compresslevel=9) as f:
        f.write(raw)
    print(json.dumps(meta, indent=1, ensure_ascii=False))
    print(f'raw {len(raw)/1e6:.2f} MB gz {os.path.getsize(OUT)/1e6:.2f} MB -> {OUT}')


if __name__ == '__main__':
    main()
