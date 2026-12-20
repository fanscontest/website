export const hostFormats = {
  prediction: { name: 'Prediction', type: 'prediction' },
  'code-swap': { name: 'Code Swap', type: 'checkin' },
  creative: { name: 'Creative', type: 'creative' },
  quiz: { name: 'Quiz', type: 'mc' },
  moment: { name: 'Moment', type: 'mc', variant: 'moment' },
  'word-chain': { name: 'Word Chain', type: 'guess', variant: 'word_chain' },
  'word-reveal': { name: 'Word Reveal', type: 'guess', variant: 'word_reveal' },
}
export function hostFormat(type, variant) {
  return Object.values(hostFormats).find(
    (f) =>
      f.type === type &&
      (!f.variant || f.variant === variant) &&
      !(type === 'mc' && !f.variant && variant === 'moment')
  )
}
export const creativeCategories = [
  'fitness',
  'dance',
  'music',
  'art',
  'photography',
  'fashion',
  'comedy',
]

export const isWordBoardId = (id, kind) =>
  typeof id === 'string' &&
  /^(word_chain|word_reveal):[\w-]{1,150}$/.test(id) &&
  (!kind || id.startsWith(kind + ':'))
