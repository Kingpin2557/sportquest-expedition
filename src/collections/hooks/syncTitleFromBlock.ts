import type { CollectionBeforeValidateHook } from 'payload'

export const syncTitleFromBlock: CollectionBeforeValidateHook = async ({ data }) => {
  if (data && Array.isArray(data.pageLayout)) {
    const titleBlock = data.pageLayout.find((block) => block.blockType === 'titleDescription')
    if (titleBlock && titleBlock.title) {
      data.title = titleBlock.title
    }
  }
  return data
}
