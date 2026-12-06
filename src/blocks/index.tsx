import React, { Fragment } from 'react'
import { ActionButton } from './ActionButton/Component'
import { ContentBlock } from './ContentBlock/Component'
import type { Page } from '@/payload-types'

type PageLayoutBlocks = NonNullable<Page['pageLayout']>
type BlockItem = PageLayoutBlocks[number]

type BlockComponentFn = (props: BlockItem) => React.ReactNode

const blockComponents: Partial<Record<BlockItem['blockType'], BlockComponentFn>> = {
  contentBlock: (props) => {
    if (props.blockType !== 'contentBlock') return null
    return <ContentBlock {...props} />
  },
  actionButton: (props) => {
    if (props.blockType !== 'actionButton') return null
    return <ActionButton {...props} />
  },
}

export const RenderBlocks: React.FC<{
  blocks?: Page['pageLayout'] | null
}> = ({ blocks }) => {
  const hasBlocks = Boolean(blocks && Array.isArray(blocks) && blocks.length > 0)

  if (!hasBlocks || !blocks) {
    return null
  }

  return (
    <Fragment>
      {blocks.map((block, index) => {
        const { blockType } = block

        if (blockType && blockType in blockComponents) {
          const Block = blockComponents[blockType]

          if (Block) {
            return (
              <div key={block.id ?? index}>
                <Block {...block} />
              </div>
            )
          }
        }

        return null
      })}
    </Fragment>
  )
}
