#!/usr/bin/env python3
"""Uploads the clips of «Følelser» as the course teacher and keeps their asset ids (plan 903).

    TEACHER_PASSWORD=… python3 prisma/tools/upload-folelser-lyd.py 01     # from services/content-service

The clips are docs/courses/folelser/leksjon_NN/lyd/*.mp3. A clip whose bytes have not changed is left alone, a
re-recorded one is uploaded under a new asset. Asset ids are a fact of one media store: prisma/local
is in .gitignore.
"""
import hashlib, json, os, pathlib, sys, urllib.request

API = os.environ.get('API_URL', 'http://localhost')
SERVICE = pathlib.Path(__file__).resolve().parents[2]
CLIPS = SERVICE.parents[1] / f'docs/courses/folelser/leksjon_{sys.argv[1]}/lyd'
OUT = SERVICE / 'prisma/local/folelser/audio-assets.local.json'
OUT.parent.mkdir(parents=True, exist_ok=True)


def call(path, body=None, token=None):
    headers = {'Content-Type': 'application/json', **({'Authorization': f'Bearer {token}'} if token else {})}
    req = urllib.request.Request(f'{API}/api/v1{path}', json.dumps(body or {}).encode(), headers, method='POST')
    raw = urllib.request.urlopen(req, timeout=30).read()
    return json.loads(raw) if raw else None


assets = json.loads(OUT.read_text()) if OUT.exists() else {}
token = call('/auth/login', {'email': os.environ.get('TEACHER_EMAIL', 'school@email.com'),
                             'password': os.environ['TEACHER_PASSWORD']})['accessToken']
for f in sorted(CLIPS.glob('*.mp3')):
    data, name = f.read_bytes(), f.stem
    sha = hashlib.sha1(data).hexdigest()
    if assets.get(name, {}).get('sha1') == sha:
        continue
    up = call('/media/uploads/request', {'mimeType': 'audio/mpeg', 'sizeBytes': len(data), 'originalFilename': f'{name}.mp3',
                                         'entityType': 'lesson_asset' if name.startswith('ord-') else 'exercise_asset'}, token)
    urllib.request.urlopen(urllib.request.Request(up['uploadUrl'], data, {'Content-Type': 'audio/mpeg'}, method='PUT'), timeout=60).read()
    call(f"/media/uploads/{up['assetId']}/finalize", token=token)
    assets[name] = {'assetId': up['assetId'], 'sha1': sha}
    OUT.write_text(json.dumps(assets, indent=2) + '\n')
    print(name, up['assetId'])
