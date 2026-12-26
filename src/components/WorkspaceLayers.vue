<script setup lang="ts">
  withDefaults(defineProps<{ selected?: string }>(), { selected: 'vue' });
</script>

<template>
  <!-- 与 HubMark 共用三层轮廓。示意图只用几何形状，登录前无需加载工作台资源。 -->
  <svg
    class="auth-layers"
    viewBox="0 0 520 436"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <rect
        id="auth-sheet"
        width="238"
        height="238"
        rx="16"
      />
      <path
        id="auth-cross"
        d="M-4 0h8M0-4v8"
      />
    </defs>

    <!-- 页签间的投影线 -->
    <g
      stroke="var(--diagram-guide)"
      stroke-width="1.3"
    >
      <path d="m4 133 256 136 256-136M4 303l256-136 256 136M24 218l236 126 236-126" />
      <path
        d="M260 264v166M35 130v175m450-175v175"
        stroke-dasharray="4 6"
      />
      <use
        href="#auth-cross"
        x="35"
        y="150"
      />
      <use
        href="#auth-cross"
        x="35"
        y="286"
      />
      <use
        href="#auth-cross"
        x="485"
        y="150"
      />
      <use
        href="#auth-cross"
        x="485"
        y="286"
      />
      <use
        href="#auth-cross"
        x="260"
        y="389"
      />
    </g>

    <g transform="matrix(.90 -.48 .90 .48 46 287)">
      <use
        href="#auth-sheet"
        fill="var(--diagram-base)"
      />
      <g
        stroke="var(--diagram-table)"
        stroke-width="2"
      >
        <path d="M18 166h202v54H18zm0 18h202M18 202h202m-152-36v54m76-54v54" />
      </g>
    </g>

    <g transform="matrix(.90 -.48 .90 .48 46 211)">
      <use
        href="#auth-sheet"
        fill="var(--diagram-tint)"
        stroke="var(--diagram-ink)"
        stroke-width="1.7"
      />
      <g fill="var(--diagram-ink)">
        <path
          d="M20 194h36v7H20zm0 14h72v5H20zm82 0h38v5h-38zm58-11h10v16h-10zm16-12h10v28h-10zm16 6h10v22h-10zm16-22h10v44h-10z"
        />
      </g>
    </g>

    <!-- 页签、侧栏、模块区共同组成最上层 -->
    <g transform="matrix(.90 -.48 .90 .48 46 135)">
      <use
        href="#auth-sheet"
        fill="var(--diagram-surface)"
        stroke="var(--diagram-ink)"
        stroke-width="2"
      />
      <g fill="var(--diagram-ink)">
        <circle
          cx="20"
          fill="var(--diagram-detail)"
          cy="17"
          r="3.8"
        />
        <circle
          cx="32"
          cy="17"
          r="3.8"
        />
        <circle
          cx="44"
          cy="17"
          r="3.8"
        />
      </g>
      <g
        stroke="var(--diagram-ink)"
        stroke-width="1.6"
      >
        <path d="M0 34h238M59 34v204M59 70h179M120 34v36M180 34v36" />
        <path
          d="M15 59h28M15 81h28M15 103h28M15 125h28"
          stroke-width="5"
          stroke-linecap="round"
        />
      </g>
      <path
        d="M60 35h59v34H60z"
        :transform="selected === 'umd' ? 'translate(60 0)' : selected === 'iframe' ? 'translate(119 0)' : undefined"
        fill="var(--diagram-ink)"
      />
      <g
        font-size="15"
        font-weight="600"
        text-anchor="middle"
        fill="var(--diagram-ink)"
      >
        <text
          x="90"
          y="57"
          :fill="selected === 'vue' ? 'var(--diagram-surface)' : undefined"
        >
          Vue
        </text>
        <text
          x="150"
          y="57"
          :fill="selected === 'umd' ? 'var(--diagram-surface)' : undefined"
        >
          UMD
        </text>
        <text
          x="209"
          y="57"
          :fill="selected === 'iframe' ? 'var(--diagram-surface)' : undefined"
        >
          iframe
        </text>
      </g>
      <g
        stroke="var(--diagram-ink)"
        stroke-width="7"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m124 135-22 20 22 20m48-40 22 20-22 20m-16-50-16 60" />
      </g>
    </g>
  </svg>
</template>
