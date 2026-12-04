# scan-mplan-untested.py - Cari akun M-Plan di akun pool yang BELUM pernah diuji.
#
# Alur per akun: device-code login (email+password) -> token penuh -> uji M-Plan -> simpan bila cocok.
# Password/token TIDAK pernah dicetak. Hanya label akun + status.
import hashlib
import json
import os
import pathlib
import sys
import time
import urllib.parse
import urllib.request
import urllib.error
from concurrent.futures import ThreadPoolExecutor

HOME = pathlib.Path.home()
SKILL = HOME / '.minimax' / 'skills' / 'ashan-minimax-api' / 'scripts'
sys.path.insert(0, str(SKILL))
import mmx_reauth_direct as R  # noqa: E402
from curl_cffi import requests as creq  # noqa: E402

STATE = pathlib.Path(os.environ.get('MM_ROTATE_DIR', str(HOME / '.minimax-code-rotate')))
ENVF = pathlib.Path(os.environ.get('MMX_ACCOUNT_FILE', str(HOME / 'Desktop' / '.env')))
SALT = 'I*7Cf%WZ#S&%1RlZJ&C2'
LLM_PATH = '/mavis/api/v1/llm/v1/messages'


def sign_headers(pq, body_text):
    ts = str(int(time.time()))
    ms = str(int(time.time() * 1000))
    enc = urllib.parse.quote(pq, safe="!~*'()")
    sig = hashlib.md5((ts + SALT + (body_text or '')).encode()).hexdigest()
    yy = hashlib.md5((enc + '_' + (body_text or '') + '_' + hashlib.md5(ms.encode()).hexdigest() + 'ooui').encode()).hexdigest()
    return {'x-timestamp': ts, 'x-signature': sig, 'yy': yy, 'unix': ms}


REMAINS_URL = 'https://platform.minimax.io/v1/api/openplatform/coding_plan/remains?business=Agent&device_platform=desktop'


def try_remains(token):
    headers = {'Authorization': 'Bearer ' + token, 'accept': 'application/json', 'user-agent': 'MiniMax Code/3.1.17'}
    headers.update(sign_headers('/v1/api/openplatform/coding_plan/remains?business=Agent&device_platform=desktop', ''))
    req = urllib.request.Request(REMAINS_URL, method='GET', headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            raw = r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8', 'replace')
    except Exception as e:
        return {'code': '', 'remains': None, 'text': 'ERR ' + str(e)[:80]}
    try:
        j = json.loads(raw)
        br = j.get('base_resp') or {}
        rem = (j.get('data') or {}).get('model_remains')
        return {'code': str(br.get('status_code')) + ' ' + str(br.get('status_msg') or ''), 'remains': rem, 'text': raw[:160]}
    except Exception:
        return {'code': '', 'remains': None, 'text': raw[:120]}


def quota_pct(rem):
    if not isinstance(rem, list) or not rem:
        return None
    out = []
    for it in rem:
        if isinstance(it, dict):
            out.append({'model_name': it.get('model_name'),
                        'weekly_pct': it.get('current_weekly_remaining_percent'),
                        'weekly_status': it.get('current_weekly_status'),
                        'interval_pct': it.get('current_interval_remaining_percent'),
                        'interval_status': it.get('current_interval_status')})
    return out


def try_m4(token):
    body = json.dumps({'model': 'MiniMax-M4', 'max_tokens': 64,
                       'messages': [{'role': 'user', 'content': 'Balas satu kata: halo.'}]})
    headers = {'Authorization': 'Bearer ' + token, 'content-type': 'application/json',
               'accept': 'application/json', 'anthropic-version': '2023-06-01',
               'user-agent': 'MiniMaxAgent'}
    headers.update(sign_headers(LLM_PATH, body))
    req = urllib.request.Request('https://agent.minimax.io' + LLM_PATH, data=body.encode(), method='POST', headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            raw = r.read().decode('utf-8', 'replace')
            code = r.status
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8', 'replace')
        code = e.code
    except Exception as e:
        return {'code': 0, 'text': 'ERR ' + str(e)[:100], 'model': '', 'ok': False}
    model = ''
    try:
        model = (json.loads(raw) or {}).get('model') or ''
    except Exception:
        pass
    return {'code': code, 'text': raw[:160], 'model': model,
            'ok': code == 200 and model == 'MiniMax-M4'}


def login_get_token(email, password):
    session = creq.Session(impersonate=R.IMPERSONATE)
    session.get(R.BASE + '/unified-login?' + urllib.parse.urlencode({'login_redirect': R.REDIRECT_BASE}), timeout=30)
    dc = R.request_device_code(session)
    if not dc.get('device_code'):
        raise RuntimeError('device/code gagal')
    device = R.register_device(session)
    lg = R.login(session, email, password, device)
    if lg.get('code') not in (0, '0', None):
        raise RuntimeError('login code=%s %s' % (lg.get('code'), lg.get('msg')))
    ap = R.approve(session, dc.get('user_code'))
    if not ap.get('ok'):
        raise RuntimeError('approve: %s' % ap.get('msg'))
    tk = R.exchange_token(session, dc['device_code'], dc['_verifier'])
    if not tk.get('access_token'):
        raise RuntimeError('token exchange gagal')
    return tk


def check_one(email, password):
    rec = {'email': email, 'ok': False, 'm4': False}
    t0 = time.time()
    try:
        tk = login_get_token(email, password)
        rec['ok'] = True
        rec['has_refresh'] = bool(tk.get('refresh_token'))
        rec['expires_in'] = tk.get('expires_in')
        m4 = try_m4(tk['access_token'])
        rec['m4_code'] = m4['code']
        rec['m4_model'] = m4['model']
        rec['m4_text'] = m4['text'][:120]
        if m4['ok']:
            rec['m4'] = True
            rec['access_token'] = tk['access_token']
            rec['refresh_token'] = tk.get('refresh_token') or ''
        else:
            rem = try_remains(tk['access_token'])
            rec['remains_code'] = rem['code']
            rec['quota'] = quota_pct(rem['remains'])
            if rem['remains']:
                rec['m4'] = True
                rec['m4_active_but_exhausted'] = True
                rec['access_token'] = tk['access_token']
                rec['refresh_token'] = tk.get('refresh_token') or ''
    except Exception as e:
        rec['error'] = ('%s: %s' % (type(e).__name__, e))[:180]
    rec['seconds'] = round(time.time() - t0, 2)
    return rec


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('--batch', type=int, default=30)
    ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--offset', type=int, default=0)
    ap.add_argument('--out', default='mplan-scan-results.json')
    ap.add_argument('--resume', action='store_true', help='lewati akun yang sudah tercatat di .jsonl')
    ap.add_argument('--write-state', action='store_true', help='tulis m4-accounts.json (state relay) + pool-tokens.json')
    ap.add_argument('--deploy', action='store_true', help='sinkronkan state ke bundle Northflank (service-body.json)')
    ap.add_argument('--save-tokens', action='store_true', help='simpan token login ke pool-tokens.json')
    args = ap.parse_args()
    pool = json.loads((STATE / 'pool-tokens.json').read_text(encoding='utf-8'))
    known = set(pool.keys())
    accts = []
    for line in ENVF.read_text(encoding='utf-8', errors='replace').splitlines():
        if '|' in line and '@' in line:
            e, p = line.split('|', 1)
            e = e.strip()
            if e and e not in known:
                accts.append((e, p.strip()))
    print('akun .env total=%d | sudah punya token=%d | BELUM pernah diuji=%d' % (len(known) + len(accts), len(known), len(accts)))
    done = set()
    if args.resume and os.path.exists(args.out + '.jsonl'):
        for line in open(args.out + '.jsonl', encoding='utf-8'):
            try:
                done.add(json.loads(line)['email'])
            except Exception:
                pass
    accts = [a for a in accts if a[0] not in done]
    batch = accts[args.offset:args.offset + args.batch]
    if not batch:
        print('tidak ada akun tersisa pada offset ini')
        return 2
    print('memproses %d akun (workers=%d)...' % (len(batch), args.workers))
    print('')
    results = []
    jsonl = open(args.out + '.jsonl', 'a', encoding='utf-8')
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
        for rec in ex.map(lambda a: check_one(a[0], a[1]), batch):
            results.append(rec)
            jsonl.write(json.dumps(rec, ensure_ascii=False) + '\n')
            jsonl.flush()
            tag = 'M4EXH' if rec.get('m4_active_but_exhausted') else ('M4!!!' if rec.get('m4') else ('ok  ' if rec.get('ok') else 'ERR '))
            note = rec.get('m4_text') or rec.get('error') or ''
            if rec.get('m4_active_but_exhausted'):
                note = 'M-PLAN AKTIF quota=' + json.dumps(rec.get('quota'))
            print('%s %s %ss  %s' % (tag, rec['email'], rec.get('seconds'), note[:150]))
    winners = [r for r in results if r.get('m4')]
    active = [r for r in results if r.get('m4_active_but_exhausted')]
    ok = sum(1 for r in results if r.get('ok'))
    if args.save_tokens:
        # simpan token login ke pool-tokens.json (format: {email: {accessToken, refreshToken, expiresAtMs}})
        import time as _t
        pt_path = STATE / 'pool-tokens.json'
        pool_map = {}
        try:
            pool_map = json.loads(pt_path.read_text(encoding='utf-8'))
        except Exception:
            pool_map = {}
        added = 0
        for r in results:
            if r.get('ok') and r.get('access_token'):
                pool_map[r['email']] = {
                    'accessToken': r['access_token'],
                    'refreshToken': r.get('refresh_token', ''),
                    'expiresAtMs': int(_t.time() * 1000) + int(r.get('expires_in') or 43200) * 1000,
                    'source': 'mplan-scan',
                }
                added += 1
        pt_path.write_text(json.dumps(pool_map, indent=2, ensure_ascii=False), encoding='utf-8')
        print('token disimpan ke pool-tokens.json: +%d (total %d)' % (added, len(pool_map)))
    print('')
    print('login OK: %d/%d | akun M-4 jalan: %d | M-Plan aktif kuota habis: %d' % (ok, len(results), len(winners) - len(active), len(active)))
    # --- tulis state relay + sinkron Northflank ---
    if args.write_state or args.deploy:
        import gzip
        import base64
        winners2 = [r for r in results if r.get('m4')]
        accounts = [r['email'] for r in winners2]
        pinned = None
        if winners2:
            top = winners2[0]
            pinned = {'email': top['email'], 'quota': top.get('quota'), 'checkedAt': int(time.time() * 1000)}
        state = {'accounts': accounts, 'pinned': pinned, 'updatedAt': int(time.time() * 1000)}
        (STATE / 'm4-accounts.json').write_text(json.dumps(state, indent=2, ensure_ascii=False), encoding='utf-8')
        print('state ditulis: m4-accounts.json (akun M-Plan=%d, pinned=%s)' % (len(accounts), pinned['email'] if pinned else '-'))
        if args.deploy:
            deploy = pathlib.Path(os.environ.get('MM_RELAY_DEPLOY', r'E:\Minimax Code\Minimax-Cloud\bot-workspaces\deploy\nf-relay'))
            bodyf = deploy / 'secrets' / 'service-body.json'
            body = json.loads(bodyf.read_text(encoding='utf-8'))
            body.setdefault('runtimeEnvironment', {})
            body.setdefault('runtimeFiles', {})
            pool_path = STATE / 'pool-tokens.json'
            gz_pool = base64.b64encode(gzip.compress(pool_path.read_bytes())).decode()
            body['runtimeFiles']['/etc/mm/pool-tokens.json.gz'] = {'data': gz_pool}
            gz_state = base64.b64encode(gzip.compress(json.dumps(state, ensure_ascii=False).encode())).decode()
            body['runtimeFiles']['/etc/mm/m4-accounts.json.gz'] = {'data': gz_state}
            if pinned:
                body['runtimeEnvironment']['POOL_RELAY_M4_ACCOUNT'] = pinned['email']
            bodyf.write_text(json.dumps(body, indent=2), encoding='utf-8')
            print('bundle Northflank disinkron: pool-tokens.json.gz + m4-accounts.json.gz + env pin=%s' % (pinned['email'] if pinned else '-'))
    outp = pathlib.Path(args.out)
    outp.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding='utf-8')
    print('hasil: ' + str(outp))
    return 0


if __name__ == '__main__':
    sys.exit(main())