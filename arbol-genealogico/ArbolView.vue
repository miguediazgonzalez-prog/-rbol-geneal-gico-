<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFamilyStore } from '../stores/family'
import FichaModal from '../components/FichaModal.vue'
import DescendantBranch from '../components/DescendantBranch.vue'
import PersonCard from '../components/PersonCard.vue'
import RelationsPopover from '../components/RelationsPopover.vue'
import { getRelationship } from '../engine/RelationshipEngine'

const family = useFamilyStore()

const egoId = computed(() => family.currentUserId)
const showGrandparents = ref(false)

const parents = computed(() => (egoId.value ? family.parentIdsOf(egoId.value) : []))
const siblings = computed(() => (egoId.value ? family.siblingIdsOf(egoId.value) : []))
const spouses = computed(() => (egoId.value ? family.spouseIdsOf(egoId.value) : []))
const children = computed(() => (egoId.value ? family.childIdsOf(egoId.value) : []))
const friends = computed(() => (egoId.value ? family.friendIdsOf(egoId.value) : []))

const grandparents = computed(() => {
  const set = new Set<string>()
  for (const p of parents.value) family.parentIdsOf(p).forEach((gp) => set.add(gp))
  return Array.from(set)
})

// ¿Los dos padres registrados son cónyuges entre sí? (para dibujar la línea de pareja)
const parentsAreCouple = computed(() => {
  if (parents.value.length !== 2) return false
  return family.spouseIdsOf(parents.value[0]).includes(parents.value[1])
})

// --- Expandir relaciones al tocar un nodo (popover con parentescos) ---
const activePopover = ref<string | null>(null)
function togglePopover(id: string) {
  activePopover.value = activePopover.value === id ? null : id
}
function handleOpen(id: string) {
  openFicha(id)
  activePopover.value = null
}

// --- Ficha modal (detalle completo) ---
const openPersonId = ref<string | null>(null)
function openFicha(id: string) {
  openPersonId.value = id
}

// --- ¿Cómo estoy relacionado con...? ---
const searchQuery = ref('')
const searchResult = ref<ReturnType<typeof getRelationship> | null>(null)
const matches = computed(() => {
  if (!searchQuery.value.trim()) return []
  const q = searchQuery.value.toLowerCase()
  return family.persons.filter((p) => `${p.firstName} ${p.lastName}`.toLowerCase().includes(q)).slice(0, 6)
})
function pickMatch(id: string) {
  if (!egoId.value) return
  searchResult.value = getRelationship(egoId.value, id, family.persons, family.relationships)
  searchQuery.value = ''
}
</script>

<template>
  <div class="arbol">
    <div v-if="!egoId" class="no-ego">
      <p>Primero elige quién eres.</p>
      <router-link to="/" class="cta">Ir a Inicio</router-link>
    </div>

    <template v-else>
      <header class="header">
        <h1 class="display">Tu árbol</h1>
        <p class="hint">Toca a cualquier persona para ver sus relaciones</p>
      </header>

      <div class="search-box">
        <input v-model="searchQuery" placeholder="¿Cómo estoy relacionado con...?" />
        <ul v-if="matches.length" class="matches">
          <li v-for="m in matches" :key="m.id" @click="pickMatch(m.id)">{{ m.firstName }} {{ m.lastName }}</li>
        </ul>
      </div>

      <div v-if="searchResult" class="path-result">
        <p class="path-label">{{ searchResult.label }}</p>
        <p class="path-chain">
          Tú
          <span v-for="step in searchResult.path" :key="step.personId"> → {{ step.personName }}</span>
        </p>
        <button class="close-path" @click="searchResult = null">Cerrar</button>
      </div>

      <!-- Abuelos -->
      <div v-if="grandparents.length" class="generation">
        <button v-if="!showGrandparents" class="expand" @click="showGrandparents = true">↑ Ver abuelos</button>
        <template v-else>
          <div class="row-people">
            <PersonCard
              v-for="gp in grandparents"
              :key="gp"
              :person-id="gp"
              size="sm"
              :active="activePopover === gp"
              @click="togglePopover(gp)"
            />
          </div>
          <RelationsPopover
            v-if="activePopover && grandparents.includes(activePopover)"
            :person-id="activePopover"
            class="centered-popover"
            @close="activePopover = null"
            @select="handleOpen"
            @detail="handleOpen"
          />
          <div class="link-down" />
        </template>
      </div>

      <!-- Padres -->
      <div v-if="parents.length" class="row-people center">
        <PersonCard
          :person-id="parents[0]"
          size="md"
          :active="activePopover === parents[0]"
          @click="togglePopover(parents[0])"
        />
        <span v-if="parentsAreCouple" class="spouse-line" />
        <PersonCard
          v-if="parents[1]"
          :person-id="parents[1]"
          size="md"
          :active="activePopover === parents[1]"
          @click="togglePopover(parents[1])"
        />
      </div>
      <RelationsPopover
        v-if="activePopover && parents.includes(activePopover)"
        :person-id="activePopover"
        class="centered-popover"
        @close="activePopover = null"
        @select="handleOpen"
        @detail="handleOpen"
      />
      <div v-if="parents.length" class="link-down" />

      <!-- Ego + hermanos + cónyuges -->
      <div class="row-people center ego-row">
        <PersonCard
          v-for="s in siblings"
          :key="s"
          :person-id="s"
          size="md"
          :active="activePopover === s"
          @click="togglePopover(s)"
        />

        <PersonCard :person-id="egoId" size="lg" variant="ego" :active="activePopover === egoId" @click="togglePopover(egoId)" />

        <template v-if="spouses.length">
          <span class="spouse-line" />
          <PersonCard
            v-for="sp in spouses"
            :key="sp"
            :person-id="sp"
            size="md"
            :active="activePopover === sp"
            @click="togglePopover(sp)"
          />
        </template>
      </div>
      <RelationsPopover
        v-if="activePopover && (activePopover === egoId || siblings.includes(activePopover) || spouses.includes(activePopover))"
        :person-id="activePopover"
        class="centered-popover"
        @close="activePopover = null"
        @select="handleOpen"
        @detail="handleOpen"
      />

      <!-- Descendencia: árbol recursivo con líneas de conexión, cada rama se expande de forma independiente -->
      <ul v-if="children.length" class="descendants">
        <DescendantBranch
          v-for="c in children"
          :key="c"
          :person-id="c"
          :depth="0"
          @open="openFicha"
        />
      </ul>

      <!-- Amigos: no son parentesco de sangre, se muestran aparte del árbol -->
      <div v-if="friends.length" class="friends-section">
        <h2 class="friends-title">Amigos</h2>
        <div class="row-people">
          <PersonCard
            v-for="f in friends"
            :key="f"
            :person-id="f"
            size="sm"
            :active="activePopover === f"
            @click="togglePopover(f)"
          />
        </div>
        <RelationsPopover
          v-if="activePopover && friends.includes(activePopover)"
          :person-id="activePopover"
          class="centered-popover"
          @close="activePopover = null"
          @select="handleOpen"
          @detail="handleOpen"
        />
      </div>

      <p v-if="!parents.length && !siblings.length && !spouses.length && !children.length && !friends.length" class="empty">
        Todavía no has añadido familiares ni amigos. Ve a <router-link to="/personas">Personas</router-link> para empezar.
      </p>
    </template>

    <FichaModal v-if="openPersonId" :person-id="openPersonId" @close="openPersonId = null" @open-person="openFicha" />
  </div>
</template>

<style scoped>
.arbol {
  padding: 20px 16px 40px;
  max-width: 720px;
  margin: 0 auto;
}
.header {
  margin-bottom: 16px;
  text-align: center;
}
.header h1 {
  font-size: 1.6rem;
}
.hint {
  color: var(--ink-soft);
  font-size: 0.82rem;
  margin-top: 4px;
}
.no-ego {
  text-align: center;
  padding: 60px 20px;
  color: var(--ink-soft);
}
.cta {
  display: inline-block;
  margin-top: 12px;
  background: var(--ochre);
  color: white;
  padding: 10px 20px;
  border-radius: var(--radius-md);
  text-decoration: none;
  font-weight: 600;
}
.search-box {
  position: relative;
  margin-bottom: 16px;
}
.search-box input {
  width: 100%;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
  font-family: var(--font-body);
}
.matches {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: var(--paper-raised);
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  list-style: none;
  margin: 4px 0 0;
  padding: 4px;
  z-index: 10;
}
.matches li {
  padding: 8px 10px;
  cursor: pointer;
  border-radius: var(--radius-sm);
}
.matches li:hover {
  background: var(--paper);
}
.path-result {
  background: var(--forest-soft);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  margin-bottom: 20px;
  text-align: center;
}
.path-label {
  font-weight: 700;
  color: var(--forest);
  text-transform: capitalize;
  margin: 0 0 6px;
}
.path-chain {
  font-size: 0.85rem;
  color: var(--ink);
  margin: 0;
}
.close-path {
  margin-top: 8px;
  background: none;
  border: none;
  color: var(--forest);
  font-weight: 600;
  cursor: pointer;
}
.generation {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 4px 0;
}
.row-people {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  justify-content: center;
  align-items: center;
}
.row-people.center {
  position: relative;
}
.ego-row {
  margin: 8px 0;
  padding: 12px 0;
  border-top: 1px dashed var(--line);
  border-bottom: 1px dashed var(--line);
}
.spouse-line {
  width: 20px;
  height: 2px;
  background: var(--ochre);
  flex-shrink: 0;
}
.link-down {
  width: 2px;
  height: 20px;
  background: var(--line);
  margin: 0 auto;
}
.centered-popover {
  margin-left: auto;
  margin-right: auto;
}
.expand {
  background: none;
  border: 1px dashed var(--line);
  color: var(--ink-soft);
  padding: 6px 14px;
  border-radius: var(--radius-md);
  cursor: pointer;
  font-size: 0.8rem;
}
.empty {
  text-align: center;
  color: var(--ink-soft);
  padding: 40px 16px;
}
.descendants {
  margin: 16px 0 0;
  padding: 16px 12px;
  background: var(--paper-raised);
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
  list-style: none;
}
.friends-section {
  margin-top: 28px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
.friends-title {
  font-family: var(--font-display);
  font-size: 1.1rem;
  text-align: center;
  color: var(--ink-soft);
  margin-bottom: 12px;
}
</style>
