'use client'

import * as React from 'react'
import { Search, ChevronDown, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  ADVANCED_ATTRIBUTES, MAX_CUSTOM_PROMPT_CHARS, getAttributeFields, getAttributePrompt, getProfileOptions, getSettingsErrors,
  type AdvancedAttribute, type AdvancedSetting, type AdvancedSettings,
} from '@/lib/prompt-settings'

function category(attr: AdvancedAttribute) {
  return attr.subDimension ?? attr.dimension
}

const categories = [...new Set(ADVANCED_ATTRIBUTES.map(category))]

function AttributeRow({ attr, setting, onChange }: {
  attr: AdvancedAttribute
  setting: AdvancedSetting
  onChange: (setting: AdvancedSetting) => void
}) {
  const [expanded, setExpanded] = React.useState(false)
  const hasCustom = Boolean(setting.customPrompt.trim())
  const options = getProfileOptions(attr)
  const fields = getAttributeFields(attr, setting)
  const preview = getAttributePrompt(attr, setting)
  const summary = hasCustom ? 'Custom instruction' : options.find(option => option.levels.includes(setting.level))?.label ?? 'Preset'
  const setDetail = (id: string, value: string) => onChange({ ...setting, details: { ...setting.details, [id]: value } })

  return (
    <section className={`min-w-0 rounded-xl border ${setting.enabled ? 'border-[#6b7de3]/50 bg-[#6b7de3]/5' : 'bg-background'}`}>
      <div className="flex items-center gap-3 p-3">
        <input
          id={`enable-${attr.id}`} type="checkbox" checked={setting.enabled}
          aria-label={`Enable ${attr.label}`} className="size-4 shrink-0 accent-[#6b7de3]"
          onChange={event => { onChange({ ...setting, enabled: event.target.checked }); setExpanded(event.target.checked) }}
        />
        <button type="button" aria-expanded={expanded} aria-controls={`detail-${attr.id}`}
          onClick={() => setExpanded(!expanded)} className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
          <span className="min-w-0">
            <span className="block text-sm font-medium">{attr.label}</span>
            <span className="block text-xs text-muted-foreground">{setting.enabled ? summary : 'Not configured'}</span>
          </span>
          {expanded ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
        </button>
      </div>
      {expanded && (
        <div id={`detail-${attr.id}`} className="space-y-3 border-t p-3 sm:pl-10">
          <p className="text-xs font-semibold leading-relaxed">{attr.description}</p>
          <fieldset disabled={!setting.enabled} className="min-w-0 space-y-3 disabled:opacity-60">
            <legend className="sr-only">{attr.label} settings</legend>
            {!setting.enabled && <p className="text-xs text-muted-foreground">Enable to include this instruction in the next regeneration.</p>}
            {options.length > 0 && <div className="flex flex-wrap items-center gap-1.5">
              <p className="mr-1.5 text-xs font-medium">{attr.profileLabel ?? 'Level'}:</p>
              {options.map(option => (
                <button key={option.level} type="button" aria-pressed={!hasCustom && option.levels.includes(setting.level)}
                  onClick={() => onChange({ ...setting, customPrompt: '', level: option.level })}
                  className={`rounded-md px-3 py-2 text-xs font-medium ${!hasCustom && option.levels.includes(setting.level) ? 'bg-[#6b7de3] text-white' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                  {option.label}
                </button>
              ))}
            </div>}
            {fields.map(field => <label key={field.id} className="block min-w-0 space-y-1.5 text-xs font-medium">
              <span>{field.label}{(!field.required || hasCustom) && <span className="font-normal text-muted-foreground"> (optional)</span>}</span>
              {field.type === 'select' ? <select value={setting.details[field.id] ?? ''}
                onChange={event => setDetail(field.id, event.target.value)}
                className="w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-sm">
                <option value="">Choose gender…</option>
                {field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select> : field.type === 'textarea' ? <Textarea value={setting.details[field.id] ?? ''}
                maxLength={field.maxLength} placeholder={field.placeholder}
                onChange={event => setDetail(field.id, event.target.value)} className="min-h-20 bg-background text-sm" />
                : <Input value={setting.details[field.id] ?? ''} maxLength={field.maxLength} placeholder={field.placeholder}
                  onChange={event => setDetail(field.id, event.target.value)} className="bg-background text-sm" />}
            </label>)}
            {preview && <div className="space-y-1.5 rounded-lg bg-background p-3 text-xs leading-relaxed">
              <p className="whitespace-pre-wrap break-words"><strong>{hasCustom ? 'Custom instruction:' : fields.some(field => setting.details[field.id]?.trim()) ? 'Preset + details:' : 'Preset:'}</strong> {preview}</p>
            </div>}
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Custom instruction <span className="font-normal text-muted-foreground">(optional, replaces preset)</span></span>
              <Textarea value={setting.customPrompt} maxLength={MAX_CUSTOM_PROMPT_CHARS}
                onChange={event => onChange({ ...setting, customPrompt: event.target.value })}
                placeholder={attr.customPlaceholder ?? 'Write your own instruction…'} className="min-h-20 bg-background text-sm" />
            </label>
            {hasCustom && <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...setting, customPrompt: '' })}>Use preset again</Button>}
          </fieldset>
        </div>
      )}
    </section>
  )
}

export function AdvancedSettingsDialog({ open, onOpenChange, settings, onChange, onReset, onRegenerate }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: AdvancedSettings
  onChange: React.Dispatch<React.SetStateAction<AdvancedSettings>>
  onReset: () => void
  onRegenerate: () => void
}) {
  const [activeCategory, setActiveCategory] = React.useState(categories[0])
  const [query, setQuery] = React.useState('')
  const [enabledOnly, setEnabledOnly] = React.useState(false)
  const needle = query.trim().toLowerCase()
  const visible = ADVANCED_ATTRIBUTES.filter(attr =>
    (needle ? `${attr.label} ${attr.description} ${attr.dimension} ${attr.subDimension ?? ''}`.toLowerCase().includes(needle) : enabledOnly || category(attr) === activeCategory)
    && (!enabledOnly || settings[attr.id].enabled))
  const errors = getSettingsErrors(settings)
  const enabledCount = ADVANCED_ATTRIBUTES.filter(attr => settings[attr.id].enabled).length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90dvh] max-h-[900px] min-h-0 flex-col overflow-hidden sm:max-w-4xl">
        <DialogHeader className="shrink-0 pr-7">
          <DialogTitle>Advanced prompt settings</DialogTitle>
          <DialogDescription>Choose attributes, then regenerate to apply them to your system prompt.</DialogDescription>
        </DialogHeader>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 basis-48">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input aria-label="Search all settings" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search all settings…" className="pl-9" />
          </div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={enabledOnly} onChange={event => setEnabledOnly(event.target.checked)} className="size-4 accent-[#6b7de3]" />Enabled only</label>
          <span className="text-xs text-muted-foreground">{enabledCount} / {ADVANCED_ATTRIBUTES.length} enabled</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row sm:gap-5">
          <label className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground sm:hidden">
            Category
            <select aria-label="Setting category" value={needle || enabledOnly ? '' : activeCategory}
              onChange={event => { setActiveCategory(event.target.value); setQuery(''); setEnabledOnly(false) }}
              className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-2 text-sm text-foreground">
              <option value="" disabled>All categories</option>
              {categories.map(group => <option key={group} value={group}>{group}</option>)}
            </select>
          </label>
          <nav aria-label="Setting categories" className="hidden shrink-0 gap-1 sm:flex sm:w-44 sm:flex-col">
            {categories.map(group => {
              const attrs = ADVANCED_ATTRIBUTES.filter(attr => category(attr) === group)
              const count = attrs.filter(attr => settings[attr.id].enabled).length
              return <button key={group} type="button" aria-current={!needle && !enabledOnly && activeCategory === group ? 'true' : undefined}
                onClick={() => { setActiveCategory(group); setQuery(''); setEnabledOnly(false) }}
                className={`flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-xs font-medium ${!needle && !enabledOnly && activeCategory === group ? 'bg-[#6b7de3]/10 text-[#5363c6]' : 'text-muted-foreground hover:bg-muted'}`}>
                {group}<span className="text-xs tabular-nums">{count}/{attrs.length}</span>
              </button>
            })}
          </nav>
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto pr-1" key={`${activeCategory}-${enabledOnly}-${needle ? 'search' : 'category'}`}>
            <div className="mb-3 space-y-1">
              <h3 className="text-sm font-semibold">{needle ? `Search results (${visible.length})` : enabledOnly ? 'Enabled settings · all categories' : activeCategory}</h3>
              <p className="text-xs text-muted-foreground">Enable a setting to use its preset on regeneration. Unchecked settings add no instruction.</p>
            </div>
            <div className="space-y-2">
              {visible.map(attr => <AttributeRow key={attr.id} attr={attr} setting={settings[attr.id]}
                onChange={setting => onChange(previous => ({ ...previous, [attr.id]: setting }))} />)}
              {!visible.length && <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">No settings match. Try another category or clear your filters.</p>}
            </div>
          </div>
        </div>
        {errors.length > 0 && <p role="status" className="shrink-0 text-xs text-amber-700 dark:text-amber-400">{errors.join(' ')}</p>}
        <DialogFooter className="shrink-0 gap-2 sm:justify-between">
          <Button type="button" variant="secondary" onClick={onReset}>Reset to default</Button>
          <Button type="button" disabled={errors.length > 0} onClick={onRegenerate}>Regenerate system prompt</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
