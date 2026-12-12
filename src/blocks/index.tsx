import React, { Fragment } from 'react'
import { ActionButton } from './ActionButton/Component'
import { ContentBlock } from './ContentBlock/Component'
import { MapBlock } from './MapBlock/Component'

import type { Page } from '@/payload-types'

type PageLayoutBlocks = NonNullable<Page['pageLayout']>
type BlockItem = PageLayoutBlocks[number]

const blockComponents: Partial<Record<BlockItem['blockType'], React.ComponentType<any>>> = {
  contentBlock: ContentBlock,
  actionButton: ActionButton,
  mapBlock: MapBlock,
}

export const RenderBlocks: React.FC<{
  blocks?: Page['pageLayout'] | null
}> = ({ blocks }) => {
  if (!blocks?.length) return null

  return (
    <Fragment>
      {blocks.map((block, index) => {
        const Block = blockComponents[block.blockType]
        if (!Block) return null
        const isMapBlock = block.blockType === 'mapBlock'
        return (
          <div key={block.id ?? index} className={isMapBlock ? 'block--full-bleed' : undefined}>
            <Block {...block} />
          </div>
        )
      })}
    </Fragment>
  )
}
