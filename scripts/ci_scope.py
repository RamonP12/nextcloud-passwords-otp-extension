"""Select a reduced CI scope only for a known, single-area development diff."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import xml.etree.ElementTree as ET


DOCUMENTS = {
    'README.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md',
    '.github/SECURITY.md', '.github/pull_request_template.md',
}


def area(path):
    if path in DOCUMENTS or (path.startswith('docs/') and path.endswith('.md')):
        return 'docs'
    if path.startswith(('lib/', 'tests/php/')) and path.endswith('.php'):
        return 'php'
    if path.startswith(('src/', 'tests/js/', 'tests/client/', 'tests/browser/')):
        return 'frontend'
    # Includes runtime notices, templates, app metadata, workflows and build inputs.
    return 'full'


def select_scope(event, ref, base, root=Path('.')):
    if not ((event == 'push' and ref == 'refs/heads/main') or
            (event == 'pull_request' and re.fullmatch(r'refs/pull/[0-9]+/merge', ref))):
        return 'full'
    if not re.fullmatch('[0-9a-f]{40}', base) or base == '0' * 40:
        return 'full'
    try:
        version = json.loads((root / 'package.json').read_bytes())['version']
        if not re.fullmatch(r'\d+\.\d+\.\d+-dev', version):
            return 'full'
        if ET.parse(root / 'appinfo/info.xml').findtext('version') != version:
            return 'full'
        # Compare with the exact checkout that will be tested. Count both sides
        # of moves and never split filenames at whitespace or newlines.
        subprocess.run(['git', 'merge-base', '--is-ancestor', base, 'HEAD'],
                       cwd=root, check=True, stderr=subprocess.PIPE)
        diff = subprocess.check_output(
            ['git', 'diff', '--no-renames', '--name-only', '-z', base, 'HEAD', '--'],
            cwd=root)
        areas = {area(path.decode('utf-8')) for path in diff.split(b'\0') if path}
        return areas.pop() if len(areas) == 1 else 'full'
    except (OSError, ValueError, KeyError, TypeError, ET.ParseError, subprocess.CalledProcessError):
        print('Cannot establish a safe development diff. Running full CI.', file=sys.stderr)
        return 'full'


if __name__ == '__main__':
    print(select_scope(os.getenv('GITHUB_EVENT_NAME', ''), os.getenv('GITHUB_REF', ''),
                       os.getenv('DIFF_BASE', '')))
