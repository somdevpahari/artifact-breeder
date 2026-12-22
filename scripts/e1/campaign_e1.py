"""dev.24 E1 serial write-once ledger (research only). Run from the project root with the matched runtime on PATH.

Subcommands: freeze | preflight | activate | run <first> <last> | status
Evidence host: HOST (session remote filestore). Every archive is created exclusively there and read back before the
next admission. Archives are ZIP_STORED so their bytes do not depend on a zlib implementation.
"""
from pathlib import Path
import hashlib, json, os, resource, subprocess, sys, time, zipfile, shutil
R = Path('release-v035-dev24'); W = R / 'worlds'
HOST = Path(os.environ.get('AB24_HOST', '/mnt/user-data/outputs/artifact-breeder-dev24-evidence'))
STAGE = Path(os.environ.get('AB24_STAGE', '../../delivery24'))
NODE = ['node', '--import', 'tsx']
PY = [sys.executable, '-I', '-B']
DESIGNS = ('g3-05', 'g4-02')
PLACEMENT_XO = {'k0': 2.0, 'k1': 2.1, 'k2': 2.2, 'k3': 2.3, 'k4': 2.4, 'k5': 2.5, 'k6': 2.6, 'k7': 2.7, 'far': 30.0}
DRAW0 = dict(angle=-0.0018227061480745894, friction=0.9510752390928578, lift=0.0018734493693190095, vx=-0.005783154283681256)
G0_EXPECTED = {
    'g3-05': {'endpoints.f64': 'bd4b8fbf8e73ae0d62dbaa254d31c98c705fca70986dbb29225287d7daa55ae4',
              'counts.u16': 'fa0ad2aafb8c7f137cb76aa93697e4eed8bb4cee034d3ce613f4fb4ad81c9126',
              'points.bin': '7ef6f21c888af4d3388ef7d1bc63024ad5cd6a70a7934bd0e7e78af40061d198',
              'sparse.f64': 'c22195b7d2bbd5f898ee8b85bdf77f8af39292d1e3340b92ec632432f36a87e1'},
    'g4-02': {'endpoints.f64': 'bf5479acbabf78ba16b93573ec68648c2d5c8ba8ca375e2aee949f51461b734c',
              'counts.u16': '5b31d6d22c9a7f204706093da7645bf091cf060926d5b6d02d6421c487d1a80a',
              'points.bin': 'f83019cad4ad00ab487544bb91ea9b504525f82c63f99a86b9e6d66d34c7c310',
              'sparse.f64': '7012470e33b34dfcd87a865f7fc2f848eb230c00a2e57d5f839e9546b8a97cd3'}}
RAW = ('endpoints.f64', 'counts.u16', 'points.bin', 'sparse.f64')
LIMITS = {960: (60, 120), 1920: (120, 240)}
BUDGET = dict(worker_cpu=3120, analysis_cpu=600, replay_cpu=600, admin_cpu=540, total_cpu=5000, wall=10000)


def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def obj(p): return json.loads(Path(p).read_bytes())
def write(p, data):
    with Path(p).open('x') as f: json.dump(data, f, sort_keys=True, indent=2, allow_nan=False)
def manifest(root, files, path):
    with Path(path).open('x') as f:
        for p in sorted(files): f.write(f'{sha(p)}  {Path(p).relative_to(root)}\n')
def check(root, path):
    for l in Path(path).read_text().splitlines():
        h, n = l.split('  ', 1); assert sha(Path(root) / n) == h, n
def archive(root, files, path, prefix=''):
    with zipfile.ZipFile(path, 'x', zipfile.ZIP_STORED) as z:
        for p in sorted(files):
            zi = zipfile.ZipInfo(prefix + str(Path(p).relative_to(root)), date_time=(2026, 12, 2, 0, 0, 0))
            zi.external_attr = 0o644 << 16
            z.writestr(zi, Path(p).read_bytes(), compress_type=zipfile.ZIP_STORED)


def cost(stage, cpu, wall, **kw):
    with (R / 'cost.jsonl').open('a') as f: f.write(json.dumps(dict(stage=stage, cpu_s=cpu, wall_s=wall, t=time.time(), **kw), sort_keys=True) + '\n')
def spent():
    tot = dict(worker_cpu=0., analysis_cpu=0., admin_cpu=0., wall=0.)
    if (R / 'cost.jsonl').exists():
        for l in (R / 'cost.jsonl').read_text().splitlines():
            e = json.loads(l); k = e.get('account', 'admin_cpu'); tot[k] = tot.get(k, 0.) + e['cpu_s']; tot['wall'] += e['wall_s']
    return tot


def publish(local, name):
    """Exclusive creation on the evidence host, then byte-level readback through the mount."""
    t = time.process_time(); w = time.monotonic()
    HOST.mkdir(parents=True, exist_ok=True)
    data = Path(local).read_bytes(); dst = HOST / name
    with dst.open('xb') as f:
        f.write(data); f.flush(); os.fsync(f.fileno())
    with dst.open('rb') as f: back = f.read()
    ok = back == data
    rec = dict(name=name, host='claude-session-remote-filestore', path=str(dst), bytes=len(data), sha256=hashlib.sha256(data).hexdigest(),
               readback_bytes=len(back), readback_sha256=hashlib.sha256(back).hexdigest(), comparison='byte-identical' if ok else 'MISMATCH')
    cost('publish', time.process_time() - t, time.monotonic() - w, account='admin_cpu', name=name)
    assert ok, f'readback mismatch for {name}'
    return rec


def inputs():
    bases = ('scripts/e1', 'scripts/dev21', 'scripts/obstacle', 'src/core', 'release-v035-dev16/designs', 'release-v035-dev18', 'docs/development/v0.3.5/dev24')
    return sorted(p for b in bases for p in Path(b).rglob('*') if p.is_file() and '__pycache__' not in p.parts) + [Path('package-lock.json'), Path('package.json')]


def freeze():
    assert not (R / 'freeze.sha256').exists()
    t = time.process_time(); w = time.monotonic()
    STAGE.mkdir(parents=True, exist_ok=True)
    manifest(Path('.'), inputs(), R / 'freeze.sha256')
    z = STAGE / 'AB24-frozen-source.zip'
    archive(Path('.'), inputs() + [R / 'freeze.sha256'], z, 'artifact-breeder/')
    cost('freeze', time.process_time() - t, time.monotonic() - w, account='admin_cpu')
    write(R / 'freeze-readback.json', publish(z, z.name))
    print('freeze', sha(R / 'freeze.sha256'), sha(z))


def ensure_freeze():
    check(Path('.'), R / 'freeze.sha256')
    assert obj(R / 'freeze-readback.json')['sha256'] == sha(STAGE / 'AB24-frozen-source.zip')


def preflight():
    ensure_freeze(); assert not (R / 'preflight-js.json').exists()
    w = time.monotonic(); b = resource.getrusage(resource.RUSAGE_CHILDREN)
    vec = STAGE / 'preflight-vectors.json'
    pj = subprocess.run(NODE + ['scripts/e1/preflight_e1.mjs', str(R / 'preflight-js.json'), str(vec)], capture_output=True, text=True)
    pp = subprocess.run(PY + ['scripts/e1/preflight_e1.py', str(R / 'preflight-js.json'), str(vec), str(R / 'preflight-py.json'),
                              str(STAGE / 'shift-scratch'), str(HOST)], capture_output=True, text=True)
    d21 = subprocess.run(NODE + ['scripts/dev21/preflight.mjs'], capture_output=True, text=True)
    (R / 'preflight-dev21-nonstepping.json').write_text(d21.stdout)
    a = resource.getrusage(resource.RUSAGE_CHILDREN)
    cpu = (a.ru_utime + a.ru_stime) - (b.ru_utime + b.ru_stime)
    cost('preflight', cpu, time.monotonic() - w, account='admin_cpu')
    summary = dict(js=dict(rc=pj.returncode, stdout=pj.stdout[-2000:], stderr=pj.stderr[-2000:]),
                   py=dict(rc=pp.returncode, stdout=pp.stdout[-2000:], stderr=pp.stderr[-2000:]),
                   dev21_nonstepping_identical=d21.stdout.encode() == (Path('release-v035-dev21') / 'nonstepping.json').read_bytes(),
                   runtime=dict(node=subprocess.run(['node', '-p', 'process.version+" "+process.versions.v8'], capture_output=True, text=True).stdout.strip(),
                                python=sys.version, node_binary_sha256=sha(shutil.which('node'))),
                   production_lock_sha256=sha('package-lock.json'), cpu_s=cpu)
    summary['passed'] = pj.returncode == 0 and pp.returncode == 0 and summary['dev21_nonstepping_identical']
    write(R / 'preflight.json', summary)
    z = STAGE / 'AB24-preflight.zip'
    archive(Path('.'), [R / 'preflight-js.json', R / 'preflight-py.json', R / 'preflight.json', R / 'preflight-dev21-nonstepping.json'], z, 'artifact-breeder/')
    write(R / 'preflight-readback.json', publish(z, z.name))
    print('preflight passed' if summary['passed'] else 'PREFLIGHT FAILED', pj.stdout.strip(), pp.stdout.strip())


def roster():
    slots = []
    def add(design, ctrl, placement, hz):
        slots.append(dict(ordinal=len(slots), slot=f'{len(slots) + 1:02d}-e1-{design}-{ctrl}-{placement}-{"B960" if hz == 960 else "H1920"}',
                          design=design, controller=ctrl, placement=placement, xo=PLACEMENT_XO[placement], hz=hz, iterations=256, physical=DRAW0))
    add('g3-05', 'O', 'k0', 960); add('g4-02', 'O', 'k0', 960)
    for d in DESIGNS:
        for c in ('O', 'R'): add(d, c, 'far', 960)
    for k in range(8):
        for d in DESIGNS:
            for c in ('O', 'R'):
                if k == 0 and c == 'O': continue
                add(d, c, f'k{k}', 960)
    for k in (0, 4):
        for d in DESIGNS:
            for c in ('O', 'R'): add(d, c, f'k{k}', 1920)
    assert len(slots) == 44 and sum(s['hz'] == 960 for s in slots) == 36
    return slots


def activate(approval):
    ensure_freeze(); assert obj(R / 'preflight.json')['passed']
    assert obj(R / 'preflight-readback.json')['sha256'] == sha(STAGE / 'AB24-preflight.zip')
    assert not (R / 'activation.json').exists()
    write(R / 'activation.json', dict(freeze=sha(R / 'freeze.sha256'), preflight=sha(R / 'preflight.json'), approval=approval,
                                      nuisance='dev.21 common draw 0 (archived doubles); no new draw or seed', g0_expected=G0_EXPECTED, budget=BUDGET))
    write(R / 'roster.json', dict(activation=sha(R / 'activation.json'), slots=roster()))
    z = STAGE / 'AB24-activation.zip'
    archive(Path('.'), [R / 'activation.json', R / 'roster.json'], z, 'artifact-breeder/')
    write(R / 'activation-readback.json', publish(z, z.name))
    print('activated', sha(R / 'roster.json'))


def ledger(): return [obj(p) for p in sorted(R.glob('readback-[0-9][0-9].json'))]


def twin(slots, s):
    for x in slots:
        if x['design'] == s['design'] and x['placement'] == s['placement'] and x['hz'] == s['hz'] and x['controller'] == 'O': return x


def claim(i):
    ensure_freeze(); ro = obj(R / 'roster.json'); assert ro['activation'] == sha(R / 'activation.json')
    entries = ledger(); assert [x['ordinal'] for x in entries] == list(range(i)), 'ledger out of order'
    for ent in entries:
        assert sha(STAGE / ent['name']) == ent['sha256']
    if (R / 'SUSPENDED.json').exists(): raise SystemExit('suspended: ' + (R / 'SUSPENDED.json').read_text())
    s = ro['slots'][i]; d = W / s['slot']; d.mkdir(parents=True, exist_ok=False)
    write(d / 'claim.json', dict(**s, roster=sha(R / 'roster.json'), freeze=sha(R / 'freeze.sha256')))
    z = STAGE / f'AB24-claim-{i:02d}.zip'
    archive(Path('.'), [d / 'claim.json', R / 'roster.json', R / 'activation.json', R / 'freeze-readback.json', R / 'preflight-readback.json',
                        R / 'activation-readback.json', *R.glob('readback-*.json')], z, 'artifact-breeder/')
    write(d / 'claim-readback.json', publish(z, z.name))


def reserve(s):
    cpu, wall = LIMITS[s['hz']]; t = spent()
    assert t['worker_cpu'] + cpu <= BUDGET['worker_cpu'], 'worker CPU reservation would exceed ceiling'
    assert t['worker_cpu'] + t['analysis_cpu'] + t['admin_cpu'] + cpu + BUDGET['replay_cpu'] <= BUDGET['total_cpu'], 'total CPU reservation'
    assert t['wall'] + wall <= BUDGET['wall'], 'wall reservation'
    return cpu, wall


def suspend(reason, **kw):
    write(R / 'SUSPENDED.json', dict(reason=reason, t=time.time(), **kw)); raise SystemExit('SUSPENDED: ' + reason)


def advance(i):
    ensure_freeze(); ro = obj(R / 'roster.json'); s = ro['slots'][i]; d = W / s['slot']
    assert obj(d / 'claim.json') == dict(**s, freeze=sha(R / 'freeze.sha256'), roster=sha(R / 'roster.json'))
    assert obj(d / 'claim-readback.json')['sha256'] == sha(STAGE / f'AB24-claim-{i:02d}.zip')
    cpu_lim, wall_lim = reserve(s)
    write(d / 'dispatch.json', dict(claim=sha(d / 'claim.json'), start=time.time(), reserved_cpu_s=cpu_lim, reserved_wall_s=wall_lim))
    def limits(): resource.setrlimit(resource.RLIMIT_CPU, (cpu_lim, cpu_lim))
    before = resource.getrusage(resource.RUSAGE_CHILDREN); t = time.monotonic()
    try:
        run = subprocess.run(NODE + ['scripts/e1/worker_e1.mjs', str(d)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=wall_lim, preexec_fn=limits)
        rc = run.returncode; msg = run.stdout.decode(errors='replace')
    except subprocess.TimeoutExpired:
        rc = 124; msg = 'wall timeout'
    after = resource.getrusage(resource.RUSAGE_CHILDREN)
    wcpu = (after.ru_utime + after.ru_stime) - (before.ru_utime + before.ru_stime); wwall = time.monotonic() - t
    cost('worker', wcpu, wwall, account='worker_cpu', slot=s['slot'], rc=rc)
    rawfiles = [p for p in d.iterdir() if p.is_file()]
    write(d / 'receipt.json', dict(claim=sha(d / 'claim.json'), returncode=rc, log=msg[-4000:], raw_bytes=sum(p.stat().st_size for p in rawfiles),
                                   cpu_s=wcpu, wall_s=wwall, files={p.name: {'sha256': sha(p), 'bytes': p.stat().st_size} for p in rawfiles}))
    t = time.process_time(); wt = time.monotonic()
    sys.path.insert(0, 'scripts/e1'); import analyze_e1 as A
    delta = s['xo'] - 2.0
    X = None
    try:
        if rc: raise ValueError(msg[-2000:])
        X, M, T = A.evaluate(d, delta)
        status = 'complete'
    except Exception as e:
        M = {'outcome': 'UNRESOLVED', 'error': repr(e)[-3000:], 'rank': None, 'eligibility': ['missing_evidence']}
        T = {'outcome': 'MISSING', 'eligible': False, 'error': repr(e)[-3000:]}; status = 'investigate'
    D = {}; RS = {}
    if X is not None:   # descriptive products; a failure here never changes AB21-M or E1-T
        from reflex_meta import design_info
        info = design_info(s['design'])
        try: D = A.diagnostics(d, delta, X, info['frequency'], info['distal_parts'])
        except Exception as e: D = {'error': repr(e)[-3000:]}
        try: RS = A.reflex_summary(d, X)
        except Exception as e: RS = {'error': repr(e)[-3000:]}
    write(d / 'result.json', M); write(d / 'e1t.json', T); write(d / 'diagnostics.json', D); write(d / 'reflex-summary.json', RS)
    acpu = time.process_time() - t; awall = time.monotonic() - wt
    cost('analysis', acpu, awall, account='analysis_cpu', slot=s['slot'])
    write(d / 'settled.json', dict(status=status, receipt=sha(d / 'receipt.json'), result=sha(d / 'result.json'), e1t=sha(d / 'e1t.json'),
                                   analysis_cpu_s=acpu, analysis_wall_s=awall))
    manifest(d, list(d.iterdir()), d / 'SHA256SUMS'); check(d, d / 'SHA256SUMS')
    z = STAGE / f'AB24-world-{i:02d}-{s["slot"]}.zip'
    archive(d, list(d.iterdir()), z, s['slot'] + '/')
    rb = publish(z, z.name); rb['ordinal'] = i
    write(R / f'readback-{i:02d}.json', rb)
    print(s['slot'], status, 'rc', rc, '| AB21-M', M.get('outcome'), M.get('eligibility'), '| E1-T', T.get('outcome'), T.get('failed_requirements'),
          '| reflex', RS.get('mode'), 'applied' if RS.get('any_applied') else 'none', f'| cpu {wcpu:.2f}s')
    gates(i, s, d, rc, RS)


def gates(i, s, d, rc, RS):
    slots = obj(R / 'roster.json')['slots']
    if i in (0, 1):
        got = {f: sha(d / f) if (d / f).exists() else None for f in RAW}
        exp = G0_EXPECTED[s['design']]
        ok = all(got[f] == exp[f] for f in RAW)
        write(d / 'g0.json', dict(expected=exp, observed=got, identical=ok))
        if not ok: suspend('G0 replication mismatch', slot=s['slot'], observed=got)
    if s['controller'] == 'R':
        tw = twin(slots, s); td = W / tw['slot']
        info = obj(d / 'reflex.json') if (d / 'reflex.json').exists() else {}
        applied = bool(RS.get('any_applied')) or (info.get('commands_modified', 0) > 0)
        if rc == 0 and RS and 'error' not in RS and not applied:
            same = {f: sha(d / f) == sha(td / f) for f in RAW}
            write(d / 'inertness.json', dict(twin=tw['slot'], identical=same, applied=False))
            if not all(same.values()): suspend('inertness failure: R world without applied offset differs from O twin', slot=s['slot'], twin=tw['slot'])
        else:
            write(d / 'inertness.json', dict(twin=tw['slot'], applied=applied, compared=False, reason='offset applied' if applied else 'incomplete'))


def run(first, last):
    for i in range(first, last + 1):
        claim(i); advance(i)


def status():
    t = spent(); print(json.dumps(dict(spent=t, worlds=len(ledger()), suspended=(R / 'SUSPENDED.json').exists()), indent=1))


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'run': run(int(sys.argv[2]), int(sys.argv[3]))
    elif cmd == 'activate': activate(' '.join(sys.argv[2:]))
    else: {'freeze': freeze, 'preflight': preflight, 'status': status}[cmd]()
