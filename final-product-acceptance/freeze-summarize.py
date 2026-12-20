"""Verify the source-freeze candidate and compact its current test evidence."""
import base64
from collections import Counter
import json
from pathlib import Path
import re
import runpy
import sys

from consolidate import read_console, suites

helpers = runpy.run_path(str(Path(__file__).with_name('f31-summarize.py')))
APP, OUT, ROOT, git, sha, write = (helpers[name] for name in ('APP', 'OUT', 'ROOT', 'git', 'sha', 'write'))
EVIDENCE = OUT / 'evidence/freeze'
PREVIOUS = OUT / 'evidence/f32/before-freeze'
BASE = '9a25d9bd1e04aabfb218ebfd2f6a08eae78428e8'
TARGET = 'frontend/mobile-app/tourism_ui/lib/src/live/host_cooperation.dart'
EXPECTED = {'mysql': 246, 'backend': 137, 'react': 12, 'tourism_ui': 107, 'flutter_khach': 1, 'flutter_ho': 1}
ATTACHMENTS = {'freeze-cooperation-navigation', 'f32-onboarding-proof', 'f32-payout-proof', 'f32-payout-recovery'}


def compact_error(error):
    return re.sub(r'\x1b\[[0-9;]*m', '', error.get('message', ''))[:1450]


def measures():
    units = {}
    for name in ('mysql', 'backend', 'react'):
        candidates = sorted(EVIDENCE.glob(f'{name}*.tap'), key=lambda path: path.stat().st_mtime)
        status = {'status': 'NOT RUN', 'pass': 0}
        for path in candidates:
            report = read_console(path).replace('\r', '')
            stats = {field: int(value) for field, value in re.findall(r'^# (tests|pass|fail|skipped|cancelled) (\d+)', report, re.M)}
            if stats.get('tests') == EXPECTED[name] and stats.get('pass') == EXPECTED[name] and not any(
                stats.get(field) for field in ('fail', 'cancelled', 'skipped')
            ):
                status = {'status': 'PASS', 'log': path.name, **stats}
            elif status['status'] != 'PASS':
                status = {'status': 'FAIL' if 'tests' in stats else 'RUNNING', 'log': path.name, **stats,
                          'observed': len(re.findall(r'^(?:not )?ok \d+\s+-', report, re.M))}
        units[name] = status
    for name in ('tourism_ui', 'flutter_khach', 'flutter_ho'):
        path = EVIDENCE / f'flutter-{name}.log'
        counts = re.findall(r'\+(\d+): All tests passed!', read_console(path)) if path.exists() else []
        passed = int(counts[-1]) if counts else 0
        units[name] = {'status': 'PASS' if passed == EXPECTED[name] else 'UNVERIFIED', 'pass': passed, 'log': path.name}
    return units


def browser_results(previous_runs):
    prior = json.loads((OUT / 'evidence/f32/results.json').read_text(encoding='utf-8'))
    by_run = previous_runs.copy()
    for path in sorted(EVIDENCE.glob('*.raw.json')):
        content = path.read_bytes()
        if not content.strip():
            continue
        raw = json.loads(content.decode('utf-8-sig'))
        label = path.name.removesuffix('.raw.json')
        run = {'sourceSha256': sha(content), 'cases': [], 'runnerErrors': [compact_error(err) for err in raw.get('errors', [])]}
        for spec in suites(raw):
            for case in spec.get('tests', []):
                result = case['results'][-1] if case['results'] else {}
                row = {'title': spec['title'], 'status': result.get('status', 'NOT RUN').upper(),
                       'durationMs': result.get('duration', 0)}
                if result.get('error'):
                    row['failure'] = compact_error(result['error'])
                for attachment in result.get('attachments', []):
                    if attachment['name'] not in ATTACHMENTS or not attachment.get('body'):
                        continue
                    file = f"{label}-{attachment['name']}.json"
                    (EVIDENCE / file).write_bytes(base64.b64decode(attachment['body']))
                    row.setdefault('evidence', []).append(file)
                run['cases'].append(row)
        by_run[label] = run
    final = {}
    for run in by_run.values():
        for case in run['cases']:
            if final.get(case['title']) != 'PASSED':
                final[case['title']] = case['status']
    groups = {key: {title: final.get(title, 'NOT RUN') for title in prior[key]}
              for key in ('baselinePlaywright', 'f31Playwright', 'f32Playwright')}
    return by_run, groups


def commit_snapshot():
    head = git(APP, 'rev-parse', 'HEAD').decode().strip()
    return {'base': BASE, 'commit': head, 'candidatePatchSha256': sha(git(APP, 'diff', '--binary', BASE, '--', TARGET))}


def manifest(state):
    assert state['commit'] != BASE and state['status'] == 'SOURCE FREEZE - READY FOR F4', state['status']
    assert not git(APP, 'status', '--porcelain=v1', '-z', '-uall')
    assert git(APP, 'rev-parse', 'HEAD^').decode().strip() == BASE
    assert git(APP, 'rev-parse', 'refs/heads/review/nep-f3-2').decode().strip() == BASE
    assert git(APP, 'diff', '--name-only', BASE, 'HEAD').decode().splitlines() == [TARGET]
    baseline = json.loads((OUT / 'evidence/git-status.json').read_text(encoding='utf-8'))['baseline']['main']
    status = git(ROOT, 'status', '--porcelain=v1', '-z', '-uall')
    original_status = b'\0'.join(line for line in status.split(b'\0') if not line.startswith(b'?? final-product-acceptance/'))
    assert sha(original_status) == baseline['status']
    assert sha(git(ROOT, 'diff', '--binary', '--no-ext-diff')) == baseline['working']
    assert sha(git(ROOT, 'diff', '--cached', '--no-ext-diff', '--binary')) == baseline['staged']
    refs = git(ROOT, 'for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads', 'refs/tags', 'refs/remotes')
    additions = tuple(b' refs/heads/' + name for name in (b'review/nep-f3-1', b'review/nep-f3-2', b'review/nep-source-freeze'))
    assert sha(b''.join(line for line in refs.splitlines(keepends=True) if not line.rstrip().endswith(additions))) == baseline['refs']
    old_manifest = json.loads((PREVIOUS / 'manifest.json').read_text(encoding='utf-8'))
    for name, claim in old_manifest['files'].items():
        file = PREVIOUS / name if (PREVIOUS / name).exists() else OUT / name
        assert sha(file.read_bytes()) == claim['sha256'], name
    matrix_name = '12_PRODUCT_ACCEPTANCE_MATRIX.md'
    heading = '## Đối chiếu 86 yêu cầu tài chính'
    product, finance = (OUT / matrix_name).read_text(encoding='utf-8').split(heading, 1)
    assert finance == (PREVIOUS / matrix_name).read_text(encoding='utf-8').split(heading, 1)[1]
    assert len(re.findall(r'^\| [A-Z]+-\d\d \|', product.split('## Ma trận 51 chức năng hiện hành', 1)[1], re.M)) == 51
    write(EVIDENCE / 'git.json', {**commit_snapshot(), 'branch':'review/nep-source-freeze', 'sourceChanged':[TARGET],
                                 'priorRefsPreserved':True, 'historyAndReportsVerified':True, 'financeTraceabilityPreserved':True})
    files = {}
    for path in sorted(OUT.rglob('*')):
        if not path.is_file() or path == OUT / 'manifest.json':
            continue
        assert path.suffix not in {'.apk', '.aab', '.zip', '.wasm'} and not path.name.endswith('.raw.json'), path
        files[path.relative_to(OUT).as_posix()] = {'size': path.stat().st_size, 'sha256': sha(path.read_bytes())}
    for path in OUT.glob('*.md'):
        for url in re.findall(r'\]\(([^\s)]+)\)', path.read_text(encoding='utf-8')):
            if not url.startswith(('#', 'http://', 'https://')):
                assert (path.parent / url.split('#')[0]).is_file(), (path.name, url)
    write(OUT / 'manifest.json', {**commit_snapshot(), 'phase':'SOURCE FREEZE', 'status':state['status'],
                                  'financialMode':'MOCK','files':files,'bytesExcludingManifest':sum(row['size'] for row in files.values())})


if __name__ == '__main__':
    file = EVIDENCE / 'results.json'
    previous = json.loads(file.read_text(encoding='utf-8')) if file.exists() else {}
    candidate = commit_snapshot()
    assert not previous or previous['candidatePatchSha256'] == candidate['candidatePatchSha256']
    runs, groups = browser_results(previous.get('browserRuns', {}))
    units = measures()
    ready = (all(unit['status'] == 'PASS' for unit in units.values()) and
             all(len(group) == total and set(group.values()) == {'PASSED'}
                 for group, total in zip(groups.values(), (16, 9, 4))))
    result = {**candidate, 'status': 'SOURCE FREEZE - READY FOR F4' if ready else 'PENDING ACCEPTANCE',
              'unit': units, 'browserRuns': runs, **groups}
    write(file, result)
    print(json.dumps({'unit': units, 'browser': {group: Counter(items.values()) for group, items in groups.items()},
                      'status': result['status']}, ensure_ascii=False))
    if '--manifest' in sys.argv:
        manifest(result)
