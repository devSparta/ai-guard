import type { components } from '@/types/api'

export type SimulationRequest =
  components['schemas']['Simulation']

export type SimulationResult =
  components['schemas']['SecuritySummary']

export type SimulationApiError =
  components['schemas']['Error']

export type SimulationDecision =
  SimulationResult['decision']

export type SimulationSeverity =
  SimulationResult['severity']

export type SimulationStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error'

export interface AttackPreset {
  id: string
  title: string
  description: string
  request: SimulationRequest
}

export type SimulationSourceType =
  SimulationRequest['source_type']

export interface SimulationFixture extends AttackPreset {
  result: SimulationResult
}