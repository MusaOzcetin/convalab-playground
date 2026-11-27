import { describe, expect, it } from 'vitest'
import { ADVANCED_ATTRIBUTES, buildSystemPromptFromSettings, CONFIGURED_SYSTEM_PROMPT, DEFAULT_SYSTEM_PROMPT, getAttributeFields, getAttributePrompt, getDefaultAdvancedSettings, getProfileOptions, getSettingsErrors, HUMANNESS_LEVELS, MAX_CUSTOM_PROMPT_CHARS } from './prompt-settings'
import { MAX_SYSTEM_PROMPT_CHARS } from './chat-limits'

// Selected prompt-related workbook rows. Keep this check independent of local paper files.
const WORKBOOK_ROWS = [
  2, 3, 4, 5, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
  26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 45, 46,
]

function allEnabled() {
  const settings = getDefaultAdvancedSettings()
  for (const attr of ADVANCED_ATTRIBUTES) {
    settings[attr.id].enabled = true
  }
  settings.name.details.name = 'Alex'
  settings['gender-presentation'].details.gender = 'nonbinary'
  return settings
}

describe('framework settings', () => {
  it('covers every requested workbook row once, in the requested groups', () => {
    expect(ADVANCED_ATTRIBUTES).toHaveLength(WORKBOOK_ROWS.length)
    expect(new Set(ADVANCED_ATTRIBUTES.map(attr => attr.id)).size).toBe(41)
    const groups: Record<string, number> = {}
    for (const attr of ADVANCED_ATTRIBUTES) { const key = attr.subDimension ?? attr.dimension; groups[key] = (groups[key] ?? 0) + 1 }
    expect(groups)
      .toEqual({ Identity: 5, Relatability: 12, Communicability: 12, Adaptability: 10, 'Nonverbal (text)': 2 })
    for (let i = 0; i < WORKBOOK_ROWS.length; i++) {
      expect(ADVANCED_ATTRIBUTES[i].source).toMatch(new RegExp(`![A-Z]${WORKBOOK_ROWS[i]}:`))
    }
  })

  it('generates every full profile within the server prompt budget', () => {
    for (const level of HUMANNESS_LEVELS) {
      const settings = allEnabled()
      for (const setting of Object.values(settings)) setting.level = level
      const prompt = buildSystemPromptFromSettings(settings)
      expect(prompt).not.toMatch(/undefined|\*\*undefined/)
      expect(prompt.length).toBeLessThan(MAX_SYSTEM_PROMPT_CHARS)
      for (const attr of ADVANCED_ATTRIBUTES) {
        if (attr.kind === 'humanness') expect(attr.prompts[level].length).toBeGreaterThan(20)
        expect(prompt).toContain(`- ${attr.label}:`)
      }
      expect(prompt).not.toContain('- Temporal Cues:')
    }
  })

  it('fits even when every prompt attribute uses its longest permitted custom text', () => {
    const settings = allEnabled()
    for (const attr of ADVANCED_ATTRIBUTES) {
      const setting = settings[attr.id]
      setting.level = 4
      setting.customPrompt = 'x'.repeat(MAX_CUSTOM_PROMPT_CHARS)
      for (const field of attr.fields ?? []) setting.details[field.id] = field.type === 'select' ? 'other' : '"'.repeat(field.maxLength)
    }
    expect(buildSystemPromptFromSettings(settings).length).toBeLessThan(MAX_SYSTEM_PROMPT_CHARS)
  })

  it('starts with all prompt attributes disabled and excludes interface controls', () => {
    const settings = getDefaultAdvancedSettings()
    expect(Object.values(settings).every(setting => !setting.enabled)).toBe(true)
    expect(settings['temporal-cues']).toBeUndefined()
    expect(settings['turn-taking']).toBeUndefined()
    expect(buildSystemPromptFromSettings(settings)).toBe(DEFAULT_SYSTEM_PROMPT)
  })

  it('uses workbook profiles for controls previously simplified by the notes', () => {
    for (const id of ['name', 'gender-presentation', 'social-role', 'persona-description', 'pronouns', 'user-name', 'greeting', 'farewell', 'tone', 'current-events']) {
      const attr = ADVANCED_ATTRIBUTES.find(a => a.id === id)!
      expect(attr.kind).toBe('humanness')
    }
    const greeting = ADVANCED_ATTRIBUTES.find(a => a.id === 'greeting')!
    if (greeting.kind !== 'humanness') throw Error('Greeting must use workbook levels')
    expect(greeting.prompts[1]).toContain('Do not provide any formal or informal greeting')
    expect(greeting.prompts[2]).toContain('brief, neutral welcome')
    expect(greeting.prompts[4]).toContain('ask for the user’s name')
    const persona = ADVANCED_ATTRIBUTES.find(a => a.id === 'persona-description')!
    if (persona.kind !== 'humanness') throw Error('Persona must use workbook levels')
    expect(persona.prompts[3]).toContain('The persona supports the user while maintaining professional distance.')
  })

  it('prioritizes main-sheet emoji instructions over the conflicting secondary sheet', () => {
    for (const id of ['emojis-emotion', 'emojis-other']) {
      const attr = ADVANCED_ATTRIBUTES.find(a => a.id === id)!
      if (attr.kind !== 'humanness') throw Error('Emoji profiles missing')
      expect(attr.prompts[3]).toBe(attr.prompts[1])
      expect(attr.prompts[4]).toContain('Use varied, context-appropriate emojis')
    }
  })

  it('uses custom text instead of a preset, and excludes disabled attributes', () => {
    const settings = getDefaultAdvancedSettings()
    settings.empathy = { ...settings.empathy, enabled: true, customPrompt: 'Acknowledge feelings briefly.' }
    settings.humour.customPrompt = 'UNUSED'
    const prompt = buildSystemPromptFromSettings(settings)
    expect(prompt).toContain('- Empathy: Acknowledge feelings briefly.')
    expect(prompt).not.toContain('formulaic')
    expect(prompt).not.toContain('UNUSED')
    expect(prompt).toBe(`${CONFIGURED_SYSTEM_PROMPT}\n\n**Behavior > Relatability**\n- Empathy: Acknowledge feelings briefly.`)
  })

  it('uses a Name preset without required text and treats custom text as an instruction', () => {
    const settings = getDefaultAdvancedSettings()
    settings.name.enabled = true
    expect(getSettingsErrors(settings)).toEqual([])
    expect(buildSystemPromptFromSettings(settings)).toContain('Do not have a human name')
    settings.name.customPrompt = '  Use the name Alex.  '
    expect(buildSystemPromptFromSettings(settings)).toContain('- Name: Use the name Alex.')
    settings.name.customPrompt = 'x'.repeat(MAX_CUSTOM_PROMPT_CHARS + 1)
    expect(getSettingsErrors(settings)[0]).toContain('600 characters')
  })

  it('combines identical instructions without losing the workbook level mappings', () => {
    for (const attr of ADVANCED_ATTRIBUTES.filter(a => a.kind === 'humanness')) {
      const options = getProfileOptions(attr)
      expect(options.flatMap(option => option.levels).sort()).toEqual([1, 2, 3, 4])
      expect(new Set(options.map(option => option.prompt)).size).toBe(options.length)
    }
    for (const [id, count] of [['gender-presentation', 3], ['humour', 3], ['emojis-emotion', 2], ['emojis-other', 2]] as const) {
      expect(getProfileOptions(ADVANCED_ATTRIBUTES.find(a => a.id === id)!)).toHaveLength(count)
    }
  })

  it('adds a supplied name to the named profile and preserves it with a custom style', () => {
    const settings = getDefaultAdvancedSettings()
    const name = settings.name
    name.enabled = true
    name.level = 4
    expect(getSettingsErrors(settings)).toContain('Name: enter agent name.')
    name.details.name = 'Alex'
    expect(getSettingsErrors(settings)).toEqual([])
    expect(buildSystemPromptFromSettings(settings)).toContain('Have a human name')
    expect(buildSystemPromptFromSettings(settings)).toContain('Agent name: "Alex".')
    name.customPrompt = 'Introduce yourself only when asked.'
    const prompt = buildSystemPromptFromSettings(settings)
    expect(prompt).toContain('- Name: Introduce yourself only when asked. Agent name: "Alex".')
    expect(prompt).not.toContain('Have a human name')
  })

  it('excludes retained name and gender details when their selected profile prohibits them', () => {
    const settings = allEnabled()
    for (const id of ['name', 'gender-presentation']) settings[id].level = 1
    settings['gender-presentation'].details.pronouns = 'she/her'
    const prompt = buildSystemPromptFromSettings(settings)
    expect(prompt).not.toContain('Agent name:')
    expect(prompt).not.toContain('Present as nonbinary.')
    expect(prompt).not.toContain('she/her')
    expect(getAttributeFields(ADVANCED_ATTRIBUTES[0], settings.name)).toEqual([])
    expect(settings.name.details.name).toBe('Alex')
  })

  it('validates explicit and self-described gender choices without inventing a choice', () => {
    const settings = getDefaultAdvancedSettings()
    const gender = settings['gender-presentation']
    gender.enabled = true
    gender.level = 3
    expect(getSettingsErrors(settings)).toContain('Gender Presentation: enter gender.')
    gender.details.gender = 'other'
    expect(getSettingsErrors(settings)).toContain('Gender Presentation: enter gender description.')
    gender.details['gender-description'] = 'Genderfluid'
    gender.details.pronouns = 'they/them'
    expect(getSettingsErrors(settings)).toEqual([])
    expect(buildSystemPromptFromSettings(settings)).toContain('Gender description: "Genderfluid". Agent pronouns: "they/them".')
    gender.details.gender = 'female'
    const prompt = buildSystemPromptFromSettings(settings)
    expect(prompt).toContain('Present as female.')
    expect(prompt).not.toContain('Genderfluid')
    gender.details.gender = 'unknown'
    expect(getSettingsErrors(settings)).toContain('Gender: choose a listed option.')
  })

  it('adds optional context to role, persona, user name, biography, and preference presets', () => {
    const settings = getDefaultAdvancedSettings()
    for (const id of ['social-role', 'persona-description', 'user-name', 'autobiographical-details', 'anecdotes-preferences']) {
      const attr = ADVANCED_ATTRIBUTES.find(a => a.id === id)!
      const setting = settings[id]
      setting.enabled = true
      setting.level = 4
      expect(getSettingsErrors(settings)).toEqual([])
      const preset = getAttributePrompt(attr, setting)
      const field = getAttributeFields(attr, setting)[0]
      setting.details[field.id] = 'Supplied context'
      expect(getAttributePrompt(attr, setting)).toBe(`${preset} ${field.label}: "Supplied context".`)
      setting.details[field.id] = 'x'.repeat(field.maxLength + 1)
      expect(getSettingsErrors(settings)).toContain(`${field.label} must be ${field.maxLength} characters or fewer.`)
      setting.enabled = false
      expect(getSettingsErrors(settings)).toEqual([])
    }
  })

  it('retains the word examples when it is part of a workbook instruction', () => {
    const attr = ADVANCED_ATTRIBUTES.find(a => a.id === 'personalized-content')!
    if (attr.kind !== 'humanness') throw Error('Expected profiles')
    expect(attr.prompts[3]).toContain('adjusting phrasing or examples to align with general cultural expectations.')
  })

  it('uses the short introduction only when settings are enabled, without the general style', () => {
    const settings = getDefaultAdvancedSettings()
    settings.empathy.enabled = true
    const prompt = buildSystemPromptFromSettings(settings)
    expect(prompt.startsWith(`${CONFIGURED_SYSTEM_PROMPT}\n\n**Behavior > Relatability**`)).toBe(true)
    expect(prompt).not.toContain(DEFAULT_SYSTEM_PROMPT)
    expect(prompt).not.toContain('Apply the configured attributes below')
    expect(prompt).not.toContain('current conversation')
    settings.empathy.enabled = false
    expect(buildSystemPromptFromSettings(settings)).toBe(DEFAULT_SYSTEM_PROMPT)
  })

  it('keeps capability limits within the relevant presets and allows complete custom replacement', () => {
    const settings = getDefaultAdvancedSettings()
    settings['current-events'].enabled = true
    expect(buildSystemPromptFromSettings(settings)).toContain('Refer only to events supplied in this conversation; do not imply live news access.')
    settings['current-events'].customPrompt = 'Discuss only the event described by the user.'
    expect(buildSystemPromptFromSettings(settings)).toBe(`${CONFIGURED_SYSTEM_PROMPT}\n\n**Behavior > Adaptability**\n- Current Events: Discuss only the event described by the user.`)
    settings['current-events'].enabled = false
    settings.memory.enabled = true
    expect(buildSystemPromptFromSettings(settings)).toContain('already supplied in this conversation')
    expect(buildSystemPromptFromSettings(settings)).not.toContain('news')
  })
})
