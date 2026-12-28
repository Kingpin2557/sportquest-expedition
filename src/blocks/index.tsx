import type { ComponentType, FC } from 'react'
import { ActionButton } from './ActionButton/Component'
import { AnimalSelectionForm } from './AnimalSelectionForm/Component'
import { resolveFormChallenge } from './AnimalSelectionForm/resolveChallenge'
import { Backpack } from './Backpack/Component'
import { ContentBlock } from './ContentBlock/Component'
import { MapBlock } from './MapBlock/Component'

import type { Page } from '@/payload-types'
import Challenge from './Challenge/Component'

type PageLayoutBlocks = NonNullable<Page['pageLayout']>
type BlockItem = PageLayoutBlocks[number]
type StartingPoint = {
  title?: string | null
  latitude?: number | null
  longitude?: number | null
}

const blockComponents: Partial<Record<BlockItem['blockType'], ComponentType<any>>> = {
  contentBlock: ContentBlock,
  actionButton: ActionButton,
  mapBlock: MapBlock,
  challengeBlock: Challenge,
  backpack: Backpack,
  animalSelectionForm: AnimalSelectionForm,
}

export const RenderBlocks: FC<{
  blocks?: Page['pageLayout'] | null
  startingPoint?: StartingPoint
  pageSlug?: string
  activeOpdracht?: string
}> = ({ blocks, startingPoint, pageSlug, activeOpdracht }) => {
  if (!blocks?.length) return null

  return blocks.map((block, index) => {
    const Block = blockComponents[block.blockType]
    if (!Block) return null

    const isMapBlock = block.blockType === 'mapBlock'
    const formChallenge =
      block.blockType === 'animalSelectionForm'
        ? resolveFormChallenge(blocks, block.challenge, activeOpdracht)
        : null

    return (
      <Block
        key={
          block.blockType === 'animalSelectionForm'
            ? `${block.id ?? index}:${formChallenge?.id ?? 'unconfigured'}`
            : (block.id ?? index)
        }
        {...block}
        className={isMapBlock ? 'block--full-bleed' : 'page-grid__block'}
        {...(isMapBlock ? { startingPoint } : {})}
        {...(block.blockType === 'contentBlock' ? { imagePadding: pageSlug !== 'welkom' } : {})}
        {...(block.blockType === 'challengeBlock' ? { activeOpdracht } : {})}
        {...(block.blockType === 'animalSelectionForm' ? { challenge: formChallenge } : {})}
      />
    )
  })
}
