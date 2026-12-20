<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import NcButton from '@nextcloud/vue/components/NcButton';
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch';
import NcDialog from '@nextcloud/vue/components/NcDialog';
import NcTextField from '@nextcloud/vue/components/NcTextField';
import NcPasswordField from '@nextcloud/vue/components/NcPasswordField';
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard';
import {createErrorMessage} from '../ui/messages.mjs';
import QrImageImport from './QrImageImport.vue';
import {parseTotpLink} from '../ap12/otpauth.mjs';
import {newSecretStrength} from '../ap12/create.mjs';
import {clearFieldValidation, localizeInvalidField} from '../ui/form-validation.mjs';

const props = defineProps({busy: Boolean, refreshing: Boolean, error: String,
    locale: {type: String, required: true}, t: {type: Function, required: true}});
const emit = defineEmits(['close', 'create', 'lock']);
const label = ref(''), username = ref(''), password = ref(''), secret = ref('');
const mode = ref('manual'), qr = ref(null), link = ref(''), profile = ref(null);
const importing = computed(() => mode.value !== 'manual');
const importError = ref(false), importConfirmed = ref(false);
const linkField = ref(null), review = ref(null);
const strength = computed(() => newSecretStrength(secret.value));
const shortSecretConfirmed = ref(false);
const needsConfirmation = computed(() => (strength.value?.requiresConfirmation && !shortSecretConfirmed.value)
    || (importing.value && (!profile.value || !importConfirmed.value)));
watch(secret, () => { shortSecretConfirmed.value = false; }, {flush: 'sync'});
const clearedOnTabSwitch = ref(false);
const labelField = ref(null), secretField = ref(null), feedback = ref(null);
const errorMessage = computed(() => props.error ? createErrorMessage(props.error, props.t) : '');
const invalid = field => props.error === `create-invalid-${field}`;
function clearSecrets(background = false) {
    const pendingQr = qr.value?.clear();
    if (background && (password.value || secret.value || link.value || pendingQr)) clearedOnTabSwitch.value = true;
    link.value = '';
    profile.value = null;
    importConfirmed.value = false;
    importError.value = false;
    password.value = '';
    secret.value = '';
}
function switchMode(nextMode) {
    if (props.busy) return;
    clearSecrets();
    clearedOnTabSwitch.value = false;
    mode.value = nextMode;
    if (nextMode !== 'qr') focus(nextMode === 'link' ? 'link' : 'label');
}
function reviewLink() {
    if (props.busy || mode.value !== 'link' || profile.value) return;
    const result = parseTotpLink(link.value);
    clearSecrets();
    clearedOnTabSwitch.value = false;
    if (!result) {
        importError.value = true;
        focus('link');
        return;
    }
    acceptImport(result);
}
function acceptImport(result) {
    if (props.busy || !importing.value || profile.value || document.hidden) return;
    secret.value = result.secret;
    profile.value = result.profile;
    focus('review');
}
function close() {
    if (props.busy) return;
    clearSecrets();
    emit('close');
}
function submit(event) {
    if (props.busy || props.refreshing || needsConfirmation.value || !event.target.reportValidity()) return;
    const values = {label: label.value, username: username.value, password: password.value, secret: secret.value,
        shortSecretConfirmed: shortSecretConfirmed.value, profile: profile.value, importConfirmed: importConfirmed.value};
    clearedOnTabSwitch.value = false;
    clearSecrets();
    emit('create', values);
}
function onDialogKeydown(event) {
    // NcModal activates its focus trap only after the opening transition.
    // Keep keyboard containment and Escape available during that interval too.
    if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
    }
    if (event.key === 'Tab' && !event.defaultPrevented) {
        const dialog = event.currentTarget;
        const controls = [...dialog.querySelectorAll('input, select, textarea, button, a[href], [tabindex]')]
            .filter(element => !element.disabled && element.tabIndex >= 0
                && element.getClientRects().length > 0 && !element.closest('[hidden]'));
        const first = controls[0], last = controls.at(-1), current = document.activeElement;
        if (!first) {
            event.preventDefault();
            dialog.focus();
        } else if (!controls.includes(current) || (event.shiftKey && current === first)
                || (!event.shiftKey && current === last)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        }
        return;
    }
    // Creating a password remains an explicit save action. Enter/Space on the
    // Save button works normally, including assistive-technology activation.
    if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault();
}
function focus(name) {
    void nextTick(() => {
        if (name === 'label') labelField.value?.focus();
        else if (name === 'link') linkField.value?.focus();
        else if (name === 'review') review.value?.focus();
        else if (name === 'secret') secretField.value?.focus();
        else feedback.value?.focus();
    });
}
watch(() => props.error, value => { if (value) focus(invalid('secret') ? 'secret' : 'error'); });
watch(() => props.busy, value => { if (value) focus('status'); }, {flush: 'post', immediate: true});
onMounted(() => focus('label'));
onBeforeUnmount(() => { clearSecrets(); label.value = ''; username.value = ''; });
defineExpose({clearSecrets, focus});
</script>

<template>
    <NcDialog id="passwords-otp-ap12-dialog" class="passwords-otp-dialog" :lang="locale"
        :name="t('add-entry')" size="normal" is-form
        container="#passwords-otp-dialog-host" :open="true" no-close
        :close-on-click-outside="false" :out-transition="false"
        content-classes="passwords-otp-form" :aria-busy="busy" data-otp-protected
        @submit="submit" @closing="close" @update:open="value => { if (!value) close(); }"
        @keydown.capture="onDialogKeydown"
        @invalid.capture="localizeInvalidField($event, t)">
        <p id="passwords-otp-ap12-description">{{ t('entry-description') }}</p>
        <div class="passwords-otp-actions">
            <NcButton v-if="importing" id="passwords-otp-manual" type="button" :disabled="busy"
                @click="switchMode('manual')">{{ t('import-manual') }}</NcButton>
            <NcButton v-if="mode !== 'qr' && !profile" id="passwords-otp-qr-toggle" type="button" :disabled="busy"
                @click="switchMode('qr')">{{ t('qr-start') }}</NcButton>
            <NcButton v-if="mode !== 'link' && !profile" id="passwords-otp-import-toggle" type="button" :disabled="busy"
                @click="switchMode('link')">{{ t('import-start') }}</NcButton>
        </div>
        <QrImageImport v-if="mode === 'qr' && !profile && !busy" ref="qr" :t="t"
            @started="clearedOnTabSwitch = false" @accepted="acceptImport" />
        <template v-else-if="mode === 'link' && !profile">
            <NcPasswordField id="passwords-otp-import-link" ref="linkField" v-model="link"
                :label="t('import-link')" :helper-text="t('import-help')" autocomplete="off"
                :check-password-strength="false" :show-trailing-button="false" :disabled="busy"
                :error="importError" :aria-invalid="importError" @input="importError = false"
                data-otp-secret spellcheck="false" autocapitalize="off" />
            <NcNoteCard v-if="importError" type="error" role="alert">{{ t('import-invalid') }}</NcNoteCard>
            <NcButton id="passwords-otp-import-review" type="button" :disabled="busy || !link" @click="reviewLink">
                {{ t('import-review') }}
            </NcButton>
        </template>
        <template v-else-if="profile">
            <dl id="passwords-otp-import-summary" ref="review" tabindex="-1">
                <dt>{{ t('import-issuer') }}</dt>
                <dd><bdi>{{ profile.issuer ?? '—' }}</bdi></dd>
                <dt>{{ t('import-account') }}</dt>
                <dd><bdi>{{ profile.accountName }}</bdi></dd>
                <dt>{{ t('import-method') }}</dt>
                <dd>{{ t('configuration', {algorithm: profile.algorithm.toUpperCase().replace('SHA', 'SHA-'), digits: profile.digits}) }}</dd>
                <dt>{{ t('import-period') }}</dt>
                <dd>{{ t('seconds', {count: profile.period}) }}</dd>
                <dt>{{ t('import-key-size') }}</dt>
                <dd>{{ t('import-bits', {bits: strength.bits}) }}</dd>
            </dl>
            <NcButton type="button" :disabled="busy" @click="switchMode(mode)">
                {{ t(mode === 'qr' ? 'qr-replace' : 'import-replace') }}
            </NcButton>
            <NcCheckboxRadioSwitch v-model="importConfirmed" type="checkbox" :disabled="busy"
                aria-describedby="passwords-otp-import-summary">{{ t('import-confirm') }}</NcCheckboxRadioSwitch>
        </template>
        <NcTextField v-if="!importing" id="passwords-otp-ap12-label" ref="labelField" v-model="label"
            :label="t('entry-label')" required @input="clearFieldValidation" :maxlength="160" autocomplete="off"
            :disabled="busy" :error="invalid('label')" :aria-invalid="invalid('label')" />
        <NcTextField v-if="!importing" id="passwords-otp-ap12-username" v-model="username"
            :label="t('entry-username')" :maxlength="160" autocomplete="off"
            :disabled="busy" :error="invalid('username')" :aria-invalid="invalid('username')" spellcheck="false" />
        <NcPasswordField v-if="!importing || profile" id="passwords-otp-ap12-password" v-model="password"
            :label="t('entry-password')" required @input="clearFieldValidation" :maxlength="4096" autocomplete="new-password"
            :check-password-strength="false" :show-trailing-button="false" :disabled="busy"
            :error="invalid('password')" :aria-invalid="invalid('password')" data-otp-secret
            :helper-text="t('entry-password-help')"
            spellcheck="false" autocapitalize="off" />
        <NcPasswordField v-if="!importing" id="passwords-otp-ap12-secret" ref="secretField" v-model="secret"
            :label="t('entry-secret')" required @input="clearFieldValidation" :maxlength="4096" autocomplete="off"
            :check-password-strength="false" :show-trailing-button="false" :disabled="busy"
            :error="invalid('secret')" :aria-invalid="invalid('secret')" data-otp-secret
            :helper-text="t('entry-secret-help')"
            spellcheck="false" autocapitalize="off" />
        <div v-if="strength && !strength.recommended">
            <NcNoteCard id="passwords-otp-key-advice" role="status"
                :type="strength.requiresConfirmation ? 'warning' : 'info'">
                {{ t(strength.requiresConfirmation ? 'short-secret-warning' : 'secret-recommendation', {bits: strength.bits}) }}
            </NcNoteCard>
            <NcCheckboxRadioSwitch v-if="strength.requiresConfirmation" v-model="shortSecretConfirmed"
                type="checkbox" :disabled="busy" aria-describedby="passwords-otp-key-advice">
                {{ t('confirm-short-secret') }}
            </NcCheckboxRadioSwitch>
        </div>
        <p class="passwords-otp-secondary">{{ t('entry-submit-help') }}</p>
        <div role="status" aria-live="polite">
            <NcNoteCard v-if="clearedOnTabSwitch" type="warning">{{ t(mode === 'qr' ? 'qr-cleared' : importing ? 'import-cleared' : 'entry-cleared-on-tab-switch') }}</NcNoteCard>
        </div>
        <div id="passwords-otp-ap12-feedback" ref="feedback" tabindex="-1"
            :role="error ? 'alert' : 'status'" :aria-live="error ? 'assertive' : 'polite'">
            <NcNoteCard v-if="error" type="error">{{ errorMessage }}</NcNoteCard>
            <span v-else-if="busy">{{ t('entry-creating') }}</span>
            <span v-else-if="refreshing">{{ t('accounts-refreshing') }}</span>
        </div>
        <template #actions>
            <NcButton id="passwords-otp-dialog-lock" type="button" @click="emit('lock')">{{ t('lock') }}</NcButton>
            <NcButton id="passwords-otp-ap12-cancel" :disabled="busy" @click="close">{{ t('cancel') }}</NcButton>
            <NcButton id="passwords-otp-ap12-save" type="submit" variant="primary" :disabled="busy || refreshing || needsConfirmation">
                {{ t(busy ? 'saving' : 'save') }}
            </NcButton>
        </template>
    </NcDialog>
</template>

<style>
#passwords-otp-import-summary {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 4px 12px;
    margin: 0;
    padding: 12px;
    border-radius: var(--border-radius-element, 8px);
    background: var(--color-background-hover);
}
#passwords-otp-import-summary dt { color: var(--color-text-maxcontrast); }
#passwords-otp-import-summary dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
#passwords-otp-key-advice { margin-block: 0; }
/* NcModal activates its focus trap only after the entrance transition. This
 * sensitive form must have focus protection immediately, including rapid
 * submit/pagehide sequences. Keep the override restricted to this dialog. */
.passwords-otp-dialog.modal-mask,
.passwords-otp-dialog .modal-wrapper,
.passwords-otp-dialog .modal-container {
    transition: none !important;
}
</style>
