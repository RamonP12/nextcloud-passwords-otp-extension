import json
from pathlib import Path
import subprocess
import tempfile
import unittest

from scripts.ci_scope import area, select_scope


class ScopeTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.git('init', '-q')
        self.git('config', 'user.name', 'Test')
        self.git('config', 'user.email', 'test@example.invalid')
        self.write('package.json', json.dumps({'version': '1.3.1-dev'}))
        self.write('appinfo/info.xml', '<info><version>1.3.1-dev</version></info>')
        self.write('docs/old.md')
        self.write('lib/Old.php')
        self.base = self.commit()

    def git(self, *args):
        return subprocess.check_output(['git', *args], cwd=self.root, text=True).strip()

    def write(self, path, content='fixture'):
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content)

    def commit(self):
        self.git('add', '-A')
        self.git('commit', '-qm', 'fixture')
        return self.git('rev-parse', 'HEAD')

    def scope(self, event='push', ref='refs/heads/main', base=None):
        return select_scope(event, ref, self.base if base is None else base, self.root)

    def test_allowlists_and_release_inputs(self):
        for path in ('docs/sub/guide.md', '.github/SECURITY.md', 'CONTRIBUTING.md', 'README.md'):
            self.assertEqual(area(path), 'docs', path)
        for path in ('src/App.vue', 'tests/browser/desktop.py', 'tests/client/integration.mjs',
                     'tests/js/transport.test.mjs'):
            self.assertEqual(area(path), 'frontend', path)
        for path in ('lib/Controller/PageController.php', 'tests/php/security.php'):
            self.assertEqual(area(path), 'php', path)
        for path in ('THIRD_PARTY_NOTICES.md', 'LICENSE', 'docs/script.py', 'templates/main.php',
                     'appinfo/routes.php', 'appinfo/info.xml', 'package-lock.json', 'vite.config.js',
                     'scripts/ci_scope.py', '.github/workflows/ci.yml', 'unknown'):
            self.assertEqual(area(path), 'full', path)

    def test_entire_pull_request_and_previous_push(self):
        self.write('src/code.mjs')
        previous = self.commit()
        self.assertEqual(self.scope(), 'frontend')
        self.write('docs/a\nb.md')
        self.commit()
        self.assertEqual(self.scope('pull_request', 'refs/pull/7/merge'), 'full')
        self.assertEqual(self.scope('pull_request', 'refs/pull/7/merge', previous), 'docs')
        self.assertEqual(self.scope(base=previous), 'docs')

    def test_deletion_and_cross_area_rename(self):
        (self.root / 'lib/Old.php').unlink()
        previous = self.commit()
        self.assertEqual(self.scope(), 'php')
        (self.root / 'docs/old.md').rename(self.root / 'lib/New.php')
        self.commit()
        self.assertEqual(self.scope(base=previous), 'full')

    def test_empty_diff_missing_base_or_rewritten_history(self):
        self.assertEqual(self.scope(), 'full')
        self.write('README.md')
        self.commit()
        for base in ('', '0' * 40, 'not-a-commit', 'a' * 40):
            self.assertEqual(self.scope(base=base), 'full')
        self.git('checkout', '-qb', 'other', self.base)
        self.write('docs/other.md')
        other = self.commit()
        self.git('checkout', '-q', '-')
        self.assertEqual(self.scope(base=other), 'full')

    def test_manual_and_release_always_full(self):
        self.write('CHANGELOG.md')
        self.commit()
        self.assertEqual(self.scope(), 'docs')
        self.assertEqual(self.scope('workflow_dispatch'), 'full')
        self.assertEqual(self.scope('push', 'refs/tags/v1.3.0'), 'full')
        self.assertEqual(self.scope('pull_request', 'refs/pull/1/head'), 'full')
        self.write('appinfo/info.xml', '<info><version>1.3.0</version></info>')
        self.assertEqual(self.scope(), 'full')
        self.write('package.json', json.dumps({'version': '1.3.0'}))
        self.assertEqual(self.scope(), 'full')
        self.write('package.json', 'invalid')
        self.assertEqual(self.scope(), 'full')
