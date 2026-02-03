<template>
  <div class="toolbar">
    <div class="tool-wrapper">
      <!-- 拖動按鈕 -->
      <q-btn
        icon="open_with"
        flat
        round
        class="drag-btn"
        title="移動視窗"
        @mousedown="emit('start-drag', $event)"
      />

      <!-- 筆刷工具 -->
      <q-btn
        icon="brush"
        flat
        round
        :color="modelValue === 'brush1' ? 'primary' : 'grey'"
        @click="updateTool('brush1')"
        class="tool-btn"
        title="畫筆"
      />

      <!-- 軌跡筆工具 -->
      <q-btn
        icon="auto_fix_normal"
        flat
        round
        :color="modelValue === 'Trail Pen' ? 'primary' : 'grey'"
        @click="updateTool('Trail Pen')"
        class="tool-btn"
        title="軌跡筆"
      />

      <!-- 形狀工具選單 -->
      <q-fab
        v-model="isFabOpen"
        :icon="shapeToolIcon"
        direction="left"
        padding="xs"
        flat
        :color="isShapeToolActive ? 'primary' : 'grey'"
        class="tool-btn"
      >
        <q-fab-action
          icon="rectangle"
          @click="updateTool('Rectangle')"
          color="primary"
          title="長方形"
        />
        <q-fab-action
          icon="radio_button_unchecked"
          @click="updateTool('Ellipse')"
          color="primary"
          title="橢圓形"
        />
      </q-fab>

      <!-- 滑鼠指標工具 -->
      <q-btn
        icon="mouse"
        flat
        round
        :color="modelValue === 'Mouse Pointer' ? 'primary' : 'grey'"
        @click="updateTool('Mouse Pointer')"
        class="tool-btn"
        :disable="isWhiteboardMode"
        title="滑鼠指標"
      />

      <!-- 清除畫布 -->
      <q-btn
        icon="cleaning_services"
        flat
        round
        color="orange"
        @click="emit('clear')"
        class="tool-btn"
        title="清除畫布"
      />

      <!-- 白板模式切換 -->
      <q-btn
        icon="layers"
        flat
        round
        :color="isWhiteboardMode ? 'primary' : 'grey'"
        @click="toggleWhiteboard"
        class="tool-btn"
        title="白板模式"
      />

      <!-- 關閉應用 -->
      <q-btn
        icon="close"
        flat
        round
        color="negative"
        @click="emit('close')"
        class="close-btn"
        title="關閉程式"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

/**
 * 元件屬性定義
 */
interface Props {
  /** 當前所選工具 (v-model) */
  modelValue: string;
  /** 是否開啟白板模式 */
  isWhiteboardMode?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isWhiteboardMode: false,
});

/**
 * 元件事件定義
 */
const emit = defineEmits<{
  /** 更新工具 */
  (e: 'update:modelValue', tool: string): void;
  /** 更新白板模式 */
  (e: 'update:isWhiteboardMode', val: boolean): void;
  /** 清除畫布 */
  (e: 'clear'): void;
  /** 關閉應用 */
  (e: 'close'): void;
  /** 開始拖拽 */
  (e: 'start-drag', event: MouseEvent): void;
}>();

/** FAB（浮動操作按鈕）是否展開 */
const isFabOpen = ref(false);

/**
 * 根據當前工具返回對應的形狀圖標
 */
const shapeToolIcon = computed(() => {
  if (props.modelValue === 'Rectangle') return 'rectangle';
  if (props.modelValue === 'Ellipse') return 'radio_button_unchecked';
  return 'category';
});

/**
 * 檢查當前是否選中了形狀工具（矩形或橢圓）
 */
const isShapeToolActive = computed(() => {
  return ['Rectangle', 'Ellipse'].includes(props.modelValue);
});

/**
 * 更新所選工具
 * @param tool 工具名稱
 */
function updateTool(tool: string) {
  if (props.isWhiteboardMode && tool === 'Mouse Pointer') {
    return;
  }
  emit('update:modelValue', tool);
  isFabOpen.value = false;
}

/**
 * 切換白板模式
 */
function toggleWhiteboard() {
  const newVal = !props.isWhiteboardMode;
  emit('update:isWhiteboardMode', newVal);

  // 如果切換到白板模式且當前是滑鼠指標，則切換回預設畫筆
  if (newVal && props.modelValue === 'Mouse Pointer') {
    emit('update:modelValue', 'brush1');
  }
}

/**
 * 監聽外部傳入的 fab 關閉需求 (由父元件控制)
 */
defineExpose({
  closeFab: () => {
    isFabOpen.value = false;
  },
});
</script>

<style scoped>
.toolbar {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  width: 300px;
  background-color: transparent;
  padding: 0;
  gap: 5px;
  position: relative;
}

.toolbar::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: 46px;
  height: 100%;
  background-color: #f5f5f5;
  z-index: -1;
  border-radius: 4px 0 0 4px;
}

.tool-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 46px;
  padding: 7px 0;
  gap: 5px;
  -webkit-app-region: no-drag;
}

.drag-btn {
  width: 32px;
  height: 32px;
  cursor: move;
}

.tool-btn {
  width: 32px;
  height: 32px;
  -webkit-app-region: no-drag;
}

.close-btn {
  margin-top: auto;
  width: 32px;
  height: 32px;
  -webkit-app-region: no-drag;
}
</style>
