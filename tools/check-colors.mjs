import { makeColors } from '../hooks/make-colors.js'
import { DEF } from '../hooks/palette.js'
const { problems } = makeColors(DEF)
console.log(problems.join('\n') || 'no problems')
