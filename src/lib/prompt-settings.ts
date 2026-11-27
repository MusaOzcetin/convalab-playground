import catalog from './attribute-catalog.json'

export const DEFAULT_SYSTEM_PROMPT =
  'You are a helpful AI assistant. Be accurate, concise, and friendly. Avoid sounding robotic — use natural conversational language.'
export const CONFIGURED_SYSTEM_PROMPT = 'Follow the selected settings below when responding.'

export type HumannessLevel = 1 | 2 | 3 | 4
export const HUMANNESS_LEVELS: HumannessLevel[] = [1, 2, 3, 4]
export const HUMANNESS_LEVEL_LABELS: Record<HumannessLevel, string> = {
  1: 'Zero', 2: 'Moderate', 3: 'Strong', 4: 'Maximal',
}
export const MAX_CUSTOM_PROMPT_CHARS = 600

export type AttributeField = {
  id: string
  label: string
  type: 'text' | 'textarea' | 'select'
  levels: HumannessLevel[]
  maxLength: number
  placeholder?: string
  required?: boolean
  when?: { field: string; value: string }
  options?: { value: string; label: string; instruction: string }[]
}

type AttributeBase = {
  id: string
  label: string
  dimension: string
  subDimension?: string
  description: string
  source: string
  sourceNote: string
  customPlaceholder?: string
  profileLabel?: string
  profileLabels?: Partial<Record<HumannessLevel, string>>
  fields?: AttributeField[]
}
export type AdvancedAttribute = AttributeBase & (
  | { kind: 'humanness'; prompts: Record<HumannessLevel, string> }
  | { kind: 'toggle'; prompt: string }
)
export type AdvancedSetting = {
  enabled: boolean
  level: HumannessLevel
  customPrompt: string
  details: Record<string, string>
}
export type AdvancedSettings = Record<string, AdvancedSetting>

export const ADVANCED_ATTRIBUTES = catalog as AdvancedAttribute[]

export function getDefaultAdvancedSettings(): AdvancedSettings {
  return Object.fromEntries(ADVANCED_ATTRIBUTES.map(attr => [attr.id, {
    enabled: false,
    level: 2,
    customPrompt: '',
    details: {},
  }]))
}

export function getProfileOptions(attr: AdvancedAttribute) {
  if (attr.kind !== 'humanness') return []
  const options: { level: HumannessLevel; levels: HumannessLevel[]; label: string; prompt: string }[] = []
  for (const level of HUMANNESS_LEVELS) {
    const duplicate = options.find(option => option.prompt === attr.prompts[level])
    if (duplicate) duplicate.levels.push(level)
    else options.push({ level, levels: [level], label: attr.profileLabels?.[level] ?? HUMANNESS_LEVEL_LABELS[level], prompt: attr.prompts[level] })
  }
  return options
}

export function getAttributeFields(attr: AdvancedAttribute, setting: AdvancedSetting) {
  return (attr.fields ?? []).filter(field => field.levels.includes(setting.level)
    && (!field.when || setting.details[field.when.field] === field.when.value))
}

export function getAttributePrompt(attr: AdvancedAttribute, setting: AdvancedSetting): string {
  const preset = attr.kind === 'humanness' ? attr.prompts[setting.level] : attr.prompt
  const instructions = [setting.customPrompt.trim() || preset]
  for (const field of getAttributeFields(attr, setting)) {
    const value = setting.details[field.id]?.trim()
    if (!value) continue
    if (field.type === 'select') {
      const instruction = field.options?.find(option => option.value === value)?.instruction
      if (instruction) instructions.push(instruction)
    } else instructions.push(`${field.label}: ${JSON.stringify(value)}.`)
  }
  return instructions.join(' ')
}

export function getSettingsErrors(settings: AdvancedSettings): string[] {
  return ADVANCED_ATTRIBUTES.flatMap(attr => {
    const setting = settings[attr.id]
    if (!setting?.enabled) return []
    const max = MAX_CUSTOM_PROMPT_CHARS
    const errors = setting.customPrompt.length > max ? [`${attr.label} must be ${max} characters or fewer.`] : []
    for (const field of getAttributeFields(attr, setting)) {
      const value = setting.details[field.id]?.trim() ?? ''
      if (field.required && !value && !setting.customPrompt.trim()) errors.push(`${attr.label}: enter ${field.label.toLowerCase()}.`)
      if (value.length > field.maxLength) errors.push(`${field.label} must be ${field.maxLength} characters or fewer.`)
      if (value && field.type === 'select' && !field.options?.some(option => option.value === value)) errors.push(`${field.label}: choose a listed option.`)
    }
    return errors
  })
}

export function buildSystemPromptFromSettings(settings: AdvancedSettings): string {
  const errors = getSettingsErrors(settings)
  if (errors.length) throw new Error(errors.join(' '))
  const enabled = ADVANCED_ATTRIBUTES.filter(attr => settings[attr.id]?.enabled)
  if (!enabled.length) return DEFAULT_SYSTEM_PROMPT
  const lines = [CONFIGURED_SYSTEM_PROMPT]
  let lastGroup = ''
  for (const attr of enabled) {
    const group = attr.subDimension ? `${attr.dimension} > ${attr.subDimension}` : attr.dimension
    if (group !== lastGroup) { lines.push('', `**${group}**`); lastGroup = group }
    lines.push(`- ${attr.label}: ${getAttributePrompt(attr, settings[attr.id])}`)
  }
  return lines.join('\n')
}
