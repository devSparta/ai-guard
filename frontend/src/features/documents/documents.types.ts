import type {
  components,
  paths,
} from '@/types/api'

export type Document =
  components['schemas']['Document']

export type DocumentList =
  components['schemas']['DocumentList']

export type CreateDocument =
  paths['/documents']['post']['requestBody']['content']['application/json']