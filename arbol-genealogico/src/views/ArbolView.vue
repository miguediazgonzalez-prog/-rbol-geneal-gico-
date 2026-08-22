<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFamilyStore } from '../stores/family'
import FichaModal from '../components/FichaModal.vue'
import { getRelationship } from '../engine/RelationshipEngine'

const family = useFamilyStore()

const egoId = computed(() => family.currentUserId)
const showGrandparents = ref(false)
const showGrandchildren = ref(false)

function photoUrl(personId: string) {
  const media = family.primaryPhotoFor(personId)
  return media ? URL.createObjectURL(media.blob) : undefined
}

const parents = computed(() => (egoId.value ? family.parentIdsOf(egoId.value) : []))
const siblings = computed(() => (egoId.value ? family.siblingIdsOf(egoId.value) : []))
const spouses = computed(() => (egoId.value ? family.spouseIdsOf(egoId.value) : []))
const children = computed(() => (egoId.value ? family.childIdsOf(egoId.value) : []))

const grandparents = computed(() => {
  const set = new Set<string>()
  for (const p of parents.value) family.parentIdsOf(p).forEach((gp) => set.add(gp))
  return Array.from(set)
})
const grandchildren = computed(() => {
  const set = new Set<string>()
  for (const c of children.value) family.childIdsOf(c).forEach((gc) => set.add(gc))
  return Array.from(set)
})

// --- Ficha modal ---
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
      <div v-if="grandparents.length" class="row generation">
        <button v-if="!showGrandparents" class="expand" @click="showGrandparents = true">↑ Ver abuelos</button>
        <div v-else class="row-people">
          <button v-for="gp in grandparents" :key="gp" class="node small" @click="openFicha(gp)">
            <div class="avatar"><img v-if="photoUrl(gp)" :src="photoUrl(gp)" /><span v-else>{{ family.personById(gp)?.firstName.charAt(0) }}</span></div>
            <span class="label">{{ family.personById(gp)?.firstName }}</span>
          </button>
        </div>
      </div>

      <!-- Padres -->
      <div v-if="parents.length" class="row-people center">
        <button v-for="p in parents" :key="p" class="node" @click="openFicha(p)">
          <div class="avatar"><img v-if="photoUrl(p)" :src="photoUrl(p)" /><span v-else>{{ family.personById(p)?.firstName.charAt(0) }}</span></div>
          <span class="label">{{ family.personById(p)?.firstName }}</span>
        </button>
      </div>

      <!-- Ego + hermanos + cónyuges -->
      <div class="row-people center ego-row">
        <button v-for="s in siblings" :key="s" class="node" @click="openFicha(s)">
          <div class="avatar"><img v-if="photoUrl(s)" :src="photoUrl(s)" /><span v-else>{{ family.personById(s)?.firstName.charAt(0) }}</span></div>
          <span class="label">{{ family.personById(s)?.firstName }}</span>
        </button>

        <div class="node ego">
          <div class="avatar"><img v-if="photoUrl(egoId)" :src="photoUrl(egoId)" /><span v-else>{{ family.personById(egoId)?.firstName.charAt(0) }}</span></div>
          <span class="label">Tú</span>
        </div>

        <button v-for="sp in spouses" :key="sp" class="node" @click="openFicha(sp)">
          <div class="avatar"><img v-if="photoUrl(sp)" :src="photoUrl(sp)" /><span v-else>{{ family.personById(sp)?.firstName.charAt(0) }}</span></div>
          <span class="label">{{ family.personById(sp)?.firstName }}</span>
        </button>
      </div>

      <!-- Hijos -->
      <div v-if="children.length" class="row-people center">
        <button v-for="c in children" :key="c" class="node" @click="openFicha(c)">
          <div class="avatar"><img v-if="photoUrl(c)" :src="photoUrl(c)" /><span v-else>{{ family.personById(c)?.firstName.charAt(0) }}</span></div>
          <span class="label">{{ family.personById(c)?.firstName }}</span>
        </button>
      </div>

      <!-- Nietos -->
      <div v-if="grandchildren.length" class="row generation">
        <button v-if="!showGrandchildren" class="expand" @click="showGrandchildren = true">↓ Ver nietos</button>
        <div v-else class="row-people">
          <button v-for="gc in grandchildren" :key="gc" class="node small" @click="openFicha(gc)">
            <div class="avatar"><img v-if="photoUrl(gc)" :src="photoUrl(gc)" /><span v-else>{{ family.personById(gc)?.firstName.charAt(0) }}</span></div>
            <span class="label">{{ family.personById(gc)?.firstName }}</span>
          </button>
        </div>
      </div>

      <p v-if="!parents.length && !siblings.length && !spouses.length && !children.length" class="empty">
        Todavía no has añadido familiares. Ve a <router-link to="/personas">Personas</router-link> para empezar.
      </p>
    </template>

    <FichaModal v-if="openPersonId" :person-id="openPersonId" @close="openPersonId = null" />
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
.row {
  display: flex;
  justify-content: center;
  margin: 12px 0;
}
.row-people {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  justify-content: center;
}
.row-people.center {
  position: relative;
}
.ego-row {
  margin: 8px 0;
  padding: 8px 0;
  border-top: 1px dashed var(--line);
  border-bottom: 1px dashed var(--line);
}
.node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
}
.avatar {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--paper-raised);
  border: 2px solid white;
  box-shadow: 0 2px 6px rgba(35, 34, 32, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-display);
  color: var(--ochre);
}
.node.ego .avatar {
  width: 76px;
  height: 76px;
  border: 3px solid var(--ochre);
}
.node.small .avatar {
  width: 48px;
  height: 48px;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.label {
  font-size: 0.75rem;
  color: var(--ink);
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
</style>
