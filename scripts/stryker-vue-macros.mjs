import { declareValuePlugin, PluginKind } from '@stryker-mutator/api/plugin'

// Stryker 10 wraps standalone calls in a conditional. Vue only erases these
// type-only macros when they remain top-level statements in <script setup>.
const macros = new Set(['defineProps', 'defineEmits', 'defineSlots'])

export const strykerPlugins = [
  declareValuePlugin(PluginKind.Ignore, 'vue-compiler-macros', {
    shouldIgnore({ node }) {
      if (node.type !== 'ExpressionStatement') return
      const call = node.expression
      if (call.type !== 'CallExpression' || call.arguments.length) return
      if (call.callee.type === 'Identifier' && macros.has(call.callee.name)) {
        return 'Vue compiler macro'
      }
    },
  }),
]
