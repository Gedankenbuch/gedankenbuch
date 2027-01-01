// The documentation is in the HTML before the app has started: show it dark right
// away for those who use the app or their device in dark mode
;(function () {
  var mode = localStorage.getItem('vueuse-color-scheme') || 'auto'
  var dark = matchMedia('(prefers-color-scheme: dark)').matches
  if (mode === 'dark' || (mode === 'auto' && dark)) document.documentElement.classList.add('dark')
})()
