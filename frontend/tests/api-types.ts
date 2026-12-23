import { createApiClient } from '../src/api/client.ts'
import type { components } from '../src/types/api.ts'

export function check(client: ReturnType<typeof createApiClient>) {
  const me: Promise<components['schemas']['User']> = client.request('get', '/me', {})
  client.request('post','/auth/login',{body:{email:'', password:'',organization:'default'}})
  client.request('get','/security/events',{query:{offset:0}})
  client.request('post','/approvals/{approval_id}/resume',{path:{approval_id:'id'}})
  // @ts-expect-error Путь требует идентификатор
  client.request('post','/approvals/{approval_id}/resume',{})
  // @ts-expect-error Удаление политики отсутствует в API
  client.request('delete','/policies/{policy_id}',{path:{policy_id:'id'}})
  // @ts-expect-error Тело запроса обязательно
  client.request('post','/auth/login',{})
  return me
}
