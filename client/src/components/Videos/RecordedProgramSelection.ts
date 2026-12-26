
import { computed, ref } from 'vue';

import { IRecordedProgram } from '@/services/Videos';


/**
 * 録画番組の複数選択の状態を扱う
 * 画面ごとに1つ作り、録画番組の一覧と選択中の操作バーで共有する
 * 録画番組そのものを持つのは、ページをまたいで選んだものも操作バーから扱えるようにするため
 */
export function useRecordedProgramSelection() {

    // 選択中の録画番組 (ID → 録画番組)
    const selected = ref(new Map<number, IRecordedProgram>());

    // 選択中かどうか (1件でも選んでいれば選択モードとして扱う)
    const isSelecting = computed(() => selected.value.size > 0);
    const count = computed(() => selected.value.size);

    const isSelected = (program: IRecordedProgram) => selected.value.has(program.id);

    const toggle = (program: IRecordedProgram) => {
        if (selected.value.has(program.id)) {
            selected.value.delete(program.id);
        } else {
            selected.value.set(program.id, program);
        }
    };

    /**
     * 指定した ID の録画番組を選択から外す (削除した後など)
     * @param ids 録画番組の ID のリスト
     */
    const remove = (ids: number[]) => {
        for (const id of ids) {
            selected.value.delete(id);
        }
    };

    const clear = () => {
        selected.value.clear();
    };

    return { selected, isSelecting, count, isSelected, toggle, remove, clear };
}

export type RecordedProgramSelection = ReturnType<typeof useRecordedProgramSelection>;
