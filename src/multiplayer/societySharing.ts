import { appearanceAssetIds } from '../CitizenAvatar'
import { artUrl, assetById, hasRaster, type Asset } from '../art/Artwork'
import type { PreviewAvatar } from '../domain/preview'

const publicSections = { citizens: 'citizen', accomplishments: 'accomplishment', campaigns: 'campaign', elections: 'election', decisions: 'decision', businesses: 'business', competitions: 'competition' } as const
export type PublicRoute = { kind: typeof publicSections[keyof typeof publicSections]; id: string }
export const isPublicRoutePath = (path: string) => Object.hasOwn(publicSections, path.split('/')[1] ?? '')

export function readPublicRoute(path: string): PublicRoute | null {
  const match = /^\/([a-z]+)\/([1-9][0-9]{0,18})\/?$/.exec(path)
  const id = match?.[2]
  const section = match?.[1] as keyof typeof publicSections | undefined
  if (!section || !Object.hasOwn(publicSections, section) || !id || BigInt(id) > 9223372036854775807n) return null
  return { kind: publicSections[section], id }
}

export function shareText(name: string, title: string, world: string, handle: string | null): string {
  return `${name}${handle ? ` (@${handle})` : ''} · ${title} · ${world} in Sovereign.`
}

export function xShareUrl(text: string, url: string): string {
  return `https://twitter.com/intent/tweet?${new URLSearchParams({ text, url })}`
}

type Card = {
  name: string; handle: string | null; title: string; detail: string; world: string; url: string; simulated: boolean
  accent?: string | null; portrait?: PreviewAvatar; caption?: string
}

async function portraitImages(avatar?: PreviewAvatar): Promise<HTMLImageElement[]> {
  if (!avatar) return []
  const ids = appearanceAssetIds(avatar, 'portrait')
  const assets = ids.map((id) => assetById.get(id)).filter((asset): asset is Asset => Boolean(asset && hasRaster(asset)))
  if (assets.length !== ids.length) return []
  try {
    return await Promise.all(assets.map(async (asset) => {
      const image = new Image()
      image.src = artUrl(asset)
      await image.decode()
      return image
    }))
  } catch { return [] }
}

export async function downloadSocietyCard(card: Card): Promise<void> {
  await document.fonts.load('700 78px "Bricolage Grotesque Variable"')
  await document.fonts.load('500 32px "Outfit Variable"')
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 630
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const portrait = await portraitImages(card.portrait)

  ctx.fillStyle = '#151a19'
  ctx.fillRect(0, 0, 1200, 630)
  const wash = ctx.createLinearGradient(0, 0, 1200, 630)
  wash.addColorStop(0, card.caption ? '#304b41' : '#272e26')
  wash.addColorStop(1, '#151a19')
  ctx.fillStyle = wash
  ctx.fillRect(25, 25, 1150, 580)
  ctx.strokeStyle = '#786747'
  ctx.lineWidth = 2
  ctx.strokeRect(25, 25, 1150, 580)
  ctx.fillStyle = '#d7b879'
  ctx.fillRect(76, 143, 1048, 2)
  ctx.fillRect(76, 519, 1048, 2)
  if (card.accent && /^#[0-9a-f]{6}$/i.test(card.accent)) {
    ctx.fillStyle = card.accent
    ctx.fillRect(76, 145, 1048, 8)
  }

  if (portrait.length) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(844, 175, 270, 324, 18)
    ctx.clip()
    for (const layer of portrait) ctx.drawImage(layer, 844, 156, 270, 360)
    ctx.restore()
  }
  const contentWidth = portrait.length ? 731 : 1048
  const line = (text: string, y: number, font: string, color: string, width = contentWidth) => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.fillText(text, 76, y, width)
  }
  const bodyFont = '500 32px "Outfit Variable", sans-serif'
  line(card.simulated ? 'S O V E R E I G N  ·  SIMULATED QA' : 'S O V E R E I G N', 108, '700 31px "Outfit Variable", sans-serif', '#d7b879')
  if (card.caption) {
    line(card.name + (card.handle ? ` · @${card.handle}` : ''), 249, '700 78px "Bricolage Grotesque Variable", sans-serif', '#fff4d8')
    line(card.title, 324, '600 51px "Outfit Variable", sans-serif', '#ebca89')
  } else {
    line(card.title, 264, '700 78px "Bricolage Grotesque Variable", sans-serif', '#fff4d8')
    line(card.name + (card.handle ? ` · @${card.handle}` : ''), 347, '600 53px "Outfit Variable", sans-serif', '#ebca89')
  }
  ctx.font = bodyFont
  const lines: string[] = []
  for (const word of card.detail.split(/\s+/)) {
    const last = lines.length - 1
    if (last >= 0 && ctx.measureText(`${lines[last]} ${word}`).width <= contentWidth) lines[last] += ` ${word}`
    else lines.push(word)
  }
  for (const [index, detail] of lines.slice(0, 2).entries()) line(detail, 397 + index * 40, bodyFont, '#e2dfd3')
  if (card.caption) line(card.caption, 486, '500 25px "Outfit Variable", sans-serif', '#e7c78c')
  line(`${card.world}  ·  ${card.url}`, 573, '500 25px "Outfit Variable", sans-serif', '#cec2a5', 1048)

  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((image) => {
    if (image) resolve(image)
    else reject(new Error('PNG encoding failed'))
  }, 'image/png'))
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = 'sovereign-public-record.png'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}
