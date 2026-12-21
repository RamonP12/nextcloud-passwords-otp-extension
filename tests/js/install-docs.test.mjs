import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = name => readFileSync(path.join(ROOT, name), 'utf8');
const exists = name => existsSync(path.join(ROOT, name));
const publishedVersion = '1.3.0';
const acceptedVersions = ['1.2.0', '1.3.0'];

test('current release metadata and historical acceptance are distinguished in public docs', () => {
    const readme = read('README.md'), info = read('appinfo/info.xml');
    const version = JSON.parse(read('package.json')).version;
    assert.equal(version, '1.3.1-dev');
    assert.ok(readme.includes('Development on `main` uses **' + version + '**'));
    const notes = `docs/RELEASE_${publishedVersion}.md`;
    assert.ok(readme.includes(notes));
    assert.ok(read('CHANGELOG.md').includes(`## [${publishedVersion}]`));
    for (const suffix of ['zip', 'tar.gz']) {
        assert.ok(read(notes).includes(`passwords_otp-${publishedVersion}.${suffix}`));
    }
    assert.ok(!readme.includes(`Latest published release: ${version}`));
    assert.ok(readme.includes(`Latest published release: ${publishedVersion}`));
    assert.ok(readme.includes('/releases/tag/v' + publishedVersion + ')'));
    assert.ok(readme.includes('/tree/v' + publishedVersion + ')'));
    assert.ok(read('docs/INSTALLATION.md').includes('## Current GitHub release ' + publishedVersion));
    assert.ok(read(notes).includes('/releases/tag/v' + publishedVersion + ')'));
    assert.doesNotMatch(read(notes), /pending publication/i);
    assert.match(read('CHANGELOG.md'), /\[1\.2\.0\].*2026-12-16/);
    assert.match(readme, /published \*\*v1\.0\.0\*\*/);
    for (const marker of ['docs/INSTALLATION.md', 'docs/COMPATIBILITY.md', 'docs/NEXTCLOUD_VUE_MIGRATION.md', 'THIRD_PARTY_NOTICES.md', '.github/SECURITY.md']) {
        assert.ok(readme.includes(marker), marker);
    }
    assert.ok(info.includes(`<version>${version}</version>`));
    assert.ok(read('scripts/release.py').includes(`VERSION='${version}'`));
    assert.ok(exists('LICENSE'));
    assert.match(read('CHANGELOG.md'), /\[1\.1\.4\].*2026-11-20/);
    assert.match(read('CHANGELOG.md'), /\[1\.1\.3\].*2026-11-19/);
    assert.match(read('CHANGELOG.md'), /\[1\.1\.2\].*2026-11-19/);
});

test('the package instructions identify the published commit and archive hashes', () => {
    const notes = read(`docs/RELEASE_${publishedVersion}.md`);
    const source = notes.match(/\/commit\/([0-9a-f]{40})\)/)?.[1];
    assert.ok(source && read('docs/INSTALLATION.md').includes(source));
    assert.ok(read('docs/AIO_MANUAL_INSTALL.md').includes(source));
    for (const file of ['BUILD.json', ...['zip', 'tar.gz'].flatMap(ext => {
        const archive = `passwords_otp-${publishedVersion}.${ext}`;
        return [archive, archive + '.sha256'];
    })]) {
        const row = notes.split('\n').find(line => line.startsWith('| `' + file + '` | '));
        assert.match(row ?? '', /\| `[0-9a-f]{64}` \|$/);
    }
});

for (const version of acceptedVersions) {
    test(`production acceptance for ${version} links to its published TAR and commit`, () => {
        const validation = `docs/VALIDATION_${version}.md`;
        const record = read(validation);
        const notes = `docs/RELEASE_${version}.md`;
        for (const name of ['README.md', 'CHANGELOG.md', '.github/SECURITY.md', notes, 'docs/INSTALLATION.md', 'docs/COMPATIBILITY.md']) {
            const target = path.relative(path.dirname(name), validation).split(path.sep).join('/');
            assert.ok(read(name).includes(`](${target}`), name);
        }
        const source = read(notes).match(/\/commit\/([0-9a-f]{40})\)/)?.[1];
        assert.ok(source && record.includes(source));
        assert.ok(record.includes(`passwords_otp-${version}.tar.gz`));
        assert.ok(record.includes('production_approved=false'));
        assert.ok(!record.includes(JSON.parse(read('package.json')).version));
    });
}

test('1.3.0 acceptance and manual AIO guidance cover the verified package and core rescan', () => {
    const record = read('docs/VALIDATION_1.3.0.md');
    const notes = read('docs/RELEASE_1.3.0.md');
    const row = notes.split('\n').find(line => line.startsWith('| `passwords_otp-1.3.0.tar.gz` | '));
    const digest = row?.match(/[0-9a-f]{64}/)?.[0];
    assert.ok(digest && record.includes(digest));
    const checklist = read('docs/INSTALLATION.md').split('## Manual AIO upgrade\n')[1]?.split('\n## ')[0];
    assert.ok(checklist?.includes('VALIDATION_1.3.0.md#core-integrity-incident'));
    assert.ok(record.includes('INSTALLATION.md#manual-aio-upgrade'));
    for (const section of [record, checklist]) {
        assert.ok(section.includes('occ integrity:check-core'));
        assert.match(section, /rescan/i);
    }
});

test('published AIO commands retain SHA, group and matching-version boundaries', () => {
    const install = read('docs/AIO_MANUAL_INSTALL.md'), summary = read('docs/INSTALLATION.md');
    const zip = `passwords_otp-${publishedVersion}.zip`;
    const sha = install.match(/^OTP_SHA='([0-9a-f]{64})'$/m)?.[1];
    assert.ok(sha && read(`docs/RELEASE_${publishedVersion}.md`).includes('`' + zip + '` | `' + sha + '`'));
    assert.ok(install.includes(`/tree/v${publishedVersion}/scripts)`));
    const commands = install.replace(/\\\r?\n/g, ' ').split('\n');
    for (const mode of ['inspect', 'preflight', 'install', 'verify', 'rollback']) {
        const command = commands.find(line => line.includes(`aio_install.py --${mode} `));
        assert.ok(command?.includes(`--package ./${zip}`) && command.includes('--sha256 "$OTP_SHA"'), mode);
    }
    for (const marker of ['passwords_otp-1.1.3.zip', 'passwords_otp-1.0.0.zip', "--group 'otp-pilot'", '--accept-browser-token-risk']) {
        assert.ok(install.includes(marker), marker);
    }
    assert.match(install, /first.time|first.install|first install/i);
    assert.match(summary, /including 0\.7\.3/);
    assert.match(summary, /1\.1\.3 scripts reject a 1\.0\.0 archive/);
    assert.match(install, /Use the corresponding source tag for\s+earlier archives/);
    assert.match(install, /No production upgrade path is introduced/);
});

test('public documentation keeps historical evidence and current local verification separate', () => {
    const retired = ['docs/STATUS.md', 'docs/AIO_READINESS.md', 'docs/BRANCH_CLEANUP.md', 'docs/CLEANUP.md', 'docs/OPERATIONS.md', 'docs/TEST_REPORT_070.md', 'docs/TEST_REPORT_071.md', 'docs/TEST_REPORT_072.md', 'docs/TEST_REPORT_073.md', 'docs/RELEASE_NOTES_073.md'];
    for (const name of retired) assert.equal(exists(name), false, name);
    for (const name of ['docs/USER_GUIDE.md', 'docs/SECURITY_REVIEW.md', 'docs/VALIDATION.md', 'docs/DEVELOPMENT.md']) {
        assert.equal(exists(name), true, name);
    }
    const development = read('docs/DEVELOPMENT.md');
    for (const command of ['npm ci', 'npm test', 'npm run test:client', 'npm run test:php', 'unittest discover', 'npm run build', 'tests/browser/desktop.py']) {
        assert.ok(development.includes(command), command);
    }
    assert.match(development, /historical v1\.0\.0 record/);
    assert.match(development, /clean committed checkout|clean, committed|clean committed source|clean committed/i);
});

test('GitHub Actions verifies pull requests, main pushes and manual dispatch', () => {
    const workflow = read('.github/workflows/ci.yml');
    assert.match(workflow, /^  workflow_dispatch:/m);
    assert.match(workflow, /^  push:\n    branches: \[main\]/m);
    assert.match(workflow, /^  pull_request:\n    branches: \[main\]/m);
    assert.doesNotMatch(workflow, /^  pull_request_target:/m);
    assert.match(workflow, /^permissions:\n  contents: read/m);
    assert.match(workflow, /^    tags: \['v\*'\]/m);
    assert.match(workflow, /github\.event\.pull_request\.base\.sha \|\| github\.event\.before/);
    assert.match(workflow, /run: node --test tests\/js\/install-docs\.test\.mjs/);
    assert.match(workflow, /python3 tests\/integration\/nextcloud_lifecycle\.py --fetch-sources/);
    assert.doesNotMatch(workflow, /paths-ignore:|continue-on-error:|: write\b/);
    const candidate = workflow.split('  candidate:')[1];
    assert.match(candidate, /needs: \[plan, checks, desktop\]/);
    assert.match(candidate, /if: needs\.plan\.outputs\.scope == 'full'/);
    const desktop = workflow.split('  desktop:')[1].split('  candidate:')[0];
    assert.match(desktop, /if: needs\.plan\.outputs\.scope == 'full' \|\| needs\.plan\.outputs\.scope == 'frontend'/);
    assert.ok(desktop.indexOf('npm ci') < desktop.indexOf('npm run build'));
    assert.ok(desktop.indexOf('npm run build') < desktop.indexOf('tests/browser/desktop.py'));
    assert.match(read('scripts/release.py'), /public-source-baseline/);
    for (const name of ['CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', '.github/SECURITY.md', '.github/dependabot.yml', '.github/ISSUE_TEMPLATE/bug_report.yml', '.github/ISSUE_TEMPLATE/feature_request.yml', '.github/pull_request_template.md']) {
        assert.equal(exists(name), true, name);
    }
});

test('weekly npm audit checks the lockfile with read-only access and propagates failures', () => {
    const workflow = read('.github/workflows/dependency-audit.yml');
    assert.match(workflow, /^  schedule:\n    - cron: '17 8 \* \* 1'\n      timezone: 'Europe\/Zurich'/m);
    assert.match(workflow, /^  workflow_dispatch:/m);
    assert.match(workflow, /^permissions:\n  contents: read/m);
    assert.match(workflow, /persist-credentials: false/);
    assert.doesNotMatch(workflow, /pull_request_target:|continue-on-error:|: write\b/);
    const commands = [...workflow.matchAll(/^\s*(?:- )?run: (.+)$/gm)].map(match => match[1]);
    assert.deepEqual(commands, [
        'npm audit --package-lock-only --audit-level=low --include=dev --include=optional --include=peer --ignore-scripts',
    ]);
});

test('public docs do not expose the operator pilot server identity', () => {
    // Match operator-specific patterns without embedding actual hostnames or IPs.
    const operatorLabels = /ncserver[\w-]+|kirche-[\w-]+|ChurchTools-\d+/i;
    const privateIPv4 = /\b(?:10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|192\.168)(?:\.\d{1,3}){2}\b/;
    for (const dir of ['.', '.github', 'docs']) {
        for (const name of readdirSync(path.join(ROOT, dir)).filter(file => file.endsWith('.md'))) {
            const file = path.join(dir, name);
            const content = read(file);
            assert.ok(!operatorLabels.test(content) && !privateIPv4.test(content), file);
        }
    }
});
