<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useFamilyStore } from '../stores/family'
import type { Sex } from '../types/models'

const family = useFamilyStore()
const router = useRouter()

const showNew = ref(false)
const firstName = ref('')
const lastName = ref('')
const sex = ref<Sex>('X')

async function createAndOpen() {
  if (!firstName.value.trim()) return
  const person = await family.createPerson({
    firstName: firstName.value.trim(),
    lastName: lastName.value.trim(),
    sex: sex.value,
  })
  firstName.value = ''
  lastName.value = ''
  showNew.value = false
  router.push(`/personas/${person.id}`)
}

// --- Buscador + orden alfabético ---
const search = ref('')
const visiblePersons = computed(() => {
  const q = search.value.trim().toLowerCase()
  const list = q
    ? family.persons.filter((p) => `${p.firstName} ${p.lastName}`.toLowerCase().includes(q))
    : family.persons
  return [...list].sort((a, b) =>
    `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'es', { sensitivity: 'base' }),
  )
})
</script>

<template>
  <div class="personas">
    <header class="header">
      <h1 class="display">Personas</h1>
      <button class="add-btn" @click="showNew = !showNew">{{ showNew ? 'Cancelar' : '+ Nueva persona' }}</button>
    </header>

    <form v-if="showNew" class="new-form" @submit.prevent="createAndOpen">
      <input v-model="firstName" placeholder="Nombre" required />
      <input v-model="lastName" placeholder="Apellidos" />
      <select v-model="sex">
        <option value="X">Sin especificar</option>
        <option value="M">Hombre</option>
        <option value="F">Mujer</option>
      </select>
      <button type="submit" class="cta">Crear persona</button>
    </form>

    <div class="search-box">
      <input v-model="search" type="search" placeholder="Buscar por nombre..." />
    </div>

    <ul class="list">
      <li v-for="p in visiblePersons" :key="p.id">
        <router-link :to="`/personas/${p.id}`" class="row">
          <span class="name">{{ p.firstName }} {{ p.lastName }}</span>
          <span class="meta" v-if="p.birthDate">{{ p.birthDate.slice(0, 4) }}</span>
        </router-link>
      </li>
    </ul>
    <p v-if="family.persons.length === 0 && !showNew" class="empty">No hay personas todavía.</p>
    <p v-else-if="visiblePersons.length === 0" class="empty">Sin resultados para "{{ search }}".</p>
  </div>
</template>

<style scoped>
.personas {
  padding: 20px 20px 40px;
  max-width: 640px;
  margin: 0 auto;
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.header h1 {
  font-size: 1.6rem;
}
.add-btn {
  background: var(--forest);
  color: white;
  border: none;
  padding: 8px 14px;
  border-radius: var(--radius-md);
  font-weight: 600;
  cursor: pointer;
}
.new-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--paper-raised);
  padding: 16px;
  border-radius: var(--radius-md);
  margin-bottom: 20px;
  border: 1px solid var(--line);
}
.new-form input,
.new-form select {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line);
  font-family: var(--font-body);
}
.search-box {
  margin-bottom: 16px;
}
.search-box input {
  width: 100%;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--line);
  font-family: var(--font-body);
}
.cta {
  background: var(--ochre);
  color: white;
  border: none;
  padding: 10px;
  border-radius: var(--radius-sm);
  font-weight: 600;
  cursor: pointer;
}
.list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--paper-raised);
  padding: 14px 16px;
  border-radius: var(--radius-md);
  text-decoration: none;
  color: var(--ink);
  border: 1px solid var(--line);
}
.name {
  font-weight: 500;
}
.meta {
  font-family: var(--font-mono);
  font-size: 0.8rem;
  color: var(--ink-soft);
}
.empty {
  color: var(--ink-soft);
  text-align: center;
  padding: 32px 0;
}
</style>
