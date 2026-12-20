<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import NcButton from '@nextcloud/vue/components/NcButton';
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard';
import {readQrImage} from '../ap12/qr-image.mjs';

defineProps({t: {type: Function, required: true}});
const emit = defineEmits(['accepted', 'started']);
const zone = ref(null), picker = ref(null), error = ref(''), reading = ref(false);
const revision = ref(0);
let current = null;

function clear() {
    // Retire a still-open file chooser as well as a decode already in flight.
    const pending = reading.value;
    current?.abort();
    current = null;
    if (picker.value) picker.value.value = '';
    revision.value++;
    reading.value = false;
    error.value = '';
    return pending;
}
async function read(files) {
    if (current || document.hidden) return;
    emit('started');
    zone.value?.focus();
    if (files.length !== 1) {
        error.value = files.length ? 'qr-multiple' : 'qr-format';
        return;
    }
    const task = new AbortController();
    current = task;
    reading.value = true;
    error.value = '';
    const result = await readQrImage(files[0], task.signal);
    if (task !== current) return;
    current = null;
    reading.value = false;
    if (!result || document.hidden) return;
    if (result.error) error.value = result.error;
    else emit('accepted', result);
}
function select(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (event.target === picker.value && files.length) return read(files);
}
onMounted(() => zone.value?.focus());
onBeforeUnmount(clear);
defineExpose({clear});
</script>

<template>
    <div ref="zone" id="passwords-otp-qr-zone" role="group" tabindex="0"
        aria-labelledby="passwords-otp-qr-title" aria-describedby="passwords-otp-qr-help passwords-otp-qr-warning"
        :aria-busy="reading" @paste.prevent.stop="read($event.clipboardData?.files ?? [])"
        @dragover.prevent.stop @drop.prevent.stop="read($event.dataTransfer?.files ?? [])">
        <strong id="passwords-otp-qr-title">{{ t('qr-title') }}</strong>
        <p id="passwords-otp-qr-help">{{ t('qr-help') }}</p>
        <input id="passwords-otp-qr-file" :key="revision" ref="picker" type="file" hidden
            accept="image/png,image/jpeg,image/webp" :aria-label="t('qr-file')" data-otp-secret
            :disabled="reading" @change="select" />
        <NcButton id="passwords-otp-qr-choose" type="button" :disabled="reading" @click="picker?.click()">
            {{ t('qr-file') }}
        </NcButton>
    </div>
    <p id="passwords-otp-qr-warning" class="passwords-otp-secondary">{{ t('qr-warning') }}</p>
    <div v-if="reading" role="status">{{ t('qr-reading') }}</div>
    <NcNoteCard v-if="error" type="error" role="alert">{{ t(error) }}</NcNoteCard>
</template>

<style>
#passwords-otp-qr-zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    margin-inline: 4px;
    padding: 16px;
    text-align: center;
    background: var(--color-background-hover);
    border: 2px dashed var(--color-border-dark);
    border-radius: var(--border-radius-large, 10px);
}
#passwords-otp-qr-zone:focus { outline: 2px solid var(--color-primary-element); outline-offset: 2px; }
#passwords-otp-qr-file[hidden] { display: none; }
</style>
