#!/usr/bin/env python3
"""Build public/data/osm-near.json.gz: real OSM buildings/roads INSIDE the
hand-built near-field rect that scripts/osm_build.py keeps clear.

Layer method (owner, 19/12/2026): standardise outward from Tan Cang
station in radius layers (0-300 m most detailed, then 300 m-1 km,
1-3 km, 3-5 km), QA each layer against map/satellite reference before
expanding. This file is the 0-300 m / near-rect layer: real OSM
footprints and alleys around the station (Tan Cang quarter north of the
station, Dien Bien Phu, Nguyen Huu Canh, Pearl Plaza, Vinhomes edge),
minus exclusion rects where the hand-built scene already has the
station, main roads and landmark towers, so nothing doubles up.

Satellite imagery is reference only; no Google imagery is copied.
Data: (c) OpenStreetMap contributors, ODbL 1.0.
"""
import gzip
import json
import math
import os
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from osm_build import (  # noqa: E402
    LAT0, LON0, M_PER_LAT, M_PER_LON, KEEP_CLEAR, ROAD_CLASS, ROAD_WIDTH,
    parse, way_points, simplify, poly_area, building_height, parse_float, q,
)

CACHE = os.path.join(os.path.dirname(__file__), '.osm-cache-near')
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'data',
                   'osm-near.json.gz')

# Hand-built exclusion rects (model metres, x0, x1, z0, z1): station +
# viaduct corridor, Dien Bien Phu / Cau Sai Gon carriageways, Nguyen Huu
# Canh hand road, hand shophouse rows, Vinhomes/Landmark, Pearl Plaza,
# Saigon Pearl, The Manor, river channel + east bend.
EXCLUDE = [
    (-38, 38, -100, 100),      # station box
    (-22, 4, -570, 370),       # metro viaduct corridor
    (-64, -22, -360, 500),     # Dien Bien Phu / Cau Sai Gon
    (6, 38, -340, 130),        # Nguyen Huu Canh hand road
    (38, 82, -60, 70),         # east hand shophouse rows
    (-132, -64, -155, 70),     # west hand shophouse rows
    (78, 350, -450, 80),       # Vinhomes Central Park + Landmark 81
    (-205, -88, -245, -115),   # Pearl Plaza
    (25, 190, -470, -310),     # Saigon Pearl / Opal
    (-5, 95, -500, -390),      # The Manor
    (-400, 430, 108, 262),     # Saigon River channel
    (340, 430, -570, 120),     # river east bend
]
SKIP_ROAD_NAMES = ('Điện Biên Phủ', 'Nguyễn Hữu Cảnh', 'Cầu Sài Gòn',
                   'Võ Nguyên Giáp')


def excluded(x, z):
    return any(x0 <= x <= x1 and z0 <= z <= z1 for x0, x1, z0, z1 in EXCLUDE)


def fetch_tiles():
    os.makedirs(CACHE, exist_ok=True)
    half = 950.0
    dlat, dlon = half / M_PER_LAT, half / M_PER_LON
    paths = []
    for i in range(2):
        for j in range(2):
            path = os.path.join(CACHE, f'tile_{i}_{j}.osm')
            paths.append(path)
            if os.path.exists(path) and os.path.getsize(path) > 1000:
                continue
            la = LAT0 - dlat + 2 * dlat * i / 2
            lb = LAT0 - dlat + 2 * dlat * (i + 1) / 2
            lo = LON0 - dlon + 2 * dlon * j / 2
            lob = LON0 - dlon + 2 * dlon * (j + 1) / 2
            url = (f'https://api.openstreetmap.org/api/0.6/map?'
                   f'bbox={lo:.6f},{la:.6f},{lob:.6f},{lb:.6f}')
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
            time.sleep(0.4)
    return paths


def main():
    nodes, ways, relations = parse(fetch_tiles())
    buildings, roads, water, parks = [], [], [], []
    used = set()

    def add_building(pts, tags, seed):
        if pts[0] == pts[-1]:
            pts = pts[:-1]
        if len(pts) < 3:
            return
        cx = sum(p[0] for p in pts) / len(pts)
        cz = sum(p[1] for p in pts) / len(pts)
        x0, x1, z0, z1 = KEEP_CLEAR
        if not (x0 <= cx <= x1 and z0 <= cz <= z1) or excluded(cx, cz):
            return
        area = abs(poly_area(pts))
        if area < 12:
            return
        pts = simplify(pts + [pts[0]], 0.55)[:-1]
        if len(pts) < 3:
            return
        h, _ = building_height(tags, area, seed)
        buildings.append([round(h * 10), seed % 997, round(area)] + q(pts))

    for rid, (members, tags) in relations.items():
        if tags.get('type') not in ('multipolygon', 'building'):
            continue
        if 'building' not in tags or tags['building'] == 'no':
            continue
        for mtype, ref, role in members:
            if mtype == 'way' and ref in ways and role != 'inner':
                used.add(ref)
                pts = way_points(ways[ref][0], nodes)
                if pts:
                    add_building(pts, tags, rid)

    for wid, (refs, tags) in ways.items():
        pts = way_points(refs, nodes)
        if not pts:
            continue
        cx = sum(p[0] for p in pts) / len(pts)
        cz = sum(p[1] for p in pts) / len(pts)
        x0, x1, z0, z1 = KEEP_CLEAR
        inside = x0 <= cx <= x1 and z0 <= cz <= z1
        hw = tags.get('highway')
        if hw in ROAD_CLASS and tags.get('tunnel') not in ('yes', 'building_passage'):
            cls = ROAD_CLASS[hw]
            name = tags.get('name', '')
            # Main roads are hand-built near the station; keep the real
            # minor street / alley network that the hand scene lacks.
            if not inside or cls <= 3 or any(s in name for s in SKIP_ROAD_NAMES):
                continue
            if tags.get('bridge') in ('yes', 'viaduct'):
                continue
            width = parse_float(tags.get('width'))
            lanes = parse_float(tags.get('lanes'))
            if not width and lanes:
                width = lanes * 3.2 + 1.2
            if not width:
                width = ROAD_WIDTH[cls]
            width = max(2.2, min(width, 20))
            run = simplify(pts, 1.1 if cls <= 5 else 1.8)
            if len(run) >= 2:
                roads.append([cls, round(width * 2), 0] + q(run))
            continue
        if 'building' in tags and tags['building'] != 'no' and wid not in used:
            if pts[0] == pts[-1] or len(pts) >= 4:
                add_building(pts, tags, wid)
            continue
        is_water = tags.get('natural') == 'water' or tags.get('waterway') == 'riverbank'
        is_park = (tags.get('leisure') in ('park', 'pitch', 'garden', 'common')
                   or tags.get('landuse') in ('grass', 'forest', 'meadow',
                                              'cemetery', 'recreation_ground')
                   or tags.get('natural') in ('wood', 'grassland'))
        if (is_water or is_park) and len(pts) >= 4 and inside:
            ring = simplify(pts, 2.0)
            if abs(poly_area(ring)) > 120:
                (water if is_water else parks).append(q(ring))

    meta = {
        'source': 'OpenStreetMap contributors, ODbL 1.0',
        'layer': 'near rect inside hand-built field, minus exclusion rects',
        'counts': {'buildings': len(buildings), 'roadWays': len(roads),
                   'waterPolys': len(water), 'parkPolys': len(parks)},
    }
    payload = {'meta': meta, 'buildings': buildings, 'roads': roads,
               'water': water, 'parks': parks, 'rail': []}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    raw = json.dumps(payload, separators=(',', ':')).encode()
    with gzip.open(OUT, 'wb', compresslevel=9) as f:
        f.write(raw)
    print(json.dumps(meta, indent=1, ensure_ascii=False))
    print(f'raw {len(raw)/1e3:.0f} KB gz {os.path.getsize(OUT)/1e3:.0f} KB -> {OUT}')


if __name__ == '__main__':
    main()
