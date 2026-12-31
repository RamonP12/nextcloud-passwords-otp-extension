"""Test the release downloader without network access or a real dependency."""
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


class ReleaseSourceTest(unittest.TestCase):
    def test_verified_fallback(self):
        source = Path(__file__).resolve().parents[2] / 'scripts/release-container/fetch-zlib.sh'
        pin = '02dd159783677a749c04adbdd02b55b8a2bcc7e054f51b76b549199a916ad584'
        self.assertIn('digest=' + pin, source.read_text())
        for attempts, success in [('g', True), ('bg', True), ('eg', True),
                                  ('bb', False), ('ee', False), ('be', False)]:
            with self.subTest(attempts=attempts), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                script = root / 'fetch.sh'
                script.write_text(source.read_text().replace(pin, hashlib.sha256(b'good').hexdigest()))
                curl = root / 'curl'
                curl.write_text("""#!/bin/sh
while [ "$1" != "-o" ]; do shift; done
printf '%s\\n' "$3" >> requests
case $(head -c "$(wc -l < requests)" choices | tail -c 1) in
  g) printf good > "$2";;
  b) printf corrupt > "$2";;
  *) exit 22;;
esac
""")
                curl.chmod(0o700)
                (root / 'choices').write_text(attempts)
                result = subprocess.run(['sh', str(script)], cwd=root, capture_output=True,
                                        env=dict(os.environ, PATH=tmp + ':' + os.environ['PATH']))
                self.assertEqual(result.returncode == 0, success, result.stderr)
                self.assertEqual(len((root / 'requests').read_text().splitlines()), len(attempts))
                out = root / 'zlib.tar.gz'
                self.assertEqual(list(root.glob('zlib.*')), [out] if success else [])
                if success:
                    self.assertEqual(out.read_bytes(), b'good')
