import type { ChangeEvent, ReactElement } from 'react'
import type { CodeOption, FormField as Field } from '../types'
import { cx, ui } from '../ui'

interface Props {
  field: Field
  value?: string
  onChange: (key: string, value: string) => void
  onBlur?: (key: string) => void
  options?: CodeOption[]
  disabledHint?: string
  error?: string
  warning?: string
}

// 서식 항목 하나를 그린다. 항목 정의는 /api/forms/{code}/fields 에서 온다.
export default function FormField({ field, value, onChange, onBlur, options, disabledHint, error, warning }: Props) {
  const id = `f-${field.field_key}`
  const common = {
    id,
    value: value || '',
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => onChange(field.field_key, e.target.value),
    onBlur: onBlur ? () => onBlur(field.field_key) : undefined,
    'aria-invalid': Boolean(error),
  }

  let control: ReactElement
  if (field.input_type === 'SELECT') {
    control = (
      <select {...common} disabled={Boolean(disabledHint)}>
        <option value="">{disabledHint || '선택하세요'}</option>
        {(options || []).map((o) => (
          <option key={o.code} value={o.code}>{o.label}</option>
        ))}
      </select>
    )
  } else if (field.input_type === 'DATE') {
    control = <input type="date" {...common} />
  } else if (field.input_type === 'LONGTEXT') {
    control = <textarea rows={4} {...common} />
  } else {
    control = (
      <input
        type="text"
        {...common}
        inputMode={field.field_key === 'mil_number' ? 'numeric' : undefined}
        autoComplete="off"
      />
    )
  }

  return (
    <div className={cx(ui.field, error ? ui.fieldError : warning && ui.fieldWarning)}>
      <label htmlFor={id}>
        {field.label}
        {field.required && <span className={ui.req} aria-label="필수"> *</span>}
      </label>
      {control}
      {field.help_text && <p className={ui.help}>{field.help_text}</p>}
      {error && <p className={ui.msgError}>{error}</p>}
      {!error && warning && <p className={ui.msgWarning}>{warning}</p>}
    </div>
  )
}
