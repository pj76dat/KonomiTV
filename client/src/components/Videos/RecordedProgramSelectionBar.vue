<template>
    <transition name="recorded-program-selection-bar-slide">
        <div v-if="selection.isSelecting.value" class="recorded-program-selection-bar">
            <div v-ripple class="recorded-program-selection-bar__button" v-ftooltip.top="'選択を解除'" @click="selection.clear()">
                <Icon icon="fluent:dismiss-24-regular" width="22px" />
            </div>
            <span class="recorded-program-selection-bar__count">{{ selection.count.value.toLocaleString() }}件を選択中</span>
            <v-spacer></v-spacer>
            <div v-ripple class="recorded-program-selection-bar__button recorded-program-selection-bar__button--danger"
                v-ftooltip.top="'録画ファイルを削除'" @click="requestDelete">
                <Icon icon="fluent:delete-24-regular" width="22px" />
            </div>
        </div>
    </transition>
    <!-- 削除を始めた後は、終わるまで閉じられないようにする -->
    <v-dialog max-width="750" v-model="isDeleteConfirmOpen" :persistent="isDeleting" @after-enter="deleteButtonRef?.$el.focus()">
        <v-card>
            <v-card-title class="d-flex justify-center pt-6 font-weight-bold">
                {{ targets.length.toLocaleString() }}件の録画ファイルを削除しますか？
            </v-card-title>
            <v-card-text class="pt-2 pb-0">
                <div class="delete-confirmation__list">
                    <div v-for="program in targets" :key="program.id" class="delete-confirmation__item">
                        <div class="delete-confirmation__item-title" v-html="ProgramUtils.decorateProgramInfo(program, 'title')"></div>
                        <div class="delete-confirmation__item-detail">{{ ProgramUtils.getProgramTime(program) }}</div>
                    </div>
                </div>
                <div v-if="isDeleting">
                    <div class="mb-2">削除しています... ({{ doneCount }} / {{ targets.length }})</div>
                    <v-progress-linear color="primary" rounded height="6" :model-value="doneCount / targets.length * 100"></v-progress-linear>
                </div>
                <div v-else class="text-error-lighten-1 font-weight-bold">
                    録画ファイルに関連するすべてのデータ (サムネイル / .ts.program.txt / .ts.err を含む) が削除されます。<br>
                    元に戻すことはできません。
                </div>
            </v-card-text>
            <v-card-actions class="pt-4 px-6 pb-6">
                <v-spacer></v-spacer>
                <v-btn color="text" variant="text" height="40" :disabled="isDeleting" @click="isDeleteConfirmOpen = false">
                    <Icon icon="fluent:dismiss-16-filled" width="18px" height="18px" />
                    <span class="ml-1">キャンセル</span>
                </v-btn>
                <v-btn ref="deleteButtonRef" class="px-3" color="error" variant="flat" height="40" :disabled="isDeleting" @click="deleteSelected">
                    <Icon icon="fluent:delete-16-regular" width="18px" height="18px" />
                    <span class="ml-1">録画ファイルを削除</span>
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
    <!-- 一覧から消えてファイルだけが残った録画は、もう一度削除できない -->
    <!-- 通知だけではファイルの場所が分からなくなるため、閉じるまでパスを表示する -->
    <v-dialog max-width="750" v-model="isRemainingFilesOpen">
        <v-card>
            <v-card-title class="d-flex justify-center pt-6 font-weight-bold">録画ファイルが残っている可能性があります</v-card-title>
            <v-card-text class="pt-2 pb-0">
                <div class="mb-2">
                    次の録画は一覧から削除されましたが、ファイルを削除できたか確認できませんでした。<br>
                    サーバーでファイルを確認し、残っていれば直接削除してください。
                </div>
                <div class="delete-confirmation__list">
                    <div v-for="program in remainingPrograms" :key="program.id" class="delete-confirmation__item">
                        <div class="delete-confirmation__item-title" v-html="ProgramUtils.decorateProgramInfo(program, 'title')"></div>
                        <div class="delete-confirmation__item-detail">{{ program.recorded_video.file_path }}</div>
                    </div>
                </div>
            </v-card-text>
            <v-card-actions class="pt-4 px-6 pb-6">
                <v-spacer></v-spacer>
                <v-btn color="text" variant="text" height="40" @click="isRemainingFilesOpen = false">
                    <Icon icon="fluent:dismiss-16-filled" width="18px" height="18px" />
                    <span class="ml-1">閉じる</span>
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>
<script lang="ts" setup>

import { ComponentPublicInstance, ref } from 'vue';

import type { RecordedProgramSelection } from '@/components/Videos/RecordedProgramSelection';

import Message from '@/message';
import Videos, { IRecordedProgram } from '@/services/Videos';
import useUserStore from '@/stores/UserStore';
import { ProgramUtils } from '@/utils';


const props = defineProps<{
    selection: RecordedProgramSelection;
}>();

const emit = defineEmits<{
    (event: 'deleted'): void;
}>();

const isDeleteConfirmOpen = ref(false);
const isDeleting = ref(false);
const doneCount = ref(0);
// 確認のダイアログに表示した録画番組だけを削除するよう、開いたときの選択を控えておく
const targets = ref<IRecordedProgram[]>([]);
// 確認のダイアログの削除のボタン (開いたときにフォーカスを当て、Enter キーで確定できるようにするため)
const deleteButtonRef = ref<ComponentPublicInstance | null>(null);

// 一覧からは消えたが、録画ファイルが残っている可能性がある録画番組
const isRemainingFilesOpen = ref(false);
const remainingPrograms = ref<IRecordedProgram[]>([]);

// 削除は管理者だけができるが、ボタンは誰にでも表示し、管理者でなければ押したときにログインし直す必要があることを伝える
const requestDelete = () => {
    const userStore = useUserStore();
    if (userStore.user === null || userStore.user.is_admin === false) {
        Message.warning('録画ファイルを削除するには管理者権限が必要です。\n管理者アカウントでログインし直してください。');
        return;
    }
    targets.value = [...props.selection.selected.value.values()];
    isDeleteConfirmOpen.value = true;
};

const deleteSelected = async () => {
    // 削除の途中で Enter キーが続けて押されたときは、最初の削除だけを実行する
    if (isDeleting.value) {
        return;
    }
    isDeleting.value = true;
    doneCount.value = 0;
    const result = await Videos.deleteVideos(targets.value.map(program => program.id), count => {
        doneCount.value = count;
    });
    isDeleting.value = false;
    isDeleteConfirmOpen.value = false;

    // 削除できなかったものと、中断して送らなかったものは選んだまま残し、もう一度削除できるようにする
    const removedIds = [...result.deleted_ids, ...result.already_gone_ids, ...result.file_may_remain_ids];
    props.selection.remove(removedIds);

    if (result.file_may_remain_ids.length > 0) {
        remainingPrograms.value = targets.value.filter(program => result.file_may_remain_ids.includes(program.id));
        isRemainingFilesOpen.value = true;
    }
    const failedCount = targets.value.length - removedIds.length;
    if (failedCount > 0) {
        Message.error(`${failedCount}件の録画ファイルを削除できませんでした。もう一度お試しください。`);
    } else if (result.deleted_ids.length > 0) {
        Message.success(`${result.deleted_ids.length}件の録画ファイルを削除しました。`);
    } else if (result.already_gone_ids.length > 0) {
        Message.info('選択した録画番組はすでに削除されています。');
    }
    emit('deleted');
};

</script>
<style lang="scss" scoped>

.recorded-program-selection-bar {
    position: fixed;
    left: 50%;
    bottom: 24px;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 2px;
    width: min(560px, calc(100vw - 24px));
    height: 56px;
    padding: 0 8px;
    border-radius: 28px;
    transform: translateX(-50%);
    background: rgb(var(--v-theme-background-lighten-2));
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5);
    @include smartphone-vertical {
        bottom: calc(env(safe-area-inset-bottom) + 64px);
    }

    &__count {
        margin-left: 6px;
        font-size: 15px;
        font-weight: 700;
        white-space: nowrap;
    }
    &__button {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 42px;
        height: 42px;
        border-radius: 50%;
        cursor: pointer;
        &:hover {
            background: rgba(var(--v-theme-text), 0.08);
        }
        // 取り消せない削除は、ほかの操作と見分けられるよう赤で表示する
        &--danger {
            color: rgb(var(--v-theme-error-lighten-1));
        }
    }
}

.recorded-program-selection-bar-slide-enter-active, .recorded-program-selection-bar-slide-leave-active {
    transition: opacity 0.18s ease, transform 0.18s ease;
}
.recorded-program-selection-bar-slide-enter-from, .recorded-program-selection-bar-slide-leave-to {
    opacity: 0;
    transform: translate(-50%, 16px);
}

.delete-confirmation {
    &__list {
        max-height: 40vh;
        margin-bottom: 16px;
        overflow-y: auto;
    }
    &__item {
        padding: 6px 0;
        &-title {
            font-size: 14px;
            font-weight: 700;
        }
        &-detail {
            font-size: 12px;
            color: rgb(var(--v-theme-text-darken-1));
            overflow-wrap: anywhere;
        }
    }
}

</style>
