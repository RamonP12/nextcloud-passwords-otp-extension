import {defineConfig} from 'vite';
import vue from '@vitejs/plugin-vue';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {dirname, relative, resolve} from 'node:path';

// NcModal's enter callback can resume after a pagehide unmounted the dialog.
// Check the modal again after its await, before activating the focus trap.
function guardModalFocusTrap() {
    const chunk = '/node_modules/@nextcloud/vue/dist/chunks/NcModal.mjs';
    const original = `    async function useFocusTrap() {
      if (focusTrap || !showModal.value) {
        return;
      }
      await nextTick();`;
    const guarded = original + '\n      if (focusTrap || !showModal.value || !maskElement.value?.isConnected) return;';
    return {
        name: 'otp-guard-nextcloud-modal-focus-trap',
        enforce: 'pre',
        transform(code, id) {
            if (!id.endsWith(chunk)) return;
            if (code.split(original).length !== 2) {
                this.error('Review the NcModal focus trap guard for this @nextcloud/vue version');
            }
            return {code: code.replace(original, guarded), map: null};
        },
    };
}

/** Bind reviewed dependencies to modules in the output. Build-only metadata. */
function bundleInventory() {
    let sourceInputs;
    let mode, command;
    function inputs() {
        const files = ['package.json', 'package-lock.json', 'vite.config.js'];
        function visit(directory) {
            for (const entry of readdirSync(directory, {withFileTypes: true})) {
                const path = `${directory}/${entry.name}`;
                if (entry.isSymbolicLink()) throw new Error('Symlink in frontend source');
                if (entry.isDirectory()) visit(path);
                else if (entry.isFile()) files.push(path);
                else throw new Error('Nonregular frontend input');
            }
        }
        visit('src');
        return Object.fromEntries(files.sort().map(path => [path,
            createHash('sha256').update(readFileSync(path)).digest('hex')]));
    }
    return {
        name: 'otp-bundle-inventory',
        configResolved(config) { mode = config.mode; command = config.command; },
        buildStart() { sourceInputs = inputs(); },
        generateBundle: {
            order: 'post',
            handler(_options, bundle) {
                const css = bundle['css/app-131-dev.css'];
                if (css?.type !== 'asset' || typeof css.source !== 'string') {
                    throw new Error('Missing final CSS asset for installer marker');
                }
                // CSS minification removes source comments. Preserve the
                // installer's fixed build sentinel in the final output before
                // writeBundle binds the emitted bytes to source/module hashes.
                css.source = '/*! PASSWORDS_OTP_CSS_131_DEV_VERIFIED */\n' + css.source;
            },
        },
        writeBundle({dir}, bundle) {
            if (JSON.stringify(sourceInputs) !== JSON.stringify(inputs())) throw new Error('Frontend changed during compilation');
            const assets = {};
            const files = new Map();
            const modules = new Set();
            const buildModules = new Set();
            for (const [path, item] of Object.entries(bundle)) {
                if (!['js/app-131-dev.mjs', 'css/app-131-dev.css'].includes(path)) {
                    throw new Error(`Unexpected runtime asset: ${path}`);
                }
                const bytes = readFileSync(resolve(dir, path));
                files.set(path, bytes);
                assets[path] = createHash('sha256').update(bytes).digest('hex');
                if (item.type === 'chunk' && (item.imports.length || item.dynamicImports.length)) {
                    throw new Error('Runtime imports are outside the fixed asset inventory');
                }
                for (const id of Object.keys(item.modules || {})) {
                    // Vite 8 stubs libsodium's Node-only require("crypto") fallback.
                    // Reject other importers and any non-empty implementation.
                    if (id === '__vite-browser-external') {
                        const info = this.getModuleInfo(id);
                        const sodium = resolve('node_modules/libsodium-sumo/dist/modules-sumo-esm/libsodium-sumo.mjs');
                        if (info?.code !== 'module.exports = {}' || info.importers.length !== 1
                                || info.importers[0] !== sodium || info.dynamicImporters.length) {
                            throw new Error('Review unexpected browser external in production bundle');
                        }
                        continue;
                    }
                    // Generated helper, credited separately by scripts/release.py.
                    if (id === '\0rolldown/runtime.js') continue;
                    const normalized = id.replaceAll('\0', '').split('?')[0];
                    const path = relative(process.cwd(), normalized);
                    if (!path.startsWith('src/') && !path.startsWith('node_modules/')) {
                        throw new Error(`Foreign module in production bundle: ${path}`);
                    }
                    buildModules.add(path);
                    if (path.startsWith('node_modules/')) modules.add(path);
                }
            }
            if (Object.keys(assets).length !== 2) throw new Error('Missing compiled JS/CSS asset');
            // Publish only the files Nextcloud serves, after verifying Vite's output.
            for (const [path, bytes] of files) {
                mkdirSync(dirname(path), {recursive: true});
                writeFileSync(path, bytes);
            }
            writeFileSync('.build/bundle-modules.json', JSON.stringify({schema: 2, mode, command, assets,
                source_inputs: sourceInputs, build_modules: [...buildModules].sort(),
                modules: [...modules].sort()}, null, 2) + '\n');
        },
    };
}

// The explicit, small configuration avoids unused Node crypto polyfills and
// development generators in the shared app preset. Vue components stay native.
// Nextcloud resolves .mjs assets itself; this bundle needs no runtime chunks.
export default defineConfig({
        plugins: [guardModalFocusTrap(), vue(), bundleInventory()],
        define: {__VUE_OPTIONS_API__: true, __VUE_PROD_DEVTOOLS__: false, __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false},
        build: {
            outDir: '.build/vite',
            emptyOutDir: true,
            target: 'es2022',
            sourcemap: false,
            cssCodeSplit: false,
            modulePreload: false,
            rolldownOptions: {
                input: 'src/main.js',
                output: {
                    intro: `const appName = "passwords_otp"; const appVersion = ${JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version)};`,
                    entryFileNames: 'js/app-131-dev.mjs',
                    codeSplitting: false,
                    assetFileNames: info => {
                        if (!info.names.every(name => name.endsWith('.css'))) throw new Error('Unexpected non-CSS runtime asset');
                        return 'css/app-131-dev.css';
                    },
                },
            },
        },
});
