import type { Person, Relationship, RelationshipResult, PathStep } from '../types/models'

// ---------------------------------------------------------------------------
// RelationshipEngine
// Módulo independiente: recibe personas + relaciones y calcula el parentesco
// descriptivo entre una persona de referencia (ego) y cualquier otra (target).
// ---------------------------------------------------------------------------

interface Graph {
  parentsOf: Map<string, Set<string>> // hijo -> padres
  childrenOf: Map<string, Set<string>> // padre/madre -> hijos
  siblingsOf: Map<string, Set<string>> // hermanos explícitos + derivados
  spousesOf: Map<string, Set<string>> // cónyuges/parejas
  friendsOf: Map<string, Set<string>> // amistades (no familiares)
}

function buildGraph(relationships: Relationship[]): Graph {
  const parentsOf = new Map<string, Set<string>>()
  const childrenOf = new Map<string, Set<string>>()
  const siblingsOf = new Map<string, Set<string>>()
  const spousesOf = new Map<string, Set<string>>()
  const friendsOf = new Map<string, Set<string>>()

  const add = (map: Map<string, Set<string>>, key: string, value: string) => {
    if (!map.has(key)) map.set(key, new Set())
    map.get(key)!.add(value)
  }

  for (const rel of relationships) {
    if (rel.type === 'parent') {
      // personA es padre/madre de personB
      add(parentsOf, rel.personB, rel.personA)
      add(childrenOf, rel.personA, rel.personB)
    } else if (rel.type === 'sibling') {
      add(siblingsOf, rel.personA, rel.personB)
      add(siblingsOf, rel.personB, rel.personA)
    } else if (rel.type === 'spouse' || rel.type === 'partner') {
      add(spousesOf, rel.personA, rel.personB)
      add(spousesOf, rel.personB, rel.personA)
    } else if (rel.type === 'friend') {
      add(friendsOf, rel.personA, rel.personB)
      add(friendsOf, rel.personB, rel.personA)
    }
  }

  // Derivar hermanos a partir de padres compartidos (aunque no se haya
  // registrado la relación 'sibling' explícitamente)
  for (const [child, parents] of parentsOf.entries()) {
    for (const parent of parents) {
      const otherChildren = childrenOf.get(parent) ?? new Set()
      for (const sibling of otherChildren) {
        if (sibling !== child) {
          add(siblingsOf, child, sibling)
          add(siblingsOf, sibling, child)
        }
      }
    }
  }

  return { parentsOf, childrenOf, siblingsOf, spousesOf, friendsOf }
}

/** BFS de ancestros: distancia (generaciones hacia arriba) desde `start` hasta cada ancestro */
function ancestorDistances(graph: Graph, start: string): Map<string, number> {
  const distances = new Map<string, number>([[start, 0]])
  let frontier = [start]
  let dist = 0
  while (frontier.length > 0) {
    dist++
    const next: string[] = []
    for (const person of frontier) {
      const parents = graph.parentsOf.get(person) ?? new Set()
      for (const parent of parents) {
        if (!distances.has(parent)) {
          distances.set(parent, dist)
          next.push(parent)
        }
      }
    }
    frontier = next
  }
  return distances
}

/** Devuelve la palabra correcta según género; para X usa la forma "o/a" */
function gendered(sex: Person['sex'] | undefined, male: string, female: string): string {
  if (sex === 'M') return male
  if (sex === 'F') return female
  return `${male}/${female.slice(-1)}` // ej. "primo/a"
}

const ORDINALS = ['', 'primer', 'segundo', 'tercer', 'cuarto', 'quinto', 'sexto']

/** n<=0: "" (abuelo); n===1: "bis" (bisabuelo); n>=2: "tatara" x (n-1) (tatarabuelo, tatara-tatarabuelo...) */
function ancestorPrefix(n: number): string {
  if (n <= 0) return ''
  if (n === 1) return 'bis'
  return 'tatara'.repeat(n - 1)
}

/** Clasifica el parentesco de sangre dado el nº de generaciones arriba (u) y abajo (d) desde el ancestro común */
function classifyBlood(u: number, d: number, targetSex: Person['sex']): string {
  if (u === 0 && d === 0) return 'tú mismo/a'
  if (u === 1 && d === 0) return gendered(targetSex, 'padre', 'madre')
  if (u === 0 && d === 1) return gendered(targetSex, 'hijo', 'hija')
  if (u === 1 && d === 1) return gendered(targetSex, 'hermano', 'hermana')

  // Línea directa ascendente/descendente: abuelo, bisabuelo, tatarabuelo, tatara-tatarabuelo...
  if (d === 0) {
    const prefix = ancestorPrefix(u - 2) // 0=abuelo, 1=bisabuelo, 2+=tatarabuelo...
    return gendered(targetSex, `${prefix}abuelo`, `${prefix}abuela`)
  }
  if (u === 0) {
    const prefix = ancestorPrefix(d - 2)
    return gendered(targetSex, `${prefix}nieto`, `${prefix}nieta`)
  }

  // Tío/a y sobrino/a (una de las dos ramas tiene longitud 1)
  if (d === 1 && u >= 2) {
    const prefix = ancestorPrefix(u - 3) // u=2: tío; u=3: tío abuelo; u=4: tío bisabuelo...
    const base = gendered(targetSex, 'tío', 'tía')
    return u === 2 ? base : `${base} ${prefix}${gendered(targetSex, 'abuelo', 'abuela')}`
  }
  if (u === 1 && d >= 2) {
    const prefix = ancestorPrefix(d - 3) // d=2: sobrino; d=3: sobrino nieto...
    const base = gendered(targetSex, 'sobrino', 'sobrina')
    return d === 2 ? base : `${base} ${prefix}${gendered(targetSex, 'nieto', 'nieta')}`
  }

  // Primos: grado = min(u,d) - 1; removido = |u-d|
  const degree = Math.min(u, d) - 1
  const removed = Math.abs(u - d)
  const ordinal = ORDINALS[degree] ?? `${degree}º`
  let label = gendered(targetSex, 'primo', 'prima')
  if (degree > 1) label += ` ${ordinal}`
  if (removed > 0) label += `, ${removed}ª generación removida`
  return label
}

export function getRelationship(
  egoId: string,
  targetId: string,
  persons: Person[],
  relationships: Relationship[],
): RelationshipResult | null {
  if (egoId === targetId) {
    return { label: 'tú mismo/a', distance: 0, path: [] }
  }

  const personMap = new Map(persons.map((p) => [p.id, p]))
  const graph = buildGraph(relationships)

  // 1) ¿Son cónyuges/pareja directos?
  if (graph.spousesOf.get(egoId)?.has(targetId)) {
    const target = personMap.get(targetId)
    const label = gendered(target?.sex, 'cónyuge/pareja', 'cónyuge/pareja')
    return {
      label,
      distance: 1,
      path: buildPath(egoId, [targetId], graph, personMap),
    }
  }

  // 2) ¿Son amigos/as directos?
  if (graph.friendsOf.get(egoId)?.has(targetId)) {
    const target = personMap.get(targetId)
    const label = gendered(target?.sex, 'amigo', 'amiga')
    return {
      label,
      distance: 1,
      path: buildPath(egoId, [targetId], graph, personMap),
    }
  }

  // 3) Relación de sangre vía ancestro común (parent/child/sibling)
  const egoAncestors = ancestorDistances(graph, egoId)
  const targetAncestors = ancestorDistances(graph, targetId)

  let best: { common: string; u: number; d: number } | null = null
  for (const [common, u] of egoAncestors.entries()) {
    const d = targetAncestors.get(common)
    if (d !== undefined) {
      if (!best || u + d < best.u + best.d) {
        best = { common, u, d }
      }
    }
  }

  if (best) {
    const target = personMap.get(targetId)
    const label = classifyBlood(best.u, best.d, target?.sex ?? 'X')
    const path = buildPathViaAncestor(egoId, targetId, best.u, best.d, graph, personMap)
    return { label, distance: best.u + best.d, path }
  }

  // 4) Sin relación de sangre, cónyuge ni amistad directa: BFS genérico sobre todo el grafo
  //    (cubre políticos/as de forma básica: se muestra el camino aunque la
  //    etiqueta final sea genérica; el etiquetado fino de parentescos
  //    políticos queda para una versión futura)
  const generic = genericShortestPath(egoId, targetId, graph)
  if (generic) {
    return {
      label: 'pariente político/a o lejano/a (ver camino)',
      distance: generic.length,
      path: buildPath(egoId, generic, graph, personMap),
    }
  }

  return null // no hay conexión conocida en el árbol
}

function buildPathViaAncestor(
  egoId: string,
  targetId: string,
  u: number,
  d: number,
  graph: Graph,
  personMap: Map<string, Person>,
): PathStep[] {
  // Camino ego -> ... -> ancestro común (sin repetir el propio ego)
  const upIds = chainIds(egoId, graph, u).slice(1)
  // Camino ancestro común -> ... -> target (invirtiendo la subida desde target)
  const downIds = chainIds(targetId, graph, d).slice(0, -1).reverse()
  return buildPath(egoId, [...upIds, ...downIds], graph, personMap)
}

/** Sube `distance` generaciones desde `start` siguiendo la primera línea de padres disponible */
function chainIds(start: string, graph: Graph, distance: number): string[] {
  const chain = [start]
  let current = start
  for (let i = 0; i < distance; i++) {
    const parents = graph.parentsOf.get(current) ?? new Set()
    const next = parents.values().next().value as string | undefined
    if (!next) break
    chain.push(next)
    current = next
  }
  return chain
}

function genericShortestPath(egoId: string, targetId: string, graph: Graph): string[] | null {
  const visited = new Set([egoId])
  const queue: string[][] = [[egoId]]
  while (queue.length > 0) {
    const path = queue.shift()!
    const node = path[path.length - 1]
    if (node === targetId) return path.slice(1)
    const neighbors = new Set<string>([
      ...(graph.parentsOf.get(node) ?? []),
      ...(graph.childrenOf.get(node) ?? []),
      ...(graph.siblingsOf.get(node) ?? []),
      ...(graph.spousesOf.get(node) ?? []),
      ...(graph.friendsOf.get(node) ?? []),
    ])
    for (const n of neighbors) {
      if (!visited.has(n)) {
        visited.add(n)
        queue.push([...path, n])
      }
    }
  }
  return null
}

/** Construye los PathStep etiquetando cada salto para la función "¿Cómo estoy relacionado con...?" */
function buildPath(egoId: string, ids: string[], graph: Graph, personMap: Map<string, Person>): PathStep[] {
  const steps: PathStep[] = []
  let prev = egoId
  for (const id of ids) {
    const person = personMap.get(id)
    let viaRelation: PathStep['viaRelation'] = null
    let label = '?'
    if (graph.parentsOf.get(prev)?.has(id)) {
      viaRelation = 'parent'
      label = gendered(person?.sex, 'padre', 'madre')
    } else if (graph.childrenOf.get(prev)?.has(id)) {
      viaRelation = 'parent' // arista inversa
      label = gendered(person?.sex, 'hijo', 'hija')
    } else if (graph.siblingsOf.get(prev)?.has(id)) {
      viaRelation = 'sibling'
      label = gendered(person?.sex, 'hermano', 'hermana')
    } else if (graph.spousesOf.get(prev)?.has(id)) {
      viaRelation = 'spouse'
      label = 'cónyuge/pareja'
    } else if (graph.friendsOf.get(prev)?.has(id)) {
      viaRelation = 'friend'
      label = gendered(person?.sex, 'amigo', 'amiga')
    }
    steps.push({ personId: id, personName: person ? `${person.firstName} ${person.lastName}` : '?', viaRelation, label })
    prev = id
  }
  return steps
}
