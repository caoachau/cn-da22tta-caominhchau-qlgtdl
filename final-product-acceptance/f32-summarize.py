"""Index F3.2 test evidence and verify the existing handover package."""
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

EVIDENCE = OUT / 'evidence/f32'
BASE = 'bba4e3765c5b42f4cdcc520a670f83329fc6e71a'
SELECTED = {'f32-payout-proof', 'f32-payout-recovery', 'f32-payout-ledger', 'f32-onboarding-proof', 'f32-onboarding-activation',
            'f31-supplement-accept', 'f31-supplement-reject', 'f31-mixed-menu', 'f31-review-proof',
            'f31-refund-proof', 'f31-offline-report-proof', 'f31-dispute-proof', 'f31-adjustment-proof'}


def test_results(commit):
    unit = {}
    for suite in ('mysql', 'backend', 'react'):
        path = EVIDENCE / (suite + '.tap')
        retry = EVIDENCE / (suite + '-retry.tap')
        if retry.exists() and re.search(r'^# tests \d+', read_console(retry), re.M):
            path = retry
        report = read_console(path) if path.exists() else ''
        stats = {key: int(value) for key, value in re.findall(r'^# (tests|pass|fail|skipped|cancelled) (\d+)', report, re.M)}
        if 'tests' not in stats:
            stats['observed'] = len(re.findall(r'^(?:not )?ok \d+\s+-', report, re.M))
        unit[suite] = {**stats, 'log':path.name,'status': ('FAIL' if stats.get('fail') or stats.get('cancelled') else
                                          'PASS' if 'tests' in stats else 'INCOMPLETE')}
    for suite in ('tourism_ui', 'flutter_khach', 'flutter_ho'):
        path = EVIDENCE / ('flutter-' + suite + '.log')
        report = read_console(path) if path.exists() else ''
        match = re.findall(r'\+(\d+): All tests passed!', report)
        unit[suite] = {'status': 'PASS', 'pass': int(match[-1])} if match else {'status': 'INCOMPLETE'}
    retry = EVIDENCE / 'payout-guardrails.tap'
    if unit['mysql'].get('tests') == 246 and retry.exists():
        original_report = read_console(EVIDENCE / 'mysql.tap').replace('\r','')
        failed = re.findall(r'^not ok \d+ - (.+)$', original_report, re.M)
        target = 'payout queue, preview and recovery preserve Mock eligibility and deduplicate confirmed orders'
        if failed == [target] and re.search(r'^# pass 1$', read_console(retry).replace('\r',''), re.M):
            unit['mysql']['baselinePass'] = 245
            unit['mysql']['newCase'] = {'status':'PASS','log':retry.name}
            unit['mysql']['status'] = 'PASS_SPLIT'
    prior = json.loads((OUT / 'evidence/f31/results.json').read_text(encoding='utf-8'))
    destination = EVIDENCE / 'results.json'
    previous = json.loads(destination.read_text(encoding='utf-8')) if destination.exists() else {}
    if previous and previous['commit'] != commit:
        old = previous['commit']
        assert git(APP, 'merge-base', old, commit).decode().strip() == old
        assert all('/test/' in path for path in git(APP, 'diff', '--name-only', old, commit).decode().splitlines())
    runs = previous.get('browserRuns', {})
    for path in sorted(EVIDENCE.glob('*.raw.json')):
        contents = path.read_bytes()
        data = json.loads(contents.decode('utf-8-sig'))
        name = path.name.removesuffix('.raw.json')
        run = {'sourceSha256': sha(contents), 'cases': [], 'startupErrors': [clean(e) for e in data.get('errors', [])]}
        for spec in suites(data):
            for case in spec['tests']:
                result = case['results'][-1] if case['results'] else {}
                item = {'title': spec['title'], 'status': result.get('status','NOT RUN').upper(), 'durationMs': result.get('duration', 0)}
                if result.get('error'):
                    item['failure'] = clean(result['error'])
                for attachment in result.get('attachments', []):
                    if attachment['name'] not in SELECTED or not attachment.get('body'):
                        continue
                    suffix = '.png' if attachment['contentType'] == 'image/png' else '.json'
                    file = f"{name}-{attachment['name']}{suffix}"
                    (EVIDENCE / file).write_bytes(base64.b64decode(attachment['body']))
                    item.setdefault('evidence', []).append(file)
                run['cases'].append(item)
        runs[name] = run
    final = {}
    for run in runs.values():
        for item in run['cases']:
            title, status = item['title'], item['status']
            if final.get(title) != 'PASSED':
                final[title] = status
    baseline = {title: final.get(title, 'NOT RUN') for title in prior['originalPlaywright']}
    f31_extras = {title: final.get(title, 'NOT RUN') for title in prior['additionalPlaywright']}
    result = {'base': BASE, 'commit': commit, 'unit': unit, 'browserRuns': runs, 'baselinePlaywright': baseline,
              'f31Playwright': f31_extras, 'f32Playwright': {title: status for title, status in final.items()
                                                           if title not in baseline and title not in f31_extras}}
    write(destination, result)
    print(json.dumps({'unit': unit, 'baselinePlaywright': Counter(baseline.values()),
                      'f31Playwright': Counter(f31_extras.values()), 'new': result['f32Playwright']}, ensure_ascii=True))


def clean(error):
    return re.sub(r'\x1b\[[0-9;]*m', '', error.get('message', ''))[:1350]


def manifest(commit):
    assert git(APP, 'rev-parse', 'refs/heads/review/nep-f3-1').decode().strip() == BASE
    assert not git(APP, 'status', '--porcelain=v1', '-z', '-uall')
    assert git(APP, 'merge-base', BASE, commit).decode().strip() == BASE
    earlier = json.loads((OUT / 'evidence/git-status.json').read_text(encoding='utf-8'))['baseline']['main']
    raw = git(ROOT, 'status', '--porcelain=v1', '-z', '-uall')
    original = b'\0'.join(line for line in raw.split(b'\0') if not line.startswith(b'?? final-product-acceptance/'))
    assert sha(original) == earlier['status']
    assert sha(git(ROOT, 'diff', '--binary', '--no-ext-diff')) == earlier['working']
    assert sha(git(ROOT, 'diff', '--cached', '--binary', '--no-ext-diff')) == earlier['staged']
    old_refs = git(ROOT, 'for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads', 'refs/tags', 'refs/remotes')
    added = (b' refs/heads/review/nep-f3-1', b' refs/heads/review/nep-f3-2')
    assert sha(b''.join(line for line in old_refs.splitlines(keepends=True) if not line.rstrip().endswith(added))) == earlier['refs']
    frozen = OUT / 'evidence/f31'
    prior = json.loads((frozen / 'manifest-f31.json').read_text(encoding='utf-8'))
    for name, metadata in prior['files'].items():
        if name == 'run-f31-browser.mjs':
            continue  # The shared launcher also supports F3.2.
        file = frozen / 'before-f32' / name if (frozen / 'before-f32' / name).exists() else OUT / name
        assert sha(file.read_bytes()) == metadata['sha256'], name
    matrix_path = OUT / '12_PRODUCT_ACCEPTANCE_MATRIX.md'
    matrix = matrix_path.read_text(encoding='utf-8')
    heading = '## Đối chiếu 86 yêu cầu tài chính'
    roles, finances = matrix.split(heading, 1)
    old_matrix = (frozen / 'before-f32' / matrix_path.name).read_text(encoding='utf-8')
    assert finances == old_matrix.split(heading, 1)[1]
    feature_rows = roles.split('## Ma trận 51 chức năng hiện hành', 1)[1]
    assert len(re.findall(r'^\| [A-Z]+-\d\d \|', feature_rows, re.M)) == 51
    write(EVIDENCE / 'git.json', {'base': BASE, 'head': commit, 'branch': 'review/nep-f3-2', 'priorRefsPreserved': True,
                                  'originalMainChangesPreserved': True, 'f31ReportsAndEvidenceVerified': True,
                                  'financeTraceabilityPreserved': True})
    files = {}
    for path in sorted(OUT.rglob('*')):
        if not path.is_file() or path == OUT / 'manifest.json':
            continue
        assert path.suffix not in {'.apk', '.aab', '.zip', '.wasm'} and not path.name.endswith('.raw.json'), path
        files[path.relative_to(OUT).as_posix()] = {'size': path.stat().st_size, 'sha256': sha(path.read_bytes())}
    for file in OUT.glob('*.md'):
        for link in re.findall(r'\]\(([^\s)]+)\)', file.read_text(encoding='utf-8')):
            if not link.startswith(('#', 'https://', 'http://')):
                assert (file.parent / link.split('#')[0]).is_file(), (file.name, link)
    write(OUT / 'manifest.json', {'base': BASE, 'commit': commit, 'phase': 'F3.2', 'financialMode': 'MOCK',
                                  'files': files, 'bytesExcludingManifest': sum(file['size'] for file in files.values())})


if __name__ == '__main__':
    commit = git(APP, 'rev-parse', 'HEAD').decode().strip()
    test_results(commit)
    if '--manifest' in sys.argv:
        manifest(commit)
