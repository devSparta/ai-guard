import { categories, type Extra } from '../security-events.api'

const fields = [
  ['from','Начало периода','datetime-local'], ['to','Конец периода','datetime-local'],
  ['risk_min','Риск от','number'], ['risk_max','Риск до','number'],
  ['user_id','UUID пользователя','text'], ['request_id','UUID запроса','text'],
] as const

export function EventExtraFilters({value,onChange}:{value:Extra;onChange:(v:Extra)=>void}) {
  const style = 'mt-2 h-10 w-full min-w-0 rounded-lg border bg-background px-3 text-sm text-foreground'
  return <details className="rounded-xl border bg-card p-4">
    <summary className="cursor-pointer text-sm font-medium">
      Дополнительные фильтры · {Object.values(value).filter(Boolean).length}
    </summary>
    <div className="mt-4 grid gap-4 text-xs text-muted-foreground md:grid-cols-2 xl:grid-cols-4">
      <label className="min-w-0">Категория угрозы
        <select className={style} value={value.category} onChange={e=>onChange({...value,category:e.target.value})}>
          <option value="">Все категории</option>
          {Object.entries(categories).map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      {fields.map(([key,label,type])=><label key={key} className="min-w-0">{label}
        <input className={style} type={type} value={value[key]}
          min={type==='number'?0:undefined} max={type==='number'?100:undefined}
          onChange={e=>onChange({...value,[key]:e.target.value})}/>
      </label>)}
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Время указано в вашем часовом поясе.</p>
  </details>
}
