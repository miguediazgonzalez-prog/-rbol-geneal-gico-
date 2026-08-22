<script setup lang="ts">
import { onMounted } from 'vue'
import { useFamilyStore } from './stores/family'

const family = useFamilyStore()

onMounted(() => {
  family.loadAll()
})
</script>

<template>
  <div class="shell">
    <main class="content">
      <router-view />
    </main>

    <nav class="tab-bar" aria-label="Navegación principal">
      <router-link to="/" class="tab">
        <span class="tab-icon">◈</span>
        <span>Inicio</span>
      </router-link>
      <router-link to="/arbol" class="tab">
        <span class="tab-icon">🌳</span>
        <span>Árbol</span>
      </router-link>
      <router-link to="/personas" class="tab">
        <span class="tab-icon">◍</span>
        <span>Personas</span>
      </router-link>
      <router-link to="/configuracion" class="tab">
        <span class="tab-icon">⚙</span>
        <span>Ajustes</span>
      </router-link>
    </nav>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.content {
  flex: 1;
  overflow-y: auto;
  padding-bottom: 72px;
}

.tab-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  background: var(--paper-raised);
  border-top: 1px solid var(--line);
  padding: 8px 0 max(8px, env(safe-area-inset-bottom));
}

.tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: 0.7rem;
  color: var(--ink-soft);
  text-decoration: none;
  padding: 4px 0;
}

.tab-icon {
  font-size: 1.2rem;
}

.tab.router-link-active {
  color: var(--ochre);
  font-weight: 600;
}
</style>
