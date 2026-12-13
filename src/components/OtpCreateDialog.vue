<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import NcButton from '@nextcloud/vue/components/NcButton';
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch';
import NcDialog from '@nextcloud/vue/components/NcDialog';
import NcTextField from '@nextcloud/vue/components/NcTextField';
import NcPasswordField from '@nextcloud/vue/components/NcPasswordField';
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard';
import {createErrorMessage} from '../ui/messages.mjs';
import {newSecretStrength} from '../ap12/create.mjs';
import {clearFieldValidation, localizeInvalidField} from '../ui/form-validation.mjs';

const props = defineProps({busy: Boolean, refreshing: Boolean, error: String,
    locale: {type: String, required: true}, t: {type: Function, required: true}});
const emit = defineEmits(['close', 'create', 'lock']);
const label = ref(''), username = ref(''), password = ref(''), secret = ref('');
const strength = computed(() => newSecretStrength(secret.value));
const shortSecretConfirmed = ref(false);
const needsConfirmation = computed(() => strength.value?.requiresConfirmation && !shortSecretConfirmed.value);
watch(secret, () => { shortSecretConfirmed.value = false; }, {flush: 'sync'});
const clearedOnTabSwitch = ref(false);
const labelField = ref(null), secretField = ref(null), feedback = ref(null);
const errorMessage = computed(() => props.error ? createErrorMessage(props.error, props.t) : '');
const invalid = field => props.error === `create-invalid-${field}`;
function clearSecrets(background = false) {
    if (background && (password.value || secret.value)) clearedOnTabSwitch.value = true;
    password.value = '';
    secret.value = '';
}
function close() {
    if (props.busy) return;
    clearSecrets();
    emit('close');
}
function submit(event) {
    if (props.busy || props.refreshing || needsConfirmation.value || !event.target.reportValidity()) return;
    const values = {label: label.value, username: username.value, password: password.value, secret: secret.value,
        shortSecretConfirmed: shortSecretConfirmed.value};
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
        <NcTextField id="passwords-otp-ap12-label" ref="labelField" v-model="label"
            :label="t('entry-label')" required @input="clearFieldValidation" :maxlength="160" autocomplete="off"
            :disabled="busy" :error="invalid('label')" :aria-invalid="invalid('label')" />
        <NcTextField id="passwords-otp-ap12-username" v-model="username"
            :label="t('entry-username')" :maxlength="160" autocomplete="off"
            :disabled="busy" :error="invalid('username')" :aria-invalid="invalid('username')" spellcheck="false" />
        <NcPasswordField id="passwords-otp-ap12-password" v-model="password"
            :label="t('entry-password')" required @input="clearFieldValidation" :maxlength="4096" autocomplete="new-password"
            :check-password-strength="false" :show-trailing-button="false" :disabled="busy"
            :error="invalid('password')" :aria-invalid="invalid('password')" data-otp-secret
            :helper-text="t('entry-password-help')"
            spellcheck="false" autocapitalize="off" />
        <NcPasswordField id="passwords-otp-ap12-secret" ref="secretField" v-model="secret"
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
            <NcNoteCard v-if="clearedOnTabSwitch" type="warning">{{ t('entry-cleared-on-tab-switch') }}</NcNoteCard>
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
