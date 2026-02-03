<template>
  <div class="app-container">
    <DrawingBoard
      ref="drawingBoardRef"
      :active-tool="activeTool"
      :settings="settings"
      :style="{ pointerEvents: activeTool === 'Mouse Pointer' ? 'none' : 'auto' }"
    />
    <Teleport to="body">
      <div
        class="toolbar-wrapper"
        ref="toolbarWrapperRef"
        v-if="toolbarOpen"
        @mouseenter="onToolbarEnter"
        @mouseleave="onToolbarLeave"
        :style="{
          top: toolbarPosition.y + 'px',
          right: toolbarPosition.right + 'px',
          position: 'fixed',
          zIndex: 9999,
        }"
      >
        <SnapinToolbar
          ref="toolbarRef"
          style="width: 100%; height: 100%"
          :model-value="activeTool"
          :is-whiteboard-mode="isWhiteboardMode"
          @update:model-value="onToolUpdate"
          @update:is-whiteboard-mode="onWhiteboardUpdate"
          @clear="onClearCanvas"
          @close="onCloseApp"
          @start-drag="startDrag"
        />
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import SnapinToolbar from './SnapinToolbar.vue';
import DrawingBoard from './components/DrawingBoard.vue';

declare global {
  interface Window {
    electronAPI?: {
      quitApp: () => Promise<void>;
      hideWindow: () => Promise<void>;
      toggleWhiteboard: (isWhiteboardMode: boolean) => void;
      send: (channel: string, ...args: unknown[]) => void;
      on: (channel: string, callback: (...args: unknown[]) => void) => void;
      onClearDrawing: (callback: () => void) => void;
    };
  }
}

/** 繪圖板組件參照 */
const drawingBoardRef = ref<InstanceType<typeof DrawingBoard> | null>(null);
/** 工具列開啟狀態 */
const toolbarOpen = ref(true);

/** 當前選擇的工具 */
const activeTool = ref('brush1');
/** 是否為白板模式 */
const isWhiteboardMode = ref(false);
/** 工具列組件參照 */
const toolbarRef = ref<{ closeFab: () => void } | null>(null);

/** 繪圖相關設定（顏色、線寬等） */
const settings = ref({
  /** 畫筆 1 的顏色 */
  pen1Color: 'red',
  /** 追蹤筆的顏色 */
  traceColor: 'orange',
  /** 矩形和橢圓的顏色 */
  rectColor: 'blue',
  /** 線條寬度 */
  lineWidth: 5,
});

type Settings = typeof settings.value;

/** 工具列外層包裹容器參照 */
const toolbarWrapperRef = ref<HTMLElement | null>(null);

/**
 * 處理工具切換
 * @param tool 工具名稱
 */
function onToolUpdate(tool: string) {
  activeTool.value = tool;
  window.electronAPI?.send('set-tool', tool);
}

/**
 * 監聽工具變化，同步與 Electron 的狀態
 */
watch(activeTool, (newTool) => {
  if (newTool === 'Mouse Pointer') {
    window.electronAPI?.send('set-ignore-mouse-events', true);
  } else {
    window.electronAPI?.send('set-ignore-mouse-events', false);
  }
});

/**
 * 處理白板模式切換
 * @param val 是否開啟
 */
function onWhiteboardUpdate(val: boolean) {
  isWhiteboardMode.value = val;
  window.electronAPI?.toggleWhiteboard(val);
}

/**
 * 處理清除畫布
 */
function onClearCanvas() {
  window.electronAPI?.send('clear-canvas');
}

/**
 * 處理關閉應用
 */
function onCloseApp() {
  void window.electronAPI?.hideWindow();
}

/**
 * 處理按鍵按下事件並通知主進程
 * @param e 鍵盤事件
 */
function handleKeydown(e: KeyboardEvent) {
  window.electronAPI?.send('hotkey-pressed', e.key.toLowerCase());
}

/**
 * 當滑鼠進入工具列區域時觸發，停止忽略滑鼠事件
 */
function onToolbarEnter() {
  window.electronAPI?.send('set-ignore-mouse-events', false);
}

/**
 * 當滑鼠離開工具列區域時觸發
 */
function onToolbarLeave(event: MouseEvent) {
  if (activeTool.value !== 'Mouse Pointer') return;

  if (toolbarWrapperRef.value) {
    const rect = toolbarWrapperRef.value.getBoundingClientRect();
    const isInside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;

    if (isInside) {
      return;
    }
  }

  window.electronAPI?.send('set-ignore-mouse-events', true);
}

// Toolbar dragging logic
const toolbarPosition = ref({ y: window.innerHeight / 2 - 210, right: 0 }); // Initial center
let isDragging = false;
let dragStartY = 0;
let initialTop = 0;

function startDrag(event: MouseEvent) {
  isDragging = true;
  dragStartY = event.clientY;
  initialTop = toolbarPosition.value.y;
  window.addEventListener('mousemove', onDrag);
  window.addEventListener('mouseup', stopDrag);
}

function onDrag(event: MouseEvent) {
  if (!isDragging) return;
  const deltaY = event.clientY - dragStartY;
  toolbarPosition.value.y = initialTop + deltaY;
}

function stopDrag() {
  isDragging = false;
  window.removeEventListener('mousemove', onDrag);
  window.removeEventListener('mouseup', stopDrag);
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);

  // Sync active tool from IPC (initiated by Main Process shortcuts)
  window.electronAPI?.on('set-tool', (tool: unknown) => {
    activeTool.value = tool as string;
  });

  // Handle setting tool updates from main process
  window.electronAPI?.on('update-tool', (tool: unknown) => {
    activeTool.value = tool as string;
    toolbarRef.value?.closeFab();
  });

  // Handle whiteboard hotkey
  window.electronAPI?.on('toggle-whiteboard-hotkey', () => {
    onWhiteboardUpdate(!isWhiteboardMode.value);
  });

  // Handle close fab request
  window.electronAPI?.on('close-fab', () => {
    toolbarRef.value?.closeFab();
  });

  // Sync settings
  window.electronAPI?.on('update-settings', (newSettings: unknown) => {
    settings.value = newSettings as Settings;
  });

  // Handle clear drawing
  window.electronAPI?.on('clear-drawing', () => {
    drawingBoardRef.value?.clearCanvas();
  });

  // Initialize state
  if (activeTool.value === 'brush1') {
    window.electronAPI?.send('set-ignore-mouse-events', false);
  }

  // Track bounds for Main process hit-testing (Linux fix)
  const sendBounds = () => {
    if (toolbarWrapperRef.value) {
      const rect = toolbarWrapperRef.value.getBoundingClientRect();
      const bounds = {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      };
      if (bounds.width > 0 && bounds.height > 0) {
        window.electronAPI?.send('update-toolbar-bounds', bounds);
      }
    }
  };

  const resizeObserver = new ResizeObserver(() => {
    sendBounds();
  });

  watch(
    toolbarWrapperRef,
    (newVal) => {
      if (newVal) {
        resizeObserver.observe(newVal);
        sendBounds();
      }
    },
    { immediate: true },
  );

  watch(() => toolbarPosition.value, sendBounds, { deep: true });

  setTimeout(sendBounds, 1000);
});
</script>

<style>
body {
  margin: 0;
  padding: 0;
  overflow: hidden;
  background-color: transparent;
}

.app-container {
  position: relative;
  width: 100vw;
  height: 100vh;
  pointer-events: none; /* Let clicks pass through by default if not caught by children */
}

.toolbar-wrapper {
  /* top and right controlled by inline style now */
  pointer-events: auto !important;
  z-index: 10000; /* Higher than everything */
}
</style>
