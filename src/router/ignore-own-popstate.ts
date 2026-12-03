import type { RouterHistory } from 'vue-router'

/**
 * Keep the router from reacting to popstate events its own history writes
 * trigger.
 *
 * single-spa (the plugin host) patches history.pushState/replaceState and,
 * whenever the URL changes, dispatches a synthetic popstate synchronously,
 * while the router is still finishing the push. The router takes it for a
 * Back/Forward step and runs the navigation a second time from the old route.
 * A leave guard that has already let the navigation through can then abort the
 * second run, and the router answers with history.go(-1): the new page stays,
 * the URL goes back to the old one.
 */
export function ignoreOwnPopstate(history: RouterHistory): RouterHistory {
  let writing = false
  const whileWriting =
    <A extends unknown[]>(write: (...args: A) => void) =>
    (...args: A) => {
      writing = true
      try {
        write(...args)
      } finally {
        writing = false
      }
    }
  const listen = history.listen.bind(history)
  history.push = whileWriting(history.push.bind(history))
  history.replace = whileWriting(history.replace.bind(history))
  history.listen = callback =>
    listen((to, from, info) => {
      if (!writing) callback(to, from, info)
    })
  return history
}
