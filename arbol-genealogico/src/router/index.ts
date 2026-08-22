import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: '/', name: 'inicio', component: () => import('../views/InicioView.vue') },
  { path: '/arbol', name: 'arbol', component: () => import('../views/ArbolView.vue') },
  { path: '/personas', name: 'personas', component: () => import('../views/PersonasView.vue') },
  { path: '/personas/:id', name: 'persona-editar', component: () => import('../views/PersonaEditView.vue'), props: true },
  { path: '/configuracion', name: 'configuracion', component: () => import('../views/ConfiguracionView.vue') },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})
